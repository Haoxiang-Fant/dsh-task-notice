/**
 * 设置页「检查更新 / 立即更新」自检(不访问真实 GitHub、不执行真实 pnpm):
 *  - SemVer / GitHub tag / 资产选择(含 DSH 0.3 兼容包)
 *  - 已是最新、当前版本领先、发现更新
 *  - 网络错误、超时、404、限流、无资产、响应损坏
 *  - 下载失败、摘要不符、安装失败、落地版本不符、无可用安装通道
 *  - 通过 Desktop 注入的 pnpm 原地更新,安装后进入需重启状态
 *  - service / Typert / 客户端契约接线
 *
 *   node test/selfcheck-update.mjs
 */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  assetCandidates, compareSemver, createUpdater, isDsh03,
  parseVersion, releasePageUrl, runHostPnpm, selectReleaseAsset, versionFromTag,
} from '../lib/updater.js'
import { createTaskNoticeService } from '../lib/service.js'
import { TYPERT } from '../lib/typert.host.js'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const API_URL = 'https://api.github.com/repos/Haoxiang-Fant/dsh-task-notice/releases/latest'
const DOWNLOAD_PREFIX = 'https://github.com/Haoxiang-Fant/dsh-task-notice/releases/download/'
const TARBALL = Buffer.from([0x1f, 0x8b, 0x08, 0x00, 0x01, 0x02, 0x03, 0x04, 0x05])
const TARBALL_DIGEST = 'sha256:' + createHash('sha256').update(TARBALL).digest('hex')

// ── 1) 版本解析与比较 ──────────────────────────────────────────────────────
assert.equal(versionFromTag('version0.4.3'), '0.4.3', 'version 前缀 tag 归一为 SemVer')
assert.equal(versionFromTag('v0.6.0-beta.1'), '0.6.0-beta.1', 'v 前缀 tag 归一为 SemVer')
assert.equal(versionFromTag('Version 0.5.0'), '0.5.0', '带空格的 Version 前缀可解析')
assert.equal(versionFromTag('latest'), null, '非版本 tag 不解析')
assert.equal(parseVersion('0.5.0_preview.1+abc').raw, '0.5.0_preview.1+abc', 'build metadata 可解析')
assert.equal(parseVersion('0.5.0_preview.1').prerelease.join('.'), 'preview.1', '下划线预发布版本可解析')
assert.equal(compareSemver('0.5.0_preview.1', '0.5.0-preview.1'), 0, '下划线与连字符预发布版本按 SemVer 等价比较')
assert.ok(compareSemver('0.5.0_preview.1', '0.4.3') > 0, '0.5.0_preview.1 高于 0.4.3(不能误判为需要降级)')
assert.ok(compareSemver('0.5.0_preview.1', '0.5.0-alpha.1') > 0, 'preview 高于 alpha')
assert.ok(compareSemver('0.5.0_preview.1', '0.5.0') < 0, '预发布版本低于同版本正式版')
assert.ok(compareSemver('0.5.0_preview.2', '0.5.0_preview.1') > 0, '预发布序号按数字比较')
assert.ok(compareSemver('1.0.0-alpha.1', '1.0.0-alpha.beta') < 0, '数字标识低于字母标识')
assert.equal(compareSemver('0.5.0+build.1', '0.5.0+build.2'), 0, 'build metadata 不参与比较')
assert.equal(compareSemver('not-a-version', '1.0.0'), null, '无法比较时返回 null')
assert.equal(isDsh03('0.3.7'), true, 'DSH 0.3.x 识别')
assert.equal(isDsh03('0.3.0-rc.1'), true, 'DSH 0.3 预发布识别')
assert.equal(isDsh03('0.4.0-rc.2'), false, 'DSH 0.4 不使用 dsh030 包')
assert.deepEqual(assetCandidates('0.6.0', '0.4.0-rc.2'), ['dsh-task-notice-0.6.0.tgz'])
assert.deepEqual(assetCandidates('0.6.0', '0.3.7'), ['dsh-task-notice-0.6.0-dsh030.tgz', 'dsh-task-notice-0.6.0.tgz'])

// ── 2) release 资产选择 ────────────────────────────────────────────────────
function releaseOf(version = '0.6.0', { assets, digest = TARBALL_DIGEST } = {}) {
  const tag = `version${version}`
  const base = `dsh-task-notice-${version}`
  const url = (name) => `${DOWNLOAD_PREFIX}${tag}/${name}`
  return {
    tag_name: tag,
    name: `Version ${version}`,
    draft: false,
    prerelease: false,
    html_url: `https://github.com/Haoxiang-Fant/dsh-task-notice/releases/tag/${tag}`,
    assets: assets ?? [
      { name: `${base}.tgz`, size: TARBALL.length, browser_download_url: url(`${base}.tgz`), ...(digest ? { digest } : {}) },
      { name: `${base}-dsh030.tgz`, size: TARBALL.length, browser_download_url: url(`${base}-dsh030.tgz`), ...(digest ? { digest } : {}) },
    ],
  }
}
assert.equal(selectReleaseAsset(releaseOf(), '0.4.0-rc.2').asset.name, 'dsh-task-notice-0.6.0.tgz', 'DSH 0.4 选择通用包')
assert.equal(selectReleaseAsset(releaseOf(), '0.3.7').asset.name, 'dsh-task-notice-0.6.0-dsh030.tgz', 'DSH 0.3 优先选择 dsh030 兼容包')
assert.equal(selectReleaseAsset(releaseOf('0.6.0', { assets: [
  { name: 'dsh-task-notice-0.6.0-dsh030.tgz', size: TARBALL.length, browser_download_url: `${DOWNLOAD_PREFIX}version0.6.0/dsh-task-notice-0.6.0-dsh030.tgz` },
] }), '0.4.0-rc.2').asset, null, '只有 dsh030 包时 DSH 0.4 不会误装')
assert.equal(selectReleaseAsset(releaseOf('0.6.0', { assets: [
  { name: 'dsh-task-notice-0.6.0.tgz', size: TARBALL.length, browser_download_url: 'https://evil.example/dsh-task-notice-0.6.0.tgz' },
] }), '0.4.0-rc.2').asset, null, '拒绝非 GitHub Releases 的下载地址')
assert.equal(selectReleaseAsset({ tag_name: 'latest', assets: [] }, '0.4.0'), null, 'release 无法解析时返回 null')
assert.equal(releasePageUrl(releaseOf()), 'https://github.com/Haoxiang-Fant/dsh-task-notice/releases/tag/version0.6.0', 'release 页面保留 GitHub 地址')

// ── 3) 检查更新的状态与国际网络错误 ────────────────────────────────────────
const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-task-notice-update-'))
const storageDir = path.join(tmpRoot, 'storages', 'task-notice', 'updates')

function makeServer({ release = releaseOf() } = {}) {
  const state = { release, download: TARBALL, downloadStatus: 200, releaseCalls: 0, downloadCalls: 0 }
  const fetchImpl = async (url, init) => {
    if (url === API_URL) {
      state.releaseCalls += 1
      if (state.release instanceof Error) throw state.release
      if (state.release === 'hang') {
        return new Promise((resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const error = new Error('aborted')
            error.name = 'AbortError'
            reject(error)
          })
        })
      }
      if (state.release && state.release.__status) {
        return { ok: false, status: state.release.__status, json: async () => ({ message: 'error' }) }
      }
      if (state.release && state.release.__invalidJson) {
        return { ok: true, status: 200, json: async () => { throw new SyntaxError('bad json') } }
      }
      return { ok: true, status: 200, json: async () => state.release, headers: { get: () => null } }
    }
    if (url.startsWith(DOWNLOAD_PREFIX)) {
      state.downloadCalls += 1
      if (state.downloadStatus !== 200) {
        return { ok: false, status: state.downloadStatus, headers: { get: () => null } }
      }
      return {
        ok: true,
        status: 200,
        headers: { get: (name) => (name === 'content-length' ? String(state.download.length) : null) },
        arrayBuffer: async () => state.download.buffer.slice(state.download.byteOffset, state.download.byteOffset + state.download.byteLength),
      }
    }
    throw new Error('unexpected fetch URL: ' + url)
  }
  return { state, fetchImpl }
}

function makeUpdater(overrides = {}) {
  return createUpdater({
    currentVersion: '0.5.0_preview.1',
    dshVersion: '0.4.0-rc.2',
    storageDir,
    fetchImpl: makeServer().fetchImpl,
    ...overrides,
  })
}

{
  const updater = makeUpdater({ fetchImpl: makeServer({ release: releaseOf('0.4.3') }).fetchImpl })
  const result = await updater.check()
  assert.equal(result.status, 'up-to-date', 'GitHub 最新正式版低于当前 alpha 版本时显示已是最新')
  assert.equal(result.ahead, true, '并标记当前版本领先')
  assert.equal(result.currentVersion, '0.5.0_preview.1')
  assert.equal(result.latestVersion, '0.4.3')
}
{
  const updater = makeUpdater({ fetchImpl: makeServer({ release: releaseOf('0.5.0_preview.1') }).fetchImpl })
  const result = await updater.check()
  assert.equal(result.status, 'up-to-date')
  assert.equal(result.ahead, false, '同版本不算领先')
}
{
  const server = makeServer()
  const updater = makeUpdater({ fetchImpl: server.fetchImpl })
  const result = await updater.check()
  assert.equal(result.status, 'available', '发现更高版本')
  assert.equal(result.latestVersion, '0.6.0')
  assert.equal(result.assetName, 'dsh-task-notice-0.6.0.tgz')
  assert.equal(server.state.downloadCalls, 0, '只检查时不下载')
}
{
  const server = makeServer()
  const updater = makeUpdater({ dshVersion: '0.3.7', fetchImpl: server.fetchImpl })
  const result = await updater.check()
  assert.equal(result.status, 'available')
  assert.equal(result.assetName, 'dsh-task-notice-0.6.0-dsh030.tgz', 'DSH 0.3 返回兼容资产')
}
{
  const updater = makeUpdater({ fetchImpl: makeServer({ release: releaseOf('0.6.0', { assets: [
    { name: 'dsh-task-notice-0.6.0-dsh030.tgz', size: TARBALL.length, browser_download_url: `${DOWNLOAD_PREFIX}version0.6.0/dsh-task-notice-0.6.0-dsh030.tgz` },
  ] }) }).fetchImpl })
  const result = await updater.check()
  assert.equal(result.status, 'error')
  assert.equal(result.errorCode, 'no-asset', '无适配资产时明确报错')
}
{
  const result = await makeUpdater({ fetchImpl: makeServer({ release: new Error('socket closed') }).fetchImpl }).check()
  assert.equal(result.status, 'error')
  assert.equal(result.errorCode, 'network', '网络异常映射为 network')
}
{
  const result = await makeUpdater({ fetchImpl: makeServer({ release: 'hang' }).fetchImpl, fetchTimeoutMs: 10 }).check()
  assert.equal(result.status, 'error')
  assert.equal(result.errorCode, 'timeout', '请求超时映射为 timeout')
}
for (const [status, code] of [[404, 'not-found'], [403, 'rate-limit'], [429, 'rate-limit'], [500, 'network']]) {
  const result = await makeUpdater({ fetchImpl: makeServer({ release: { __status: status } }).fetchImpl }).check()
  assert.equal(result.status, 'error')
  assert.equal(result.errorCode, code, `HTTP ${status} 映射为 ${code}`)
}
{
  const result = await makeUpdater({ fetchImpl: makeServer({ release: { __invalidJson: true } }).fetchImpl }).check()
  assert.equal(result.errorCode, 'invalid-response', '损坏 JSON 映射为 invalid-response')
  const result2 = await makeUpdater({ fetchImpl: makeServer({ release: { tag_name: 'nightly', assets: [] } }).fetchImpl }).check()
  assert.equal(result2.errorCode, 'invalid-response', '非 SemVer tag 不尝试安装')
}
{
  const result = await makeUpdater({ currentVersion: 'dev', fetchImpl: makeServer().fetchImpl }).check()
  assert.equal(result.errorCode, 'version-unknown', '当前版本无法解析时安全报错')
  const noFetch = await makeUpdater({ fetchImpl: null }).check()
  assert.equal(noFetch.errorCode, 'unsupported', '运行环境没有 fetch 时安全报错')
}

// ── 4) 安装:成功路径、缓存、重启状态 ──────────────────────────────────────
function makeProfile(version = '0.5.0_preview.1') {
  const dir = fs.mkdtempSync(path.join(tmpRoot, 'profile-'))
  const manifest = {
    name: 'dsh-profile-desktop',
    private: true,
    dependencies: { 'dsh-task-notice': 'file:F:/old/dsh-task-notice-0.5.0_preview.1.tgz' },
    dsh: { profile: { bundles: ['dsh-task-notice'] } },
  }
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(manifest, null, 2))
  fs.mkdirSync(path.join(dir, 'node_modules', 'dsh-task-notice'), { recursive: true })
  fs.writeFileSync(path.join(dir, 'node_modules', 'dsh-task-notice', 'package.json'), JSON.stringify({
    name: 'dsh-task-notice',
    version,
    dsh: { bundle: { patch: './cordis.patch.yml' } },
  }))
  return dir
}

function pnpmSuccess(profileDir, version, options = {}) {
  const calls = options.calls ?? []
  const run = async (invocation, cwd, args) => {
    calls.push({ invocation, cwd, args })
    if (options.fail) return { exitCode: 1, timedOut: false, output: 'ERR_PNPM_FETCH_500 boom' }
    const tarballPath = args[1]
    const manifest = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'))
    manifest.dependencies['dsh-task-notice'] = `file:${tarballPath}`
    fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify(manifest, null, 2))
    if (!options.skipVerify) {
      fs.mkdirSync(path.join(cwd, 'node_modules', 'dsh-task-notice'), { recursive: true })
      fs.writeFileSync(path.join(cwd, 'node_modules', 'dsh-task-notice', 'package.json'), JSON.stringify({
        name: 'dsh-task-notice',
        version: options.installVersion ?? version,
        dsh: { bundle: { patch: './cordis.patch.yml' } },
      }))
    }
    return { exitCode: 0, timedOut: false, output: 'done' }
  }
  return { run, calls }
}

{
  const profileDir = makeProfile()
  const server = makeServer()
  const { run, calls } = pnpmSuccess(profileDir, '0.6.0')
  const updater = makeUpdater({
    fetchImpl: server.fetchImpl,
    getProfileContext: () => ({
      name: 'desktop',
      dir: profileDir,
      packageManager: { command: 'bundled-node', args: ['pnpm.cjs'], env: { PATH: 'C:\\bundled' } },
    }),
    runPnpmImpl: run,
  })
  const checked = await updater.check()
  assert.equal(checked.status, 'available')
  const installed = await updater.install('0.6.0')
  assert.equal(installed.status, 'restart-required', '安装成功后要求重启')
  assert.equal(installed.latestVersion, '0.6.0')
  assert.equal(calls.length, 1, '只执行一次 pnpm add')
  assert.equal(calls[0].cwd, profileDir, '在 profile 目录执行')
  assert.deepEqual(calls[0].args.slice(0, 2), ['add', path.join(storageDir, 'dsh-task-notice-0.6.0.tgz')], '安装的是本地下载缓存')
  assert.ok(calls[0].args.includes('--save-exact'), '固定保存精确版本')
  assert.ok(fs.existsSync(path.join(storageDir, 'dsh-task-notice-0.6.0.tgz')), '下载缓存保留在插件存储目录')
  const afterManifest = JSON.parse(fs.readFileSync(path.join(profileDir, 'package.json'), 'utf8'))
  assert.ok(afterManifest.dependencies['dsh-task-notice'].startsWith('file:'), '依赖保留为本地 tarball')
  assert.deepEqual(afterManifest.dsh.profile.bundles, ['dsh-task-notice'], 'bundle 选择保持不变')
  const callsBefore = server.state.releaseCalls
  const secondCheck = await updater.check()
  assert.equal(secondCheck.status, 'restart-required', '安装后再次检查直接提示重启,不再显示可更新')
  assert.equal(server.state.releaseCalls, callsBefore, '重启提示不重复请求 GitHub')
  const secondInstall = await updater.install('0.6.0')
  assert.equal(secondInstall.status, 'restart-required', '重复点击安装不会重复执行')
  assert.equal(calls.length, 1)
}

// ── 5) 安装失败路径 ────────────────────────────────────────────────────────
{
  const profileDir = makeProfile()
  const { run, calls } = pnpmSuccess(profileDir, '0.6.0', { fail: true })
  const updater = makeUpdater({
    fetchImpl: makeServer().fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: run,
  })
  const result = await updater.install('0.6.0')
  assert.equal(result.status, 'error')
  assert.equal(result.errorCode, 'install-failed', 'pnpm 失败映射为 install-failed')
  assert.ok(result.error.includes('ERR_PNPM_FETCH_500'), '错误详情包含 pnpm 输出')
  assert.equal(calls.length, 1)
  assert.equal(JSON.parse(fs.readFileSync(path.join(profileDir, 'node_modules', 'dsh-task-notice', 'package.json'), 'utf8')).version, '0.5.0_preview.1', '失败后旧版本仍在')
  const retry = pnpmSuccess(profileDir, '0.6.0')
  const updater2 = makeUpdater({
    fetchImpl: makeServer().fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: retry.run,
  })
  assert.equal((await updater2.install('0.6.0')).status, 'restart-required', '失败后仍可重试成功')
}
{
  const profileDir = makeProfile()
  const { run } = pnpmSuccess(profileDir, '0.6.0', { skipVerify: true })
  const updater = makeUpdater({
    fetchImpl: makeServer().fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: run,
  })
  const result = await updater.install('0.6.0')
  assert.equal(result.errorCode, 'verify-failed', '落地版本不符不能报告成功')
}
{
  const profileDir = makeProfile()
  const { run, calls } = pnpmSuccess(profileDir, '0.6.0')
  const server = makeServer()
  server.state.downloadStatus = 500
  const updater = makeUpdater({
    fetchImpl: server.fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: run,
  })
  const result = await updater.install('0.6.0')
  assert.equal(result.errorCode, 'download-failed', '下载失败不执行安装')
  assert.equal(calls.length, 0)
}
{
  const profileDir = makeProfile()
  const release = releaseOf('0.6.0', { digest: 'sha256:' + '0'.repeat(64) })
  const { run, calls } = pnpmSuccess(profileDir, '0.6.0')
  const updater = makeUpdater({
    fetchImpl: makeServer({ release }).fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: run,
  })
  const result = await updater.install('0.6.0')
  assert.equal(result.errorCode, 'checksum-mismatch', '摘要不符取消安装')
  assert.equal(calls.length, 0)
}
{
  const profileDir = makeProfile()
  const { run, calls } = pnpmSuccess(profileDir, '0.6.0')
  const server = makeServer()
  const updater = makeUpdater({
    fetchImpl: server.fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: run,
  })
  server.state.release = releaseOf('0.6.1')
  const result = await updater.install('0.6.0')
  assert.equal(result.errorCode, 'version-changed', '最新版本变化时拒绝按旧版本安装')
  assert.equal(calls.length, 0)
  const noDowngrade = await (async () => {
    const local = makeServer({ release: releaseOf('0.4.3', { assets: [] }) })
    return makeUpdater({ fetchImpl: local.fetchImpl }).install('')
  })()
  assert.equal(noDowngrade.status, 'up-to-date', '安装入口也拒绝降级到最新正式版')
}
{
  const profileDir = makeProfile()
  const { run, calls } = pnpmSuccess(profileDir, '0.6.0')
  const updater = makeUpdater({
    fetchImpl: makeServer().fetchImpl,
    getProfileContext: () => ({ dir: profileDir, packageManager: { command: 'pnpm', args: [], env: {} } }),
    runPnpmImpl: run,
    dshVersion: '0.4.0',
    ...{},
  })
  const result = await updater.install('')
  assert.equal(result.status, 'restart-required', '空 expectedVersion 也会重新确认最新版')
  assert.equal(calls.length, 1)
}

// ── 6) 无可用安装通道 / 无 HMR 回退 ────────────────────────────────────────
{
  let called = 0
  const updater = makeUpdater({
    fetchImpl: makeServer().fetchImpl,
    hasHmr: () => true,
    getPluginManager: () => ({ installBundle: async () => { called += 1; return { application: 'applied' } } }),
  })
  const result = await updater.install('0.6.0')
  assert.equal(result.errorCode, 'unsupported', '有 HMR 且无 profile pnpm 时不卸载自己')
  assert.equal(called, 0)
}
{
  const profileDir = makeProfile()
  const calls = []
  const updater = makeUpdater({
    fetchImpl: makeServer().fetchImpl,
    hasHmr: () => false,
    getPluginManager: () => ({
      installBundle: async (spec, options) => {
        calls.push({ spec, options })
        fs.writeFileSync(path.join(profileDir, 'node_modules', 'dsh-task-notice', 'package.json'), JSON.stringify({
          name: 'dsh-task-notice', version: '0.6.0', dsh: { bundle: { patch: './cordis.patch.yml' } },
        }))
        return { application: 'restart-required', version: '0.6.0' }
      },
    }),
    runPnpmImpl: async () => { throw new Error('should not use pnpm') },
  })
  const result = await updater.install('0.6.0')
  assert.equal(result.status, 'restart-required', '无 HMR 时回退 pluginManager.installBundle')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].options.expected.name, 'dsh-task-notice')
  assert.equal(calls[0].options.expected.version, '0.6.0')
  assert.ok(calls[0].spec.endsWith('dsh-task-notice-0.6.0.tgz'))
}
{
  const updater = makeUpdater({ fetchImpl: makeServer().fetchImpl, hasHmr: () => true })
  const result = await updater.install('0.6.0')
  assert.equal(result.errorCode, 'unsupported', '完全没有安装通道时明确报错')
}

// ── 7) service / Typert / 客户端契约 ───────────────────────────────────────
{
  const ok = await runHostPnpm({ command: process.execPath, args: ['-e', 'console.log("pnpm-shim-ok")'], env: {} }, tmpRoot, [], 15000)
  assert.equal(ok.exitCode, 0, '宿主 pnpm 执行器可启动子进程')
  assert.ok(ok.output.includes('pnpm-shim-ok'), '输出被捕获')
  const failed = await runHostPnpm({ command: process.execPath, args: ['-e', 'process.exit(3)'], env: {} }, tmpRoot, [], 15000)
  assert.equal(failed.exitCode, 3, '非零退出码原样返回')
  const missing = await runHostPnpm({ command: path.join(tmpRoot, 'no-such-pnpm'), args: [], env: {} }, tmpRoot, [], 15000)
  assert.equal(missing.exitCode, 127, '命令不存在时返回可诊断错误')
}
{
  const health = () => ({ pluginVersion: '0.5.0_preview.1' })
  const base = { health, config: () => ({}), store: null, hub: null, applyConfigPatch: () => {}, providerIO: null, revealWindow: null }
  const seen = []
  const service = createTaskNoticeService({
    ...base,
    updater: {
      check: async () => ({ status: 'up-to-date', currentVersion: '0.5.0_preview.1', latestVersion: '0.4.3', ahead: true }),
      install: async (expectedVersion) => {
        seen.push(expectedVersion)
        return { status: 'restart-required', currentVersion: '0.5.0_preview.1', latestVersion: expectedVersion }
      },
    },
  })
  const checked = await service.checkUpdate()
  assert.equal(checked.status, 'up-to-date')
  const installed = await service.installUpdate('0.6.0')
  assert.equal(installed.status, 'restart-required')
  assert.deepEqual(seen, ['0.6.0'], 'service 透传 expectedVersion')
  const noUpdater = createTaskNoticeService(base)
  assert.equal((await noUpdater.checkUpdate()).errorCode, 'unsupported', '无更新器时安全报错')
  assert.equal((await noUpdater.installUpdate('0.6.0')).errorCode, 'unsupported')
  const throwing = createTaskNoticeService({
    ...base,
    updater: { check: async () => { throw new Error('boom') }, install: async () => { throw new Error('boom') } },
  })
  assert.equal((await throwing.checkUpdate()).errorCode, 'internal')
  assert.equal((await throwing.installUpdate('0.6.0')).errorCode, 'install-failed')
}
{
  const invocationIds = TYPERT.invocations.map((item) => item.id)
  assert.ok(invocationIds.includes('dsh-task-notice#taskNotice/checkUpdate'), 'Typert 暴露 checkUpdate')
  assert.ok(invocationIds.includes('dsh-task-notice#taskNotice/installUpdate'), 'Typert 暴露 installUpdate')
  const installInvocation = TYPERT.invocations.find((item) => item.method === 'installUpdate')
  assert.equal(installInvocation.parameters[0].name, 'expectedVersion')
  assert.equal(TYPERT.invocations.find((item) => item.method === 'checkUpdate').result.typeSymbol, 'dsh-task-notice#UpdateResult')
  const healthSchemaShape = TYPERT.invocations.find((item) => item.method === 'getHealth').result.schema.shape
  assert.ok(healthSchemaShape.updateApi !== undefined, 'HealthState 契约包含 updateApi 能力标记')
  const memberNames = TYPERT.model.services[0].members.map((item) => item.name)
  assert.ok(memberNames.includes('checkUpdate') && memberNames.includes('installUpdate'))
}
{
  const transport = fs.readFileSync(path.join(ROOT, 'src', 'client', '05-transport.js'), 'utf8')
  assert.ok(transport.includes('taskNotice/checkUpdate') && transport.includes('taskNotice/installUpdate'), '客户端 RPC 描述包含更新方法')
  assert.ok(transport.includes("objCodec('dsh-task-notice#UpdateResult')"), '客户端声明 UpdateResult')
  const applySource = fs.readFileSync(path.join(ROOT, 'src', 'client', '22-apply.js'), 'utf8')
  assert.ok(applySource.includes('hasUpdateCheck') && applySource.includes('checkUpdate: async') && applySource.includes('installUpdate: async'), '客户端 API 包装包含更新方法')
  const panel = fs.readFileSync(path.join(ROOT, 'src', 'client', '15b-update-panel.js'), 'utf8')
  for (const key of ['updateCheck', 'updateInstall', 'updateInstallingBtn', 'updateInstalledBtn', 'updateErrChecksum']) {
    assert.ok(panel.includes(key), '更新面板引用文案 ' + key)
  }
  const i18n = fs.readFileSync(path.join(ROOT, 'src', 'client', '02-i18n.js'), 'utf8')
  for (const key of ['updateTitle', 'updateCheck', 'updateAvailable', 'updateRestart', 'updateErrUnsupported', 'updateErrDetails']) {
    assert.ok(i18n.split(key).length >= 3, '中英文均包含文案 ' + key)
  }
  const settings = fs.readFileSync(path.join(ROOT, 'src', 'client', '15-settings-section.js'), 'utf8')
  assert.ok(settings.includes('el(UpdatePanel, { hooks: props.hooks, api })'), '设置页挂载更新面板')
}

fs.rmSync(tmpRoot, { recursive: true, force: true })
console.log('OK: 检查更新 / 自动安装自检通过 (SemVer / 资产选择 / 网络错误 / 安装回滚与重启状态 / 契约)')
