/**
 * 稳定性加固自检:分析输入边界 / 周期爆炸保护 / 轮内切模型通知数据 /
 * token 别名 / 通知队列上限 / Typert 契约往返。
 *
 *   node test/selfcheck-hardening.mjs
 */
import assert from 'node:assert/strict'
import { computeAnalysis, ensureCycle } from '../lib/analysis.js'
import { normalizePricing, normalizePlans, DEFAULT_PEAK } from '../lib/pricing.js'
import { bucketsFromUsage, planErrorSignal } from '../lib/accounting.js'
import { createCompletionTracker } from '../lib/fold.js'
import { createNotificationHub } from '../lib/notify.js'
import { TYPERT } from '../lib/typert.host.js'

const DAY = 86400000
const NOW = Date.UTC(2026, 11, 21, 12, 0, 0)
const pricing = normalizePricing({ baselines: { p1: { m1: 'deepseek-v4-flash' }, k1: { m1: 'deepseek-v4-flash' } }, multipliers: { k1: { m1: 25 } } })
const analyze = (entries, plans = {}, extra = {}) => computeAnalysis({
  entries, pricing, plans: normalizePlans(plans), peak: { ...DEFAULT_PEAK, enabled: false },
  fromMs: 0, toMs: NOW, now: NOW, providers: [], ...extra,
})
const entry = (over = {}) => ({
  id: 'e' + Math.random().toString(36).slice(2), at: NOW - 3600000, ver: 3, key: 'p1', provider: 'p1', model: 'm1',
  cacheIn: 0, cacheOut: 0, output: 1000, cacheWrite: 0, reasoning: 0, ...over,
})

// ── 1) computeAnalysis 输入边界 ─────────────────────────────────────────────
{
  for (const bad of [undefined, null, {}, 'entries', 123]) {
    const res = computeAnalysis({ entries: bad, pricing, plans: {}, peak: DEFAULT_PEAK, fromMs: 0, toMs: NOW, now: NOW, providers: [] })
    assert.deepEqual(res.models, [], '非法 entries 应安全返回空结果')
    assert.deepEqual(res.daily, [])
  }
  const weird = [
    { key: 'p1', provider: 'p1', model: 'm1', at: NaN, output: 10 }, // 无效时间戳 → 丢弃
    { key: 'p1', provider: 'p1', model: 'm1', at: '123', output: '1000', cacheIn: -5, cacheOut: Infinity, cacheWrite: ' ', reasoning: '7' }, // 合法时间数字串 + 非法 token 归一
    { key: 'p1', provider: 'p1', model: 'm1', at: NOW - 1000, output: undefined },
  ]
  const res = analyze(weird)
  const m = res.models.find((x) => x.model === 'm1')
  assert.ok(m, '有效条目仍应统计')
  assert.equal(m.tokens, 1007, '字符串 / 负数 / Infinity token 必须被净化后累加')
  assert.equal(m.calls, 2, '只有 at 可解析的条目参与统计')
  for (const x of [...res.models, ...res.keys, ...res.daily, ...res.rankings]) {
    for (const k of ['tokens', 'cost', 'calls', 'actualCost', 'officialCost']) {
      if (typeof x[k] === 'number') assert.ok(Number.isFinite(x[k]) && x[k] >= 0, `字段 ${k} 应为有限非负: ${x[k]}`)
    }
  }
  assert.ok(res.daily.every((d) => !/NaN/.test(d.date)), '日桶日期不能出现 NaN')
}

// ── 2) 未来时间戳不触发额外订阅周期 ──────────────────────────────────────────
{
  const plan = { enabled: true, fee: 10, credits: 100, startAt: NOW - 10 * DAY, periodDays: 30, resetMode: 'days', autoRenew: false, cycleStart: NOW - 10 * DAY, cycleEnd: NOW - DAY, tid: 't1', cycles: {}, prevCycle: null, nextPlan: null, mergedKeys: [] }
  const future = analyze([entry({ at: NOW + 10 * 365 * DAY })], { p1: plan })
  assert.equal(future.rotations.length, 0, '未来时间戳不应触发自动开新周期')
  assert.equal((future.keys[0].plan && future.keys[0].plan.cycles.length) || 0, 0, '未来记录不应制造历史周期')
}

// ── 3) 极旧 autoRenew 起始时间:补齐有上限且不会每次 RPC 再膨胀 ─────────────────
{
  const start = Date.UTC(2024, 0, 1)
  const plan = { enabled: true, fee: 1, credits: 1, startAt: start, periodDays: 1, resetMode: 'days', autoRenew: true, cycleStart: start, cycleEnd: start + DAY, tid: 't0', cycles: {}, prevCycle: null, nextPlan: null, mergedKeys: [] }
  let cur = plan
  let changed = false
  for (let i = 0; i < 4; i += 1) {
    const res = ensureCycle(cur, NOW, 0)
    cur = res.plan
    changed = res.changed
  }
  const count = Object.keys(cur.cycles).length
  assert.ok(count <= 402, '极端起始时间最多补齐有限周期,cycles=' + count)
  assert.ok(!changed, '补齐上限后再次调用不应持续轮换')
  assert.ok(cur.cycleEnd > NOW, '跳转后当前周期应覆盖 now,不再永远过期')
}

// ── 4) 浮点回本边界 ─────────────────────────────────────────────────────────
{
  const plan = { enabled: true, fee: 1, credits: 100, startAt: NOW - DAY, periodDays: 30, resetMode: 'days', cycleStart: NOW - DAY, cycleEnd: NOW + DAY, tid: 't', cycles: {}, prevCycle: null, nextPlan: null, mergedKeys: [] }
  const entries = Array.from({ length: 10 }, () => entry({ key: 'k1', provider: 'k1', model: 'm1', output: 25000 }))
  const res = analyze(entries, { k1: plan })
  const k = res.keys.find((x) => x.key === 'k1')
  assert.ok(Math.abs(k.plan.cycleCost - 1) < 1e-12)
  assert.equal(k.plan.brokenEven, true, '0.9999999999999999 与 1 应判定为已回本')
}

// ── 5) usageNumber:null / 空串 / 布尔不应遮蔽后续有效别名 ─────────────────────
{
  const b = bucketsFromUsage({
    cacheReadTokens: null, cachedTokens: 500,
    inputTokens: null, promptTokens: 1200,
    outputTokens: null, completionTokens: 80,
    cacheWriteTokens: '', reasoningTokens: false, reasoning_tokens: 30,
  })
  assert.deepEqual(b, { cacheIn: 500, cacheOut: 1200, output: 80, cacheWrite: 0, reasoning: 30 })
  assert.equal(planErrorSignal({ cause: { cause: { status: 429 } } }), true)
  assert.equal(planErrorSignal({ cause: { code: 'QUOTA' } }), true)
  assert.equal(planErrorSignal(new Error('other')), false)
}

// ── 6) 轮内切换模型:fold 输出按模型切片,通知可按每个模型计价 ─────────────────
{
  const turns = []
  const failed = []
  const tracker = createCompletionTracker({ onTurn: (x) => turns.push(x), onTurnFailed: (x) => failed.push(x) })
  const session = { id: 's-mixed' }
  tracker.onSessionEvent(session, { type: 'turn/start', time: NOW, data: { turn: 1 } })
  tracker.onSessionEvent(session, { type: 'request/header', time: NOW, data: { header: { config: { provider: 'p1', model: 'm1' } } } })
  tracker.onSessionEvent(session, { type: 'assistant/message', surfaceOp: 'append', time: NOW + 1, data: { step: 1, usage: { outputTokens: 100 } } })
  tracker.onSessionEvent(session, { type: 'request/header', time: NOW + 2, data: { header: { config: { provider: 'p2', model: 'm2' } } } })
  tracker.onSessionEvent(session, { type: 'assistant/message', surfaceOp: 'append', time: NOW + 3, data: { step: 2, usage: { outputTokens: 200 } } })
  tracker.onSessionEvent(session, { type: 'turn/end', time: NOW + 4, data: { reason: { kind: 'completed' } } })
  assert.equal(turns.length, 1)
  const turn = turns[0].turn
  assert.equal(turn.buckets.output, 300)
  assert.equal(turn.models.length, 2, '一轮内两个模型应产生两条按模型切片')
  assert.deepEqual(turn.models.map((m) => m.provider + '|' + m.model).sort(), ['p1|m1', 'p2|m2'])
  assert.deepEqual(turn.models.map((m) => m.buckets.output).sort((a, b) => a - b), [100, 200])
  assert.equal(turn.models[0].at, NOW, '切片应带轮开始时刻以取峰谷档')

  tracker.onSessionEvent(session, { type: 'turn/start', time: NOW + 10, data: { turn: 2 } })
  tracker.onSessionEvent(session, { type: 'assistant/message', surfaceOp: 'append', time: NOW + 11, data: { step: 1, usage: { outputTokens: 42 } } })
  tracker.onSessionEvent(session, { type: 'turn/end', time: NOW + 12, data: { reason: { kind: 'max-tokens' } } })
  assert.equal(failed.length, 1)
  assert.equal(failed[0].turn.models.length, 1, '失败轮次同样携带模型切片')
}

// ── 7) 通知队列上限 / abort 清理 ────────────────────────────────────────────
{
  const hub = createNotificationHub()
  const ac = new AbortController()
  const it = hub.subscribe(ac.signal)
  let n = 0
  let first = null
  let last = null
  const reader = (async () => {
    for await (const frame of it) {
      if (first === null) first = frame.id
      last = frame.id
      n += 1
      if (n >= 1000) break
    }
  })()
  await new Promise((resolve) => setImmediate(resolve))
  for (let i = 0; i < 1200; i += 1) hub.push({ id: 'f' + i })
  await reader
  assert.equal(n, 1000, '慢订阅者最多保留 1000 帧')
  assert.equal(first, 'f200', '应丢弃最旧帧')
  assert.equal(last, 'f1199', '应保留最新帧')
  ac.abort()

  const pre = new AbortController(); pre.abort()
  const preIt = hub.subscribe(pre.signal)
  assert.equal((await preIt.next()).done, true, '已中止的信号不应开始订阅')
  const live = new AbortController()
  const liveIt = hub.subscribe(live.signal)
  const pending = liveIt.next()
  await new Promise((resolve) => setImmediate(resolve))
  live.abort()
  assert.equal((await pending).done, true, '等待中的订阅应被 abort 唤醒结束')
}

// ── 8) Typert 分析契约保留实际金额字段 ───────────────────────────────────────
{
  const plan = { enabled: true, fee: 5, credits: 100, startAt: NOW - DAY, periodDays: 30, resetMode: 'days', cycleStart: NOW - DAY, cycleEnd: NOW + DAY, tid: 't', cycles: {}, prevCycle: null, nextPlan: null, mergedKeys: [] }
  const res = analyze([entry({ key: 'k1', provider: 'k1', model: 'm1' })], { k1: plan })
  const inv = TYPERT.invocations.find((x) => x.method === 'getUsageAnalysis')
  assert.ok(inv && inv.result && inv.result.schema, '缺少 getUsageAnalysis schema')
  const parsed = inv.result.schema.parse(res)
  const m = parsed.models[0]
  assert.equal(m.actualCost, res.models[0].actualCost, 'schema.parse 不应剥离 actualCost')
  assert.equal(m.callCost, res.models[0].callCost)
  assert.equal(m.payable, res.models[0].payable)
  assert.equal(m.perCall, res.models[0].perCall)
  const parsedPlan = parsed.keys.find((k) => k.plan !== null).plan
  assert.equal(parsedPlan.rangeWeightedCost, res.keys.find((k) => k.plan !== null).plan.rangeWeightedCost, 'schema.parse 不应剥离范围加权订阅费')
  assert.equal(parsedPlan.rangePaygCost, res.keys.find((k) => k.plan !== null).plan.rangePaygCost, 'schema.parse 不应剥离范围按量付费价格')
}

console.log('OK: 分析输入边界 / 周期爆炸保护 / 浮点回本 / token 别名 / 轮内切模型切片 / 通知队列上限 / Typert 契约通过')
