/**
 * 0.4.0 自检:按次回本提示接线 + 性能优化不改变计算结果。
 *
 *  1) 服务层 getUsageAnalysis 必须把 computeAnalysis 的 perCallModels 透传给客户端
 *     (此前漏传 → 客户端「按次调用回本提示」永远拿不到数据);
 *  2) 官方价缓存索引(CATALOG_INDEX / LOOKUP_CACHE)与旧逐条扫描算法逐例等值;
 *  3) priceFor 缓存(WeakMap,按价格快照)返回同一份数值,不同 Provider 专属价不串台;
 *  4) 峰谷取档去掉 Date 分配后(整数运算)与 Date 实现逐刻一致;
 *  5) 账本身份在 analysis 内归一(Provider ID 优先)→ 与旧服务层预先改写 key 等价。
 *
 *   node test/selfcheck-analysis.mjs
 */
import assert from 'node:assert/strict'
import { computeAnalysis } from '../lib/analysis.js'
import { createTaskNoticeService } from '../lib/service.js'
import {
  normalizePricing, normalizePlans, priceFor, tierForEntry, costOf, isLegacyEntry,
  isPeakAt, isPeakRuleAt, DEFAULT_PEAK,
} from '../lib/pricing.js'
import {
  OFFICIAL_PRICE_CATALOG, canonicalModelName, lookupCatalogModel,
} from '../lib/pricing-catalog.js'
import { identityOfEntry } from '../lib/providers.js'

const NOW = Date.parse('2026-10-14T12:00:00Z')
const DAY = 86400000
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} !== ${b}`)

// ── 1) 服务层 getUsageAnalysis:新版计价下成本来自基准价/目录;perCallModels 恒为 [] ──
const pricingCfg = normalizePricing({
  baselines: { k1: { 'per-call-model': 'glm-5.3', 'token-model': 'deepseek-v4-flash' } },
})
const entries = [
  { id: 'a', at: NOW - DAY, ver: 3, key: 'k1', provider: 'k1', model: 'per-call-model', cacheIn: 0, cacheOut: 0, output: 2e6, cacheWrite: 0, reasoning: 0 },
  { id: 'b', at: NOW - DAY, ver: 3, key: 'k1', provider: 'k1', model: 'token-model', cacheIn: 0, cacheOut: 0, output: 1e6, cacheWrite: 0, reasoning: 0 },
]
const cfg = {
  pricing: pricingCfg,
  plans: normalizePlans({}),
  peak: DEFAULT_PEAK,
  providers: [],
  enabled: true,
}
const service = createTaskNoticeService({
  health: () => ({ enabled: true }),
  config: () => cfg,
  store: { query: (from, to) => entries.filter((e) => e.at >= from && e.at <= to), all: () => entries },
  hub: null,
  applyConfigPatch: () => {},
  providerIO: { get: () => ({ version: 1, updatedAt: 1, removed: [], list: [] }) },
})
const analysis = service.getUsageAnalysis(NOW - 10 * DAY, NOW)
assert.ok(Array.isArray(analysis.perCallModels), 'getUsageAnalysis 必须返回 perCallModels 数组')
assert.equal(analysis.perCallModels.length, 0, '旧按次计价已停用:perCallModels 仍是空数组')
// 2M × ¥28/M(基准价 glm-5.3)+ 1M × ¥4/M(自动匹配 deepseek-v4-flash,谷时)= 60
const analysisCost = analysis.models.reduce((n, m) => n + m.cost, 0)
near(analysisCost, 60, '新版基准价 / 官方目录计价生效')
// 空 store 分支同样要有 perCallModels(避免客户端拿到 undefined)
const emptyService = createTaskNoticeService({
  health: () => ({ enabled: true }),
  config: () => cfg,
  store: null,
  hub: null,
  applyConfigPatch: () => {},
  providerIO: { get: () => ({ version: 1, updatedAt: 1, removed: [], list: [] }) },
})
assert.equal(emptyService.getUsageAnalysis(0, NOW).perCallModels.length, 0, '空数据也返回 perCallModels: []')

// ── 2) 官方价索引与旧逐条扫描算法等值 ──────────────────────────────────────
/** 旧实现(优化前)原样复刻,作为等值基准。 */
function naiveLookup(model) {
  const target = canonicalModelName(model)
  if (target === '') return null
  for (const [id, e] of Object.entries(OFFICIAL_PRICE_CATALOG)) {
    if (canonicalModelName(id) === target) return e
    if (Array.isArray(e.match) && e.match.some((a) => canonicalModelName(a) === target)) return e
  }
  if (target.length >= 5) {
    const cands = []
    for (const [id, e] of Object.entries(OFFICIAL_PRICE_CATALOG)) {
      const key = canonicalModelName(id)
      if (key.length >= 5 && target.includes(key)) cands.push([key.length, e])
    }
    if (cands.length > 0) {
      cands.sort((a, b) => b[0] - a[0])
      return cands[0][1]
    }
  }
  return null
}
const probes = [null, undefined, '', '   ', 'unknown', 'glm-5.3-flash', 'some-unknown-model-xyz', 'deepseek-flash', 'DeepSeek-V4.1-Flash', 'gpt-6.0-Astra', 'deepseek-v4.1-flash-0731', 'foo-deepseek-chat-bar', 'x-gpt-5-5-y']
for (const [id, e] of Object.entries(OFFICIAL_PRICE_CATALOG)) {
  probes.push(id, id.toUpperCase())
  for (const a of Array.isArray(e.match) ? e.match : []) probes.push(a, a.toLowerCase())
}
for (const p of probes) {
  assert.equal(lookupCatalogModel(p), naiveLookup(p), `官方价索引与旧算法不一致: ${String(p)}`)
}
// 重复查询(命中缓存)结果稳定
for (let i = 0; i < 3; i++) assert.equal(lookupCatalogModel('totally-unknown-model-zzz'), null, '未收录模型缓存结果稳定')
assert.equal(lookupCatalogModel('DEEPSEEK-CHAT'), naiveLookup('DEEPSEEK-CHAT'), '缓存后仍一致')

// ── 3) priceFor 缓存:数值一致、Provider 专属价不串台 ──────────────────────
const pricing = normalizePricing({
  baselines: { p1: { m1: 'glm-5.3' }, pSpecial: { m1: 'deepseek-v4-flash' } },
  multipliers: { pSpecial: { m1: 0.5 } },
})
const price1 = priceFor(pricing, 'p1', 'm1')
const price2 = priceFor(pricing, 'p1', 'm1')
assert.equal(price1, price2, '同一价格快照的 priceFor 命中缓存')
near(price1.output, 28, 'p1 基准价 glm-5.3')
near(priceFor(pricing, 'pSpecial', 'm1').output, 2, 'Provider 专属基准价 × 专属倍率,不串台')
const freshPricing = normalizePricing({ baselines: { p1: { m1: 'glm-5.3' } } })
near(priceFor(freshPricing, 'p1', 'm1').output, 28, '新快照(冷缓存)数值一致')
// 缓存不得被调用方修改污染:再次取回仍是原值
costOf({ output: 1e6 }, price1)
near(priceFor(pricing, 'p1', 'm1').output, 28, '读价不改变缓存')

// ── 4) 峰谷整数运算与 Date 实现逐刻一致 ────────────────────────────────────
const refWeekday = (atMs) => { const d = new Date(atMs + 8 * 3600000).getUTCDay(); return d !== 0 && d !== 6 }
const refHourAt = (atMs, off) => new Date(atMs + off * 3600000).getUTCHours()
const refPeakAt = (atMs, windows, weekdaysOnly) => {
  if (weekdaysOnly !== false && !refWeekday(atMs)) return false
  const h = refHourAt(atMs, 0)
  return windows.some((w) => (w.start < w.end ? h >= w.start && h < w.end : h >= w.start || h < w.end))
}
const windows = [{ start: 1, end: 4 }, { start: 6, end: 10 }]
for (let i = 0; i < 24 * 14; i++) {
  const at = Date.parse('2026-09-28T00:00:00Z') + i * 3600000 // 覆盖两周(含周末)
  assert.equal(isPeakAt(at, windows, true), refPeakAt(at, windows, true), `isPeakAt 不一致: ${new Date(at).toISOString()}`)
  assert.equal(isPeakAt(at, windows, false), refPeakAt(at, windows, false), `isPeakAt(每天) 不一致: ${new Date(at).toISOString()}`)
}
const rule = { dayScope: 'custom', days: [1, 3, 5], windows: [{ start: 22, end: 2 }], mode: 'multiplier', multiplier: 2 }
const refRule = (atMs, r, tz) => {
  const shifted = new Date(atMs + tz * 3600000)
  if (!r.days.includes(shifted.getUTCDay())) return false
  const h = shifted.getUTCHours()
  return r.windows.some((w) => (w.start < w.end ? h >= w.start && h < w.end : h >= w.start || h < w.end))
}
for (const tz of [0, 5.5, 8, -4]) {
  for (let i = 0; i < 24 * 7; i++) {
    const at = Date.parse('2026-09-28T00:00:00Z') + i * 3600000
    assert.equal(isPeakRuleAt(at, rule, tz), refRule(at, rule, tz), `isPeakRuleAt 不一致 tz=${tz}`)
  }
}

// ── 5) analysis 内部身份归一 = 旧服务层预先改写 key ────────────────────────
const legacyEntries = [
  { id: 'x', at: NOW - DAY, ver: 3, key: 'SCNET_API_KEY', keySource: 'env', provider: 'scnet', model: 'deepseek-chat', cacheIn: 0, cacheOut: 0, output: 1e6, cacheWrite: 0, reasoning: 0 },
  { id: 'y', at: NOW - DAY, ver: 3, key: '', provider: '', model: 'deepseek-chat', cacheIn: 0, cacheOut: 0, output: 1e6, cacheWrite: 0, reasoning: 0 },
]
// Provider 专属价:价格解析必须按 Provider ID(scnet) 而不是旧 env 标签(SCNET_API_KEY)
// scnet 的 deepseek-chat 明确选择基准价 glm-5.3(¥28/M) × 倍率 2 = ¥56/M;
// 其他 Provider 自动匹配 deepseek-chat 官方目录价。
const keyPricing = normalizePricing({
  baselines: { scnet: { 'deepseek-chat': 'glm-5.3' } },
  multipliers: { scnet: { 'deepseek-chat': 2 } },
})
const runAnalysis = (list) => computeAnalysis({
  entries: list, pricing: keyPricing, plans: normalizePlans({}), peak: DEFAULT_PEAK,
  fromMs: NOW - 10 * DAY, toMs: NOW, now: NOW, providers: [],
})
const direct = runAnalysis(legacyEntries)
const preMapped = legacyEntries.map((e) => ({ ...e, key: identityOfEntry(e) }))
const mapped = runAnalysis(preMapped)
assert.deepEqual(
  direct.models.map((m) => [m.key, m.model, m.tokens, m.cost]),
  mapped.models.map((m) => [m.key, m.model, m.tokens, m.cost]),
  'analysis 内部身份归一与旧服务层预改写等价',
)
assert.ok(direct.models.some((m) => m.key === 'scnet'), '旧 env 键条目按 Provider ID 归组')
assert.ok(direct.models.some((m) => m.key === 'unknown'), '无身份条目回退 unknown')
// scnet 条目按 Provider 专属基准价 glm-5.3 × 倍率 2 计费(1M output → 56)
const scnetRow = direct.models.find((m) => m.key === 'scnet')
near(scnetRow.cost, 56, 'Provider 专属基准价 × 倍率按 Provider ID 解析')
// 单个 entry 的 tier/cost 复算与账本金额一致(缓存价对象可安全复用)
const e0 = preMapped[0]
near(costOf(e0, tierForEntry(priceFor(keyPricing, identityOfEntry(e0), e0.model), e0.at, DEFAULT_PEAK, isLegacyEntry(e0))), 56, '缓存后金额一致')

console.log('OK: perCallModels 透传、官方价索引等值、priceFor 缓存、峰谷整数运算、身份归一通过')

