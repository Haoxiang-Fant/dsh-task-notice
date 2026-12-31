/**
 * 0.4.0-preview.3 自检:节省金额(原价 / 实际金额)+ 外圈两段。
 *
 * 口径:
 *  1) 原价金额 = 范围内 tokens 按每 (Provider, 模型) 所选基准价的官方按量价计算,
 *     含官方峰谷档,不含供应商倍率;
 *  2) 实际金额 = 范围内普通按量用量按实际执行价(含倍率 / 峰谷)
 *              + 按次用量按按次价
 *              + 所有 Token Plan 周期在范围内按 tokens 加权后的每日金额之和;
 *     Token Plan 每个周期用「订阅费 ÷ 该周期全量 tokens」,范围外用量不计入实际金额;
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

// 固定本地正午:所有相对时间断言都不依赖运行机器的时区/夏令时(UTC±14 下也成立)。
const NOW = new Date(2026, 9, 14, 12, 0, 0, 0).getTime()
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

/** 可变时间范围的同一分析入口。 */
function runSpan(plansRaw, entries, spanDays, priceConfig = pricing) {
  return computeAnalysis({
    entries,
    pricing: priceConfig,
    plans: normalizePlans(plansRaw),
    peak: { ...DEFAULT_PEAK, enabled: false },
    fromMs: NOW - spanDays * DAY,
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

// ── 1) 完整周期在范围内:订阅费 100;非订阅 200;范围外原价 / 实际都不算 ──────
{
  const res = run(
    { k1: { enabled: true, fee: 100, startAt: NOW - 5 * DAY } },
    [
      entry('k1', NOW - 2 * DAY, 5e6),
      entry('k2', NOW - 2 * DAY, 2e6),
      entry('k2', NOW - 20 * DAY, 1e8),
    ],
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
  near(officialTotal, 28, '官方金额按所选基准价计算，不乘供应商倍率（k1 20 + k2 8）')

  const { ringTotal, parts, saved, loss } = outerParts(100, 60)
  assert.equal(parts[0].v, 60, '实际金额占官方金额60%')
  assert.equal(parts.length, 2, '省钱时外圈两段')
  assert.deepEqual(parts.map((p) => p.name), ['actual', 'saved'])
  near(saved, 40, '省下的钱')
  near(loss, 0, '不该有亏损')
  near(parts.reduce((a, p) => a + p.v, 0), ringTotal, '两段合计 = 圈总量')
  near(ringTotal, 100, '省钱时圈总量 = 官方金额')
}

// ── 2) 周期覆盖的 tokens 再多,整个周期在范围内也只计订阅费 100 ─────────────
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

// ── 5) 同一周期的订阅费按 tokens 加权,不是按模型执行价或平均分配 ────────────
{
  const entries = [entry('k1', NOW - 2 * DAY, 5e6), { ...entry('k1', NOW - 2 * DAY, 1e6), model: 'm2' }]
  const res = run({ k1: { enabled: true, fee: 100, startAt: NOW - 5 * DAY } }, entries)
  const k1 = modelsOf(res, 'k1')
  assert.equal(k1.length, 2, '两个模型各一条')
  near(sumOf(k1, (m) => m.actualCost), 100, '分摊之和 = 订阅费')
  assert.ok(k1.every((m) => m.actualCost > 0), '每个模型都分摊到订阅费')
  const m1 = k1.find((m) => m.model === 'm1')
  const m2 = k1.find((m) => m.model === 'm2')
  near(m1.actualCost, 100 * 5 / 6, 'm1 按 tokens 权重分摊')
  near(m2.actualCost, 100 * 1 / 6, 'm2 按 tokens 权重分摊')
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

// ── 6b) 原价优先用所选基准价，且永远不乘供应商倍率 ─────────────────────────
{
  const selected = normalizePricing({
    baselines: { custom: { 'deepseek-v4-flash': 'deepseek-v4-pro' } },
    multipliers: { custom: { 'deepseek-v4-flash': 2 } },
  })
  const res = run({}, [{
    key: 'custom', model: 'deepseek-v4-flash', provider: 'custom', at: NOW - DAY,
    output: 1e6, cacheIn: 0, cacheOut: 0, cacheWrite: 0, reasoning: 0, ver: 3,
  }], selected)
  near(sumOf(res.models, (m) => m.officialCost), 13.5, '原价 = 所选 deepseek-v4-pro 基准价 ¥13.5，不是自动匹配的 ¥4')
  near(sumOf(res.models, (m) => m.actualCost), 27, '实际执行价 = 基准价 ¥13.5 × 倍率 2')
}

// ── 7) 免费订阅 Key 的实际金额仍为 0,不能回退按量价 ────────────────────────
{
  const res = run({ k1: { enabled: true, fee: 0, startAt: NOW - 5 * DAY } }, [entry('k1', NOW - DAY, 5e6)])
  near(sumOf(modelsOf(res, 'k1'), (m) => m.actualCost), 0, '免费订阅实际金额 = 0')
}

// ── 8) 需求示例:Plan A 第 2 期 2 + 第 3 期 15 + Plan B 第 1 期 15 = 32 ─────
{
  const res = runSpan({
    planA: {
      enabled: true,
      fee: 15,
      cycleStart: NOW - 15 * DAY,
      cycleEnd: NOW + DAY,
      cycles: { a2: { start: NOW - 45 * DAY, end: NOW - 15 * DAY, fee: 2 } },
    },
    planB: {
      enabled: true,
      fee: 15,
      cycleStart: NOW - 5 * DAY,
      cycleEnd: NOW + 25 * DAY,
    },
  }, [
    { ...entry('planA', NOW - 30 * DAY, 1e6), model: 'a' }, // 第 2 期:全部 tokens 在范围内 → 2
    { ...entry('planA', NOW - 10 * DAY, 3e6), model: 'a' }, // 第 3 期:3 / 4 tokens
    { ...entry('planA', NOW - 5 * DAY, 1e6), model: 'a' },  // 第 3 期:1 / 4 tokens
    { ...entry('planB', NOW - 2 * DAY, 2e6), model: 'b' }, // 第 1 期:全部 tokens 在范围内 → 15
  ], 100)
  const actual = sumOf(res.models, (m) => m.actualCost)
  near(actual, 32, '跨 plan、跨周期只把范围内各周期的加权金额相加')
  near(sumOf(modelsOf(res, 'planA'), (m) => m.actualCost), 17, 'Plan A 两期 = 2 + 15')
  near(sumOf(modelsOf(res, 'planB'), (m) => m.actualCost), 15, 'Plan B 第一期 = 15')
}

// ── 9) 选中范围只含一个周期的部分 tokens:按该周期 tokens 权重计入,不是整笔订阅费 ──
{
  const res = run({
    k1: { enabled: true, fee: 90, cycleStart: NOW - 20 * DAY, cycleEnd: NOW + DAY },
  }, [
    entry('k1', NOW - 15 * DAY, 300), // 在周期内、但在选中范围外
    entry('k1', NOW - 6 * DAY, 300),
    entry('k1', NOW - 5 * DAY, 300),
  ])
  const k1 = modelsOf(res, 'k1')
  near(sumOf(k1, (m) => m.tokens), 600, '展示范围只含 600 tokens')
  near(sumOf(k1, (m) => m.actualCost), 60, '范围内权重 = 600 / 900 × 90')
}

// ── 10) 不在任何 Token Plan 周期内的用量:仍按实际按量执行价计,不摊订阅费 ──────
{
  const res = run({
    k1: { enabled: true, fee: 7, cycleStart: NOW - DAY, cycleEnd: NOW + 10 * DAY },
  }, [entry('k1', NOW - 3 * DAY, 1e6)])
  const m = modelsOf(res, 'k1')[0]
  near(m.cost, 100, '执行价 = 基准官方价 ¥4 × 倍率 25')
  near(m.officialCost, 4, '原价用基准官方价、不乘倍率')
  near(m.actualCost, 100, '周期外按量:实际金额 = 实际执行价,不按订阅费 7 计')
}

// ── 11) 同日同模型混有周期内/外用量:每日总量与「仅加权部分」分开保存 ──────────
{
  const HOUR = 3600000
  const res = run({
    k1: { enabled: true, fee: 100, cycleStart: NOW - 3 * HOUR, cycleEnd: NOW + 10 * DAY },
  }, [
    entry('k1', NOW - 5 * HOUR, 1e6), // 同日上午、周期开始前:普通按量
    entry('k1', NOW - 2 * HOUR, 1e6), // 同日下午、周期内:加权
  ])
  const m = modelsOf(res, 'k1')[0]
  near(m.tokens, 2e6, '模型全天 tokens = 周期内 + 周期外')
  near(m.actualCost, 200, '实际金额 = 周期内加权 100 + 周期外实际执行价 100')
  assert.equal(res.daily.length, 1, '两条用量落在同一个本地日期')
  const dm = res.daily[0].models[0]
  assert.equal(dm.planWeighted, true, '当天含加权用量')
  near(dm.tokens, 2e6, '每日合计 tokens 仍为当天总用量')
  near(dm.cost, 200, '每日合计金额仍为当天总金额')
  near(dm.weightedTokens, 1e6, '热力图只能取周期内加权 tokens')
  near(dm.weightedCost, 100, '热力图只能取周期内加权金额，不含周期外 100')
}

// ── 12) 回本卡片按筛选范围跨周期汇总:加权实际订阅费 + 同期官方按量价 ─────────
{
  const plans = {
    k1: {
      enabled: true, fee: 50, credits: 1000,
      startAt: NOW - 30 * DAY,
      cycleStart: NOW - 10 * DAY, cycleEnd: NOW + 20 * DAY, tid: 'cur',
      prevCycle: { start: NOW - 30 * DAY, end: NOW - 10 * DAY, fee: 100 },
      cycles: { old: { start: NOW - 30 * DAY, end: NOW - 10 * DAY, fee: 100 } },
    },
  }
  const entries = [
    entry('k1', NOW - 25 * DAY, 2e6), // 旧周期，范围外
    entry('k1', NOW - 12 * DAY, 2e6), // 旧周期，范围内 → 100 × 2/4 = 50
    entry('k1', NOW - 5 * DAY, 1e6),  // 当前周期，范围内 → 50
  ]
  const short = runSpan(plans, entries, 15)
  const shortPlan = short.keys.find((k) => k.key === 'k1').plan
  near(shortPlan.rangeWeightedCost, 100, '所选范围只累计旧周期范围内加权 50 + 当前周期 50')
  near(shortPlan.rangePaygCost, 12, '同期官方按量价：旧周期范围内 8 + 当前周期 4')
  const full = runSpan(plans, entries, 30)
  const fullPlan = full.keys.find((k) => k.key === 'k1').plan
  near(fullPlan.rangeWeightedCost, 150, '扩大范围后旧周期全部 100 + 当前周期 50')
  near(fullPlan.rangePaygCost, 20, '扩大范围后官方按量价合计 16 + 4')
  assert.equal(shortPlan.cycleCost, 4, '旧字段仍只表示当前周期官方按量金额')
  assert.equal(fullPlan.cycleCost, 4, '旧字段不随筛选范围变化')
}

console.log('OK: 原价、实际金额三部分(含 2+15+15=32 与范围权重)、同日混合加权拆分、外圈60%/120%/250%比例、回本范围跨周期汇总通过')
