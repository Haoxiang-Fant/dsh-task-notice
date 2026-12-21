/**
 * 账本持久化加固自检(真实文件系统,临时目录隔离):
 *  - 写失败保留 dirty 并自动/手动重试;关闭时能补写
 *  - 损坏文件隔离备份;从残留临时文件恢复
 *  - 双实例交错写入不丢数据;清空标记不被旧实例复活
 *  - 加载 / 追加时净化 token 字段;保留期裁剪落盘
 *
 *   node test/selfcheck-store.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { openStore } from '../lib/store.js'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-task-notice-store-'))
let seq = 0
const freshHome = () => {
  const dir = path.join(tmpRoot, `h${++seq}`)
  fs.mkdirSync(dir, { recursive: true })
  return dir
}
const usagePath = (home) => path.join(home, 'storages', 'task-notice', 'usage.json')
const makeEntry = (id, at, extra = {}) => ({
  id, at, ver: 3, key: 'p1', keySource: 'provider', provider: 'p1', model: 'm1', sessionId: 's1',
  cacheIn: 1, cacheOut: 2, output: 3, cacheWrite: 0, reasoning: 0, ...extra,
})
const readIds = (home) => JSON.parse(fs.readFileSync(usagePath(home), 'utf8')).entries.map((e) => e.id).sort()

// ── 1) 写失败保留 dirty,恢复后重试成功 ──────────────────────────────────────
{
  const home = freshHome()
  const store = openStore(0, home)
  assert.equal(store.append(makeEntry('a', 1000)), true)
  assert.equal(store.flush(), true)
  store.append(makeEntry('b', 2000))

  const originalRename = fs.renameSync
  fs.renameSync = function patchedRename(...args) {
    if (String(args[1] || '').endsWith('usage.json')) throw Object.assign(new Error('simulated EPERM'), { code: 'EPERM' })
    return originalRename.apply(fs, args)
  }
  try {
    assert.equal(store.flush(), false, '写失败应返回 false 并保留 dirty')
    assert.equal(store.count, 2, '写失败后内存条目仍在')
  } finally {
    fs.renameSync = originalRename
  }
  assert.equal(store.flush(), true, '故障恢复后的 flush 应真正写入最新批次')
  assert.deepEqual(readIds(home), ['a', 'b'], '重试后两个批次都落盘')
  store.close()
  const reopened = openStore(0, home)
  assert.equal(reopened.count, 2, '重新打开应读回两条')
  reopened.close()
}

// ── 2) close() 在写失败后也应补写 ────────────────────────────────────────────
{
  const home = freshHome()
  const store = openStore(0, home)
  store.append(makeEntry('c', 1000))
  const originalRename = fs.renameSync
  fs.renameSync = function patchedRename(...args) {
    if (String(args[1] || '').endsWith('usage.json')) throw Object.assign(new Error('simulated EPERM'), { code: 'EPERM' })
    return originalRename.apply(fs, args)
  }
  try {
    assert.equal(store.flush(), false)
  } finally {
    fs.renameSync = originalRename
  }
  store.close()
  assert.deepEqual(readIds(home), ['c'], 'close 应重试并写入之前失败的批次')
}

// ── 3) 损坏账本隔离备份,不静默覆盖 ─────────────────────────────────────────
{
  const home = freshHome()
  const usage = usagePath(home)
  fs.mkdirSync(path.dirname(usage), { recursive: true })
  fs.writeFileSync(usage, '{"version":1,"entries":[{"id":"broken"', 'utf8')
  const store = openStore(0, home)
  assert.equal(store.count, 0, '损坏文件不应被解析出数据')
  const backup = fs.readdirSync(path.dirname(usage)).find((f) => f.startsWith('usage.json.corrupt-'))
  assert.ok(backup, '损坏文件应被隔离备份')
  assert.ok(fs.readFileSync(path.join(path.dirname(usage), backup), 'utf8').includes('broken'), '备份保留原始损坏内容')
  store.append(makeEntry('new', 5000))
  store.flush()
  assert.deepEqual(readIds(home), ['new'], '新账本可正常写入')
  store.close()
}

// ── 4) 主文件缺失 / 损坏时从残留 .tmp 恢复 ───────────────────────────────────
{
  const home = freshHome()
  const usage = usagePath(home)
  fs.mkdirSync(path.dirname(usage), { recursive: true })
  const tmpFile = usage + '.4242.123.abc.tmp'
  fs.writeFileSync(tmpFile, JSON.stringify({ version: 1, entries: [makeEntry('recovered', 7000)] }), 'utf8')
  const store = openStore(0, home)
  assert.equal(store.count, 1, '无主文件时应从有效临时文件恢复')
  assert.equal(store.all()[0].id, 'recovered')
  assert.ok(fs.existsSync(usage), '恢复后应把临时文件转正为主文件')
  assert.ok(!fs.existsSync(tmpFile), '转正后临时文件应消失')
  store.close()
}

// ── 5) 双实例交错写入不丢数据 ────────────────────────────────────────────────
{
  const home = freshHome()
  const a = openStore(0, home)
  const b = openStore(0, home)
  a.append(makeEntry('from-a', 1000))
  b.append(makeEntry('from-b', 2000))
  assert.equal(a.flush(), true)
  assert.equal(b.flush(), true)
  assert.deepEqual(readIds(home), ['from-a', 'from-b'], '后写实例应合并磁盘上的新条目')
  a.close()
  b.close()
}

// ── 6) 清空标记:旧实例不会把已清除的旧账目写回来 ────────────────────────────
{
  const home = freshHome()
  const baseTime = Date.now()
  const seed = openStore(0, home)
  seed.append(makeEntry('old', baseTime - 5000))
  seed.flush()
  seed.close()
  const clearer = openStore(0, home)
  const stale = openStore(0, home)
  assert.equal(clearer.count, 1)
  assert.equal(stale.count, 1)
  assert.equal(clearer.clear(), 1, 'clear 返回清除条数')
  clearAndCheck(clearer)
  stale.append(makeEntry('after-clear', Date.now() + 1000))
  stale.flush()
  const ids = readIds(home)
  assert.ok(ids.includes('after-clear'), '清空后新追加的条目应保留')
  assert.ok(!ids.includes('old'), '清空前的旧条目不应被旧实例复活')
  clearer.close()
  stale.close()
  function clearAndCheck(s) {
    const raw = JSON.parse(fs.readFileSync(usagePath(home), 'utf8'))
    assert.equal(raw.entries.length, 0, '清空应立即落盘')
    assert.ok(Number(raw.clearedAt) > 0, '清空应写入 clearedAt 标记')
  }
}

// ── 7) clear 写盘失败时回滚内存,不谎报成功 ───────────────────────────────────
{
  const home = freshHome()
  const store = openStore(0, home)
  store.append(makeEntry('keep', 1000))
  store.flush()
  const originalRename = fs.renameSync
  fs.renameSync = function patchedRename(...args) {
    if (String(args[1] || '').endsWith('usage.json')) throw Object.assign(new Error('simulated EPERM'), { code: 'EPERM' })
    return originalRename.apply(fs, args)
  }
  try {
    assert.equal(store.clear(), 0, '清空写盘失败应返回 0')
    assert.equal(store.count, 1, '清空写盘失败应回滚内存条目')
  } finally {
    fs.renameSync = originalRename
  }
  assert.equal(store.flush(), true)
  assert.deepEqual(readIds(home), ['keep'])
  store.close()
}

// ── 8) token 字段净化、非法条目丢弃、保留期裁剪 ─────────────────────────────
{
  const home = freshHome()
  const store = openStore(5000, home)
  const now = Date.now()
  assert.equal(store.append({ id: 'bad', at: 'not-a-number' }), false, '非法 at 的条目应被忽略')
  store.append(makeEntry('old', now - 20000))
  store.append(makeEntry('kept', now - 1000, { cacheIn: '1000', cacheOut: -20, output: Infinity, cacheWrite: undefined, reasoning: ' ' }))
  store.flush()
  const raw = JSON.parse(fs.readFileSync(usagePath(home), 'utf8'))
  assert.deepEqual(raw.entries.map((e) => e.id), ['kept'], '保留期裁剪应同时清理磁盘旧条目')
  const kept = raw.entries[0]
  assert.equal(kept.cacheIn, 1000)
  assert.equal(kept.cacheOut, 0)
  assert.equal(kept.output, 0)
  assert.equal(kept.cacheWrite, 0)
  assert.equal(kept.reasoning, 0)
  store.close()
}

fs.rmSync(tmpRoot, { recursive: true, force: true })
console.log('OK: 账本写失败重试 / 损坏隔离与恢复 / 双实例合并 / 清空标记 / 输入净化与保留期通过')
