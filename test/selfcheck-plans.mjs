/**
 * 0.4.0 自检:Token Plan 订阅计费过期感知 + 累计口径性价比 + 订阅合并 + 周期编辑。
 *
 *  1) 连续订阅(autoRenew):到期按当前订阅信息自动续期;套餐更改「下次续费生效」
 *     在续期时提升(applyNextPlan);
 *  2) 非连续订阅:过期后不自动开新周期;过期后仍有有效调用才自动开;
 *  3) 累计口径:性价比 = 累计 tokens ÷ 累计订阅费(两个例子:9.9×2 月 = 19.8;
 *     9.9 之后 49.9 档 → 59.9);
 *  4) 订阅合并:目标 Key 的 mergedKeys 把来源 Key 的消耗/历史并入目标 Key;
 *  5) 周期编辑:直接改 plan/cycles 的窗口与订阅费,累计金额实时跟着变;
 *  6) 服务层:getUsageAnalysis 返回新增的 autoRenew / expired / cumulative* 字段,
 *     手动续费(renewPlanCycle)提升 nextPlan。
 *
 *   node test/selfcheck-plans.mjs
 */
import assert from 'node:assert/strict'
import { computeAnalysis, ensureCycle, applyNextPlan, planCycleEnd } from '../lib/analysis.js'
import { createTaskNoticeService } from '../lib/service.js'
import { normalizePricing, normalizePlans, DEFAULT_PEAK } from '../lib/pricing.js'

const NOW = Date.parse('2026-10-14T12:00:00Z')
const DAY = 86400000
const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} !== ${b}`)

const pricing = normalizePricing({ currency: '¥', models: { m: { enabled: true, price: { output: 1 } } } })
const entry = (key, at, output, model = 'm') => ({
  id: key + ':' + at + ':' + model, at, ver: 3, key, provider: key, model,
  cacheIn: 0, cacheOut: 0, output, cacheWrite: 0, reasoning: 0,
})
const analyze = (plans, entries, now = NOW) => computeAnalysis({
  entries, pricing, plans: normalizePlans(plans), peak: DEFAULT_PEAK,
  fromMs: now - 365 * DAY, toMs: now, now, providers: [],
})
const planOf = (res, key) => res.keys.find((k) => k.key === key).plan
const rankingOf = (res, key, model) => res.rankings.find((r) => r.key === key && r.model === model)

// ── 1) 连续订阅:到期自动续期,累计订阅费 = 每个周期的订阅费之和 ──────────────
{
  const plans = {
    k1: {
      enabled: true, fee: 9.9, credits: 0, autoRenew: true,
      startAt: NOW - 45 * DAY, periodDays: 30,
      cycleStart: NOW - 45 * DAY, cycleEnd: NOW - 15 * DAY, tid: 't1', cycles: {},
    },
  }
  // 每个周期各 400M tokens → 两个周期合计 800M
  const entries = [entry('k1', NOW - 40 * DAY, 400e6), entry('k1', NOW - 10 * DAY, 400e6)]
  const res = analyze(plans, entries)
  const p = planOf(res, 'k1')
  assert.equal(p.autoRenew, true, 'autoRenew 透传')
  assert.equal(p.expired, false, '连续订阅已自动续期 → 未过期')
  assert.equal(p.cycles.length, 1, '自动归档一轮历史周期')
  near(p.cumulativeFee, 19.8, '累计订阅费 = 9.9 × 2')
  near(p.cumulativeTokens, 800e6, '累计 tokens = 800M')
  const r = rankingOf(res, 'k1', 'm')
  near(r.tokens, 800e6, '性价比累计 tokens')
  near(r.amount, 19.8, '性价比累计金额')
  near(r.ratio, 800e6 / 19.8, '性价比 = 800M ÷ 19.8')
  assert.equal(r.usingPrev, false, '不再标注本周期/上一轮')
}

// ── 2) 套餐更改「下次续费生效」:续期时提升 nextPlan(第二个例子:9.9 → 49.9)──────
{
  // 当前周期 9.9 未到期,套餐更改 49.9 选「下次续费生效」
  const plan = normalizePlans({
    k2: {
      enabled: true, fee: 9.9, autoRenew: true, startAt: NOW - 10 * DAY, periodDays: 30,
      cycleStart: NOW - 10 * DAY, cycleEnd: NOW + 20 * DAY, tid: 't2', cycles: {},
      nextPlan: { fee: 49.9, credits: 5000, periodDays: 30, resetMode: 'days' },
    },
  }).k2
  // 直接滚动到下一个周期(相当于到期续期)
  const rolled = ensureCycle({ ...plan, cycleEnd: NOW - 1 }, NOW, 0)
  assert.equal(rolled.changed, true)
  near(rolled.plan.fee, 49.9, '续期时 nextPlan 的订阅费生效')
  near(rolled.plan.credits, 5000, '续期时 nextPlan 的 credits 生效')
  assert.equal(rolled.plan.nextPlan, null, '待生效套餐已清空')
  assert.equal(Object.keys(rolled.plan.cycles).length, 1, '旧周期归档')
  near(Object.values(rolled.plan.cycles)[0].fee, 9.9, '旧周期按旧订阅费归档')
  // applyNextPlan 幂等(无 nextPlan 时原样返回)
  assert.equal(applyNextPlan(rolled.plan), rolled.plan, '无 nextPlan 时不复制对象')
  // 累计:9.9 + 49.9 = 59.9
  const entries = [entry('k2', NOW - 20 * DAY, 400e6), entry('k2', NOW - 2 * DAY, 400e6)]
  const res = analyze({ k2: rolled.plan }, entries)
  near(planOf(res, 'k2').cumulativeFee, 59.8, '累计订阅费 = 9.9 + 49.8 = 59.8')
  near(rankingOf(res, 'k2', 'm').amount, 59.8, '性价比金额用累计订阅费')
}

// ── 3) 非连续订阅:过期不自动开新周期;过期后仍有调用才自动开 ────────────────
{
  const base = normalizePlans({
    k3: {
      enabled: true, fee: 20, credits: 0, autoRenew: false,
      startAt: NOW - 40 * DAY, periodDays: 30,
      cycleStart: NOW - 40 * DAY, cycleEnd: NOW - 10 * DAY, tid: 't3', cycles: {},
    },
  }).k3
  // 3a) 过期后没有任何调用 → 保留窗口,不开启新周期
  const idle = ensureCycle(base, NOW, 0)
  assert.equal(idle.changed, false, '非连续订阅过期且无调用:不轮换')
  near(idle.plan.cycleStart, base.cycleStart, '当前周期窗口保持不变')
  near(idle.plan.cycleEnd, base.cycleEnd, '过期窗口保留(不开启新一轮)')
  const idleRes = analyze({ k3: base }, [entry('k3', NOW - 20 * DAY, 100e6)])
  const idlePlan = planOf(idleRes, 'k3')
  assert.equal(idlePlan.expired, true, '过期状态透出(供「续费」按钮显示)')
  near(idlePlan.cumulativeFee, 20, '过期未续费:累计订阅费只有已付的一轮')
  near(idlePlan.cumulativeTokens, 100e6, '过期窗口内的消耗仍计入累计')
  // 3b) 过期后仍有有效调用 → 自动开启新周期
  const used = ensureCycle(base, NOW, NOW - 5 * DAY)
  assert.equal(used.changed, true, '非连续订阅过期后有调用:自动开启新周期')
  assert.ok(used.plan.cycleEnd > NOW - 5 * DAY, '新周期覆盖过期后的调用')
  assert.equal(Object.keys(used.plan.cycles).length, 1, '旧窗口归档')
  const usedRes = analyze({ k3: base }, [entry('k3', NOW - 20 * DAY, 100e6), entry('k3', NOW - 5 * DAY, 50e6)])
  const usedPlan = planOf(usedRes, 'k3')
  near(usedPlan.cumulativeTokens, 150e6, '新周期内的调用并入累计 tokens')
  near(usedPlan.cumulativeFee, 40, '自动续期:累计订阅费 = 20 × 2')
  // 3c) 待确认(402/429)期间的调用不是「有效调用」→ 不自动开新周期
  const pendingPlan = { ...base, pending: { at: NOW - 8 * DAY } }
  const pendingRes = analyze({ k3: pendingPlan }, [entry('k3', NOW - 20 * DAY, 100e6), entry('k3', NOW - 5 * DAY, 50e6)])
  const pendingInfo = planOf(pendingRes, 'k3')
  near(pendingInfo.cumulativeFee, 20, '待确认期间不计入有效调用:不自动开新周期')
  assert.equal(pendingInfo.expired, true, '待确认且过期:保持过期状态')
}

// ── 4) 订阅合并:来源 Key 的消耗/历史并入目标 Key(目标 Key 的订阅数据为准)──────
{
  const plans = {
    target: {
      enabled: true, fee: 30, credits: 0, autoRenew: true, startAt: NOW - 20 * DAY, periodDays: 30,
      cycleStart: NOW - 20 * DAY, cycleEnd: NOW + 10 * DAY, tid: 'tt', cycles: {},
      mergedKeys: ['source'],
    },
    // 若来源 plan 仍残留,应被忽略(合并后由目标 Key 生效)
    source: { enabled: true, fee: 999, startAt: NOW - 20 * DAY, periodDays: 30, cycleStart: NOW - 20 * DAY, cycleEnd: NOW + 10 * DAY, tid: 'ts', cycles: {} },
  }
  const entries = [entry('target', NOW - 10 * DAY, 200e6), entry('source', NOW - 5 * DAY, 300e6)]
  const res = analyze(plans, entries)
  assert.equal(res.keys.some((k) => k.key === 'source'), false, '来源 Key 不再单独成行')
  const p = planOf(res, 'target')
  near(p.cumulativeTokens, 500e6, '来源 Key 的 tokens 并入目标 Key')
  near(p.cumulativeFee, 30, '订阅金额以目标(最先设置的)Key 为准')
  near(rankingOf(res, 'target', 'm').tokens, 500e6, '排名合并来源 Key 的消耗')
  assert.equal(rankingOf(res, 'source', 'm'), undefined, '来源 Key 不单独参与排名')
}

// ── 5) 周期编辑器:改窗口/金额后累计口径实时变化(不落盘金额)───────────────
{
  const plans = normalizePlans({
    k5: {
      enabled: true, fee: 10, autoRenew: false, startAt: NOW - 40 * DAY, periodDays: 30,
      cycleStart: NOW - 10 * DAY, cycleEnd: NOW + 20 * DAY, tid: 't5',
      // 编辑器把历史周期的订阅费改了(原 10 → 25),窗口也改了
      cycles: { old: { start: NOW - 40 * DAY, end: NOW - 10 * DAY, fee: 25 } },
      prevCycle: { start: NOW - 40 * DAY, end: NOW - 10 * DAY, fee: 25 },
    },
  })
  const res = analyze(plans, [entry('k5', NOW - 30 * DAY, 100e6), entry('k5', NOW - 5 * DAY, 100e6)])
  const p = planOf(res, 'k5')
  near(p.cumulativeFee, 35, '编辑后的历史周期金额参与累计(25 + 10)')
  near(p.cumulativeTokens, 200e6, '两个窗口的 tokens 都计入累计')
  const edited = analyze({ k5: { ...plans.k5, cycles: { old: { start: NOW - 40 * DAY, end: NOW - 10 * DAY, fee: 5 } }, prevCycle: { start: NOW - 40 * DAY, end: NOW - 10 * DAY, fee: 5 } } }, [entry('k5', NOW - 30 * DAY, 100e6), entry('k5', NOW - 5 * DAY, 100e6)])
  near(planOf(edited, 'k5').cumulativeFee, 15, '再次编辑金额后累计金额实时更新(5 + 10)')
}

// ── 6) 服务层:新增字段透传 + 手动续费提升 nextPlan ─────────────────────────
{
  let cfg = {
    pricing,
    plans: normalizePlans({
      k6: {
        enabled: true, fee: 9.9, credits: 100, autoRenew: false,
        startAt: NOW - 40 * DAY, periodDays: 30,
        cycleStart: NOW - 40 * DAY, cycleEnd: NOW - 10 * DAY, tid: 't6', cycles: {},
        nextPlan: { fee: 49.9, credits: 500, periodDays: 30, resetMode: 'days' },
      },
    }),
    peak: DEFAULT_PEAK,
    providers: [],
  }
  const entries = [entry('k6', NOW - 20 * DAY, 100e6)]
  const patches = []
  const service = createTaskNoticeService({
    health: () => ({ enabled: true }),
    config: () => cfg,
    store: { query: (f, t) => entries.filter((e) => e.at >= f && e.at <= t), all: () => entries },
    hub: null,
    applyConfigPatch: (patch) => {
      patches.push(patch)
      if (patch && patch.plans) cfg = { ...cfg, plans: normalizePlans(patch.plans) }
    },
    providerIO: { get: () => ({ version: 1, updatedAt: 1, removed: [], list: [] }) },
  })
  const before = service.getUsageAnalysis(0, NOW)
  const plan = planOf(before, 'k6')
  assert.equal(plan.autoRenew, false)
  assert.equal(plan.expired, true, '过期状态透传')
  assert.equal(typeof plan.cumulativeTokens, 'number')
  assert.equal(typeof plan.cumulativeFee, 'number')
  assert.equal(plan.mergedKeys.length, 0)
  // 手动续费:归档旧窗口(9.9)并开启新周期;nextPlan(49.9)提升为当前订阅
  const after = service.renewPlanCycle('k6', false, 0, NOW)
  assert.equal(patches.length, 1, '续费写回配置一次')
  const renewed = planOf(after, 'k6')
  near(renewed.fee, 49.9, '手动续费后当前订阅费 = 49.9')
  assert.equal(renewed.nextPlan, null, '待生效套餐已清空')
  assert.equal(renewed.expired, false, '续费后不再是过期状态')
  near(renewed.cumulativeFee, 59.8, '累计 = 旧 9.9 + 新 49.9 = 59.8')
}

// ── 7) 周期长度辅助函数性(monthly 重置)──────────────────────────────────
{
  const end = planCycleEnd(Date.parse('2026-01-15T00:00:00Z'), 'monthly', 31)
  assert.equal(end, Date.parse('2026-02-01T00:00:00Z'), 'monthly 周期结束 = 下月 1 号 UTC')
}

console.log('OK: 连续订阅/非连续过期感知、nextPlan 续期提升、累计性价比(800M÷19.8、59.8)、订阅合并、周期编辑、服务层字段通过')

