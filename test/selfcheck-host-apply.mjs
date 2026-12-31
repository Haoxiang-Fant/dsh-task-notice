/**
 * 宿主 apply 层自检(隔离 DSH_HOME,不触碰用户真实数据):
 *  - 启动 / 配置保存 / 损坏配置隔离 / 写失败不谎报成功
 *  - 两个插件实例写不同配置字段时按锁合并,不互相覆盖
 *  - 账本 / 服务基本接线可用
 *
 *   node test/selfcheck-host-apply.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply, windowsVersionOf } from '../lib/index.js'

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-task-notice-host-'))
const previousHome = process.env.DSH_HOME

function makeCtx() {
  const provided = new Map()
  const handlers = new Map()
  const disposers = []
  const settings = { describe: () => [], get: () => null }
  const llm = { listConfigurableProviders: () => [] }
  const ctx = {
    get: (name) => {
      if (name === 'settings') return settings
      if (name === 'llm') return llm
      return undefined
    },
    on: (event, fn) => {
      if (!handlers.has(event)) handlers.set(event, [])
      handlers.get(event).push(fn)
      return () => {}
    },
    effect: (fn) => {
      const dispose = fn()
      if (typeof dispose === 'function') disposers.push(dispose)
    },
    provide: (name, service) => {
      provided.set(name, service)
      return () => {}
    },
  }
  return { ctx, provided, handlers, dispose: () => { for (const fn of disposers.reverse()) { try { fn() } catch {} } } }
}

const boot = async (home, entryConfig = { enabled: true }) => {
  process.env.DSH_HOME = home
  const c = makeCtx()
  await apply(c.ctx, entryConfig)
  const service = c.provided.get('taskNotice')
  assert.ok(service, 'apply 应提供 taskNotice 服务')
  return { ...c, service }
}

try {
  // ── 1) 基本配置保存与回读 ────────────────────────────────────────────────
  const home1 = path.join(tmpRoot, 'h1')
  const a = await boot(home1)
  assert.equal(a.service.getHealth().pluginVersion, JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version)
  assert.equal(a.service.getHealth().windowsVersion, windowsVersionOf(), '健康信息应携带宿主 Windows 版本检测结果')
  assert.equal(a.service.getHealth().updateApi, 1, '健康信息携带更新 RPC 能力标记,供新客户端识别旧宿主')
  assert.deepEqual(a.service.revealDesktopWindow(), { revealed: false }, '纯 Node 宿主无法唤起桌面窗口时安全返回')
  assert.equal(a.service.getConfig().storeDays, 365)
  const cfgPath1 = path.join(home1, 'storages', 'task-notice', 'config.json')
  const updated = await a.service.updateConfig({ storeDays: 60, webNotify: false })
  assert.equal(updated.storeDays, 60)
  assert.equal(updated.webNotify, false)
  assert.equal(JSON.parse(fs.readFileSync(cfgPath1, 'utf8')).storeDays, 60, '保存后磁盘配置应更新')
  assert.equal(a.service.getUsageStats(0, Date.now()).calls, 0, '空账本统计应返回空结果')
  assert.ok(Array.isArray(a.service.getUsageAnalysis(0, Date.now()).models), '空账本分析应返回空模型列表')

  // ── 2) 写盘失败应拒绝保存并保持内存旧值 ────────────────────────────────────
  const originalRename = fs.renameSync
  fs.renameSync = function failConfigRename(from, to) {
    if (String(to || '').endsWith('config.json')) throw Object.assign(new Error('simulated EPERM'), { code: 'EPERM' })
    return originalRename.call(fs, from, to)
  }
  let failed = false
  try {
    await a.service.updateConfig({ storeDays: 45 })
  } catch {
    failed = true
  } finally {
    fs.renameSync = originalRename
  }
  assert.equal(failed, true, '配置写盘失败应向 RPC 抛错,不能假装保存成功')
  assert.equal(a.service.getConfig().storeDays, 60, '写失败时内存配置保持旧值')
  assert.equal(JSON.parse(fs.readFileSync(cfgPath1, 'utf8')).storeDays, 60, '写失败时磁盘配置保持旧值')
  assert.equal((await a.service.updateConfig({ storeDays: 45 })).storeDays, 45, '故障恢复后再次保存应成功')
  a.dispose()

  // ── 3) 双实例分别保存不同字段,合并不互相覆盖 ─────────────────────────────
  const home2 = path.join(tmpRoot, 'h2')
  const one = await boot(home2)
  const two = await boot(home2)
  await one.service.updateConfig({ storeDays: 30 })
  await two.service.updateConfig({ webNotify: false })
  const disk2 = JSON.parse(fs.readFileSync(path.join(home2, 'storages', 'task-notice', 'config.json'), 'utf8'))
  assert.equal(disk2.storeDays, 30, '第一实例的字段应保留')
  assert.equal(disk2.webNotify, false, '第二实例的字段应合入')
  one.dispose()
  two.dispose()

  // ── 4) 配置损坏:隔离备份后继续可用,不丢原始文件 ──────────────────────────
  const home3 = path.join(tmpRoot, 'h3')
  const storeDir = path.join(home3, 'storages', 'task-notice')
  fs.mkdirSync(storeDir, { recursive: true })
  const cfgPath3 = path.join(storeDir, 'config.json')
  fs.writeFileSync(cfgPath3, '{"version":1,"storeDays":45,"bad":', 'utf8')
  const c = await boot(home3)
  const files = fs.readdirSync(storeDir)
  const backup = files.find((f) => f.startsWith('config.json.corrupt-'))
  assert.ok(backup, '损坏配置应被隔离备份')
  assert.ok(fs.readFileSync(path.join(storeDir, backup), 'utf8').includes('"storeDays":45'), '备份应保留原始损坏内容')
  assert.equal(c.service.getConfig().storeDays, 365, '损坏配置启动后使用默认配置')
  await c.service.updateConfig({ storeDays: 77 })
  assert.equal(c.service.getConfig().storeDays, 77)
  c.dispose()
} finally {
  if (previousHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previousHome
  fs.rmSync(tmpRoot, { recursive: true, force: true })
}

console.log('OK: 宿主配置保存 / 写失败拒绝 / 双实例合并 / 损坏隔离恢复正常')
