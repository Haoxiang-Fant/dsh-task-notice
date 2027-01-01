/**
 * 自检:DSH 前后台通知选路(前台应用内通知 / 后台 Windows 通知)、点击通知
 * 立即切到对应对话,以及包豪斯工作台窗口 / 退出键 / 侧栏 wide·compact 入口布局。
 *
 * node test/selfcheck-desktop.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.join(here, '..', 'lib', 'client.js')
const SOURCE = fs.readFileSync(CLIENT, 'utf8')

const ReactStub = {
  createElement(type, props, ...children) {
    return { type, props: props || {}, children: children.flat() }
  },
  Fragment: 'Fragment',
  useState(initial) { return [typeof initial === 'function' ? initial() : initial, () => {}] },
  useEffect() { return () => {} },
  useLayoutEffect() { return () => {} },
  useMemo(fn) { return fn() },
  useCallback(fn) { return fn },
  useRef(value) { return { current: value } },
  useReducer(reducer, initial) { return [initial, () => {}] },
  useContext() { return undefined },
  useImperativeHandle() {},
  useDebugValue() {},
}
const elementStub = () => ({
  style: {}, dataset: {}, classList: { add() {}, remove() {}, toggle() {}, contains() { return false } },
  setAttribute() {}, removeAttribute() {}, appendChild() {}, removeChild() {}, remove() {},
  addEventListener() {}, removeEventListener() {}, querySelector() { return null }, querySelectorAll() { return [] },
  getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0 } },
  getContext() { return null },
  textContent: '', className: '', children: [],
})

function makeNotifyClass(permission, log) {
  return class {
    static permission = permission
    static requestPermission() { return Promise.resolve(permission === 'default' ? 'granted' : permission) }
    constructor(title, opts) { this.title = title; this.opts = opts; this.closed = false; this.onclick = null; log.push(this) }
    close() { this.closed = true }
  }
}

/** 按环境编译 client.js。env: { desktopHtml, dshDesktop, permission, visibility, noNotify, lsStore } */
function createClient(env = {}) {
  const docStub = {
    createElement: elementStub,
    createElementNS: elementStub,
    documentElement: elementStub(),
    body: elementStub(),
    head: elementStub(),
    visibilityState: env.visibility || 'visible',
    hasFocus() { return env.hasFocus !== undefined ? env.hasFocus : env.visibility !== 'hidden' },
    addEventListener() {}, removeEventListener() {},
    querySelector() { return null }, querySelectorAll() { return [] },
    getElementById() { return null },
  }
  if (env.desktopHtml) docStub.documentElement.dataset.platform = 'windows'
  const notifyLog = []
  const NotifyClass = makeNotifyClass(env.permission || 'granted', notifyLog)
  const sandbox = {
    window: {
      __ModuleLoader__: { load(opts) { sandbox.__loaderOpts = opts } },
      addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true },
      setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
      location: { href: 'http://localhost/' },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      focus() { if (typeof env.onFocus === 'function') env.onFocus() },
      localStorage: (env.lsStore
        ? { getItem: (k) => env.lsStore.get(k) ?? null, setItem: (k, v) => env.lsStore.set(k, v), removeItem: (k) => env.lsStore.delete(k) }
        : { getItem() { return null }, setItem() {}, removeItem() {} }),
    },
    document: docStub,
    navigator: { language: 'zh-CN' },
    console,
    setTimeout, clearTimeout, setInterval, clearInterval,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail } },
    require: (name) => (name === 'react' ? ReactStub : {}),
    URL, URLSearchParams, Intl, Math, Date, JSON, Map, Set, Promise, Number, String, Array, Object, Error, RegExp, Boolean, Symbol,
    AbortController, AbortSignal,
  }
  if (!env.noNotify) {
    sandbox.Notification = NotifyClass
    sandbox.window.Notification = NotifyClass
  }
  if (env.dshDesktop) {
    sandbox.dshDesktop = env.dshDesktop
    sandbox.window.dshDesktop = env.dshDesktop
  }
  sandbox.globalThis = sandbox
  sandbox.self = sandbox
  vm.createContext(sandbox)
  const source = SOURCE.replace(
    '    exports.apply = apply',
    '    exports.__notify = { RUNTIME, showNativeNotify, nativeNotifyTitle, nativeNotifyBody, notifyState, requestNotifyPermission, NATIVE_NOTIFY, isForeground, inAppNotifications, inAppNotifyTarget, InAppToastHost, InAppToastItem, activeSystemNotifications }\n'
    + '    exports.__notifications = NotificationsSection\n'
    + '    exports.__settings = SettingsSection\n'
    + '    exports.__stats = StatsSection\n'
    + '    exports.apply = apply',
  )
  assert.notEqual(source, SOURCE, '测试导出注入失败')
  vm.runInContext(source, sandbox, { filename: CLIENT })
  const exports = sandbox.__loaderOpts.factory(sandbox.require)
  assert.ok(exports && typeof exports.apply === 'function', 'client bundle 无 apply 导出')
  return { exports, notifyLog }
}

const CFG = { webNotify: true, notifyOnTurn: true, notifyOnGoal: true, notifyOnApproval: true, notifyOnQuestion: true, notifyOnSwitch: true }
const FRAME = { id: 'f1', type: 'turn', title: '任务完成 · ¥0.1', summary: 'ok', tokens: { cacheIn: 1, cacheOut: 2, output: 3 }, total: 6, cost: 0.1, sessionId: 's-1' }

function walk(node, visit) {
  if (node === null || node === undefined) return
  if (Array.isArray(node)) { for (const n of node) walk(n, visit); return }
  if (typeof node !== 'object') return
  visit(node)
  for (const c of Array.isArray(node.children) ? node.children : []) walk(c, visit)
}
const textOf = (node) => {
  const out = []
  walk(node, (n) => { for (const c of Array.isArray(n.children) ? n.children : []) if (typeof c === 'string') out.push(c) })
  return out.join('\n')
}
const hasClass = (node, cls) => String((node && node.props && node.props.className) || '').split(/\s+/).includes(cls)
const findNode = (root, predicate) => { let hit = null; walk(root, (n) => { if (hit === null && predicate(n)) hit = n }); return hit }
const useToastHost = (exports) => exports.__notify.inAppNotifications.setHostReady(true)
const toastItems = (exports) => exports.__notify.inAppNotifications.store.get().items

// 1) 前台(页面可见 + 窗口有焦点):走应用内通知,不再创建 Windows 通知。
{
  const { exports, notifyLog } = createClient({ permission: 'granted', visibility: 'visible', hasFocus: true })
  assert.equal(exports.__notify.RUNTIME, 'web', '无桌面信号 → web')
  assert.equal(exports.__notify.notifyState(), 'granted')
  assert.equal(exports.__notify.isForeground(), true)
  useToastHost(exports)
  const opened = []
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG, (f) => opened.push(f)), true, '前台:显示应用内通知')
  assert.equal(notifyLog.length, 0, '前台:不产生重复的 Windows 通知')
  const items = toastItems(exports)
  assert.equal(items.length, 1, '前台:应用内通知入队')
  assert.equal(items[0].title, FRAME.title)
  assert.ok(items[0].body.includes('ok'), '应用内通知复用同一份通知正文')
  assert.equal(items[0].frame.sessionId, 's-1', '通知帧保留来源会话')

  // 点击应用内通知的卡片主体:调用 api.openNotificationTarget(与真实宿主接线一致)并进入退场。
  const tree = exports.__notify.InAppToastItem({
    item: items[0],
    api: { openNotificationTarget: (f) => opened.push(f), dismissInAppToast() {} },
  })
  assert.ok(hasClass(tree, 'tn-toast'), '应用内通知使用 .tn-toast 卡片')
  const main = findNode(tree, (n) => hasClass(n, 'tn-toast-main'))
  assert.ok(main && typeof main.props.onClick === 'function', '通知主体可点击')
  assert.ok(textOf(tree).includes('查看对话'), '带会话的通知提供「查看对话」操作')
  main.props.onClick()
  assert.equal(opened.length, 1, '点击应用内通知立即调用对话导航')
  assert.equal(opened[0].sessionId, 's-1')
  exports.__notify.inAppNotifications.dismiss(items[0].id)
  assert.equal(toastItems(exports).length, 0, '关闭后从队列移除')

  // 前台不要求浏览器通知授权:授权被拒绝也能弹应用内通知。
  const denied = createClient({ permission: 'denied', hasFocus: true })
  useToastHost(denied.exports)
  assert.equal(denied.exports.__notify.showNativeNotify(FRAME, CFG), true, '前台:无站点通知授权也可以弹应用内通知')
  assert.equal(denied.notifyLog.length, 0)
  assert.equal(toastItems(denied.exports).length, 1)

  const off = createClient({ permission: 'granted' })
  useToastHost(off.exports)
  assert.equal(off.exports.__notify.showNativeNotify(FRAME, { ...CFG, webNotify: false }), false, '总开关关闭时不发送')
  off.exports.__notify.inAppNotifications.setHostReady(false)
}

// 2) DSH Desktop:两个识别判据都命中;前台同样走应用内通知,不查询浏览器站点权限。
for (const [label, env] of [
  ['html[data-platform]', { desktopHtml: true, permission: 'default' }],
  ['window.dshDesktop', { dshDesktop: { shortcuts: {}, deviceInfo() {} }, permission: 'denied' }],
]) {
  const { exports, notifyLog } = createClient({ ...env, visibility: 'visible', hasFocus: true })
  assert.equal(exports.__notify.RUNTIME, 'desktop', label + ' → desktop')
  assert.equal(exports.__notify.notifyState(), 'granted', label + ': 不查询浏览器站点权限')
  useToastHost(exports)
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG), true, label + ': 前台显示应用内通知')
  assert.equal(notifyLog.length, 0, label + ': 前台不创建 Windows 通知')
  assert.equal(toastItems(exports).length, 1, label + ': 通知进入应用内队列')
  exports.__notify.inAppNotifications.setHostReady(false)
}

// 3) 后台(页面不可见 / 窗口失去焦点):走 Windows 系统通知,不弹应用内通知。
for (const [label, env] of [
  ['页面隐藏', { visibility: 'hidden', hasFocus: true }],
  ['窗口失焦', { visibility: 'visible', hasFocus: false }],
]) {
  const { exports, notifyLog } = createClient({ permission: 'granted', ...env })
  useToastHost(exports)
  assert.equal(exports.__notify.isForeground(), false, label + ': 判为后台')
  const opened = []
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG, (f) => opened.push(f)), true, label + ': 发送系统通知')
  assert.equal(notifyLog.length, 1, label + ': 创建了 Windows 通知')
  assert.equal(notifyLog[0].title, FRAME.title)
  assert.equal(notifyLog[0].opts.requireInteraction, true)
  assert.equal(notifyLog[0].opts.silent, false)
  assert.equal(toastItems(exports).length, 0, label + ': 不弹应用内通知')
  // 点击系统通知:聚焦窗口并立刻切到该帧的对话。
  let focused = 0
  const bg = createClient({ permission: 'granted', ...env, onFocus: () => { focused += 1 } })
  useToastHost(bg.exports)
  const openedBg = []
  const clickOrder = []
  let revealedBg = 0
  bg.exports.__notify.showNativeNotify(FRAME, CFG, (f) => { openedBg.push(f); clickOrder.push('open') }, () => { revealedBg += 1; clickOrder.push('reveal') })
  assert.equal(bg.exports.__notify.activeSystemNotifications.size, 1, '系统通知对象由插件持有强引用,避免点击回调被 GC 丢掉')
  bg.notifyLog[0].onclick()
  assert.equal(focused, 1, '点击系统通知会请求聚焦 DSH 窗口')
  assert.equal(openedBg.length, 1, '点击系统通知立即调用对话导航')
  assert.equal(openedBg[0].sessionId, 's-1')
  assert.equal(bg.notifyLog[0].closed, true, '点击后关闭系统通知')
  assert.equal(revealedBg, 1, '点击系统通知会请求宿主把桌面窗口带回前台')
  assert.deepEqual(clickOrder, ['open', 'reveal'], '先切到目标会话,再把桌面窗口带回前台')
  assert.equal(bg.exports.__notify.activeSystemNotifications.size, 0, '点击完成后释放通知对象')
}

{
  const deniedBg = createClient({ permission: 'denied', hasFocus: false })
  useToastHost(deniedBg.exports)
  assert.equal(deniedBg.exports.__notify.showNativeNotify(FRAME, CFG), false, 'web 后台且未授权:不发送')
  assert.equal(deniedBg.notifyLog.length, 0)
  assert.equal(toastItems(deniedBg.exports).length, 0)

  const off = createClient({ permission: 'granted', hasFocus: false })
  useToastHost(off.exports)
  assert.equal(off.exports.__notify.showNativeNotify(FRAME, CFG, undefined), true, '后台后台系统通知可用时照常发送')
  assert.equal(off.notifyLog.length, 1)
}

// 4) DSH Desktop 后台:使用 Electron 原生 Notification,无需浏览器授权;所有类型都覆盖。
{
  const { exports, notifyLog } = createClient({ desktopHtml: true, permission: 'default', hasFocus: false })
  useToastHost(exports)
  const frames = [
    FRAME,
    { ...FRAME, id: 'f2', type: 'fail', title: '任务失败' },
    { ...FRAME, id: 'f3', type: 'goal', title: '目标完成' },
    { ...FRAME, id: 'f4', type: 'approval', title: '', summary: '工具请求执行', tokens: {}, sessionId: 's-4' },
    { ...FRAME, id: 'f5', type: 'question', title: '', summary: '需要回答', tokens: {}, sessionId: 's-5' },
    { ...FRAME, id: 'f6', type: 'switch', title: '建议切换新对话', summary: '缓存输入过高', tokens: {} },
    { ...FRAME, id: 'f7', type: 'plan', title: 'Token Plan 续费确认', summary: '是否已续费?', tokens: {}, sessionId: '' },
  ]
  for (const f of frames) assert.equal(exports.__notify.showNativeNotify(f, CFG), true, '后台发送 ' + f.type)
  assert.equal(notifyLog.length, frames.length)
  assert.ok(notifyLog[6].opts.body.includes('是否已续费?'))
  assert.ok(notifyLog[6].opts.body.includes('任务通知与消耗'))
  assert.equal(toastItems(exports).length, 0, '后台帧不进入应用内队列')
  // Token Plan 帧没有固定对话:点击只聚焦窗口,不随意跳转别的会话。
  const opened = []
  exports.__notify.showNativeNotify({ ...frames[6], id: 'f8' }, CFG, (f) => opened.push(f))
  assert.equal(exports.__notify.inAppNotifyTarget(frames[6]), null, 'Token Plan 帧没有对话导航目标')
}

// 4b) token 通知正文按短行排版:摘要 + 总量一行,明细一行,不重复成本/合计。
{
  const bgClient = () => createClient({ desktopHtml: true, hasFocus: false })
  const { exports } = bgClient()
  const base = {
    type: 'turn', title: '任务完成 · ¥0.7492',
    tokens: { cacheIn: 24474624, cacheOut: 65871, output: 48448, cacheWrite: 0, reasoning: 0 },
    total: 24588943, cost: 0.7492, currency: '¥',
  }
  const body = exports.__notify.nativeNotifyBody({ ...base, summary: '第 5 轮任务已完成' })
  assert.equal(body, [
    '第 5 轮任务已完成 · 24.59M tokens',
    '缓存输入 24.47M · 缓外输入 65,871 · 输出 48,448',
  ].join('\n'), '系统通知摘要、总量、明细各一行，不重复费用与合计')
  const legacy = exports.__notify.nativeNotifyBody({ ...base, summary: '第 5 轮任务已完成,本次消耗 24,588,943 tokens' })
  assert.equal(legacy, body, '旧宿主 summary 中的 token 总量不会重复进入新通知正文')
  const longBody = exports.__notify.nativeNotifyBody({
    ...base, type: 'fail', summary: '第 5 轮任务未完成：' + '很长的错误原因'.repeat(4),
  })
  const longLines = longBody.split('\n')
  assert.ok(longLines[0].startsWith('第 5 轮任务未完成') && !longLines[0].includes('tokens') && longLines[1].includes('tokens'), '摘要较长时把总量放到下一行，避免在 Windows 通知里被动折行')
  const allOn = { summary: true, cost: true, total: true, cacheIn: true, cacheOut: true, output: true, cacheWrite: true, reasoning: true }
  const selected = exports.__notify.nativeNotifyBody({
    ...base, summary: '第 5 轮任务已完成',
    tokens: { ...base.tokens, cacheWrite: 500, reasoning: 300 }, total: 24589743,
  }, { ...allOn, cacheOut: false, reasoning: false })
  assert.equal(selected, [
    '第 5 轮任务已完成 · 24.59M tokens',
    '缓存输入 24.47M · 输出 48,448',
    '缓存写入 500',
  ].join('\n'), '自定义内容只保留已勾选的非零分类')
  assert.equal(exports.__notify.nativeNotifyTitle(base, { ...allOn, cost: false }), '任务完成', '关闭费用后标题不再带金额')
  assert.equal(exports.__notify.nativeNotifyTitle(base, allOn), base.title, '费用开启时保留标题金额')
  assert.equal(exports.__notify.nativeNotifyBody({ ...base, summary: '第 5 轮任务已完成' }, {
    ...allOn, summary: false, total: false, cacheIn: false, cacheOut: false, output: false, cacheWrite: false, reasoning: false,
  }), '', '关闭全部正文内容时允许只显示通知标题')
  const bg = bgClient()
  assert.equal(bg.exports.__notify.showNativeNotify(
    { ...base, summary: '第 5 轮任务已完成', sessionId: 's-1' },
    { ...CFG, notifyTurnContent: { ...allOn, cost: false, summary: false, total: false, cacheOut: false, output: false, cacheWrite: false, reasoning: false } },
  ), true)
  assert.equal(bg.notifyLog.at(-1).title, '任务完成', '原生通知标题遵循费用选项')
  assert.equal(bg.notifyLog.at(-1).opts.body, '缓存输入 24.47M', '原生通知正文遵循内容选项')
}

// 5) 无 Notification API:前台仍可弹应用内通知;后台静默失败,不抛错、不影响主流程。
{
  const foreground = createClient({ desktopHtml: true, noNotify: true, hasFocus: true })
  useToastHost(foreground.exports)
  assert.equal(foreground.exports.__notify.notifyState(), 'unsupported')
  assert.equal(foreground.exports.__notify.showNativeNotify(FRAME, CFG), true, '无 Notification API 时前台应用内通知仍可用')
  assert.equal(toastItems(foreground.exports).length, 1)

  const background = createClient({ desktopHtml: true, noNotify: true, hasFocus: false })
  useToastHost(background.exports)
  assert.equal(background.exports.__notify.showNativeNotify(FRAME, CFG, undefined), false, '无 Notification API 时后台静默失败')
  assert.equal(background.notifyLog.length, 0)
}

// 6) 跨标签页去重保留:前台入队 / 后台系统通知都占用同一个 30 秒去重窗口。
{
  const store = new Map()
  const { exports, notifyLog } = createClient({ permission: 'granted', lsStore: store, hasFocus: false })
  useToastHost(exports)
  const frame = { ...FRAME, dedupeKey: 'dk1' }
  assert.equal(exports.__notify.showNativeNotify(frame, CFG, undefined), true)
  assert.equal(exports.__notify.showNativeNotify(frame, CFG, undefined), false, '30 秒内同帧不重发')
  assert.equal(notifyLog.length, 1)

  const fsStore = new Map()
  const fg = createClient({ permission: 'granted', hasFocus: true, lsStore: fsStore })
  useToastHost(fg.exports)
  const frame2 = { ...FRAME, id: 'fg1', dedupeKey: 'dk2' }
  assert.equal(fg.exports.__notify.showNativeNotify(frame2, CFG), true)
  assert.equal(fg.exports.__notify.showNativeNotify(frame2, CFG), false, '前台应用内通知同样去重')
  assert.equal(toastItems(fg.exports).length, 1)
}

// 7) 0.4.1 注册前台应用内通知层:shell.overlay 常驻、对话区红框位置、简洁现代圆角卡片 + 提示音与鼠标移动规则;旧顶部横幅仍不再注册。
assert.ok(SOURCE.includes("id: 'task-notice-toast'"), '注册前台应用内通知层')
assert.ok(SOURCE.includes('.tn-toast-layer{position:fixed;right:14px;bottom:27px;'), '应用内通知默认落在对话区右下角红框位置')
assert.ok(SOURCE.includes("querySelector('[data-session-panel]')") && SOURCE.includes("querySelector('[data-composer-card]')") && SOURCE.includes('function inAppToastBox()'), '通知位置与宽度跟随会话面板(环境卡片),底边跟随输入卡')
assert.ok(SOURCE.includes('border:2px solid var(--tn-t-ink)') && SOURCE.includes('border-radius:0') && SOURCE.includes('box-shadow:4px 4px 0 var(--tn-t-ink)'), '应用内通知使用全站纸面 / 墨线 / 直角 / 硬阴影的设计语言')
assert.ok(SOURCE.includes('font:700 17px/1.35') && SOURCE.includes('font:400 12.5px/1.55') && SOURCE.includes('-webkit-line-clamp:3') && !SOURCE.includes('tn-toast-kicker') && !SOURCE.includes('tn-toast-glyph'), '去掉 kicker / 色块,标题增大到 17px,正文行距与数字排版更舒适')
assert.ok(!SOURCE.includes('tn-toast-action{display:inline-flex') && SOURCE.includes('color:var(--tn-t-blue)}') && SOURCE.includes('margin-left:auto'), '蓝色矩形操作已去掉,改为轻量蓝色文字链接')
assert.ok(SOURCE.includes('pointer-events:none !important') && SOURCE.includes('max-width:100%;pointer-events:auto;'), '通知层穿透点击,只有卡片可点')
assert.ok(SOURCE.includes('IN_APP_TOAST_CLOSE_AFTER_MOVE_MS = 10000') && SOURCE.includes("addEventListener('mousemove'") && !SOURCE.includes('IN_APP_TOAST_MS'), '鼠标移动后 10 秒关闭通知;没有鼠标移动时不自动关闭')
assert.ok(SOURCE.includes('function playInAppNotifySound()') && SOURCE.includes('if (pushed) { playInAppNotifySound(); rememberNotified(); return true }'), '前台应用内通知需要提示音')
assert.ok(SOURCE.includes('@keyframes tn-toast-in') && SOURCE.includes('@keyframes tn-toast-out'), '仿系统弹窗的入场 / 退场动画')
assert.ok(SOURCE.includes('document.hasFocus()') && SOURCE.includes("document.visibilityState !== 'visible'"), '前台判据 = 页面可见 + 窗口有焦点')
assert.ok(SOURCE.includes('uiWorkspace') && SOURCE.includes('openSession(target.sessionId)'), '点击通知通过 uiWorkspace.openSession 切到对话')
assert.ok(SOURCE.includes('const activeSystemNotifications = new Set()') && SOURCE.includes('retainSystemNotification(notification)'), '系统通知对象由插件持有强引用，避免点击回调被 GC 丢掉')
assert.ok(SOURCE.includes("id: 'dsh-task-notice#taskNotice/revealDesktopWindow'") && SOURCE.includes('revealDesktopWindowFromClient'), '后台通知点击会请求宿主恢复并置顶 DSH 桌面窗口')
assert.ok(SOURCE.includes('showNativeNotify(frame, store.get().config || DEFAULT_CFG, openNotificationTarget, revealDesktopWindowFromClient)'), '通知点击链路同时接入会话跳转与宿主窗口唤起')
assert.ok(SOURCE.includes('modalCloseGuard.requestClose()'), '插件工作台打开时点击通知先关闭覆盖层,立刻露出目标对话')
assert.ok(!SOURCE.includes('task-notice-top-banner'), '不再注册顶部提示横幅')
assert.ok(!SOURCE.includes('TopBannerHost') && !SOURCE.includes('PlanPopup') && !SOURCE.includes('PopupHost'), '旧顶部横幅 / Token Plan 交互弹窗组件已删除')
assert.ok(!SOURCE.includes('playNotifyBeep'), '不再用页面 Web Audio 补提示音')
assert.ok(!SOURCE.includes('popupSeconds') && !SOURCE.includes('webNotifyBackgroundOnly'), '旧页内通知配置字段已清理')

// 8) 通知页文案随环境切换,设置页不再重复通知选项。
const props = () => ({
  hooks: { taskNotice: { get: () => ({ status: 'ready', health: { enabled: true }, config: { webNotify: true }, catalog: {} }), subscribe: () => () => {} } },
  api: new Proxy({}, { get: () => () => Promise.resolve(null) }),
})
{
  const web = createClient({ permission: 'default' })
  const webText = textOf(web.exports.__notifications(props()))
  assert.ok(webText.includes('Web Notifications'), 'web:说明后台走 Web Notifications')
  assert.ok(webText.includes('应用内通知'), 'web:说明前台走应用内通知')
  assert.ok(webText.includes('点击通知会立即切换到对应对话'), 'web:说明点击通知会切换对话')
  assert.ok(webText.includes('授权并开启'), 'web:未授权时提供授权按钮')
  assert.ok(!webText.includes('仅页面后台时发送') && !webText.includes('弹窗时长'), 'web:旧页内通知设置已移除')
  const webSettingsText = textOf(web.exports.__settings(props()))
  assert.ok(!webSettingsText.includes('任务完成提醒') && !webSettingsText.includes('桌面通知'), '设置页不再重复通知选项')

  const desktop = createClient({ desktopHtml: true, permission: 'default' })
  const desktopText = textOf(desktop.exports.__notifications(props()))
  assert.ok(desktopText.includes('Electron 原生通知'), 'desktop:说明后台走 Electron 原生通知')
  assert.ok(desktopText.includes('应用内通知') && desktopText.includes('点击通知会立即切换到对应对话'), 'desktop:说明前台应用内通知与点击切换')
  assert.ok(!desktopText.includes('授权并开启'), 'desktop:无需浏览器授权按钮')
  assert.ok(!desktopText.includes('仅页面后台时发送') && !desktopText.includes('接管'), 'desktop:无旧接管/仅后台提示')
}

// 9) 0.3.0 的独立 uiSession.sessionStatus 服务需动态订阅(不能把 0.2 的 uiSession 注入写死)。
assert.ok(SOURCE.includes("ctx.inject(['uiSession.sessionStatus']"), 'DSH 0.3 sessionStatus 动态注入存在')

// 10) DSH 0.3 的真实陷阱:未注入 uiSession.sessionStatus 时访问该 getter 会抛错;
// apply 必须用受保护的访问 + 动态注入继续走到 slots 注册,不能中途静默退出。
{
  const registered = []
  const components = new Map()
  const injectedSlots = []
  const openedSession = []
  const uiWorkspace = { openSession(id) { openedSession.push(id) } }
  let statusSubscriptions = 0
  const statusWatch = {
    getSnapshot() { return new Map() },
    subscribe(listener) { statusSubscriptions += 1; return () => {} },
  }
  const uiSession = {}
  Object.defineProperty(uiSession, 'sessionStatus', {
    get() { if (!injectedStatus) throw new Error('uiSession.sessionStatus was not injected'); return statusWatch },
  })
  Object.defineProperty(uiSession, 'pendingInteractions', {
    get() { throw new Error('legacy pendingInteractions unavailable on 0.3') },
  })
  let injectedStatus = false
  const taskNotice = {
    getHealth: async () => ({ ok: true, value: { enabled: true } }),
    getConfig: async () => ({ ok: true, value: { ...CFG } }),
    getPriceCatalog: async () => ({ ok: true, value: {} }),
    revealDesktopWindow: async () => ({ ok: true, value: { revealed: true } }),
    subscribeNotifications() {
      return { [Symbol.asyncIterator]() { return { next: () => new Promise(() => {}) } } }
    },
  }
  const slots = {
    inject(name, callback) { injectedSlots.push(name); return callback() },
    register(options, component) { registered.push(options.id); components.set(options.id, component); return () => {} },
  }
  const ctx = {
    remote: { async $mount() { return () => {} } },
    get(name) {
      if (name === 'remote.taskNotice') return taskNotice
      if (name === 'uiSession') return uiSession
      if (name === 'uiWorkspace') return uiWorkspace
      if (name === 'sessions') return { list: { getSnapshot: () => ({ items: [] }) } }
      if (name === 'slots') return slots
      return undefined
    },
    effect(fn) { return fn() },
    on() { return () => {} },
    inject(deps, callback) {
      assert.ok(deps.includes('uiSession.sessionStatus'))
      injectedStatus = true
      callback({
        get(name) { return name === 'uiSession.sessionStatus' ? statusWatch : ctx.get(name) },
        effect(fn) { return ctx.effect(fn) },
      })
      return { dispose() {} }
    },
  }
  const { exports } = createClient({ desktopHtml: true })
  await exports.apply(ctx)
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.equal(statusSubscriptions, 1, 'DSH 0.3:动态注入后订阅 sessionStatus')
  assert.ok(registered.includes('task-notice-entry'), '读取会抛错的 sessionStatus 后仍继续注册页脚入口')
  assert.ok(registered.includes('task-notice-toast'), '注册前台应用内通知层')
  assert.ok(!registered.includes('task-notice'), '不再注册设置分节入口')
  assert.ok(!registered.includes('task-notice-launch'), '不再注册设置页保底入口')
  assert.ok(!injectedSlots.includes('settings.section') && !injectedSlots.includes('settings.general.item'), '不再向 DSH 设置页面注入任何入口')
  assert.ok(injectedSlots.includes('shell.overlay'), '应用内通知层注册到 shell.overlay 帧级浮层')

  // 真实 apply 的 api.openNotificationTarget → 官方 uiWorkspace.openSession(sessionId)。
  const toastHost = components.get('task-notice-toast')
  const toastApi = toastHost({}).props.api
  assert.equal(exports.__notify.inAppNotifications.isHostReady(), true, '通知层注册成功后启用应用内通知')
  assert.equal(toastApi.openNotificationTarget({ type: 'turn', sessionId: 'conv-42' }), true)
  assert.deepEqual(openedSession, ['conv-42'], '点击通知用帧的 sessionId 调用 uiWorkspace.openSession')
  assert.equal(toastApi.openNotificationTarget({ type: 'plan', sessionId: '' }), false, '没有会话的通知不调用 openSession')
  assert.deepEqual(openedSession, ['conv-42'])
  assert.equal((await toastApi.revealDesktopWindow()).revealed, true, '客户端可请求宿主唤起桌面窗口')

  // 新侧栏入口：官方 wide=true 用整行按钮；无 wide 的旧宿主/折叠轨道退化为图标。
  const renderEntry = (props) => {
    const wrapper = components.get('task-notice-entry')
    const element = wrapper(props)
    return element.type(element.props)
  }
  const wideEntry = renderEntry({ wide: true })
  assert.equal(wideEntry.props.className, 'tn-foot-row wide')
  assert.ok(textOf(wideEntry).includes('任务通知与消耗'), 'wide 模式显示可读标签')
  const compactEntry = renderEntry({})
  assert.equal(compactEntry.props.className, 'tn-foot-row compact')
  assert.equal(textOf(compactEntry), '', '无 wide 属性时不渲染标签，兼容旧宿主布局')
  let hasIcon = false
  walk(wideEntry, (n) => { if (n.props && n.props.className === 'tn-foot-icon') hasIcon = true })
  assert.ok(hasIcon, '宽侧栏使用单色线性图标')
  assert.ok(!SOURCE.includes('tn-foot-mark') && !SOURCE.includes('tn-foot-arrow'), '侧栏入口不含自定义 LOGO 或箭头')
}

// 10b) DSH 0.3.0 实际同时存在 pendingInteractions 与异步注入的 sessionStatus。
// pendingInteractions 的值是交互本身，不是 SessionStatus 记录；两种快照不能套用同一层取值。
{
  const { exports, notifyLog } = createClient({ desktopHtml: true, hasFocus: false })
  const openedSession = []
  const uiWorkspace = { openSession(id) { openedSession.push(id) } }
  let currentPending = new Map()
  let injectedStatus = false
  const pendingListeners = new Set()
  const statusListeners = new Set()
  const pendingObservable = {
    getSnapshot: () => currentPending,
    subscribe(listener) { pendingListeners.add(listener); return () => pendingListeners.delete(listener) },
  }
  const statusWatch = {
    getSnapshot: () => new Map([...currentPending].map(([sid, pendingInteraction]) => [sid, {
      running: true, pendingInteraction, completionUnread: false, completionFailed: false,
    }])),
    subscribe(listener) { statusListeners.add(listener); return () => statusListeners.delete(listener) },
  }
  const uiSession = { pendingInteractions: pendingObservable }
  Object.defineProperty(uiSession, 'sessionStatus', {
    get() { if (!injectedStatus) throw new Error('uiSession.sessionStatus was not injected'); return statusWatch },
  })
  const taskNotice = {
    getHealth: async () => ({ ok: true, value: { enabled: true } }),
    getConfig: async () => ({ ok: true, value: { ...CFG } }),
    getPriceCatalog: async () => ({ ok: true, value: {} }),
    subscribeNotifications() {
      return { [Symbol.asyncIterator]() { return { next: () => new Promise(() => {}) } } }
    },
  }
  const slots = { inject(name, callback) { return callback() }, register() { return () => {} } }
  const ctx = {
    remote: { async $mount() { return () => {} } },
    get(name) {
      if (name === 'remote.taskNotice') return taskNotice
      if (name === 'uiSession') return uiSession
      if (name === 'uiWorkspace') return uiWorkspace
      if (name === 'sessions') return { list: { getSnapshot: () => ({ items: [] }) } }
      if (name === 'slots') return slots
      return undefined
    },
    effect(fn) { return fn() },
    on() { return () => {} },
    inject(deps, callback) {
      if (deps.includes('uiSession.sessionStatus')) {
        // 真实 Cordis 的子 fiber 会在微任务中启动；此前的 legacy 绑定已经占住 pendingBound。
        Promise.resolve().then(() => callback({
          get(name) {
            if (name === 'uiSession.sessionStatus') { injectedStatus = true; return statusWatch }
            return ctx.get(name)
          },
          effect(fn) { return ctx.effect(fn) },
        }))
      }
      return { dispose() {} }
    },
  }
  await exports.apply(ctx)
  await new Promise((resolve) => setTimeout(resolve, 0))
  currentPending = new Map([
    ['s1', { key: 'approval:1', kind: 'approval', sessionId: 's1', toolName: 'cua_run_code', reason: '需要屏幕访问权限', callId: 'call-1' }],
    ['s2', { key: 'question:s2:call-2', kind: 'question', sessionId: 's2', questions: [{ id: 'q1', header: '方案选择', question: '选择哪个方案？' }] }],
  ])
  for (const listener of [...pendingListeners, ...statusListeners]) listener()
  assert.equal(notifyLog.length, 2, 'DSH 0.3: pendingInteractions 与 sessionStatus 两种快照都能发出权限/问答通知')
  assert.deepEqual(notifyLog.map((n) => n.title), ['需要授权', '需要你回答'])
  assert.ok(notifyLog[0].opts.body.includes('需要屏幕访问权限'))
  assert.ok(notifyLog[1].opts.body.includes('选择哪个方案'))
  // 操作提醒帧从 sessionStatus / pendingInteractions 的 sessionId 生成:点击立即切到该会话。
  notifyLog[0].onclick()
  notifyLog[1].onclick()
  assert.deepEqual(openedSession, ['s1', 's2'], '点击权限 / 提问通知切到对应会话')
}

// 11) 新插件窗口：无 Logo 的侧栏工作台、内部滚动区、可点击退出键和 Esc 快捷键。
assert.ok(/\.tn-window\{[^}]*width:min\(1280px,100%\)/.test(SOURCE), '插件窗口保持最大宽度 1280px')
assert.ok(SOURCE.includes('.tn-window *,.tn-exit-card *{box-sizing:border-box}') && SOURCE.includes('.tn-window input[type=checkbox]{flex:none}'), '工作台使用 border-box 防止内容横向溢出，并避免长文案压扁复选框')
assert.ok(/\.tn-window\{[^}]*height:min\(880px,calc\(100dvh/.test(SOURCE), '插件窗口限制最大高度 880px 并适配视口')
assert.ok(SOURCE.includes('className: \'tn-window\''), '插件页面使用独立 tn-window 容器')
assert.ok(SOURCE.includes("'aria-modal': 'true'"), '插件窗口声明模态语义')
assert.ok(SOURCE.includes("React.createElement(statsPage, { onClose })"), '整页入口把关闭回调交给工作台组件')
assert.ok(SOURCE.includes('className: \'tn-workbench\'') && SOURCE.includes('className: \'tn-rail\'') && SOURCE.includes('className: \'tn-nav\''), '弹窗态使用左侧导航 + 右侧内容工作台')
assert.ok(SOURCE.includes('className: \'tn-window-body\'') && SOURCE.includes('className: \'tn-content\''), '内容位于独立滚动区')
assert.ok(SOURCE.includes('className: \'tn-exit-btn\'') && SOURCE.includes('autoFocus: true'), '侧栏底部包含自动聚焦的退出键')
assert.ok(SOURCE.includes("t('exitButton')") && SOURCE.includes("'ESC'"), '退出键同时显示文案和快捷键')
assert.ok(/\.tn-exit-key\{[^}]*box-sizing:border-box;height:20px;padding:3px 5px 0 7px;border:1px solid currentColor/.test(SOURCE), '退出键 ESC 方框 flex 居中（10px/600；3px 上内边距抵消 Bahnschrift 字形上偏）')
assert.ok(!SOURCE.includes('tn-window-mark') && !SOURCE.includes('tn-window-head') && !SOURCE.includes('tn-exit-mark'), '已移除 Logo 与旧顶部头部')
assert.ok(!SOURCE.includes('tn-page-close'), '旧的全屏固定关闭按钮已移除')
assert.ok(SOURCE.includes("t('navExplore')") && SOURCE.includes("t('navManage')"), '侧栏导航按查看 / 管理分组')
assert.ok(/\.tn-nav-item\{[^}]*align-items:center;gap:11px;width:100%/.test(SOURCE) && !/\.tn-nav-item\{[^}]*justify-content:center/.test(SOURCE), '图标只原位替换序号，导航项左对齐与竖向居中保持原样')
assert.ok(SOURCE.includes('const NAV_ICON_SHAPES =') && SOURCE.includes('.tn-nav-icon svg{') && !SOURCE.includes('tn-nav-index'), '侧栏导航使用六枚自绘线性图标替代纯数字序号')
assert.ok(SOURCE.includes('tn-metrics-6') && SOURCE.includes('tn-metrics-3'), '汇总数字收拢为指标带')
assert.ok(SOURCE.includes('tn-help') && SOURCE.includes("helpEl(t('ratioHint'))") && SOURCE.includes("helpEl(t('planBreakHint'))"), '长说明收进可展开的帮助条')
assert.ok(SOURCE.includes("className: 'tn-card2' + (isExp ? ' open' : '')"), '价格模型卡片默认折叠、可展开编辑')
assert.ok(SOURCE.includes('className: \'tn-nav-item\' + (view === p.id ? \' active\' : \'\')') && SOURCE.includes("'aria-current'"), '侧栏导航标出当前页面')
assert.ok(SOURCE.includes("className: 'tn-settings-grid'"), '设置页使用双列配置网格')
assert.ok(SOURCE.includes('@media (max-width:980px){.tn-workbench{flex-direction:column}'), '窄屏断点把侧栏和主内容改为上下排列')
assert.ok(SOURCE.includes('setQueryNonce') && SOURCE.includes('seq !== statsReq.current') && SOURCE.includes('seq !== analysisReq.current'), '范围查询只采纳最后一次请求，自定义日期点查询才生效')
assert.ok(SOURCE.includes('data.entriesError') && SOURCE.includes("t('retry')"), '今日明细失败单独提示并可重试')
assert.ok(SOURCE.includes("className: 'tn-widget-open'") && SOURCE.includes("'aria-pressed':"), '工具箱卡片提供键盘可达入口和开关状态语义')
assert.ok(SOURCE.includes("stroke: s.seam ? 'none'") && SOURCE.includes('seam: true'), '单模型整圆不描径向接缝')
assert.ok(SOURCE.includes("className: 'tn-legend-name tn-link-btn'") && SOURCE.includes("'aria-expanded': otherOpen"), '分析页「其它」图例是带展开状态的按钮')
assert.ok(SOURCE.includes('function confirmDiscardUnsaved(onDiscard)') && !SOURCE.includes("t('exitPromptAuto'") && SOURCE.includes("card.setAttribute('role', 'dialog')") && SOURCE.includes('keep.focus()'), '未保存更改的离开确认层不再提供隐式保存，有对话框语义并聚焦主按钮')
assert.ok(SOURCE.includes("exitPromptKeep: '保留更改'") && SOURCE.includes("keep.className = 'tn-btn tn-exit-primary'") && SOURCE.includes('.tn-exit-card .tn-exit-actions .tn-exit-primary{'), '离开确认的主按钮为黄色「保留更改」，放弃更改降为描边次按钮')
assert.ok(SOURCE.includes('.tn-foot-row.wide{') && SOURCE.includes('.tn-foot-row.compact .tn-foot-btn{'), '侧栏入口具备 wide / compact 双布局')
assert.ok(SOURCE.includes("border-radius:var(--dsw-radius-md") && SOURCE.includes("var(--dsw-alias-interactive-bg-hover"), '侧栏入口使用 DSH 宿主圆角与 hover token')
assert.ok(SOURCE.includes("color:var(--dsw-alias-label-primary,currentColor)") && SOURCE.includes('background:transparent'), '侧栏入口使用宿主前景色且默认透明底，不是彩色插件按钮')

// 11b) 渲染整页工作台：确认八项导航、分组、退出键均存在，且没有 Logo 元素。
{
  const { exports } = createClient({ desktopHtml: true })
  const tree = exports.__stats({ ...props(), onClose() {} })
  const text = textOf(tree)
  for (const label of ['查看', '管理', '今日消耗', '消耗统计', '使用分析', '价格编辑', '工具箱', '通知', 'Token Plan', '设置', '退出']) {
    assert.ok(text.includes(label), '整页工作台缺少文案: ' + label)
  }
  let rail = 0
  let navItems = 0
  let navIcons = 0
  let logo = 0
  walk(tree, (n) => {
    const cls = String((n.props && n.props.className) || '')
    if (cls === 'tn-rail') rail += 1
    if (cls.split(' ').includes('tn-nav-item')) navItems += 1
    if (cls === 'tn-nav-icon' && (n.children || []).some((c) => c && c.type === 'svg')) navIcons += 1
    if (/tn-window-mark|tn-exit-mark|tn-rail-logo/.test(cls)) logo += 1
  })
  assert.equal(rail, 1, '存在一个左侧导航栏')
  assert.equal(navItems, 8, '八项主导航齐全')
  assert.equal(navIcons, 8, '八项主导航都渲染了自绘 SVG 图标')
  assert.equal(logo, 0, '工作台不渲染任何 Logo 标记')
}

console.log('OK: 通知与包豪斯 UI 自检通过(前台应用内 / 后台 Windows / 点击切对话、退出键、窗口限幅、侧栏 wide/compact)')
