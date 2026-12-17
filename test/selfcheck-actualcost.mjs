/**
 * 0.4.0 自检:实际金额口径 + 外圈两段。
 *
 * 口径(本次修复):
 *  1) 订阅 Key 的消耗**只算周期订阅费**——套餐内的 tokens 不再按量计价,
 *     所以「实际金额」= 订阅费,与消耗量高低无关;
 *  2) 非订阅 Key 的实际金额 = 应付费用(按量价 / 按次价);
 *  3) 外圈固定两段:省钱 = 实际消费 + 省下的钱(合计 = 按量总额);
 *                  亏本 = (实际-亏损) + 亏损(合计 = 实际金额)。
 *
 * 直接调用真实的 computeAnalysis(不重写服务端计算);外圈只有 3 行算术,
 * 这里断言它的不变量(两段、合计 = 圈总量)。
 *
 *   node test/selfcheck-actualcost.mjs
 */
import assert from 'node:assert/strict'
import { computeAnalysis } from '../lib/analysis.js'
import { normalizePricing, normalizePlans, DEFAULT_PEAK } from '../lib/pricing.js'

const NOW = Date.parse('2026-10-14T12:00:00Z')
const DAY = 86400000
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} !== ${b}`)

// 100 元 / 1M output tokens → output 5e6 = 500 元
// 0.4.0-preview.2 新计价:基准价选 deepseek-v4-flash(¥4/M output),倍率把
// m1 调到 100、m2 调到 200,沿用本文件原有的算术期望。
const pricing = normalizePricing({
  baselines: {
    k1: { m1: 'deepseek-v4-flash', m2: 'deepseek-v4-flash' },
    k2: { m1: 'deepseek-v4-flash' },
  },
  multipliers: {
    k1: { m1: 25, m2: 50 },
    k2: { m1: 25 },
  },
})
const entry = (key, at, output) => ({
  key, model: 'm1', provider: key, at, output,
  cacheIn: 0, cacheOut: 0, cacheWrite: 0, reasoning: 0, ver: 3,
})

function run(plansRaw, entries, priceConfig = pricing) {
  return computeAnalysis({
    entries,
    pricing: priceConfig,
    plans: normalizePlans(plansRaw),
    peak: { ...DEFAULT_PEAK, enabled: false },
    fromMs: NOW - 10 * DAY,
    toMs: NOW,
    now: NOW,
    providers: [],
  })
}

/** 与 client.js 同口径的外圈两段(断言不变量,不复用绘制代码)。 */
function outerParts(officialTotal, actualTotal) {
  const saved = Math.max(0, officialTotal - actualTotal)
  const loss = Math.max(0, actualTotal - officialTotal)
  const ringTotal = officialTotal
  const excess = Math.min(loss, ringTotal)
  const red = Math.min(excess, ringTotal / 2)
  const parts = [
    { name: 'actual', v: loss > 0 ? ringTotal - excess : actualTotal },
    loss > 0 ? { name: 'loss', v: red } : { name: 'saved', v: saved },
    loss > 0 && excess > red ? { name: 'over', v: excess - red } : null,
  ].filter((p) => p !== null && p.v > 0)
  return { ringTotal, parts, saved, loss }
}

const modelsOf = (res, key) => res.models.filter((m) => m.key === key)
const sumOf = (arr, f) => arr.reduce((a, m) => a + f(m), 0)

// ── 1) 订阅 Key:消耗 500 元,订阅费 100 元 → 实际只算 100 ──────────────────
{
  const res = run(
    { k1: { enabled: true, fee: 100, startAt: NOW - 5 * DAY } },
    [entry('k1', NOW - 2 * DAY, 5e6), entry('k2', NOW - 2 * DAY, 2e6)],
  )
  const k1 = modelsOf(res, 'k1')
  near(sumOf(k1, (m) => m.cost), 500, '订阅 Key 的按量金额(内圈基准)')
  near(sumOf(k1, (m) => m.actualCost), 100, '订阅 Key 实际金额 = 订阅费')
  near(sumOf(modelsOf(res, 'k2'), (m) => m.actualCost), 200, '非订阅 Key 实际金额 = 按量价')

  const totalCost = sumOf(res.models, (m) => m.cost)
  const actualTotal = sumOf(res.models, (m) => m.actualCost)
  const officialTotal = sumOf(res.models, (m) => m.officialCost)
  near(totalCost, 700, '按量计费总额')
  near(actualTotal, 300, '实际金额合计')
  near(officialTotal, 0, '未收录模型无官方金额')

  const { ringTotal, parts, saved, loss } = outerParts(100, 60)
  assert.equal(parts[0].v, 60, '实际金额占官方金额60%')
  assert.equal(parts.length, 2, '省钱时外圈两段')
  assert.deepEqual(parts.map((p) => p.name), ['actual', 'saved'])
  near(saved, 40, '省下的钱')
  near(loss, 0, '不该有亏损')
  near(parts.reduce((a, p) => a + p.v, 0), ringTotal, '两段合计 = 圈总量')
  near(ringTotal, 100, '省钱时圈总量 = 官方金额')
}

// ── 2) 订阅 Key 消耗极高也不改口径(5e9 tokens = 500000 元)────────────────
{
  const res = run(
    { k1: { enabled: true, fee: 100, startAt: NOW - 5 * DAY } },
    [entry('k1', NOW - 2 * DAY, 5e9)],
  )
  near(sumOf(modelsOf(res, 'k1'), (m) => m.cost), 500000, '按量金额(内圈)照旧全额')
  near(sumOf(modelsOf(res, 'k1'), (m) => m.actualCost), 100, '实际金额仍只有订阅费')
}

// ── 3) 未回本(订阅费 > 按量消耗)→ 亏损段 ────────────────────────────────
{
  const res = run(
    { k1: { enabled: true, fee: 1000, startAt: NOW - 5 * DAY } },
    [entry('k1', NOW - 2 * DAY, 5e6), entry('k2', NOW - 2 * DAY, 2e6)],
  )
  const totalCost = sumOf(res.models, (m) => m.cost)
  const actualTotal = sumOf(res.models, (m) => m.actualCost)
  near(totalCost, 700, '按量计费总额')
  near(actualTotal, 1200, '实际金额 = 订阅费 1000 + 非订阅 200')

  const { ringTotal, parts, saved, loss } = outerParts(100, 120)
  assert.deepEqual(parts.map((p) => p.name), ['actual', 'loss'])
  near(loss, 20, '超出20')
  near(saved, 0, '不该有节省')
  near(parts[0].v, 80, '蓝色显示官方金额减去超出量')
  near(parts[1].v, 20, '超出20%标红')
  near(ringTotal, 100, '官方金额固定为外圈100%')
}

// ── 4) 超出250%时分成100%红色与额外50%深红 ──────────────────────────────
{
  const { parts, loss } = outerParts(100, 250)
  near(loss, 150, '超出150')
  assert.deepEqual(parts.map((p) => p.name), ['loss', 'over'])
  near(parts[0].v, 50, '首层红色50%')
  near(parts[1].v, 50, '第二层深红50%')
}

// ── 5) 订阅费按模型分摊,一个 Key 的分摊之和恰好 = 订阅费 ──────────────────
{
  const entries = [entry('k1', NOW - 2 * DAY, 5e6), { ...entry('k1', NOW - 2 * DAY, 1e6), model: 'm2' }]
  const res = run({ k1: { enabled: true, fee: 100, startAt: NOW - 5 * DAY } }, entries)
  const k1 = modelsOf(res, 'k1')
  assert.equal(k1.length, 2, '两个模型各一条')
  near(sumOf(k1, (m) => m.actualCost), 100, '分摊之和 = 订阅费')
  assert.ok(k1.every((m) => m.actualCost > 0), '每个模型都分摊到订阅费')
}

// ── 5) 实际 == 按量(不省不亏)→ 单段整环 ─────────────────────────────────
{
  const { ringTotal, parts, saved, loss } = outerParts(700, 700)
  assert.equal(parts.length, 1, '不省不亏时只有一段')
  assert.equal(parts[0].name, 'actual')
  near(parts[0].v, ringTotal, '单段铺满整圈')
  near(saved, 0, '无省钱')
  near(loss, 0, '无亏损')
}

// ── 6) 官方价与自定义实际价必须分开计算 ────────────────────────────────────
{
  // 官方 deepseek-v3.1 output ¥8/M;倍率 0.5 → 实际 ¥4/M,官方仍 ¥8/M。
  const custom = normalizePricing({ multipliers: { custom: { 'deepseek-v3.1': 0.5 } } })
  const res = run({}, [{
    key: 'custom', model: 'deepseek-v3.1', provider: 'custom', at: NOW - DAY,
    output: 1e6, cacheIn: 0, cacheOut: 0, cacheWrite: 0, reasoning: 0, ver: 3,
  }], custom)
  near(sumOf(res.models, (m) => m.actualCost), 4, '实际金额使用自定义价')
  near(sumOf(res.models, (m) => m.officialCost), 8, '官方金额使用官方目录价')
}

// ── 7) 免费订阅 Key 的实际金额仍为 0,不能回退按量价 ────────────────────────
{
  const res = run({ k1: { enabled: true, fee: 0, startAt: NOW - 5 * DAY } }, [entry('k1', NOW - DAY, 5e6)])
  near(sumOf(modelsOf(res, 'k1'), (m) => m.actualCost), 0, '免费订阅实际金额 = 0')
}

console.log('OK: 实际费用、官方金额和外圈60%/120%/250%比例通过')

