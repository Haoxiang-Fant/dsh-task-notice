/**
 * 自检:Windows 系统通知环境分派、无页内通知,以及包豪斯工作台窗口 /
 * 退出键 / 侧栏 wide·compact 入口布局。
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
    constructor(title, opts) { log.push({ title, opts }) }
    close() {}
    onclick = null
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
    '    exports.__notify = { RUNTIME, showNativeNotify, notifyState, requestNotifyPermission, NATIVE_NOTIFY }\n'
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
const FRAME = { id: 'f1', type: 'turn', title: '任务完成 · ¥0.1', summary: 'ok', tokens: { cacheIn: 1, cacheOut: 2, output: 3 }, total: 6, cost: 0.1 }

// 1) 浏览器环境:Web Notifications API;前台也发送(不再由页内弹窗兜底);未授权不发送。
{
  const { exports, notifyLog } = createClient({ permission: 'granted', visibility: 'visible' })
  assert.equal(exports.__notify.RUNTIME, 'web', '无桌面信号 → web')
  assert.equal(exports.__notify.notifyState(), 'granted')
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG), true, 'web 已授权且页面在前台:发送系统通知')
  assert.equal(notifyLog.length, 1)
  assert.equal(notifyLog[0].title, FRAME.title)
  assert.equal(notifyLog[0].opts.requireInteraction, true)

  const denied = createClient({ permission: 'denied' })
  assert.equal(denied.exports.__notify.showNativeNotify(FRAME, CFG), false, 'web 未授权:不发送')
  assert.equal(denied.notifyLog.length, 0)

  const hiddenCfg = createClient({ permission: 'granted', visibility: 'hidden' })
  hiddenCfg.exports.__notify.showNativeNotify(FRAME, { ...CFG, webNotifyBackgroundOnly: true })
  assert.equal(hiddenCfg.notifyLog.length, 1, '旧配置中的“仅后台发送”不再屏蔽通知')

  const off = createClient({ permission: 'granted' })
  assert.equal(off.exports.__notify.showNativeNotify(FRAME, { ...CFG, webNotify: false }), false, '总开关关闭时不发送')
}

// 2) DSH Desktop:两个识别判据都命中,走 DSH 内置 Electron Notification,无需浏览器授权。
for (const [label, env] of [
  ['html[data-platform]', { desktopHtml: true, permission: 'default' }],
  ['window.dshDesktop', { dshDesktop: { shortcuts: {}, deviceInfo() {} }, permission: 'denied' }],
]) {
  const { exports, notifyLog } = createClient({ ...env, visibility: 'visible' })
  assert.equal(exports.__notify.RUNTIME, 'desktop', label + ' → desktop')
  assert.equal(exports.__notify.notifyState(), 'granted', label + ': 不查询浏览器站点权限')
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG), true, label + ': 前台、无浏览器授权也发送原生系统通知')
  assert.equal(notifyLog.length, 1)
  assert.equal(notifyLog[0].opts.requireInteraction, true)
  assert.equal(notifyLog[0].opts.silent, false)
}

// 3) 桌面壳即使将来带同名桥,也不再让位/重复判断:本插件只使用原生通知通道。
{
  const { exports, notifyLog } = createClient({ desktopHtml: true, dshDesktop: { notifications: { show() { throw new Error('must not be called') } } }, permission: 'default' })
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG), true)
  assert.equal(notifyLog.length, 1, '不调用未定义的桌面壳通知桥')
}

// 4) 系统通知覆盖所有类型:turn/fail/goal/approval/question/switch/plan。
{
  const { exports, notifyLog } = createClient({ desktopHtml: true })
  const frames = [
    FRAME,
    { ...FRAME, id: 'f2', type: 'fail', title: '任务失败' },
    { ...FRAME, id: 'f3', type: 'goal', title: '目标完成' },
    { ...FRAME, id: 'f4', type: 'approval', title: '', summary: '工具请求执行', tokens: {} },
    { ...FRAME, id: 'f5', type: 'question', title: '', summary: '需要回答', tokens: {} },
    { ...FRAME, id: 'f6', type: 'switch', title: '建议切换新对话', summary: '缓存输入过高', tokens: {} },
    { ...FRAME, id: 'f7', type: 'plan', title: 'Token Plan 续费确认', summary: '是否已续费?', tokens: {} },
  ]
  for (const f of frames) assert.equal(exports.__notify.showNativeNotify(f, CFG), true, '发送 ' + f.type)
  assert.equal(notifyLog.length, frames.length)
  assert.ok(notifyLog[6].opts.body.includes('是否已续费?'))
  assert.ok(notifyLog[6].opts.body.includes('任务通知与消耗'))
}

// 5) 无 Notification API:静默失败,不抛错、不影响主流程。
{
  const { exports, notifyLog } = createClient({ desktopHtml: true, noNotify: true })
  assert.equal(exports.__notify.notifyState(), 'unsupported')
  assert.equal(exports.__notify.showNativeNotify(FRAME, CFG), false)
  assert.equal(notifyLog.length, 0)
}

// 6) 跨标签页去重保留。
{
  const store = new Map()
  const { exports, notifyLog } = createClient({ permission: 'granted', lsStore: store })
  const frame = { ...FRAME, dedupeKey: 'dk1' }
  assert.equal(exports.__notify.showNativeNotify(frame, CFG), true)
  assert.equal(exports.__notify.showNativeNotify(frame, CFG), false, '30 秒内同帧不重发')
  assert.equal(notifyLog.length, 1)
}

// 7) 页内通知已彻底移除:不注册 shell.overlay 弹窗/横幅,也不再有弹窗时长/仅后台字段。
assert.ok(!SOURCE.includes('task-notice-popup'), '不再注册页内通知弹窗层')
assert.ok(!SOURCE.includes('task-notice-top-banner'), '不再注册顶部提示横幅')
assert.ok(!SOURCE.includes('PopupHost') && !SOURCE.includes('TopBannerHost') && !SOURCE.includes('PlanPopup'), '页内通知组件已删除')
assert.ok(!SOURCE.includes('playNotifyBeep'), '不再用页面 Web Audio 补提示音')
assert.ok(!SOURCE.includes('popupSeconds') && !SOURCE.includes('webNotifyBackgroundOnly'), '旧页内通知配置字段已清理')

// 8) 设置页文案随环境切换,且没有页内弹窗/仅后台/接管提示。
const props = () => ({
  hooks: { taskNotice: { get: () => ({ status: 'ready', health: { enabled: true }, config: { webNotify: true }, catalog: {} }), subscribe: () => () => {} } },
  api: new Proxy({}, { get: () => () => Promise.resolve(null) }),
})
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
{
  const web = createClient({ permission: 'default' })
  const webText = textOf(web.exports.__settings(props()))
  assert.ok(webText.includes('浏览器环境:通过 Web Notifications API'), 'web:显示浏览器环境通道')
  assert.ok(webText.includes('授权并开启'), 'web:未授权时提供授权按钮')
  assert.ok(!webText.includes('仅页面后台时发送') && !webText.includes('弹窗时长'), 'web:旧页内通知设置已移除')

  const desktop = createClient({ desktopHtml: true, permission: 'default' })
  const desktopText = textOf(desktop.exports.__settings(props()))
  assert.ok(desktopText.includes('DSH Desktop:自动调用 Electron 原生 Notification API'), 'desktop:显示 Electron 原生通道')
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
  assert.ok(registered.includes('task-notice'), '仍注册设置分节')
  assert.ok(registered.includes('task-notice-launch'), '仍注册设置页保底入口')
  assert.ok(injectedSlots.every((name) => name !== 'shell.overlay'), '不向 shell.overlay 注册任何页内通知层')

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
assert.ok(SOURCE.includes('function confirmDiscardUnsaved(onDiscard)') && !SOURCE.includes("t('exitPromptAuto'") && SOURCE.includes("card.setAttribute('role', 'dialog')") && SOURCE.includes('keep.focus()'), '未保存更改的离开确认层不再提供隐式保存，有对话框语义并聚焦「继续编辑」')
assert.ok(SOURCE.includes('.tn-foot-row.wide{') && SOURCE.includes('.tn-foot-row.compact .tn-foot-btn{'), '侧栏入口具备 wide / compact 双布局')
assert.ok(SOURCE.includes("border-radius:var(--dsw-radius-md") && SOURCE.includes("var(--dsw-alias-interactive-bg-hover"), '侧栏入口使用 DSH 宿主圆角与 hover token')
assert.ok(SOURCE.includes("color:var(--dsw-alias-label-primary,currentColor)") && SOURCE.includes('background:transparent'), '侧栏入口使用宿主前景色且默认透明底，不是彩色插件按钮')

// 11b) 渲染整页工作台：确认六项导航、分组、退出键均存在，且没有 Logo 元素。
{
  const { exports } = createClient({ desktopHtml: true })
  const tree = exports.__stats({ ...props(), onClose() {} })
  const text = textOf(tree)
  for (const label of ['查看', '管理', '今日消耗', '消耗统计', '使用分析', '价格编辑', '工具箱', '设置', '退出']) {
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
  assert.equal(navItems, 6, '六项主导航齐全')
  assert.equal(navIcons, 6, '六项主导航都渲染了自绘 SVG 图标')
  assert.equal(logo, 0, '工作台不渲染任何 Logo 标记')
}

console.log('OK: 系统通知与包豪斯 UI 自检通过(环境选路、无页内通知、退出键、窗口限幅、侧栏 wide/compact)')
