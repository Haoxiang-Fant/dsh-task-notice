/**
 * 后台系统通知点击后的窗口唤起自检：
 * Windows 还原 / 置顶 / 切前台 + dsh://open 兜底；非桌面宿主 no-op；宿主 RPC 与 Typert 清单接线。
 *
 *   node test/selfcheck-reveal.mjs
 */
import assert from 'node:assert/strict'
import { revealDesktopWindow, revealCommand, windowsFocusScript } from '../lib/reveal.js'
import { createTaskNoticeService } from '../lib/service.js'
import { TYPERT } from '../lib/typert.host.js'

assert.deepEqual(revealCommand('win32'), { command: 'cmd.exe', args: ['/c', 'start', '', 'dsh://open'] }, 'Windows 走 dsh://open 协议唤起主窗口')
assert.deepEqual(revealCommand('darwin'), { command: 'open', args: ['dsh://open'] }, 'macOS 用 open 打开协议')
assert.deepEqual(revealCommand('linux'), { command: 'xdg-open', args: ['dsh://open'] }, 'Linux 用 xdg-open 打开协议')
assert.equal(revealCommand('aix'), undefined, '未知平台不下手')

const script = windowsFocusScript("DeepSeek Harness's")
assert.ok(script.includes("Get-Process -Name 'DeepSeek Harness''s'"), '进程名按 PowerShell 规则转义')
assert.ok(script.includes('ShowWindow($h, 9)'), '先还原最小化窗口')
assert.ok(script.includes('SetWindowPos($h, [IntPtr](-1)') && script.includes('SetWindowPos($h, [IntPtr](-2)'), '临时置顶后取消置顶')
assert.ok(script.includes('SwitchToThisWindow($h, $true)'), '把键盘焦点切到 DSH 窗口')
assert.ok(!script.includes('undefined'), '参数缺失不拼出 undefined')

let nonDesktopSpawns = 0
assert.equal(revealDesktopWindow({
  isDesktop: false,
  platform: 'win32',
  spawnProcess: () => { nonDesktopSpawns += 1; return { once() {}, unref() {} } },
}), false, '非桌面宿主不执行系统命令')
assert.equal(nonDesktopSpawns, 0)

const calls = []
let warnCount = 0
const windowsCalls = []
const fakeSpawn = (command, args, options) => {
  const child = {
    errorListener: null,
    unrefed: false,
    once(event, listener) { if (event === 'error') this.errorListener = listener },
    unref() { this.unrefed = true },
  }
  windowsCalls.push({ command, args, options, child })
  return child
}
const env = { SystemRoot: 'C:\\Windows', ELECTRON_RUN_AS_NODE: '1', PATH: 'test-path' }
assert.equal(revealDesktopWindow({
  isDesktop: true,
  platform: 'win32',
  executable: 'D:\\apps\\DeepSeek Harness.exe',
  environment: env,
  spawnProcess: fakeSpawn,
  logger: { warn() { warnCount += 1 } },
}), true, 'Windows 桌面宿主执行唤起')
assert.equal(windowsCalls.length, 2, '同时启动 PowerShell 聚焦与 dsh://open 协议兜底')
assert.ok(/powershell\.exe$/i.test(windowsCalls[0].command), '使用 Windows PowerShell')
assert.ok(windowsCalls[0].args.includes('-Command') && windowsCalls[0].args.some((arg) => arg.includes('Get-Process -Name')), 'PowerShell 执行窗口聚焦脚本')
assert.equal(windowsCalls[1].command, 'cmd.exe')
assert.ok(windowsCalls[1].args.includes('dsh://open'), '第二条腿打开 DSH 协议')
for (const call of windowsCalls) {
  assert.equal(call.options.windowsHide, true, '不弹出控制台窗口')
  assert.equal(call.options.stdio, 'ignore', '不占用 stdio')
  assert.equal('detached' in call.options, false, '不使用 detached（会与隐藏窗口参数冲突）')
  assert.equal(call.options.env.ELECTRON_RUN_AS_NODE, undefined, '必须移除 ELECTRON_RUN_AS_NODE，协议才会走 GUI')
  assert.equal(call.options.env.PATH, 'test-path', '保留其它环境变量')
  assert.equal(call.child.unrefed, true, '子进程不拖住宿主退出')
}
assert.equal(env.ELECTRON_RUN_AS_NODE, '1', '不改写调用方的原环境对象')
windowsCalls[0].child.errorListener(new Error('boom'))
assert.equal(warnCount, 1, '异步 spawn 失败有错误监听，不升级为未捕获异常')

for (const [platform, expected] of [
  ['darwin', { command: 'open', args: ['dsh://open'] }],
  ['linux', { command: 'xdg-open', args: ['dsh://open'] }],
]) {
  calls.length = 0
  assert.equal(revealDesktopWindow({
    isDesktop: true,
    platform,
    environment: { ELECTRON_RUN_AS_NODE: '1' },
    spawnProcess: (command, args, options) => {
      calls.push({ command, args, options })
      return { once() {}, unref() {} }
    },
    logger: { warn() {} },
  }), true, platform + ' 桌面宿主执行唤起')
  assert.equal(calls.length, 1, platform + ' 只需系统 opener')
  assert.deepEqual({ command: calls[0].command, args: calls[0].args }, expected)
  assert.equal(calls[0].options.env.ELECTRON_RUN_AS_NODE, undefined)
}

const serviceDeps = { health: () => ({}), config: () => ({}), store: null, hub: null, applyConfigPatch() {}, providerIO: null }
assert.deepEqual(
  createTaskNoticeService({ ...serviceDeps, revealWindow: () => true }).revealDesktopWindow(),
  { revealed: true },
  '宿主服务返回唤醒结果',
)
assert.deepEqual(
  createTaskNoticeService({ ...serviceDeps, revealWindow: () => { throw new Error('boom') } }).revealDesktopWindow(),
  { revealed: false },
  '宿主唤起失败返回 revealed:false，不抛出到通知链路',
)
assert.deepEqual(createTaskNoticeService(serviceDeps).revealDesktopWindow(), { revealed: false }, '旧宿主没有唤起能力时安全返回')

const invocation = TYPERT.invocations.find((item) => item.method === 'revealDesktopWindow')
assert.ok(invocation, 'Typert 清单声明 revealDesktopWindow 方法')
assert.deepEqual(invocation.result.create().parse({ revealed: true }), { revealed: true }, 'RevealResult schema 可解析')
assert.ok(TYPERT.model.services[0].members.some((member) => member.name === 'revealDesktopWindow'), 'Typert 模型清单包含唤起方法')

console.log('OK: 后台通知点击唤醒窗口（Windows 置顶 / 协议兜底 / 宿主 RPC）通过')
