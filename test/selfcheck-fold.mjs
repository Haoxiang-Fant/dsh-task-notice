/**
 * 自检:会话折叠的两处计价相关修复。
 *  1) turn/start 时 header 尚是上一轮 → request/header 到达后要更新当前 turn.header,
 *     否则第二轮起切换的 Provider/模型会按旧 header 计价。
 *  2) 目标完成时附带的 slices 要按每轮开始时刻记录模型用量(供峰谷计价)。
 *
 *   node test/selfcheck-fold.mjs
 */
import assert from 'node:assert/strict'
import { createCompletionTracker } from '../lib/fold.js'

const turns = []
const goals = []
const tracker = createCompletionTracker({
  onTurn: (x) => turns.push(x),
  onTurnFailed: (x) => turns.push({ failed: true, ...x }),
  onGoal: (x) => goals.push(x),
})
const session = { id: 's1' }
const feed = (type, data, time) => tracker.onSessionEvent(session, {
  type, data, time,
  surfaceOp: type === 'assistant/message' ? 'append' : undefined,
})

// 第一轮:turn/start 时还没有 header(request/header 在轮内追加)。
feed('turn/start', { turn: 1 }, 1000)
feed('request/header', { header: { config: { provider: 'p1', model: 'm1' } } }, 1001)
feed('assistant/message', { step: 1, usage: { inputTokens: 100, outputTokens: 50 } }, 1002)
feed('turn/end', { reason: { kind: 'completed' } }, 1003)
assert.equal(turns[0].turn.header.config.provider, 'p1', '首轮 header 由轮内 request/header 补齐')
assert.equal(turns[0].turn.header.config.model, 'm1')
assert.equal(turns[0].turn.buckets.output, 50)

// 第二轮:turn/start 时 s.header 仍是 p1/m1,轮内切到 p2/m2 → 完成时必须拿到 p2/m2。
feed('turn/start', { turn: 2 }, 2000)
feed('request/header', { header: { config: { provider: 'p2', model: 'm2' } } }, 2001)
feed('assistant/message', { step: 1, usage: { inputTokens: 200, outputTokens: 60 } }, 2002)
feed('turn/end', { reason: { kind: 'completed' } }, 2003)
assert.equal(turns[1].turn.header.config.provider, 'p2', '轮内切换 provider 后 header 同步到当前 turn')
assert.equal(turns[1].turn.header.config.model, 'm2')

// 目标期间:turn/end 记录每个模型的用量切片(带轮开始时刻)。
feed('goal/change', { operation: 'create', goal: { objective: 'x' } }, 3000)
feed('turn/start', { turn: 3 }, 3001)
feed('request/header', { header: { config: { provider: 'p3', model: 'm3' } } }, 3002)
feed('assistant/message', { step: 1, usage: { inputTokens: 10, outputTokens: 20 } }, 3003)
feed('turn/end', { reason: { kind: 'completed' } }, 3004)
feed('goal/change', { operation: 'complete', goal: { objective: 'x' } }, 3005)
assert.equal(goals.length, 1, '目标完成通知回调一次')
assert.equal(goals[0].models.length, 1)
assert.equal(goals[0].slices.length, 1, '目标附带按轮切片')
assert.equal(goals[0].slices[0].at, 3001, '切片带轮开始时刻')
assert.equal(goals[0].slices[0].provider, 'p3')
assert.equal(goals[0].slices[0].model, 'm3')
assert.equal(goals[0].slices[0].buckets.output, 20)
assert.equal(goals[0].slices[0].buckets.cacheOut, 10)

// 失败轮次也记录切片(已花 token 仍要按峰谷正确计价)。
feed('goal/change', { operation: 'create', goal: { objective: 'y' } }, 4000)
feed('turn/start', { turn: 4 }, 4001)
feed('request/header', { header: { config: { provider: 'p4', model: 'm4' } } }, 4002)
feed('assistant/message', { step: 1, usage: { inputTokens: 5, outputTokens: 7 } }, 4003)
feed('turn/end', { reason: { kind: 'error', error: { message: 'boom' } } }, 4004)
feed('goal/change', { operation: 'complete', goal: { objective: 'y' } }, 4005)
assert.equal(goals.length, 2)
assert.equal(goals[1].slices.length, 1, '失败轮次也进入目标切片')
assert.equal(goals[1].slices[0].model, 'm4')

console.log('OK: 轮内切换 header 与目标按轮切片(峰谷计价用)通过')
