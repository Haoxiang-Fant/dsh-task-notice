/**
 * GitHub Releases 自更新(0.5.0_preview.1 追加)。
 *
 * 为什么不是直接调用 pluginManager.installBundle / updateBundle:
 *  - 当前插件以 `file:` tarball 安装, listBundles() 不提供 registry / git 的
 *    update 通道, updateBundle() 无法替换它;
 *  - 桌面端存在 HMR 时, installBundle() 对已安装的同名 bundle 直接拒绝
 *    (already-installed); removeBundle() 先卸载自己会让正在进行的 RPC 被
 *    中止, dshmarket 的自更新也不走这条路。
 *
 * 因此沿用 DSH Desktop 自更新的安全边界: 只通过 launcher 注入的
 * profileContext.packageManager 在 profile 目录执行 `pnpm add <本地tgz>`,
 * 不读取/写入 profile 的 package.json 或 lockfile, 不执行 npm registry 查询。
 * 下载的 tarball 先落到插件自己的存储目录, 校验 gzip、GitHub 提供的 SHA-256
 * digest(若有)与安装后的 package.json 版本; 任意一步失败都报告错误并保留
 * 原版本。没有 profileContext 注入时, 仅在确认宿主无 HMR 时回退到
 * pluginManager.installBundle(); 否则明确报 unsupported, 不冒险卸载插件。
 *
 * 本模块只依赖 Node 内建模块。
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { join } from 'node:path'

export const UPDATE_REPO = 'Haoxiang-Fant/dsh-task-notice'
export const UPDATE_PLUGIN = 'dsh-task-notice'

const RELEASES_API = `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`
const RELEASES_PAGE = `https://github.com/${UPDATE_REPO}/releases/`
const RELEASE_DOWNLOAD_PREFIX = `https://github.com/${UPDATE_REPO}/releases/download/`
const MAX_DOWNLOAD_BYTES = 80 * 1024 * 1024
const DEFAULT_FETCH_TIMEOUT_MS = 20 * 1000
const DEFAULT_DOWNLOAD_TIMEOUT_MS = 180 * 1000
const DEFAULT_INSTALL_TIMEOUT_MS = 10 * 60 * 1000
const MAX_OUTPUT_CHARS = 64 * 1024

const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/

function messageOf(error) {
  if (error === null || error === undefined) return ''
  if (typeof error === 'string') return error
  if (typeof error.message === 'string') return error.message
  return String(error)
}

function clipped(text, limit = 4000) {
  const s = String(text ?? '').trim()
  return s.length > limit ? s.slice(-limit) : s
}

function updateError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

/** 解析严格 SemVer(允许 prerelease / build); 返回 null 表示无法比较。 */
export function parseVersion(raw) {
  const text = String(raw ?? '').trim()
  // 兼容用户选择的 0.5.0_preview.1 这类下划线版本写法: 比较前按 SemVer 的
  // 预发布分隔符归一(下划线 → 连字符), 原始版本号仍保留用于展示 / 资产名。
  const match = VERSION_RE.exec(text.replace(/_/g, '-'))
  if (match === null) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] === undefined ? [] : match[4].split('.'),
    raw: text,
  }
}

/** GitHub tag 可能写成 version0.4.3 / v0.4.3 / 0.4.3; 仅接受可解析的 SemVer。 */
export function versionFromTag(tag) {
  let text = String(tag ?? '').trim()
  if (/^version/i.test(text)) text = text.slice(7).trim()
  else if (/^v/i.test(text)) text = text.slice(1).trim()
  return parseVersion(text) === null ? null : text
}

/** SemVer 优先级比较(忽略 build metadata); 任一侧不合法返回 null。 */
export function compareSemver(left, right) {
  const a = typeof left === 'string' ? parseVersion(left) : left
  const b = typeof right === 'string' ? parseVersion(right) : right
  if (a === null || b === null || a === undefined || b === undefined) return null
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1
  }
  const ap = Array.isArray(a.prerelease) ? a.prerelease : []
  const bp = Array.isArray(b.prerelease) ? b.prerelease : []
  if (ap.length === 0 && bp.length === 0) return 0
  if (ap.length === 0) return 1
  if (bp.length === 0) return -1
  const length = Math.max(ap.length, bp.length)
  for (let index = 0; index < length; index += 1) {
    if (index >= ap.length) return -1
    if (index >= bp.length) return 1
    const x = ap[index]
    const y = bp[index]
    const xNumeric = /^\d+$/.test(x)
    const yNumeric = /^\d+$/.test(y)
    if (xNumeric && yNumeric) {
      const diff = Number(x) - Number(y)
      if (diff !== 0) return diff > 0 ? 1 : -1
    } else if (xNumeric) {
      return -1
    } else if (yNumeric) {
      return 1
    } else if (x !== y) {
      return x > y ? 1 : -1
    }
  }
  return 0
}

/** DSH 0.3.x 使用带 `<0.4.0` 兼容声明的发行包。 */
export function isDsh03(dshVersion) {
  const match = /^(\d+)\.(\d+)(?:\.|-|$)/.exec(String(dshVersion ?? '').trim())
  return match !== null && Number(match[1]) === 0 && Number(match[2]) === 3
}

export function assetCandidates(version, dshVersion) {
  const base = `${UPDATE_PLUGIN}-${version}`
  const generic = `${base}.tgz`
  return isDsh03(dshVersion) ? [`${base}-dsh030.tgz`, generic] : [generic]
}

function isAllowedAssetUrl(raw) {
  try {
    const url = new URL(String(raw ?? ''))
    return url.protocol === 'https:'
      && url.hostname === 'github.com'
      && url.port === ''
      && url.username === ''
      && url.password === ''
      && url.pathname.startsWith(`/${UPDATE_REPO}/releases/download/`)
  } catch {
    return false
  }
}

/**
 * 从 release 中挑选适配当前 DSH 的资产。返回 `{ version, asset }`,
 * `asset` 为 null 表示 release 本身可解析但没有可用安装包。
 */
export function selectReleaseAsset(release, dshVersion) {
  const version = versionFromTag(release && release.tag_name)
  if (version === null) return null
  const assets = Array.isArray(release && release.assets) ? release.assets : []
  for (const name of assetCandidates(version, dshVersion)) {
    const asset = assets.find((item) => item !== null && typeof item === 'object'
      && item.name === name
      && isAllowedAssetUrl(item.browser_download_url))
    if (asset !== undefined) return { version, asset }
  }
  return { version, asset: null }
}

/** 从 release 的 html_url 构造可安全展示的 GitHub 发布页地址。 */
export function releasePageUrl(release, version) {
  const raw = release && typeof release.html_url === 'string' ? release.html_url.trim() : ''
  if (raw.startsWith(RELEASES_PAGE)) {
    try {
      const url = new URL(raw)
      if (url.protocol === 'https:'
        && url.hostname === 'github.com'
        && url.port === ''
        && url.username === ''
        && url.password === ''
        && url.pathname.startsWith(`/${UPDATE_REPO}/releases/`)) return url.toString()
    } catch { /* fall back */ }
  }
  const tag = release && typeof release.tag_name === 'string' && release.tag_name.trim() !== ''
    ? release.tag_name.trim()
    : `v${version}`
  return `${RELEASES_PAGE}tag/${encodeURIComponent(tag)}`
}

function normalizeInvocation(value) {
  if (value === null || value === undefined || typeof value !== 'object' || Array.isArray(value)) return null
  const { command, args, env } = value
  if (typeof command !== 'string' || command.trim() === '') return null
  if (!Array.isArray(args) || args.some((arg) => typeof arg !== 'string')) return null
  if (env !== undefined && (env === null || typeof env !== 'object' || Array.isArray(env))) return null
  const cleanEnv = {}
  for (const [key, item] of Object.entries(env || {})) {
    if (typeof item === 'string') cleanEnv[key] = item
  }
  return { command: command.trim(), args: [...args], env: cleanEnv }
}

function cmdQuote(arg) {
  if (!/[\s"&|<>^()%!]/.test(arg)) return arg
  return `"${arg.replace(/"/g, '""')}"`
}

function killTree(child) {
  try {
    if (process.platform === 'win32' && child.pid !== undefined) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    } else {
      child.kill('SIGKILL')
    }
  } catch { /* best effort */ }
}

/** 默认执行器: 使用 Desktop 注入的 pnpm invocation, 结果只保留退出码与合并输出。 */
export function runHostPnpm(invocation, cwd, args, timeoutMs = DEFAULT_INSTALL_TIMEOUT_MS) {
  return new Promise((resolve) => {
    let settled = false
    const finish = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    const normalized = normalizeInvocation(invocation)
    if (normalized === null) {
      finish({ exitCode: 127, timedOut: false, output: 'host package manager invocation is unavailable' })
      return
    }
    const mergedEnv = { ...process.env, ...normalized.env, CI: 'true', GIT_TERMINAL_PROMPT: '0' }
    const hostPath = normalized.env.PATH ?? normalized.env.Path
    if (hostPath !== undefined) {
      const inherited = process.env.PATH ?? process.env.Path ?? ''
      mergedEnv[Object.keys(normalized.env).find((key) => key.toLowerCase() === 'path') ?? 'PATH'] = [hostPath, inherited].filter((part) => part !== '').join(process.platform === 'win32' ? ';' : ':')
    }
    const isCmd = process.platform === 'win32' && /\.(?:cmd|bat)$/i.test(normalized.command)
    const argv = [...normalized.args, ...args]
    let child
    try {
      child = isCmd
        ? spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', `"${[normalized.command, ...argv].map(cmdQuote).join(' ')}"`], {
          cwd,
          env: mergedEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
          windowsVerbatimArguments: true,
        })
        : spawn(normalized.command, argv, {
          cwd,
          env: mergedEnv,
          stdio: ['ignore', 'pipe', 'pipe'],
          windowsHide: true,
        })
    } catch (error) {
      finish({ exitCode: 127, timedOut: false, output: messageOf(error) })
      return
    }
    let output = ''
    const append = (chunk) => {
      output += chunk.toString()
      if (output.length > MAX_OUTPUT_CHARS) output = output.slice(-MAX_OUTPUT_CHARS)
    }
    child.stdout?.on('data', append)
    child.stderr?.on('data', append)
    const timer = setTimeout(() => {
      killTree(child)
      finish({ exitCode: null, timedOut: true, output: `${output}\npnpm timed out after ${timeoutMs} ms` })
    }, timeoutMs)
    child.on('error', (error) => {
      clearTimeout(timer)
      finish({ exitCode: 127, timedOut: false, output: `${output}\n${messageOf(error)}`.trim() })
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      finish({ exitCode: code, timedOut: false, output: output.trim() })
    })
  })
}

function readJson(path) {
  try {
    return JSON.parse(fs.readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function digestOf(buffer) {
  return 'sha256:' + createHash('sha256').update(buffer).digest('hex')
}

function readProfileManifest(profileDir) {
  return readJson(join(profileDir, 'package.json'))
}

function installedManifest(profileDir, name) {
  return readJson(join(profileDir, 'node_modules', name, 'package.json'))
}

/**
 * 创建更新器。所有外部依赖都可注入, 便于自检脚本完整模拟网络 / pnpm / 版本。
 *
 * @param {object} options
 * @param {string} options.currentVersion 启动时加载的插件版本
 * @param {string} options.dshVersion 当前 DSH 版本
 * @param {string} options.storageDir 下载缓存目录(插件自有存储)
 * @param {Function} [options.fetchImpl]
 * @param {Function} [options.getPluginManager]
 * @param {Function} [options.getProfileContext]
 * @param {Function} [options.hasHmr]
 * @param {Function} [options.runPnpmImpl]
 * @param {Function} [options.warn]
 * @param {number} [options.fetchTimeoutMs]
 * @param {number} [options.downloadTimeoutMs]
 * @param {number} [options.installTimeoutMs]
 */
export function createUpdater(options) {
  const {
    currentVersion,
    dshVersion,
    storageDir,
    fetchImpl = typeof globalThis.fetch === 'function' ? (url, init) => globalThis.fetch(url, init) : null,
    getPluginManager = () => undefined,
    getProfileContext = () => undefined,
    hasHmr = () => false,
    runPnpmImpl = runHostPnpm,
    warn = () => {},
    fetchTimeoutMs = DEFAULT_FETCH_TIMEOUT_MS,
    downloadTimeoutMs = DEFAULT_DOWNLOAD_TIMEOUT_MS,
    installTimeoutMs = DEFAULT_INSTALL_TIMEOUT_MS,
  } = options || {}

  let pendingRestart = null // { version, releaseUrl }
  let installing = false

  const baseFields = () => ({ currentVersion: String(currentVersion ?? 'unknown') })
  const fail = (extra, code, detail) => ({
    status: 'error',
    ...baseFields(),
    ...(extra || {}),
    errorCode: code,
    ...(detail ? { error: detail } : {}),
  })

  const safeService = (getter) => {
    try {
      return typeof getter === 'function' ? getter() : undefined
    } catch {
      return undefined
    }
  }

  async function requestRelease() {
    if (typeof fetchImpl !== 'function') throw updateError('unsupported', 'this runtime has no fetch implementation')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), fetchTimeoutMs)
    try {
      let response
      try {
        response = await fetchImpl(RELEASES_API, {
          headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': `${UPDATE_PLUGIN}/${baseFields().currentVersion}`,
            'X-GitHub-Api-Version': '2022-11-28',
          },
          redirect: 'follow',
          signal: controller.signal,
        })
      } catch (error) {
        const aborted = controller.signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError'
        throw updateError(aborted ? 'timeout' : 'network', aborted
          ? `GitHub did not answer within ${fetchTimeoutMs} ms.`
          : `network request to GitHub failed: ${messageOf(error)}`)
      }
      if (response === null || typeof response !== 'object') throw updateError('network', 'GitHub returned no response.')
      if (response.ok !== true) {
        const status = Number(response.status)
        if (status === 404) throw updateError('not-found', 'GitHub reports no published release for this repository.')
        if (status === 403 || status === 429) throw updateError('rate-limit', `GitHub release API returned ${status}.`)
        throw updateError('network', `GitHub release API returned ${status || 'an error'}.`)
      }
      let payload
      try {
        payload = await response.json()
      } catch {
        throw updateError('invalid-response', 'GitHub returned invalid JSON.')
      }
      if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
        throw updateError('invalid-response', 'GitHub returned an unexpected release payload.')
      }
      if (payload.draft === true || payload.prerelease === true) {
        throw updateError('invalid-response', 'GitHub returned a draft or prerelease from the latest-release endpoint.')
      }
      return payload
    } finally {
      clearTimeout(timer)
    }
  }

  async function check() {
    if (pendingRestart !== null) {
      return {
        status: 'restart-required',
        ...baseFields(),
        latestVersion: pendingRestart.version,
        releaseUrl: pendingRestart.releaseUrl,
        ahead: false,
      }
    }
    if (parseVersion(currentVersion) === null) {
      return fail({}, 'version-unknown', `current plugin version ${JSON.stringify(String(currentVersion ?? 'unknown'))} is not a SemVer version`)
    }
    let release
    try {
      release = await requestRelease()
    } catch (error) {
      return fail({}, typeof error?.code === 'string' ? error.code : 'network', messageOf(error))
    }
    const latestVersion = versionFromTag(release.tag_name)
    if (latestVersion === null) {
      return fail({}, 'invalid-response', 'the latest release tag is not a SemVer version')
    }
    const releaseUrl = releasePageUrl(release, latestVersion)
    const relation = compareSemver(latestVersion, currentVersion)
    if (relation === null) {
      return fail({ latestVersion, releaseUrl }, 'version-unknown', 'unable to compare the release and current versions')
    }
    if (relation <= 0) {
      return {
        status: 'up-to-date',
        ...baseFields(),
        latestVersion,
        ahead: relation < 0,
        releaseUrl,
      }
    }
    const picked = selectReleaseAsset(release, dshVersion)
    if (picked === null || picked.asset === null) {
      return fail({ latestVersion, releaseUrl }, 'no-asset',
        `release ${latestVersion} has no ${assetCandidates(latestVersion, dshVersion).join(' / ')} asset`)
    }
    return {
      status: 'available',
      ...baseFields(),
      latestVersion,
      ahead: false,
      releaseUrl,
      assetName: picked.asset.name,
    }
  }

  async function download(asset) {
    if (!isAllowedAssetUrl(asset.browser_download_url)) {
      throw updateError('invalid-response', 'release asset URL is not a GitHub release download URL')
    }
    const declared = Number(asset.size)
    if (Number.isFinite(declared) && declared > MAX_DOWNLOAD_BYTES) {
      throw updateError('download-too-large', `release asset is ${declared} bytes; limit is ${MAX_DOWNLOAD_BYTES}`)
    }
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), downloadTimeoutMs)
    try {
      let response
      try {
        response = await fetchImpl(asset.browser_download_url, {
          headers: {
            Accept: 'application/octet-stream',
            'User-Agent': `${UPDATE_PLUGIN}/${baseFields().currentVersion}`,
          },
          redirect: 'follow',
          signal: controller.signal,
        })
      } catch (error) {
        const aborted = controller.signal.aborted || error?.name === 'AbortError' || error?.name === 'TimeoutError'
        throw updateError('download-failed', aborted
          ? `download did not finish within ${downloadTimeoutMs} ms`
          : `download failed: ${messageOf(error)}`)
      }
      if (response === null || typeof response !== 'object') throw updateError('download-failed', 'GitHub returned no download response.')
      if (response.ok !== true) {
        throw updateError('download-failed', `GitHub release asset returned HTTP ${Number(response.status) || 'error'}.`)
      }
      const headerSize = Number(response.headers && typeof response.headers.get === 'function'
        ? response.headers.get('content-length')
        : NaN)
      if (Number.isFinite(headerSize) && headerSize > MAX_DOWNLOAD_BYTES) {
        throw updateError('download-too-large', `download declares ${headerSize} bytes; limit is ${MAX_DOWNLOAD_BYTES}`)
      }
      let arrayBuffer
      try {
        arrayBuffer = await response.arrayBuffer()
      } catch (error) {
        throw updateError('download-failed', `download was interrupted: ${messageOf(error)}`)
      }
      const buffer = Buffer.from(arrayBuffer)
      if (buffer.length === 0) throw updateError('download-failed', 'downloaded release asset is empty')
      if (buffer.length > MAX_DOWNLOAD_BYTES) {
        throw updateError('download-too-large', `download is ${buffer.length} bytes; limit is ${MAX_DOWNLOAD_BYTES}`)
      }
      if (buffer[0] !== 0x1f || buffer[1] !== 0x8b) {
        throw updateError('download-failed', 'downloaded release asset is not a gzip archive')
      }
      const digest = typeof asset.digest === 'string' ? asset.digest.trim().toLowerCase() : ''
      if (digest !== '') {
        if (!digest.startsWith('sha256:') || digestOf(buffer) !== digest) {
          throw updateError('checksum-mismatch', 'downloaded release asset does not match the SHA-256 digest published by GitHub')
        }
      }
      return buffer
    } finally {
      clearTimeout(timer)
    }
  }

  async function saveTarball(version, buffer) {
    try {
      await fs.promises.mkdir(storageDir, { recursive: true })
      const target = join(storageDir, `${UPDATE_PLUGIN}-${version}.tgz`)
      const temp = `${target}.${process.pid}.${Date.now()}.tmp`
      await fs.promises.writeFile(temp, buffer, { mode: 0o600 })
      await fs.promises.rename(temp, target)
      return target
    } catch (error) {
      throw updateError('download-failed', `could not save the downloaded release asset: ${messageOf(error)}`)
    }
  }

  function profileDirOf(context) {
    if (context === null || context === undefined || typeof context !== 'object') return ''
    const direct = typeof context.dir === 'string' ? context.dir.trim() : ''
    if (direct !== '') return direct
    const envDir = typeof process.env.DSH_PROFILE_DIR === 'string' ? process.env.DSH_PROFILE_DIR.trim() : ''
    return envDir
  }

  async function verifyInstalled(profileDir, version) {
    const manifest = installedManifest(profileDir, UPDATE_PLUGIN)
    if (manifest === null || manifest.name !== UPDATE_PLUGIN || manifest.version !== version) {
      return {
        ok: false,
        code: 'verify-failed',
        detail: `installed manifest reports ${manifest === null ? 'nothing' : String(manifest.name) + '@' + String(manifest.version)}; expected ${UPDATE_PLUGIN}@${version}`,
      }
    }
    if (manifest.dsh === null || typeof manifest.dsh !== 'object' || manifest.dsh.bundle === undefined) {
      return { ok: false, code: 'verify-failed', detail: 'installed package does not declare dsh.bundle' }
    }
    return { ok: true }
  }

  async function applyOverlay(profileDir, invocation, tarballPath, version) {
    const manifest = readProfileManifest(profileDir)
    if (manifest === null || typeof manifest !== 'object') {
      return { ok: false, code: 'install-failed', detail: `profile manifest not readable at ${join(profileDir, 'package.json')}` }
    }
    const args = ['add', tarballPath, '--save-exact']
    if (fs.existsSync(join(profileDir, 'pnpm-workspace.yaml'))) args.splice(1, 0, '-w')
    const result = await runPnpmImpl(invocation, profileDir, args, installTimeoutMs)
    if (result === null || typeof result !== 'object') {
      return { ok: false, code: 'install-failed', detail: 'package manager returned no result' }
    }
    if (result.timedOut === true) {
      return { ok: false, code: 'install-failed', detail: `package manager timed out: ${clipped(result.output)}` }
    }
    if (result.exitCode !== 0) {
      return { ok: false, code: 'install-failed', detail: `package manager exited with ${String(result.exitCode)}: ${clipped(result.output)}` }
    }
    return verifyInstalled(profileDir, version)
  }

  async function applyWithManager(manager, tarballPath, version) {
    if (manager === null || manager === undefined || typeof manager.installBundle !== 'function') {
      return { ok: false, code: 'unsupported', detail: 'plugin manager installBundle is unavailable' }
    }
    let outcome
    try {
      outcome = await manager.installBundle(tarballPath, {
        enabled: true,
        saveExact: true,
        expected: { name: UPDATE_PLUGIN, version },
      })
    } catch (error) {
      return { ok: false, code: 'install-failed', detail: messageOf(error) }
    }
    if (outcome === null || typeof outcome !== 'object') {
      return { ok: false, code: 'install-failed', detail: 'plugin manager returned no result' }
    }
    if (outcome.application !== 'applied' && outcome.application !== 'restart-required') {
      const management = outcome.error && typeof outcome.error === 'object' ? outcome.error : {}
      return {
        ok: false,
        code: 'install-failed',
        detail: `${String(management.code ?? outcome.application ?? 'failed')}: ${clipped(management.diagnostic ?? management.message ?? '')}`,
      }
    }
    return { ok: true }
  }

  async function applyInstall(profileDir, tarballPath, version) {
    const context = safeService(getProfileContext)
    const invocation = normalizeInvocation(context && context.packageManager)
    if (invocation !== null) {
      if (profileDir === '') {
        return { ok: false, code: 'unsupported', detail: 'profile directory is unavailable from profileContext' }
      }
      if (!fs.existsSync(join(profileDir, 'package.json'))) {
        return { ok: false, code: 'install-failed', detail: `profile manifest not found at ${join(profileDir, 'package.json')}` }
      }
      return applyOverlay(profileDir, invocation, tarballPath, version)
    }
    // 没有 Desktop 注入的 pnpm 时, 只有在确认没有 HMR 的情况下才交由
    // pluginManager; 有 HMR 时它会拒绝已有同名 bundle, 不能卸载自己。
    const manager = safeService(getPluginManager)
    if (hasHmr === true || (typeof hasHmr === 'function' && safeService(hasHmr) === true)) {
      return { ok: false, code: 'unsupported', detail: 'host HMR refuses reinstalling a loaded bundle, and no profile package manager was provided' }
    }
    if (manager !== null && manager !== undefined && typeof manager.installBundle === 'function') {
      return applyWithManager(manager, tarballPath, version)
    }
    return { ok: false, code: 'unsupported', detail: 'no supported install path is available in this DSH host' }
  }

  async function install(expectedVersion) {
    const wanted = typeof expectedVersion === 'string' ? expectedVersion.trim() : ''
    if (installing) return fail({}, 'busy', 'another update operation is already running')
    if (pendingRestart !== null) {
      if (wanted === '' || wanted === pendingRestart.version) {
        return {
          status: 'restart-required',
          ...baseFields(),
          latestVersion: pendingRestart.version,
          releaseUrl: pendingRestart.releaseUrl,
          ahead: false,
        }
      }
      return fail({ latestVersion: pendingRestart.version, releaseUrl: pendingRestart.releaseUrl }, 'version-changed', 'another version was already installed; restart DSH before installing again')
    }
    if (parseVersion(currentVersion) === null) {
      return fail({}, 'version-unknown', `current plugin version ${JSON.stringify(String(currentVersion ?? 'unknown'))} is not a SemVer version`)
    }
    installing = true
    try {
      let release
      try {
        release = await requestRelease()
      } catch (error) {
        return fail({}, typeof error?.code === 'string' ? error.code : 'network', messageOf(error))
      }
      const latestVersion = versionFromTag(release.tag_name)
      if (latestVersion === null) return fail({}, 'invalid-response', 'the latest release tag is not a SemVer version')
      const releaseUrl = releasePageUrl(release, latestVersion)
      const relation = compareSemver(latestVersion, currentVersion)
      if (relation === null) return fail({ latestVersion, releaseUrl }, 'version-unknown', 'unable to compare the release and current versions')
      if (relation <= 0) {
        return {
          status: 'up-to-date',
          ...baseFields(),
          latestVersion,
          ahead: relation < 0,
          releaseUrl,
        }
      }
      if (wanted !== '' && wanted !== latestVersion) {
        return fail({ latestVersion, releaseUrl }, 'version-changed', `the latest release changed from ${wanted} to ${latestVersion}; check again`)
      }
      const picked = selectReleaseAsset(release, dshVersion)
      if (picked === null || picked.asset === null) {
        return fail({ latestVersion, releaseUrl }, 'no-asset',
          `release ${latestVersion} has no ${assetCandidates(latestVersion, dshVersion).join(' / ')} asset`)
      }
      let buffer
      try {
        buffer = await download(picked.asset)
      } catch (error) {
        return fail({ latestVersion, releaseUrl }, typeof error?.code === 'string' ? error.code : 'download-failed', messageOf(error))
      }
      let tarballPath
      try {
        tarballPath = await saveTarball(latestVersion, buffer)
      } catch (error) {
        return fail({ latestVersion, releaseUrl }, typeof error?.code === 'string' ? error.code : 'download-failed', messageOf(error))
      }
      const profileDir = profileDirOf(safeService(getProfileContext))
      let applied
      try {
        applied = await applyInstall(profileDir, tarballPath, latestVersion)
      } catch (error) {
        warn(`[dsh-task-notice] 自动更新执行异常: ${messageOf(error)}`)
        applied = { ok: false, code: 'install-failed', detail: messageOf(error) }
      }
      if (!applied.ok) {
        warn(`[dsh-task-notice] 自动更新失败(${applied.code}): ${applied.detail ?? ''}`)
        return fail({ latestVersion, releaseUrl }, applied.code, applied.detail)
      }
      if (profileDir !== '') {
        const verified = await verifyInstalled(profileDir, latestVersion)
        if (!verified.ok) return fail({ latestVersion, releaseUrl }, verified.code, verified.detail)
      }
      pendingRestart = { version: latestVersion, releaseUrl }
      return {
        status: 'restart-required',
        ...baseFields(),
        latestVersion,
        releaseUrl,
        ahead: false,
      }
    } finally {
      installing = false
    }
  }

  return { check, install }
}
