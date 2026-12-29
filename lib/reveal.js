/**
 * 把 DSH Desktop 主窗口唤回前台。
 *
 * 系统通知由渲染进程发出，`window.focus()` 只能聚焦网页，无法还原最小化的宿主窗口，
 * 也绕不过 Windows 的前台锁，因此必须由宿主进程动手。
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

/** 系统 shell 打开 DSH 自注册协议的命令；未知平台不猜命令。 */
export function revealCommand(platform) {
  if (platform === 'win32') return { command: 'cmd.exe', args: ['/c', 'start', '', 'dsh://open'] }
  if (platform === 'darwin') return { command: 'open', args: ['dsh://open'] }
  if (platform === 'linux') return { command: 'xdg-open', args: ['dsh://open'] }
  return undefined
}

/**
 * Windows：还原最小化窗口 → 临时置顶 → 切换焦点 → 取消置顶。
 * Topmost 是窗口样式而非前台请求，不受前台锁限制；SwitchToThisWindow 负责拿键盘焦点。
 */
export function windowsFocusScript(exeName) {
  const name = String(exeName || '').replace(/'/g, "''")
  return [
    '$ErrorActionPreference = "SilentlyContinue"',
    'Add-Type -Namespace DshTaskNotice -Name W -MemberDefinition \'[DllImport("user32.dll")] public static extern void SwitchToThisWindow(IntPtr hWnd, bool fUnknown); [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags); [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);\'',
    `$p = Get-Process -Name '${name}' | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1`,
    'if ($p) { $h = $p.MainWindowHandle; [DshTaskNotice.W]::ShowWindow($h, 9); [DshTaskNotice.W]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 3); [DshTaskNotice.W]::SwitchToThisWindow($h, $true); Start-Sleep -Milliseconds 300; [DshTaskNotice.W]::SetWindowPos($h, [IntPtr](-2), 0, 0, 0, 0, 3) }',
  ].join('; ')
}

function powershellPath(environment) {
  const root = typeof environment.SystemRoot === 'string' && environment.SystemRoot !== ''
    ? environment.SystemRoot
    : 'C:\\Windows'
  const absolute = join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  return existsSync(absolute) ? absolute : 'powershell.exe'
}

function launch(command, args, environment, spawnProcess, logger) {
  try {
    const child = spawnProcess(command, args, {
      stdio: 'ignore',
      windowsHide: true,
      env: environment,
    })
    if (child && typeof child.once === 'function') {
      child.once('error', (error) => {
        logger?.warn?.('[dsh-task-notice] 唤起 DSH 窗口失败: ' + String(error && error.message ? error.message : error))
      })
    }
    if (child && typeof child.unref === 'function') child.unref()
    return true
  } catch (error) {
    logger?.warn?.('[dsh-task-notice] 唤起 DSH 窗口失败: ' + String(error && error.message ? error.message : error))
    return false
  }
}

/**
 * 仅 DSH Desktop 宿主执行；浏览器 / 普通 Node 宿主返回 false。
 * Windows 同时走「恢复 + 置顶 + 聚焦」和 `dsh://open`（后者兜底窗口隐藏或找不到句柄）。
 */
export function revealDesktopWindow(options = {}) {
  const isDesktop = options.isDesktop !== undefined ? options.isDesktop === true : Boolean(process.versions.electron)
  if (!isDesktop) return false
  const platform = options.platform || process.platform
  const command = revealCommand(platform)
  if (command === undefined) return false
  const spawnProcess = options.spawnProcess || spawn
  const logger = options.logger || console
  // 宿主以 ELECTRON_RUN_AS_NODE 启动；协议处理程序若是 Electron exe，必须清掉该变量才会走 GUI。
  const environment = { ...(options.environment || process.env) }
  delete environment.ELECTRON_RUN_AS_NODE
  let started = false
  if (platform === 'win32') {
    const exeName = basename(options.executable || process.execPath, '.exe')
    started = launch(
      powershellPath(environment),
      ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', windowsFocusScript(exeName)],
      environment,
      spawnProcess,
      logger,
    ) || started
  }
  started = launch(command.command, command.args, environment, spawnProcess, logger) || started
  return started
}
