/**
 * 0.4.0 性能基准(优化前后对比用,不做断言)。
 *
 * 模拟真实热路径:
 *  1) lookupCatalogModel:每次查官方价都要扫目录(优化前 O(268 条规范化));
 *  2) priceFor:每个账本条目解析单价;
 *  3) computeAnalysis:使用分析页全量账本计算(服务端 RPC);
 *  4) 服务层管线:账本复制 + 分析(优化前 service 会把每条 entry 展开一次)。
 *
 *   node test/bench.mjs [条目数]
 */
import { performance } from 'node:perf_hooks'
import { computeAnalysis } from '../lib/analysis.js'
import { normalizePricing, normalizePlans, priceFor, tierForEntry, costOf, isLegacyEntry, DEFAULT_PEAK } from '../lib/pricing.js'
import { lookupCatalogModel, OFFICIAL_PRICE_CATALOG, canonicalModelName } from '../lib/pricing-catalog.js'
import { identityOfEntry } from '../lib/providers.js'

const N = Number(process.argv[2] || 20000)
const NOW = Date.parse('2026-10-14T12:00:00Z')
const DAY = 86400000

const providers = [
  { id: 'bitdance-ark', displayName: 'BitDance Ark MaaS', keyEnv: 'ARK_API_KEY', source: 'settings', models: [{ id: 'glm-5.3-flash', name: 'GLM-5.3-Flash' }, { id: 'deepseek-v4.1-flash', name: 'DeepSeek-V4.1-Flash' }] },
  { id: 'tendian', displayName: '10Dian-AI', keyEnv: 'TENDIAN_API_KEY', source: 'settings', models: [{ id: 'glm-5.3-flash', name: 'GLM-5.3-Flash' }, { id: 'claude-sonnet-4.5', name: 'Claude Sonnet 4.5' }] },
  { id: 'deepseek-official', displayName: 'DeepSeek', keyEnv: 'DEEPSEEK_API_KEY', source: 'settings', models: [{ id: 'deepseek-chat', name: 'DeepSeek V4-Flash' }, { id: 'deepseek-reasoner', name: 'DeepSeek V4-Pro' }] },
  { id: 'openai-proxy', displayName: 'OpenAI Proxy', keyEnv: 'OPENAI_API_KEY', source: 'settings', models: [{ id: 'gpt-5.5', name: 'GPT-5.5' }] },
  { id: 'local-lab', displayName: 'Local Lab', keyEnv: 'LAB_KEY', source: 'ledger', models: [{ id: 'my-custom-model', name: 'My Custom' }, { id: 'some-unknown-model-xyz', name: 'Unknown' }] },
]
const KEYS = providers.map((p) => p.id)
const MODELS = [
  'glm-5.3-flash', 'deepseek-v4.1-flash', 'claude-sonnet-4.5', 'deepseek-chat',
  'deepseek-reasoner', 'gpt-5.5', 'my-custom-model', 'some-unknown-model-xyz', 'qwen3-max', 'gemini-2.5-flash',
]
// 自定义价格:一半模型启用逐字段价,一半倍率模式,一个按次付费
const customModels = {}
for (let i = 0; i < MODELS.length; i++) {
  if (i % 3 === 0) customModels[MODELS[i]] = { enabled: true, mode: 'custom', price: { cacheIn: 0.02 + i, cacheOut: 1 + i, output: 4 + i } }
  else if (i % 3 === 1) customModels[MODELS[i]] = { enabled: true, mode: 'multiplier', multiplier: 1.25, price: {} }
  else customModels[MODELS[i]] = { enabled: true, mode: 'custom', price: { output: 4 }, billing: 'perCall', callPrice: 0.5 }
}
const pricing = normalizePricing({ currency: '¥', default: { cacheIn: 0, cacheOut: 2, output: 8 }, models: customModels })
// 服务端每次 RPC 都会 configView() → normalizePricing 出新快照;缓存按快照隔离,
// 所以「一次页面加载」= 冷缓存。下面 analysis 用 freshPricing() 模拟冷缓存口径。
const rawPricing = { currency: '¥', default: { cacheIn: 0, cacheOut: 2, output: 8 }, models: customModels }
const freshPricing = () => normalizePricing(rawPricing)
const plans = normalizePlans({
  tendian: { enabled: true, fee: 200, credits: 2000, startAt: NOW - 20 * DAY, cycleStart: NOW - 12 * DAY, cycleEnd: NOW + 19 * DAY, prevCycle: { start: NOW - 43 * DAY, end: NOW - 12 * DAY, fee: 200 }, cycles: { old1: { start: NOW - 74 * DAY, end: NOW - 43 * DAY, fee: 200 }, old2: { start: NOW - 105 * DAY, end: NOW - 74 * DAY, fee: 200 } } },
  'deepseek-official': { enabled: true, fee: 100, credits: 1000, startAt: NOW - 10 * DAY, cycleStart: NOW - 10 * DAY, cycleEnd: NOW + 21 * DAY },
})

function makeEntries(n) {
  const out = new Array(n)
  let seed = 1234567
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff }
  for (let i = 0; i < n; i++) {
    const key = KEYS[(rnd() * KEYS.length) | 0]
    const model = MODELS[(rnd() * MODELS.length) | 0]
    const at = NOW - Math.floor(rnd() * 45 * DAY)
    const cacheIn = Math.floor(rnd() * 60000)
    const cacheOut = Math.floor(rnd() * 20000)
    const output = Math.floor(rnd() * 8000)
    out[i] = { id: 'e' + i, at, ver: 3, key, keySource: 'provider', provider: key, model, sessionId: 'sess-' + (i % 40), cacheIn, cacheOut, output, cacheWrite: (i % 5 === 0) ? 1000 : 0, reasoning: (i % 7 === 0) ? 500 : 0 }
  }
  return out
}

const entries = makeEntries(N)
const mapped = entries.map((e) => ({ ...e, key: identityOfEntry(e) }))
const timed = (name, fn) => {
  const t0 = performance.now()
  const result = fn()
  const ms = performance.now() - t0
  console.log(`  ${name.padEnd(46)} ${ms.toFixed(1).padStart(9)} ms`)
  return { ms, result }
}

console.log(`\n== dsh-task-notice 0.4.0 性能基准(${N.toLocaleString('en-US')} 条账目)==`)

// 1) 官方价查询
const lookupModels = [...MODELS, ...MODELS.map((m) => m.toUpperCase())]
timed(`lookupCatalogModel × ${(N).toLocaleString('en-US')}`, () => {
  let n = 0
  for (let i = 0; i < N; i++) if (lookupCatalogModel(lookupModels[i % lookupModels.length]) !== null) n++
  return n
})

// 2) 单价解析(每个条目一次)
timed(`priceFor+tierForEntry × ${N.toLocaleString('en-US')}`, () => {
  let cost = 0
  for (let i = 0; i < N; i++) {
    const e = entries[i]
    cost += costOf(e, tierForEntry(priceFor(pricing, identityOfEntry(e), e.model), e.at, DEFAULT_PEAK, isLegacyEntry(e)))
  }
  return cost
})

// 3) 服务层管线:账本复制 + computeAnalysis(优化前口径)
const analyzeMapped = () => computeAnalysis({ entries: mapped, pricing: freshPricing(), plans, peak: DEFAULT_PEAK, fromMs: NOW - 45 * DAY, toMs: NOW, now: NOW, providers })
timed('service 管线:map 复制 + computeAnalysis(冷缓存)', () => analyzeMapped())

// 4) 纯分析(优化后 service 直接把原始数组交给 analysis;冷缓存)
timed('computeAnalysis(原始 entries,冷缓存)', () => computeAnalysis({ entries, pricing: freshPricing(), plans, peak: DEFAULT_PEAK, fromMs: NOW - 45 * DAY, toMs: NOW, now: NOW, providers }))

// 5) 仅 normalizePricing(每次 RPC 的配置快照成本)
timed('normalizePricing × 1(每次 RPC)', () => freshPricing())

const a = analyzeMapped()
console.log(`\n  校验:models=${a.models.length} keys=${a.keys.length} rankings=${a.rankings.length} daily=${a.daily.length} perCallModels=${a.perCallModels.length} \n`)

