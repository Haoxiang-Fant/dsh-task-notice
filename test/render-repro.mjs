/**
 * 0.4.0 渲染复现台(轻量):不依赖真实 React/DOM,用最小 stub 直接执行
 * client.js 的纯派生函数与各分节组件的首屏渲染,捕获引用错误 / 结构错误。
 *
 *  - analysisViewOf:使用分析页的派生数据(饼图分块 / 配色 / 其它合并 / 外圈);
 *  - AnalysisSection / TodaySection / StatsSection / TokenPlanKeyManageSection:
 *    stub hooks 渲染(含「分析数据已就绪」等变体);
 *  - 断言「按次调用回本提示」只出现一次、累计口径 / 连续订阅 /
 *    周期编辑器 / 订阅合并控件都在渲染树里(0.4.0)。
 *
 *   node test/render-repro.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const CLIENT = path.join(here, '..', 'lib', 'client.js')
const SOURCE = fs.readFileSync(CLIENT, 'utf8')

// ── stub React / DOM ─────────────────────────────────────────────────────────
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
const docStub = {
  createElement: elementStub,
  createElementNS: elementStub,
  documentElement: elementStub(),
  body: elementStub(),
  head: elementStub(),
  visibilityState: 'visible',
  addEventListener() {}, removeEventListener() {},
  querySelector() { return null }, querySelectorAll() { return [] },
  getElementById() { return null },
}
class CustomEventStub { constructor(type, init) { this.type = type; this.detail = init && init.detail } }

/** 编译一份 client.js(可对源码做测试变体替换),返回 bundle 导出。 */
function createClient(transform) {
  const source = transform ? transform(SOURCE) : SOURCE
  let loaderOpts = null
  const sandbox = {
    window: {
      __ModuleLoader__: { load(opts) { loaderOpts = opts } },
      addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true },
      setInterval: () => 0, clearInterval() {}, setTimeout: () => 0, clearTimeout() {},
      location: { href: 'http://localhost/' },
      matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
      AudioContext: class {
        constructor() { this.destination = {} }
        createOscillator() { return { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {} }, type: '' } }
        createGain() { return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } } }
        close() {}
      },
      Notification: class { static permission = 'denied'; static requestPermission() { return Promise.resolve('denied') } },
      localStorage: { getItem() { return null }, setItem() {}, removeItem() {} },
    },
    document: docStub,
    navigator: { language: 'zh-CN' },
    console,
    setTimeout, clearTimeout, setInterval, clearInterval,
    CustomEvent: CustomEventStub,
    require: (name) => (name === 'react' ? ReactStub : {}),
    Notification: class { static permission = 'denied'; static requestPermission() { return Promise.resolve('denied') } },
    URL, URLSearchParams, Intl, Math, Date, JSON, Map, Set, Promise, Number, String, Array, Object, Error, RegExp, Boolean, Symbol,
  }
  sandbox.globalThis = sandbox
  sandbox.self = sandbox
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox, { filename: CLIENT })
  assert.ok(loaderOpts !== null, 'client bundle 未注册 __ModuleLoader__')
  const exports = loaderOpts.factory(sandbox.require)
  assert.ok(exports && typeof exports.apply === 'function', 'client bundle 无 apply 导出')
  return exports
}

const LAYOUT = (src) => src.replace(
  '    exports.apply = apply',
  '    exports.__components = { StatsSection, TodaySection, AnalysisSection, TokenPlanKeyManageSection, TokenPlanPage, NotificationsSection, SettingsSection, PricingSection }\n    exports.__analysisViewOf = analysisViewOf\n    exports.__wheelSnapTarget = wheelSnapTarget\n    exports.__actualTotalOfAnalysis = actualTotalOfAnalysis\n    exports.__actualSpendMapsOf = actualSpendMapsOf\n    exports.__actualAmountDiffers = actualAmountDiffers\n    exports.__mergePlanForKeep = mergePlanForKeep\n    exports.__fmt = fmt\n    exports.__helpEl = helpEl\n    exports.__HelpTip = HelpTip\n    exports.__ChartTip = ChartTip\n    exports.__rangeBounds = rangeBounds\n    exports.__cycleEditBoundaryMs = cycleEditBoundaryMs\n    exports.__chartTipPosition = chartTipPosition\n    exports.__tipPlacement = tipPlacement\n    exports.__createDataTipLayer = createDataTipLayer\n    exports.__cycleTimelineOf = cycleTimelineOf\n    exports.__planCycleViewsOf = planCycleViewsOf\n    exports.__cycleTimelineTokenCountsOf = cycleTimelineTokenCountsOf\n    exports.__cycleTimelineHeatOf = cycleTimelineHeatOf\n    exports.__cycleTimelineHeatDays = cycleTimelineHeatDays\n    exports.__renderCycleTimelineHeat = renderCycleTimelineHeat\n    exports.apply = apply',
)
const base = createClient(LAYOUT)
assert.ok(base.__analysisViewOf, '缺少 analysisViewOf')
{
  const original = new Date(2026, 11, 17, 15, 3, 39, 400).getTime()
  assert.equal(base.__cycleEditBoundaryMs('2026-12-17T15:03', original), original, '未改周期时间时不丢失秒 / 毫秒')
  assert.equal(base.__cycleEditBoundaryMs('2026-12-17T15:04', original), new Date(2026, 11, 17, 15, 4).getTime(), '改动周期时间时按新输入计算')
}
const { StatsSection, TodaySection, AnalysisSection, TokenPlanKeyManageSection, TokenPlanPage, NotificationsSection, SettingsSection, PricingSection } = base.__components
const analysisViewOf = base.__analysisViewOf

{
  const targets = [100, 400, 1000]
  assert.equal(base.__wheelSnapTarget(300, targets, 100), 400, '标题对齐点下方 100px 内可吸附')
  assert.equal(base.__wheelSnapTarget(299, targets, 100), null, '标题对齐点下方超过 100px 不吸附')
  assert.equal(base.__wheelSnapTarget(600, targets, 100), 400, '标题对齐点上方 200px 内可吸附')
  assert.equal(base.__wheelSnapTarget(601, targets, 100), null, '标题对齐点上方超过 200px 不吸附')
  assert.equal(base.__wheelSnapTarget(100, targets, 100), null, '已吸附过的对齐点不再重复吸附')
  assert.equal(base.__wheelSnapTarget(350, targets, 100), 400, '吸附下侧范围应为上侧的一半')
}

// 千位分隔符：调用次数等无单位整数与带 K/M 单位的 token 整数部分都分组。
assert.equal(base.__fmt(3646), '3,646')
assert.equal(base.__fmt(6138000), '6,138K')
assert.equal(base.__fmt(2662000), '2,662K')
assert.equal(base.__fmt(1234567), '1,235K')
assert.equal(base.__fmt(970100000), '970.1M')
assert.equal(base.__fmt(-6138000), '-6,138K')

// ── 1) analysisViewOf:合成分析数据(含按次 / 其它合并 / 官方价)──────────────
const analysis = {
  fromMs: Date.now() - 30 * 86400000,
  toMs: Date.now(),
  currency: '¥',
  models: [
    { key: 'p1', model: 'm-big', provider: 'p1', calls: 10, tokens: 1000, cost: 500, actualCost: 300, officialCost: 600 },
    { key: 'p1', model: 'm-mid', provider: 'p1', calls: 5, tokens: 500, cost: 100, actualCost: 100, officialCost: 100 },
    { key: 'p2', model: 'm-small', provider: 'p2', calls: 2, tokens: 100, cost: 30, actualCost: 30, officialCost: 40 },
    { key: 'p2', model: 'm-percall', provider: 'p2', calls: 3, tokens: 50, cost: 20, actualCost: 12, officialCost: 25 },
  ],
  keys: [],
  rankings: [],
  perCallModels: [{ key: 'p2', model: 'm-percall', provider: 'p2', brand: 'P2', calls: 3, tokens: 50, tokenCost: 20, callCost: 12 }],
  daily: [
    { date: '2026-10-13', ts: Date.now() - 86400000, tokens: 600, cost: 200, models: [{ key: 'p1', model: 'm-big', tokens: 600, cost: 200, planWeighted: false, pending: false }] },
    { date: '2026-10-14', ts: Date.now(), tokens: 1050, cost: 450, models: [{ key: 'p1', model: 'm-big', tokens: 400, cost: 300, planWeighted: false, pending: false }, { key: 'p2', model: 'm-percall', tokens: 50, cost: 20, planWeighted: false, pending: false }] },
  ],
  maxDailyCost: 450,
}
const providers = [{ id: 'p1', displayName: 'Provider 1', keyEnv: 'P1', models: [{ id: 'm-big', name: 'Big' }] }]
const view = analysisViewOf(analysis, false, { pricing: { currency: '¥' }, providers }, {})
assert.equal(view.perCallModels.length, 1, '按次模型应透传')
// totalCost=650:占比 <10%(65)的 m-small(30) 与 m-percall(20) 合并为「其它」
assert.equal(view.otherRows.length, 2, '小额模型合并为其它')
assert.ok(view.otherModel !== null && view.otherModel.other === true, '其它条目存在')
assert.equal(view.pieModels.length, 3, '饼图模型数 = 2 个独立 + 其它')
assert.equal(view.slices.length, 3, '饼图分块数')
assert.equal(new Set(view.slices.map((s) => s.color)).size, view.slices.length, '饼图分块颜色不得重复')
assert.ok(view.totalCost > 0 && view.officialTotal > 0, '金额合计 > 0')
assert.ok(view.actualTotal >= 0 && Number.isFinite(view.savedAmount) && Number.isFinite(view.lossAmount), '金额算术有限')
assert.equal(view.actualTotal, 442, '实际金额合计由分析结果逐模型相加')
assert.equal(view.officialTotal, 765, '原价金额合计由分析结果逐模型相加')
assert.equal(view.savedAmount, 323, '节省金额 = 原价 - 实际金额')
assert.equal(view.lossAmount, 0, '原价高于实际金额时无亏损')
assert.equal(view.colorOf({ key: 'p2', model: 'm-percall' }), view.colorOf({ key: 'p2', model: 'm-percall' }), '同一条目配色稳定')
assert.notEqual(view.colorOf({ key: 'p1', model: 'm-big' }), view.colorOf({ key: 'p1', model: 'm-mid' }), '不同条目配色不同')
const view2 = analysisViewOf(analysis, true, { pricing: { currency: '¥' }, providers }, {})
assert.equal(view2.otherSlices.length, 2, '展开「其它」后的下钻分块数')
assert.equal(new Set(view2.otherSlices.map((s) => s.color)).size, 2, '下钻分块颜色互不相同')
assert.equal(analysisViewOf(null, false, null, null).perCallModels.length, 0, '空数据安全')
assert.equal(base.__actualTotalOfAnalysis(analysis), 442, '真实消费金额合计 = 各模型 actualCost 之和(与使用分析实际金额同口径)')
assert.equal(base.__actualTotalOfAnalysis({ models: [{ cost: 3 }, { cost: 4 }] }), 7, '缺少 actualCost 时回退模型 cost')
assert.equal(base.__actualTotalOfAnalysis(null), null, '分析结果缺失时不伪造真实消费金额')
{
  const maps = base.__actualSpendMapsOf(analysis.models)
  assert.equal(maps.byKeyModel.get('p1\u0000m-big'), 300, '按 Key·模型映射取 actualCost')
  assert.equal(maps.byKey.get('p1'), 400, '按 Key 汇总 actualCost')
  assert.equal(maps.byModel.get('m-big'), 300, '按模型汇总 actualCost')
  assert.equal(maps.byModel.get('missing'), undefined, '没有分析模型时映射缺失')
}
assert.equal(base.__actualAmountDiffers(10, 10), false, '实际金额与统计金额相同不显示副行')
assert.equal(base.__actualAmountDiffers(10.0000000001, 10), false, '容忍浮点累加误差')
assert.equal(base.__actualAmountDiffers(9, 10), true, '实际金额与统计金额不同时显示副行')
assert.equal(base.__actualAmountDiffers(undefined, 10), false, '缺少实际金额不显示副行')

// ── 2) stub 渲染工具 + 快照/分析数据 ────────────────────────────────────────
const NOW = Date.now()
const PLAN = {
  enabled: true, fee: 9.9, credits: 1000, autoRenew: true,
  startAt: NOW - 20 * 86400000, periodDays: 30,
  cycleStart: NOW - 20 * 86400000, cycleEnd: NOW + 10 * 86400000, tid: 'tcur',
  cycles: { told: { start: NOW - 50 * 86400000, end: NOW - 20 * 86400000, fee: 9.9 } },
  prevCycle: { start: NOW - 50 * 86400000, end: NOW - 20 * 86400000, fee: 9.9 },
  nextPlan: { fee: 49.9, credits: 5000, periodDays: 30, resetMode: 'days' },
  mergedKeys: ['old-key'],
}
{
  const planInfo = {
    cycleStart: NOW - 20 * 86400000, cycleEnd: NOW + 10 * 86400000, cycleTokens: 1000, cycleCost: 50,
    cycles: [{ start: NOW - 50 * 86400000, end: NOW - 20 * 86400000, fee: 9.9, tokens: 4000, cost: 400 }],
    prevCycle: { start: NOW - 50 * 86400000, end: NOW - 20 * 86400000, fee: 9.9, tokens: 4000, cost: 400 },
  }
  const views = base.__planCycleViewsOf('p1', PLAN, providers, NOW, planInfo)
  assert.equal(views.length, 2, 'Token Plan 页提供当前周期与上一周期，prevCycle 同窗口不重复')
  assert.equal(views.map((v) => v.kind).join(','), 'current,archived', '周期按最新在前排列')
  assert.equal(views[0].fee, 9.9, '当前周期订阅费来自当前草稿')
  assert.equal(views[0].tokens, 1000, '当前周期 tokens 取 analysis.cycleTokens')
  assert.equal(views[0].cost, 50, '当前周期官方按量金额取 analysis.cycleCost')
  assert.equal(views[1].tokens, 4000, '历史周期 tokens 取 analysis.cycles')
  assert.equal(views[1].cost, 400, '历史周期官方按量金额取 analysis.cycles')
  const edited = base.__planCycleViewsOf('p1', { ...PLAN, fee: 12 }, providers, NOW, planInfo)
  assert.equal(edited[0].fee, 12, '切换周期读取当前草稿中的订阅费，不被已保存 analysis.fee 覆盖')
  const moved = base.__planCycleViewsOf('p1', {
    ...PLAN,
    cycles: { told: { start: NOW - 55 * 86400000, end: NOW - 25 * 86400000, fee: 9.9 } },
    prevCycle: null,
  }, providers, NOW, planInfo)
  assert.equal(moved.find((v) => v.kind === 'archived').cost, null, '草稿移动历史窗口后不误配旧窗口金额')
}
const snapshot = {
  config: {
    pricing: { currency: '¥' },
    plans: { 'p1': PLAN },
    peak: {},
    providers,
  },
  catalog: {},
  health: { enabled: true, dshVersion: 'x', nodeVersion: 'v24', pluginVersion: '0.5.0_preview.1', updateApi: 1, windowsVersion: '11', reasons: [] },
}
const store = { get: () => snapshot, subscribe: () => () => {} }
const api = new Proxy({}, { get: () => (..._args) => Promise.resolve(null) })
const props = { hooks: { taskNotice: store }, api, clearVersion: 0, refreshKey: 0 }

function walk(node, visit) {
  if (node === null || node === undefined) return
  if (Array.isArray(node)) { for (const n of node) walk(n, visit); return }
  if (typeof node !== 'object') return
  visit(node)
  for (const c of Array.isArray(node.children) ? node.children : []) walk(c, visit)
}
const nodesOf = (tree) => { const nodes = []; walk(tree, (n) => nodes.push(n)); return nodes }
const hasClass = (node, name) => !!(node && node.props && typeof node.props.className === 'string' && node.props.className.split(/\s+/).includes(name))
const textOf = (node) => {
  const out = []
  walk(node, (n) => { for (const c of Array.isArray(n.children) ? n.children : []) if (typeof c === 'string') out.push(c) })
  return out.join('\n')
}
const renderText = (Component) => textOf(Component(props))

// ── 3) 首屏渲染:今日消耗 / 使用分析(idle)/ 设置页 / Token Plan 页 ──────────
for (const [name, Component] of [['TodaySection', TodaySection], ['AnalysisSection', AnalysisSection], ['StatsSection', StatsSection], ['TokenPlanPage', TokenPlanPage], ['TokenPlanKeyManageSection', TokenPlanKeyManageSection]]) {
  const tree = Component(props)
  assert.ok(tree !== null && typeof tree === 'object', `${name} 未渲染出元素`)
  assert.ok(JSON.stringify(tree).length > 100, `${name} 渲染树为空`)
}
const manageText = renderText(TokenPlanKeyManageSection)
for (const label of ['连续订阅', '删除 Token Plan 属性', '周期编辑器', '合并订阅', '下次续费生效']) {
  assert.ok(manageText.includes(label), 'Token Plan Key 管理缺少控件: ' + label)
}

// ── 3b) 全页顶部固定区:今日页头 + 指标带,消耗统计 / 使用分析筛选与首块,其他页页头 ──
{
  const todayClient = createClient((src) => LAYOUT(src).replace(
    "const [view, setView] = React.useState('stats')",
    "const [view, setView] = React.useState('today')",
  ))
  const todayModalTree = todayClient.__components.StatsSection({ ...props, onClose: () => {} })
  const todayHead = nodesOf(todayModalTree).find((n) => n.type === 'header' && hasClass(n, 'tn-today-sticky-head'))
  assert.ok(todayHead, '今日消耗页头在弹窗态启用粘性固定类')
  const todaySection = nodesOf(todayModalTree).find((n) => typeof n.type === 'function' && n.props && n.props.stickyTop === true)
  assert.ok(todaySection, '今日消耗向内容区传递粘性指标带开关')
  const statsModalTree = StatsSection({ ...props, onClose: () => {} })
  assert.ok(nodesOf(statsModalTree).some((n) => n.type === 'header' && hasClass(n, 'tn-today-sticky-head')), '消耗统计页头在弹窗态启用粘性固定类')
  assert.ok(nodesOf(statsModalTree).some((n) => hasClass(n, 'tn-sticky-view-top')), '消耗统计的筛选条与指标带包在同一个粘性固定区')
  assert.ok(nodesOf(statsModalTree).some((n) => hasClass(n, 'tn-view-stage') && hasClass(n, 'tn-dock-sections')), '弹窗态视图舞台启用全页分节吸顶与轻吸附')
  assert.ok(nodesOf(statsModalTree).some((n) => hasClass(n, 'tn-filterbar') && nodesOf(n).length < nodesOf(statsModalTree).length), '消耗统计筛选条位于固定区')
  for (const viewId of ['pricing', 'tools', 'notifications', 'tokenplan', 'settings']) {
    const viewClient = createClient((src) => LAYOUT(src).replace(
      "const [view, setView] = React.useState('stats')",
      "const [view, setView] = React.useState('" + viewId + "')",
    ))
    const viewTree = viewClient.__components.StatsSection({ ...props, onClose: () => {} })
    assert.ok(nodesOf(viewTree).some((n) => n.type === 'header' && hasClass(n, 'tn-today-sticky-head')), viewId + ' 页头在弹窗态启用粘性固定类')
  }
  const analysisPinned = AnalysisSection({ ...props, stickyTop: true })
  assert.ok(nodesOf(analysisPinned).some((n) => hasClass(n, 'tn-sticky-view-top')), '使用分析的筛选条与饼图包在同一个粘性固定区')
  const analysisUnpinned = AnalysisSection({ ...props, stickyTop: false })
  assert.ok(!nodesOf(analysisUnpinned).some((n) => hasClass(n, 'tn-sticky-view-top')), '内嵌 / 非弹窗使用分析不启用粘性固定区')
  const analysisViewClient = createClient((src) => LAYOUT(src).replace(
    "const [view, setView] = React.useState('stats')",
    "const [view, setView] = React.useState('analysis')",
  ))
  const analysisPinSource = nodesOf(analysisViewClient.__components.StatsSection({ ...props, onClose: () => {} }))
    .find((n) => typeof n.type === 'function' && n.props && n.props.stickyTop === true)
  assert.ok(analysisPinSource, '弹窗态向使用分析传递粘性固定开关')
  const todayEmbedTree = todayClient.__components.StatsSection(props)
  assert.ok(!nodesOf(todayEmbedTree).some((n) => hasClass(n, 'tn-today-sticky-head')), '内嵌设置模式不启用弹窗吸顶')
  assert.ok(!nodesOf(todayEmbedTree).some((n) => hasClass(n, 'tn-dock-sections')), '内嵌设置模式不启用全页分节吸顶')
  assert.ok(SOURCE.includes('.tn-window .tn-page-head.tn-today-sticky-head{position:sticky;top:var(--tn-today-sticky-top);z-index:8;background:var(--tn-paper)}'), '今日页头吸顶并铺纸色背景')
  assert.ok(SOURCE.includes('.tn-view-top{display:flex;flex-direction:column;gap:18px;min-width:0}'), '固定区纵向堆叠并保持原间距')
  assert.ok(SOURCE.includes('.tn-window .tn-sticky-view-top,.tn-window .tn-today-sticky-metrics{position:sticky;top:calc(var(--tn-head-height,49.4px) + var(--tn-today-sticky-top) + var(--tn-today-sticky-gap));z-index:7;min-width:0;padding-bottom:calc(var(--tn-today-sticky-gap) - 2px);margin-bottom:calc(2px - var(--tn-today-sticky-gap));background:var(--tn-paper)}'), '筛选与指标 / 饼图 / 今日指标带按页头实际高度吸顶，并把底部空隙计入自身高度')
  assert.ok(SOURCE.includes('.tn-window .tn-view-stage.tn-dock-sections .tn-block>.tn-block-head,.tn-window .tn-view-stage.tn-dock-sections .tn-price-page>.tn-block-head,.tn-window .tn-view-stage.tn-dock-sections .tn-today-body>.tn-spotlight>.tn-block-head{position:sticky;top:var(--tn-section-dock-top,0px);z-index:6;padding:6px 0 8px;background:var(--tn-paper)}'), '所有页面的分节标题按共用的固定区下沿纸色吸顶')
  assert.ok(SOURCE.includes(".tn-window .tn-view-stage.tn-dock-sections .tn-block-head.is-docked::before{content:'';position:absolute;left:0;right:0;bottom:100%;height:var(--tn-section-dock-top,0px);background:var(--tn-paper);pointer-events:none}") && SOURCE.includes('return rect.height > 0 && rect.top <= edge + 0.5 && rect.bottom > scTop + 1') && SOURCE.includes("heads[i].classList.toggle('is-docked', states[i])"), '标题吸住时把它上方到固定区下沿之间的内容区用纸色遮住，避免上一行从缝里露出')
  assert.ok(SOURCE.includes("scroller.style.setProperty('--tn-section-dock-top', dock + 'px')") && SOURCE.includes("scroller.style.scrollPaddingTop = dock + 'px'") && SOURCE.includes('observer.observe(root)') && SOURCE.includes('if (Math.abs(dock - lastTop) >= 0.25) {') && SOURCE.includes("if (typeof sectionDockSyncRef.current === 'function') sectionDockSyncRef.current()") && SOURCE.includes("const after = getComputedStyle(node, '::after')") && SOURCE.includes('rect.top + afterTop + afterHeight'), '各页统一量测固定区下沿（含页头下方 gap）并随内容高度变化重测，数值不变时不写样式，同时刷新吸顶标记')
  assert.ok(SOURCE.includes('const settle = () => {') && SOURCE.includes('const scheduleSnap = () => {') && SOURCE.includes('const sectionSnapAnchorRef = React.useRef(null)') && SOURCE.includes('sectionSnapScrolledRef.current = true') && SOURCE.includes('if (!sectionSnapScrolledRef.current) return') && SOURCE.includes("if (typeof queueMicrotask === 'function') queueMicrotask(arm)"), '滚轮停止后按当前固定区下沿轻吸附，滚动中持续顺延，只有外层滚动真的发生时（不是嵌套区域滚轮）才吸附')
  assert.ok(SOURCE.includes('function wheelSnapTarget(current, targets, anchor) {') && SOURCE.includes('if (offset > 200 || offset < -100) continue') && SOURCE.includes('const candidate = wheelSnapTarget(current, targets, sectionSnapAnchorRef.current)'), '滚动吸附以标题对齐点为界，上侧 200px / 下侧 100px 非对称触发（2:1）并跳过已吸附位置')
  assert.ok(SOURCE.includes('function nearestScrollHost(el) {') && SOURCE.includes('const scroller = nearestScrollHost(root)'), '首次加载内容不足溢出时也能找到滚动宿主并启用分节标题吸顶')
  assert.ok(SOURCE.includes('.tn-window .tn-page-head.tn-today-sticky-head::before{') && SOURCE.includes(".tn-window .tn-page-head.tn-today-sticky-head::after{content:'';position:absolute;left:0;right:0;top:calc(100% + var(--tn-head-border-bottom,2px));height:var(--tn-today-sticky-gap);"), '页头上下用纸色背景遮住滚动内容并保留间距，下沿按实测底边框宽度对齐')
  assert.ok(SOURCE.includes('const borderBottom = getComputedStyle(head).borderBottomWidth') && SOURCE.includes("workbench.style.setProperty('--tn-head-border-bottom', borderBottom)"), '页头底边框取浏览器计算值，避免高 DPI 边框取整后遮住固定区上边框')
  assert.ok(SOURCE.includes('--tn-today-sticky-gap:20px') && SOURCE.includes('--tn-today-sticky-gap:16px'), '窄屏同步收紧固定区与内容间距')
  assert.ok(SOURCE.includes('--tn-today-sticky-top:40px') && SOURCE.includes('--tn-today-sticky-top:20px') && SOURCE.includes('--tn-today-sticky-top:16px'), '固定区吸附位置等于各断点内容上边距，滚动开始即固定不动')
  assert.ok(SOURCE.includes("className: stickyTop ? 'tn-today-sticky-metrics' : undefined") && SOURCE.includes("className: 'tn-metrics tn-metrics-3'"), '粘性指标带外壳只在今日弹窗开启，内部指标带结构不变')
  assert.ok(SOURCE.includes("'data-tn-tip': t('actualSpendHint')") && SOURCE.includes("t('realSpendLabel') + ' ', money(data.actualSpend, currency)"), '花费大数字下方显示真实消费金额(实际金额)')
  assert.ok((SOURCE.match(/actualTotalOfAnalysis\(analysisValue\)/g) || []).length === 2, '今日消耗与消耗统计都从使用分析结果取 actualCost 合计')
  assert.ok(SOURCE.includes("actualSpendMapsOf(data.actualModels)") && SOURCE.includes("amountCell(m.cost, actualMaps.byKeyModel.get(m.key + '\\u0000' + m.model), currency)"), '今日各模型表按 Key·模型映射真实消费金额')
  assert.ok(SOURCE.includes("amountCell(row.cost, actualMaps.byKey.get(row.key), currency)") && SOURCE.includes("amountCell(m.cost, actualMaps.byModel.get(m.model), currency)"), '消耗统计的按 Key 与按模型表都按行映射真实消费金额')
  assert.ok(SOURCE.includes('.tn-table .tn-table-sub{margin-top:2px;font:500 10.5px/1.35') && SOURCE.includes("actualAmountDiffers(actual, cost)"), '真实金额仅在口径不同时以小字显示在金额下方')
  assert.ok(SOURCE.includes('.tn-metrics .tn-card-sub{display:block;margin-top:4px;'), '真实消费金额作为花费卡片的小号副行排版')
  assert.ok(SOURCE.includes("statTokens: '总消耗'") && SOURCE.includes("statCacheIn: '缓存输入'") && SOURCE.includes("statCacheOut: '缓外输入'") && SOURCE.includes("statOutput: '输出'"), '指标带 token 类主标签保持纯净文字，由独立单位元素承载 /tokens')
  assert.ok(SOURCE.includes('function tokenMetricLabel(label)') && SOURCE.includes("tokenMetricLabel(t('statTokens'))") && SOURCE.includes("tokenMetricLabel(t('statCacheIn'))") && SOURCE.includes("tokenMetricLabel(t('statCacheOut'))") && SOURCE.includes("tokenMetricLabel(t('statOutput'))"), '今日总消耗与消耗统计四张 token 卡使用主标签 + 小号单位排版；调用次数不加 tokens')
  assert.ok(SOURCE.includes('.tn-metrics .tn-card-label{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 5px;') && SOURCE.includes('.tn-metrics .tn-card-label-text{white-space:nowrap}') && SOURCE.includes('.tn-metrics .tn-card-unit{font:600 9px/1.35'), '主标签 11.5px / 单位 9px 拉开字号层级，flex baseline 对齐')
  assert.ok(SOURCE.includes("className: 'tn-view-top' + (pinChrome ? ' tn-sticky-view-top' : '')"), '消耗统计固定区只在弹窗无告警态启用')
  assert.ok(SOURCE.includes("className: 'tn-view-top' + (pinTop ? ' tn-sticky-view-top' : '')"), '使用分析固定区只在弹窗无告警态启用')
  assert.ok(SOURCE.includes('const pinChrome = isModal && healthAlert === null'), '告警出现时关闭顶部固定避免高度漂移')
  assert.ok(SOURCE.includes('.tn-page-head.tn-head-enter.tn-today-sticky-head{animation-name:tn-fade-in}'), '吸顶页头只淡入不下移，避免入场动画盖住固定区上边框')
  assert.ok(SOURCE.includes('const [compactSpotlight, setCompactSpotlight] = React.useState(false)') && SOURCE.includes('const wheelLockRef = React.useRef(false)'), '使用分析弹窗态维护紧凑面板与滚轮锁定状态')
  assert.ok(SOURCE.includes("if (!compactRef.current && top <= 0 && dy > 0 && donutShareRef.current)") && SOURCE.includes('if (wheelLockRef.current) {') && SOURCE.includes("scroller.addEventListener('wheel', onWheel, { passive: false })") && SOURCE.includes('const waitForCompactionEnd = async (seq) => {') && SOURCE.includes('stack.getAnimations({ subtree: true })') && SOURCE.includes("if (animation.playState !== 'running' && animation.playState !== 'pending') return false") && SOURCE.includes('await Promise.all(animations.map((animation) => animation.finished.catch(() => {})))') && SOURCE.includes('if (wheelLockSeqRef.current !== seq) return') && !SOURCE.includes('pendingWheelRef'), '首次下滑只做压缩，过渡期间吞掉滚轮但不累计回放，并等 getAnimations 的 running/pending 全部完成后才解除锁定（带代次防竞态与长兜底）')
  assert.ok(SOURCE.includes("if (top > 0) {") && SOURCE.includes('if (!compactRef.current) { compactRef.current = true; setCompactSpotlight(true) }') && SOURCE.includes('compactRef.current = false\n            setCompactSpotlight(false)'), '滚动超过顶部或回到顶部时同步圆环 / 分段图状态（滚动条 / 键盘兜底）')
  assert.ok(SOURCE.includes("className: 'tn-spotlight' + (compactSpotlight ? ' is-compact' : '')"), '紧凑类只加在使用分析金额占比面板')
  assert.ok(SOURCE.includes("className: 'tn-share-stack' + (compactSpotlight ? ' is-bars' : '')"), '下滑后只切换圆环 / 直线图两套视图的展开类')
  assert.ok(SOURCE.includes('.tn-share-stack{display:flex;flex-direction:column;min-width:0}') && SOURCE.includes('.tn-share-pane{min-width:0;min-height:0;overflow:hidden;transition:max-height var(--tn-mo-3) var(--tn-ease)}'), '圆环与直线图用明确的 max-height 线性交接高度，不产生 grid fr 回弹 / 空白')
  assert.ok(SOURCE.includes('const donutShareRef = React.useRef(null)') && SOURCE.includes('const barsShareRef = React.useRef(null)') && SOURCE.includes('const [shareHeights, setShareHeights] = React.useState({ donut: 0, bars: 0 })') && SOURCE.includes('const observer = new ResizeObserver(measure)') && SOURCE.includes("style: { maxHeight: shareHeights.donut > 0 ? (compactSpotlight ? 0 : shareHeights.donut) + 'px' : undefined }") && SOURCE.includes("style: { maxHeight: (compactSpotlight ? shareHeights.bars : 0) + 'px' }"), '两套图表的真实内容高度先测量，再由 max-height 精确过渡并随内容变化重测')
  assert.ok(SOURCE.includes('.tn-share-pane-inner{min-width:0;transition:opacity var(--tn-mo-2) ease,transform var(--tn-mo-2) var(--tn-ease)}') && SOURCE.includes('.tn-share-stack.is-bars .tn-share-pane-donut .tn-share-pane-inner{opacity:0;transform:translateY(-3px);transition-delay:0s}'), '切换时两套图表做淡入淡出和轻微位移动画')
  assert.ok(SOURCE.includes('.tn-share-stack.is-bars .tn-share-pane-donut .tn-pie-box{opacity:.35;transform:scale(.82,.58) rotate(-8deg);transition-delay:0s}') && SOURCE.includes('.tn-share-stack.is-bars .tn-share-pane-bars .tn-share-pane-inner{opacity:1;transform:none;transition-delay:70ms}'), '饼图退出时压扁微转淡出，分段图、图例随后错峰进场')
  assert.ok(SOURCE.includes('.tn-share-segments{display:flex;height:18px;background:var(--tn-paper3);overflow:hidden;transform-origin:left center;opacity:0;transform:scaleX(.25);transition:transform var(--tn-mo-3) var(--tn-ease),opacity var(--tn-mo-2) ease}') && SOURCE.includes('.tn-share-stack.is-bars .tn-share-segments{opacity:1;transform:scaleX(1);transition-delay:90ms,60ms}') && !SOURCE.includes('.tn-share-segments{display:flex;height:18px;padding:2px;border:'), '分段直线无边框并从左侧展开，仅用段间纸色分隔')
  assert.ok(SOURCE.includes('.tn-share-segment{display:block;height:100%;min-width:1px;flex-basis:0;flex-shrink:1}') && SOURCE.includes('.tn-share-segment+.tn-share-segment{box-shadow:inset 1px 0 0 var(--tn-paper2)}'), '直线按模型金额用 flexGrow 分段')
  assert.ok(SOURCE.includes('.tn-window .tn-spotlight .tn-share-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:6px 24px;min-width:0;opacity:0;transform:translateY(7px);transition:opacity var(--tn-mo-2) ease,transform var(--tn-mo-2) var(--tn-ease)}') && SOURCE.includes('.tn-share-stack.is-bars .tn-share-legend{opacity:1;transform:none;transition-delay:110ms}') && SOURCE.includes("className: 'tn-share-legend', role: 'list', 'aria-label': t('pieTitle')"), '单根直线下方用双列原字号图例说明各模型分段并延迟淡入')
  assert.ok(SOURCE.includes('const barSegments = []') && SOURCE.includes('barSegments.push(...otherBarRows)') && SOURCE.includes("className: 'tn-legend-item' + (row.sub ? ' is-sub' : '')"), '其它下钻会在单根直线中拆成细分段并把图例子行缩进')
  assert.ok(!SOURCE.includes('.tn-spotlight.is-compact .tn-pie-box>svg{width:90px') && !SOURCE.includes('.tn-spotlight.is-compact .tn-block-title{font-size:12px') && !SOURCE.includes('.tn-spotlight.is-compact .tn-legend-item{font-size:10px'), '取消紧凑态对圆环、标题、图例的字号与尺寸缩小')
  assert.ok(SOURCE.includes('.tn-window-body.tn-window-body-analysis{overflow-anchor:none}') && SOURCE.includes("className: 'tn-window-body' + (view === 'analysis' ? ' tn-window-body-analysis' : '')"), '使用分析滚动容器关闭浏览器滚动锚定，避免面板收缩反推 scrollTop 造成反复展开 / 收缩')
}

// ── 4) Token Plan 标签页 + 周期编辑器:独立生效时间轴;Token Plan 页隐藏但保持挂载 ──
{
  const pageTree = TokenPlanPage(props)
  const manageNode = nodesOf(pageTree).find((n) => n.type === TokenPlanKeyManageSection)
  assert.ok(manageNode, 'Token Plan 页包含 Key 管理区')
  assert.ok(textOf(TokenPlanKeyManageSection(manageNode.props)).includes('Token Plan Key 管理'), 'Token Plan 页保留 Key 管理标题')
  const settingsTree = SettingsSection(props)
  assert.ok(!nodesOf(settingsTree).some((n) => n.type === TokenPlanKeyManageSection || hasClass(n, 'tn-pm')), '设置页不再包含 Token Plan Key 管理')
  assert.ok(!nodesOf(settingsTree).some((n) => hasClass(n, 'tn-cycle-editor-host')), '设置页不再承载周期编辑器')
  assert.ok(!textOf(settingsTree).includes('周期编辑器'), '设置页不再出现周期编辑器入口')
  const planClient = createClient((src) => LAYOUT(src).replace(
    "const [view, setView] = React.useState('stats')",
    "const [view, setView] = React.useState('tokenplan')",
  ))
  const modalPlanTree = planClient.__components.StatsSection({ ...props, onClose: () => {} })
  const navLabels = nodesOf(modalPlanTree)
    .filter((n) => n.type === 'button' && hasClass(n, 'tn-nav-item'))
    .map((n) => textOf(n))
  assert.deepEqual(navLabels, ['今日消耗', '消耗统计', '使用分析', '价格编辑', '工具箱', '通知', 'Token Plan', '设置'], 'Token Plan 在管理分组中紧邻设置')
  const activeNav = nodesOf(modalPlanTree).find((n) => n.type === 'button' && hasClass(n, 'tn-nav-item') && hasClass(n, 'active'))
  assert.equal(textOf(activeNav), 'Token Plan', 'Token Plan 标签页成为当前页')
  const planHead = nodesOf(modalPlanTree).find((n) => n.type === 'header')
  assert.ok(textOf(planHead).includes('Token Plan') && textOf(planHead).includes('/ 08'), 'Token Plan 独立页头显示标题与页码')
  assert.ok(!nodesOf(planHead).some((n) => hasClass(n, 'tn-page-desc')), '页头不再显示多余描述')
  assert.ok(textOf(planHead).includes('/ 08'), '导航总页数更新为 8')
  assert.ok(SOURCE.includes("const cycleEditorActive = view === 'tokenplan' && cycleEditorOpen"), '周期编辑器激活态跟随 Token Plan 标签页')
  assert.ok(SOURCE.includes("openPluginView('tokenplan')") && !SOURCE.includes("openPluginView('settings')"), '续费后的改套餐入口跳到 Token Plan 标签页')
  assert.ok(!SOURCE.includes('设置 → Token Plan') && !SOURCE.includes('Settings → Token Plan'), '旧引用不再指向设置中的 Token Plan')
}
{
  let changed = null
  const editorTree = TokenPlanPage({ ...props, cycleEditorOpen: true, onCycleEditorChange: (v) => { changed = v } })
  const editor = nodesOf(editorTree).find((n) => hasClass(n, 'tn-cycle-editor'))
  assert.ok(editor, '周期编辑器新界面存在')
  const editorText = textOf(editor)
  for (const label of ['← 返回', 'Token Plan 生效时间轴', '已启用', '当前周期', '已归档']) {
    assert.ok(editorText.includes(label), '生效时间轴缺少内容: ' + label)
  }
  const backButtons = nodesOf(editor).filter((n) => n.type === 'button' && hasClass(n, 'tn-tl-back'))
  assert.equal(backButtons.length, 1, '时间轴界面保留唯一的返回按钮')
  backButtons[0].props.onClick()
  assert.equal(changed, false, '返回按钮退出周期编辑器新界面')
  const timeline = nodesOf(editor).find((n) => hasClass(n, 'tn-timeline'))
  assert.ok(timeline, '生效时间轴容器存在')
  assert.equal(nodesOf(timeline).filter((n) => hasClass(n, 'tn-tl-key')).length, 1, '时间轴纵向 = 有 Token Plan 属性的 Key 行')
  assert.equal(nodesOf(timeline).filter((n) => hasClass(n, 'tn-tl-lane')).length, 1, '每个 Key 一条时间轨道')
  assert.equal(nodesOf(timeline).filter((n) => hasClass(n, 'tn-tl-tick')).length, 7, '横轴保留旧版 5 个数据刻度，并在左右缓冲月边界各补 1 个刻度')
  const cards = nodesOf(timeline).filter((n) => hasClass(n, 'tn-tl-card'))
  assert.equal(cards.length, 2, '当前周期 + 已归档周期各一张卡片(prevCycle 同窗口不重复)')
  assert.ok(cards.some((n) => hasClass(n, 'current')) && cards.some((n) => hasClass(n, 'archived')), '卡片区分当前与归档')
  assert.ok(cards.every((n) => typeof n.props['data-tn-tip'] === 'string' && n.props['data-tn-tip'].includes('订阅费')), '卡片悬停含完整周期信息')
  assert.ok(cards.every((n) => typeof n.props.style.left === 'string' && typeof n.props.style.right === 'string'), '卡片按时间区间定位')
  assert.ok(cards.every((n) => /^\d+(\.\d+)?%$/.test(n.props.style.left) && /^\d+(\.\d+)?%$/.test(n.props.style.right)), '卡片起止只按时间百分比定位，不额外内缩，与刻度 / 网格线严格对齐')
  assert.ok(!SOURCE.includes("toFixed(4) + '% + 3px)'") && !SOURCE.includes("toFixed(4) + '% + 4px)'"), '时间轴卡片不再为阴影加入 3px / 4px 横向偏移')
  assert.ok(SOURCE.includes('.tn-tl-header{display:flex;align-items:stretch;') && SOURCE.includes('padding-bottom:2.24px;'), '时间轴页头对齐精简后的左侧栏固定标题高度，不改动左侧栏')
  assert.ok(SOURCE.includes('.tn-tl-headmeta{display:flex;flex-direction:column;align-items:flex-end;justify-content:space-between;'), '时间轴页头右侧摘要与图例分别贴齐左侧标题顶部与底部')
  assert.ok(!SOURCE.includes('titleHeadRef: pageHeadRef') && SOURCE.includes('renderCycleTimeline(timeline, timelineCurrency, closeCycleEditor, openTimelineEdit, timelineScrollRef)'), '周期编辑器不接管左侧栏的 pageHeadRef，左侧栏高度保持不变')
  assert.ok(SOURCE.includes('function timelinePanStart(e)') && SOURCE.includes('onPointerDown: timelinePanStart') && SOURCE.includes("target.closest('.tn-tl-card')"), '时间轴支持鼠标 / 触控笔拖动平移，周期卡片仍是点击编辑入口')
  assert.ok(SOURCE.includes('scroller.scrollLeft = drag.startLeft - dx') && SOURCE.includes("scroller.classList.add('is-pannable', 'is-dragging')") && SOURCE.includes('.tn-tl-scroll.is-pannable{cursor:grab}'), '时间轴拖动按指针水平位移反向滚动并切换抓手光标')
  assert.ok(SOURCE.includes('scrollWidth > scroller.clientWidth + 1') && SOURCE.includes('if (e.pointerType === \'touch\') return'), '仅横向溢出且非触摸时启用拖动平移，保留触摸原生滑动和无需滚动时的默认行为')
  assert.ok(SOURCE.includes("width: 'calc(180px + max(100% - 180px, 580px) / ' + timeline.dataFrac.toFixed(10) + ')'") && SOURCE.includes('.tn-tl-corner{position:sticky;left:0;z-index:6;') && SOURCE.includes('.tn-tl-key{position:sticky;left:0;z-index:4;'), '时间轴画布按“数据跨度 + 左右各两个月”等比加宽（含窄屏 760px 基准），滚动时 KEY 列固定不动')
  assert.ok(SOURCE.includes('scroller.scrollLeft = leftFrac * lane.getBoundingClientRect().width') && SOURCE.includes("'data-tl-left-frac': timeline.leftFrac") && SOURCE.includes('ref: scrollRef') && SOURCE.includes('timelineScrollRef = React.useRef(null)'), '时间轴打开时默认停在 dataMin ~ dataMax，显示范围与旧版一致，左右缓冲月靠拖动查看')
  assert.ok(SOURCE.includes('.tn-tl-header{padding-bottom:14px}'), '窄屏左侧栏改为顶部横排后，时间轴页头恢复原来的底部留白')
  assert.ok(cards.every((n) => n.type === 'button' && typeof n.props.onClick === 'function'), '每张周期卡片是可点击的编辑入口')
  assert.ok(SOURCE.includes('target.cycleStart = p.start') && SOURCE.includes('bridge.patchTimeline({') && SOURCE.includes('kind: timelineEditWindow.kind'), '卡片编辑只把开始 / 结束 / 订阅费写进 plans 草稿')
  assert.ok(!SOURCE.includes('const next = deepClone((snap.config && snap.config.plans) || {})'), '周期编辑不再绕过统一保存立即写配置')
  const hiddenSettings = nodesOf(editorTree).find((n) => hasClass(n, 'tn-settings-section'))
  assert.equal(hiddenSettings.props.style.display, 'none', '进入周期编辑器时隐藏 Token Plan 页面')
  assert.ok(!SOURCE.includes('const deleteCycle') && !SOURCE.includes('const setCycleField'), '旧周期编辑器已整体移除')
  assert.ok(SOURCE.includes('props.onOpenCycleEditor()'), '周期编辑器入口接到独立新界面')
}

// ── 4a) 时间轴范围:第一个周期生效前 2 个月 ~ 最后一个周期失效后 2 个月；默认可视范围仍是原区间 ──
{
  const start = new Date(2026, 8, 13, 8, 30).getTime()
  const end = new Date(2026, 10, 20, 8, 30).getTime()
  const axis = base.__cycleTimelineOf({
    p1: { enabled: true, fee: 9.9, autoRenew: false, cycleStart: start, cycleEnd: end, resetMode: 'days' },
  }, [], new Date(2026, 11, 27).getTime())
  assert.equal(axis.dataMin, start, 'dataMin 保留为第一个 Token Plan 生效起点')
  assert.equal(axis.dataMax, end, 'dataMax 保留为最后一个 Token Plan 失效终点')
  assert.ok(axis.min < start && axis.max > end, '时间轴总范围向左右两侧扩展')
  const lo = new Date(axis.min)
  const hi = new Date(axis.max)
  assert.deepEqual([lo.getFullYear(), lo.getMonth(), lo.getDate(), lo.getHours(), lo.getMinutes()], [2026, 6, 13, 8, 30], '起点前移两个自然月（9/13 → 7/13）且保留时刻')
  assert.deepEqual([hi.getFullYear(), hi.getMonth(), hi.getDate(), hi.getHours(), hi.getMinutes()], [2027, 0, 20, 8, 30], '终点后移两个自然月（11/20 → 1/20）且保留时刻')
  assert.ok(Math.abs(axis.leftFrac - (start - axis.min) / (axis.max - axis.min)) < 1e-12 && axis.rightFrac > 0, '左右缓冲占比正确')
  assert.ok(Math.abs(axis.dataFrac - (end - start) / (axis.max - axis.min)) < 1e-12 && axis.dataFrac < 1, '数据跨度占比小于 1，画布等比加宽后旧区间在默认视口宽度不变')
  assert.equal(axis.ticks.length, 7, '新旧范围共 7 个刻度：旧版 5 个 + 左右缓冲边界各 1 个')
  const tickAt = (tick) => axis.min + axis.span * tick.pct / 100
  assert.ok(Math.abs(tickAt(axis.ticks[1]) - start) < 1e-6 && Math.abs(tickAt(axis.ticks[5]) - end) < 1e-6, '旧版首尾刻度仍精确落在 dataMin / dataMax')
  assert.ok(axis.ticks[1].align === 'start' && axis.ticks[5].align === 'end' && axis.ticks[2].align === 'center', '旧默认视口首尾刻度沿用向内对齐，避免被固定 KEY 列裁切')
  const clampStart = new Date(2025, 2, 31, 12).getTime()
  const clamped = base.__cycleTimelineOf({ p1: { enabled: true, cycleStart: clampStart, cycleEnd: clampStart + 86400000, resetMode: 'days' } }, [], clampStart)
  assert.equal(new Date(clamped.min).getMonth(), 0, '月末 + 月份回退会夹到目标月最后一天（3/31 前两个月 = 1/31）')
  assert.equal(new Date(clamped.min).getDate(), 31, '月末夹取保留可用日期')
}

// ── 4b) 周期卡片“已用 tokens”:启用 plan 用 analysis 的周期口径，停用 / 草稿窗口回退按日用量 ──
{
  const day = new Date(2026, 0, 5, 12).getTime()
  const tokenTimeline = {
    rows: [
      { key: 'p1', windows: [
        { id: 'current:current', kind: 'current', start: 100, end: 200 },
        { id: 'archived:prev', kind: 'archived', start: 0, end: 50 },
        { id: 'archived:t1', kind: 'archived', start: 210, end: 250 },
        { id: 'draft', kind: 'archived', start: day, end: day + 86400000 },
      ] },
      { key: 'p2', windows: [{ id: 'archived:old', kind: 'archived', start: day, end: day + 86400000 }] },
    ],
  }
  const tokenAnalysis = {
    keys: [
      { key: 'p1', plan: { cycleStart: 100, cycleEnd: 200, cycleTokens: 1234, prevCycle: { start: 0, end: 50, tokens: 55 }, cycles: [{ start: 210, end: 250, tokens: 77 }] } },
      { key: 'p2', plan: null },
    ],
    daily: [{ date: '2026-01-05', ts: day, models: [
      { key: 'p1', model: 'm1', tokens: 60, planWeighted: true, weightedTokens: 40 },
      { key: 'p1', model: 'm2', tokens: 25, planWeighted: false },
      { key: 'p2', model: 'm3', tokens: 500 },
      { key: 'p3', model: 'm4', tokens: 999 },
    ] }],
  }
  const tokenCounts = base.__cycleTimelineTokenCountsOf(tokenAnalysis, tokenTimeline)
  assert.equal(tokenCounts.get('p1\u0000current:current'), 1234, '当前周期已用 tokens 取 analysis.plan.cycleTokens')
  assert.equal(tokenCounts.get('p1\u0000archived:prev'), 55, '上一轮已用 tokens 取 plan.prevCycle.tokens')
  assert.equal(tokenCounts.get('p1\u0000archived:t1'), 77, '归档周期已用 tokens 取 plan.cycles 对应窗口 tokens')
  assert.equal(tokenCounts.get('p1\u0000draft'), 40, '草稿 / 未匹配边界按日回退时只累计加权部分 tokens')
  assert.equal(tokenCounts.get('p2\u0000archived:old'), 500, '已停用 plan 回退按日原始 tokens 累计，其它 Key 不混入')
  assert.equal(tokenCounts.size, 5, '仅给时间轴实际窗口生成已用 tokens')
  assert.ok(SOURCE.includes("className: 'tn-tl-card-usage'") && SOURCE.includes("className: 'tn-tl-card-usage-count'") && SOURCE.includes('cycleTimelineTokenCountsOf(timelineTokens.analysis, timeline)'), '时间轴卡片渲染已用 tokens 并接入 analysis 数据')
  assert.ok(SOURCE.includes("cycleTimelineTokensUsed: '已用'") && SOURCE.includes("cycleTimelineTokensUsed: 'Used'"), '已用 tokens 文案包含中英文')
}

// ── 4c) 每日用量热力图:按 plan key 仅汇总加权口径,颜色 / tooltip / 天数网格 ──
{
  const row = { key: 'p1', label: 'Provider 1', sub: 'p1', windows: [{ start: NOW - 2 * 86400000, end: NOW + 2 * 86400000 }] }
  const range = base.__cycleTimelineHeatDays(row, NOW)
  assert.ok(range.days.length >= 3, '热力图日期覆盖已过去的天')
  assert.ok(range.days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d.date)), '每个正方形对应一个本地日期')
  const heatData = base.__cycleTimelineHeatOf([
    { date: 'd1', models: [
      { key: 'p1', tokens: 100, cost: 2, planWeighted: true },
      { key: 'p2', tokens: 999, cost: 99, planWeighted: true },
      { key: 'p1', tokens: 50, cost: 1, planWeighted: false },
    ] },
    { date: 'd2', models: [{ key: 'p1', tokens: 200, cost: 5, planWeighted: true }, { key: 'p1', tokens: 100, cost: 6, planWeighted: true }] },
    { date: 'd3', models: [{ key: 'p1', tokens: 0, cost: 0, planWeighted: true }] },
  ], 'p1')
  assert.equal(heatData.days.d1.tokens, 100, '只汇总该 plan 的加权 tokens')
  assert.equal(heatData.days.d1.cost, 2, '只汇总该 plan 的加权 cost')
  assert.equal(heatData.days.d2.tokens, 300, '同一天多个模型 tokens 相加')
  assert.equal(heatData.days.d2.cost, 11, '同一天多个模型等效金额相加')
  assert.equal(heatData.activeDays, 2, '无用量日期不计入 activeDays')
  assert.equal(heatData.totalTokens, 400, '当天 tokens 合计')
  assert.equal(heatData.totalCost, 13, '按加权平均算出的当天等效金额')
  assert.equal(heatData.maxTokens, 300, '最深颜色按最大日 tokens')
  const mixedHeat = base.__cycleTimelineHeatOf([
    { date: 'mix', models: [{ key: 'p1', tokens: 350, cost: 8, planWeighted: true, weightedTokens: 300, weightedCost: 6 }] },
  ], 'p1')
  assert.equal(mixedHeat.days.mix.tokens, 300, '混有普通用量的当天只取加权 tokens')
  assert.equal(mixedHeat.days.mix.cost, 6, '混有普通用量的当天只取加权金额')
  const firstDate = range.days[0].date
  const lastDate = range.days[range.days.length - 1].date
  const heatState = {
    status: 'ready', key: 'p1', maxTokens: 300, totalTokens: 400, totalCost: 13, activeDays: 2, error: null,
    days: { [firstDate]: { tokens: 100, cost: 2 }, [lastDate]: { tokens: 300, cost: 11 } },
  }
  const heat = base.__renderCycleTimelineHeat(row, heatState, '¥', range)
  const heatText = textOf(heat)
  for (const label of ['周期内 tokens', '加权等效金额', '有用量的天数']) assert.ok(heatText.includes(label), '每日用量模块缺少: ' + label)
  assert.ok(!heatText.includes('每日用量热力图') && !heatText.includes('DAILY USAGE'), '热力图不显示模块标题')
  assert.equal(nodesOf(heat).filter((n) => hasClass(n, 'tn-tl-weekdays')).length, 0, '热力图不再使用周日历表头')
  const dayCells = nodesOf(heat).filter((n) => hasClass(n, 'tn-tl-day') && !hasClass(n, 'outside'))
  assert.equal(dayCells.length, range.days.length, '一个正方形代表一天')
  assert.equal(dayCells.filter((n) => hasClass(n, 'has-usage')).length, 2, '有用量的日期着色')
  const heatGrid = nodesOf(heat).filter((n) => hasClass(n, 'tn-tl-heat-days'))
  assert.equal(heatGrid.length, 1, '方格只排成一行')
  assert.equal(heatGrid[0].props.style.gridTemplateColumns, 'repeat(' + range.days.length + ', minmax(18px, 30px))', '一行方格按天数列排列且尺寸更大')
  assert.ok(dayCells.every((n) => typeof n.props['data-tn-tip'] === 'string' && n.props['data-tn-tip'].includes('tokens') && n.props['data-tn-tip'].includes('加权平均等效金额')), '每天 tooltip 显示 tokens 与加权等效金额')
  const legendFoot = nodesOf(heat).find((n) => hasClass(n, 'tn-tl-heat-foot'))
  assert.ok(legendFoot && nodesOf(legendFoot).some((n) => hasClass(n, 'tn-tl-heat-legend')), '图例位于模块底部的右下角区域')
  let pickedDay = null
  const selectedHeat = base.__renderCycleTimelineHeat(row, heatState, '¥', range, firstDate, (date) => { pickedDay = date })
  const selectedText = textOf(selectedHeat)
  for (const label of ['当天 tokens', '当天加权等效金额', '当天用量占比', '周期总计', '25.0%']) assert.ok(selectedText.includes(label), '点击日期后三个卡片改为当天数据: ' + label)
  const selectedCells = nodesOf(selectedHeat).filter((n) => hasClass(n, 'tn-tl-day') && n.props['aria-pressed'] === true)
  assert.equal(selectedCells.length, 1, '只有一个日期方块被强调')
  assert.equal(selectedCells[0].props.key, firstDate, '选中的方块对应当天')
  selectedCells[0].props.onClick()
  assert.equal(pickedDay, firstDate, '点击方块回调当天日期')
  const futureRow = { ...row, windows: [{ start: NOW + 86400000, end: NOW + 2 * 86400000 }] }
  const futureRange = base.__cycleTimelineHeatDays(futureRow, NOW)
  assert.equal(futureRange.days.length, 0, '尚未开始的 plan 没有已过去的日期')
  const futureHeat = base.__renderCycleTimelineHeat(
    futureRow,
    { status: 'idle', key: '', days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null },
    '¥', futureRange,
  )
  assert.ok(textOf(futureHeat).includes('还没有可用日期'), '无已过去日期时显示空态而不是一直加载')
  const tStart = SOURCE.indexOf('renderCycleTimeline(timeline, timelineCurrency, closeCycleEditor, openTimelineEdit, timelineScrollRef)')
  const hStart = SOURCE.indexOf('renderCycleTimelineHeat(', tStart + 1)
  const eStart = SOURCE.indexOf('renderCycleTimelineEdit(', hStart + 1)
  assert.ok(tStart > 0 && hStart > tStart && eStart > hStart, '新增模块顺序: 时间轴 → 每日用量热力图 → 编辑详情')
}

// ── 4b) 订阅合并纯函数:订阅数据以最早设置的 Key 为准,周期窗口并集计入 ─────────
{
  const merge = base.__mergePlanForKeep
  assert.ok(typeof merge === 'function', '缺少 mergePlanForKeep')
  const plans = {
    keep: {
      enabled: true, fee: 49.9, credits: 5000, startAt: NOW - 10 * 86400000, periodDays: 30,
      cycleStart: NOW - 10 * 86400000, cycleEnd: NOW + 20 * 86400000, tid: 'kcur', cycles: {},
      nextPlan: null, mergedKeys: [], autoRenew: true,
    },
    early: {
      enabled: true, fee: 9.9, credits: 1000, startAt: NOW - 80 * 86400000, periodDays: 30,
      cycleStart: NOW - 5 * 86400000, cycleEnd: NOW + 25 * 86400000, tid: 'ecur',
      cycles: { e1: { start: NOW - 80 * 86400000, end: NOW - 50 * 86400000, fee: 9.9 }, e2: { start: NOW - 50 * 86400000, end: NOW - 20 * 86400000, fee: 9.9 } },
      mergedKeys: [], autoRenew: true,
    },
  }
  // 「保留」的是较晚设置的 keep,但订阅数据应取更早的 early
  const merged = merge(plans, 'keep', 'early')
  assert.equal(merged.early, undefined, '来源 Key 的 plan 被删除')
  const m = merged.keep
  assert.equal(m.fee, 9.9, '订阅费以最早设置的 Key 为准')
  assert.equal(m.credits, 1000, 'Credit 以最早设置的 Key 为准')
  assert.equal(m.forceMerged, undefined, '不产生多余字段')
  assert.ok(Array.isArray(m.mergedKeys) && m.mergedKeys.includes('early'), 'mergedKeys 记录来源 Key')
  assert.equal(m.tid, 'ecur', '当前周期取最早设置 Key 的周期')
  // 晚设置的 keep 原当前窗口归档进 cycles,累计订阅费不漏
  const windows = Object.values(m.cycles)
  assert.ok(windows.some((c) => c.start === NOW - 10 * 86400000 && c.end === NOW + 20 * 86400000), '另一份的当前周期归档')
  assert.equal(windows.filter((c) => c.start === NOW - 80 * 86400000).length, 1, '周期窗口并集去重')
  // 反之(保留的是较早的 earlyKey)时以 early 数据为准且保持 keep 名称
  const merged2 = merge({ keep: plans.early, late: plans.keep }, 'keep', 'late')
  assert.equal(merged2.keep.fee, 9.9, '保留的 Key 本身最早时直接沿用其订阅数据')
  assert.equal(merged2.keep.tid, 'ecur')
}

// ── 5) 使用分析数据就绪:计划卡片(累计/过期/下次续费)+ 性价比表 ─────────────
const readyPlan = {
  enabled: true, fee: 9.9, credits: 1000, startAt: NOW - 20 * 86400000, periodDays: 30, resetMode: 'days',
  autoRenew: false, expired: true, nextPlan: { fee: 49.9, credits: 5000, periodDays: 30, resetMode: 'days' },
  mergedKeys: ['old-key'],
  cycleStart: NOW - 20 * 86400000, cycleEnd: NOW - 1 * 86400000, cycleTokens: 100e6, cycleCost: 50,
  brokenEven: true, tokensPerCredit: 100, effectiveRate: 0.0000001,
  cumulativeTokens: 800e6, cumulativeCost: 800, cumulativeFee: 19.8,
  rangeWeightedCost: 19.8, rangePaygCost: 900,
  prevCycle: null, pending: null, cycles: [{ start: NOW - 50 * 86400000, end: NOW - 20 * 86400000, fee: 9.9, tokens: 400e6, cost: 400 }],
}
const readyAnalysis = {
  fromMs: NOW - 30 * 86400000, toMs: NOW, currency: '¥',
  models: [{ key: 'p1', brand: 'P1', model: 'm-big', provider: 'p1', calls: 10, cacheIn: 0, cacheOut: 0, output: 800e6, cacheWrite: 0, reasoning: 0, tokens: 800e6, cost: 800, actualCost: 19.8, officialCost: 900 }],
  keys: [{ key: 'p1', provider: 'p1', calls: 10, tokens: 800e6, cost: 800, models: [{ model: 'm-big', provider: 'p1', calls: 10, tokens: 800e6, cost: 800 }], plan: readyPlan }],
  rankings: [{ key: 'p1', model: 'm-big', brand: 'P1', usingPrev: false, collecting: false, tokens: 800e6, amount: 19.8, ratio: 800e6 / 19.8 }],
  perCallModels: [], daily: [], maxDailyCost: 0,
}
const readyClient = createClient((src) => LAYOUT(src).replace(
  "const [data, setData] = React.useState({ status: 'idle', analysis: null, error: null })",
  `const [data, setData] = React.useState({ status: 'ready', analysis: ${JSON.stringify(readyAnalysis)}, error: null })`,
))
const readyTree = readyClient.__components.AnalysisSection(props)
const readyText = textOf(readyTree)
for (const label of ['累计', '已过期', '下次续费生效', '19.8']) {
  assert.ok(readyText.includes(label), '分析页计划卡片缺少内容: ' + label)
}
// 0.4.0-preview.3 · Token Plan 回本提示改为单列账单式卡片:主指标、状态与周期信息分组呈现。
{
  const readyNodes = nodesOf(readyTree)
  const list = readyNodes.find((n) => hasClass(n, 'tn-plan-subscriptions'))
  assert.ok(list, '回本提示应使用单列账单式列表容器')
  const cards = nodesOf(readyTree).filter((n) => hasClass(n, 'tn-plan-subscription'))
  assert.equal(cards.length, 1, '一张 Token Plan 对应一张账单式卡片')
  const card = cards[0]
  assert.equal(card.type, 'article', '回本卡片应为独立 article 语义节点')
  const cardNodes = nodesOf(card)
  const cardText = textOf(card)
  const payArea = cardNodes.find((n) => hasClass(n, 'tn-plan-pay'))
  const payHead = cardNodes.find((n) => hasClass(n, 'tn-plan-payhead'))
  const cardHead = cardNodes.find((n) => hasClass(n, 'tn-plan-head'))
  const factsCol = cardNodes.find((n) => hasClass(n, 'tn-plan-facts-col'))
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-pay')).length, 1, '卡片左侧保留回本判断主区')
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-facts-col')).length, 1, '卡片右侧保留累计与模型信息区')
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-metric')).length, 2, '回本判断主区保留已用金额与订阅费两个指标')
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-bar') && n.props && n.props.role === 'progressbar').length, 1, '付费套餐进度条带 progressbar 语义')
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-model-row')).length, 1, '模型消耗按行展示')
  assert.equal(nodesOf(payHead).filter((n) => hasClass(n, 'tn-plan-badge')).length, 1, '回本标记移入「回本判断」区域标题行')
  assert.equal(nodesOf(cardHead).filter((n) => hasClass(n, 'tn-plan-badge')).length, 0, '卡片右上角不再放置回本标记')
  assert.ok(nodesOf(payArea).some((n) => hasClass(n, 'tn-plan-payhead')), '回本区域包含标题行')
  const validityNode = nodesOf(cardHead).find((n) => hasClass(n, 'tn-plan-validity'))
  assert.ok(validityNode && /已过期 \d+ 天/.test(textOf(validityNode)), '卡片右上角显示已过期时长')
  const readyFactLabels = cardNodes.filter((n) => hasClass(n, 'tn-plan-fact')).map((n) => textOf(nodesOf(n).find((x) => x.type === 'dt')))
  assert.deepEqual(readyFactLabels, ['每 Credit ≈', '累计'], '不再显示自动重置与周期时间段字段')
  assert.ok(nodesOf(factsCol).some((n) => hasClass(n, 'tn-plan-models')), '模型消耗放在卡片右侧栏内')
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-actions')).length, 0, '默认不显示重置当前周期操作')
  assert.ok(!cardText.includes('重置当前周期'), '卡片正文不再出现重置当前周期按钮')
  assert.ok(cardNodes.some((n) => hasClass(n, 'tn-plan-alert')), '过期状态保留独立提示条')
  assert.ok(cardNodes.some((n) => hasClass(n, 'tn-plan-next')), '下次续费生效信息保留')
  assert.ok(cardNodes.some((n) => hasClass(n, 'tn-plan-tag')), '连续订阅 / 合并订阅标签保留')
  assert.ok(cardText.includes('已回本') && cardText.includes('已过期') && cardText.includes('下次续费生效'), '回本状态、过期状态与续费提示同时可读')
  assert.ok(cardText.includes('加权实际订阅费') && cardText.includes('按量付费价格'), '回本卡片显示筛选范围内的加权实际订阅费与按量付费价格')
  assert.ok(cardText.includes('19.8') && cardText.includes('900'), '回本卡片显示筛选范围内的两个金额合计')
  assert.ok(cardText.includes('历史周期 · 1'), '历史周期折叠入口显示数量')
  assert.equal(cardNodes.filter((n) => hasClass(n, 'tn-plan-row')).length, 0, '旧的挤在一行的回本布局已移除')
}
// 免订阅费套餐:不再误标成「未回本」,也不绘制无意义的 0% 进度条。
{
  const freeAnalysis = JSON.parse(JSON.stringify(readyAnalysis))
  freeAnalysis.keys[0].plan.fee = 0
  freeAnalysis.keys[0].plan.cycleCost = 0
  freeAnalysis.keys[0].plan.brokenEven = false
  freeAnalysis.keys[0].plan.rangeWeightedCost = 0
  freeAnalysis.keys[0].plan.rangePaygCost = 0
  freeAnalysis.keys[0].plan.expired = false
  freeAnalysis.keys[0].plan.cycleEnd = NOW + 10 * 86400000
  const freeClient = createClient((src) => LAYOUT(src).replace(
    "const [data, setData] = React.useState({ status: 'idle', analysis: null, error: null })",
    `const [data, setData] = React.useState({ status: 'ready', analysis: ${JSON.stringify(freeAnalysis)}, error: null })`,
  ))
  const freeTree = freeClient.__components.AnalysisSection(props)
  const freeCard = nodesOf(freeTree).find((n) => hasClass(n, 'tn-plan-subscription'))
  const freeText = textOf(freeCard)
  assert.ok(freeCard, '免订阅费套餐仍渲染卡片')
  assert.ok(freeText.includes('免订阅费') && !freeText.includes('未回本'), '订阅费为 0 时显示免订阅费，不误报未回本')
  assert.equal(nodesOf(freeCard).filter((n) => hasClass(n, 'tn-plan-bar')).length, 0, '免订阅费时不显示 0% 进度条')
  assert.ok(freeText.includes('订阅费为 0，无需判断回本。'), '免订阅费时展示明确说明')
  assert.ok(freeText.includes('剩余 10 天'), '免订阅费套餐右上角仍显示剩余有效期')
}
for (const needle of [
  '.tn-window .tn-plan-cards.tn-plan-subscriptions{display:flex;flex-direction:column;gap:14px}',
  '.tn-window .tn-plan-card.tn-plan-subscription{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"head head" "alert alert" "pay facts" "foot facts" "pending pending"',
  '@media (max-width:900px){.tn-plan-subscription,.tn-window .tn-plan-card.tn-plan-subscription{grid-template-columns:1fr;grid-template-areas:"head" "alert" "pay" "facts" "foot" "pending"}',
  "planExpiredAnalysisHint: '当前周期已结束。",
  "planDaysLeft: '剩余 {days} 天'",
  "planDaysExpired: '已过期 {days} 天'",
]) {
  assert.ok(SOURCE.includes(needle), '回本提示新版样式或提示文案缺失: ' + needle)
}
assert.ok(SOURCE.includes('padding-bottom:calc(var(--tn-today-sticky-gap) - 2px);margin-bottom:calc(2px - var(--tn-today-sticky-gap));background:var(--tn-paper)'), '固定区必须把底部空隙计入自身高度，并用负底边距保持静止布局不变')
assert.ok(!SOURCE.includes('.tn-window .tn-sticky-view-top::after,.tn-window .tn-today-sticky-metrics::after{'), '固定区底部不再用伪元素遮罩')
// 性价比表不再显示「统计口径 / 本周期 / 正在统计」列
const readyAnalysisSrc = SOURCE.slice(SOURCE.indexOf('function AnalysisSection(props)'), SOURCE.indexOf('function AnalysisSection(props)') + 60000)
assert.equal((readyAnalysisSrc.match(/ratioScopeColumn/g) || []).length, 0, '性价比表不再显示统计口径列')
assert.equal((readyAnalysisSrc.match(/t\('collecting'\)/g) || []).length, 0, '性价比表不再显示「正在统计」标记')

// ── 6) 「按次调用回本提示」只渲染一次(源码级断言)──────────────────────────
const analysisStart = SOURCE.indexOf('function AnalysisSection(props)')
const analysisEnd = SOURCE.indexOf('\n    function ', analysisStart + 10)
const analysisSrc = SOURCE.slice(analysisStart, analysisEnd > 0 ? analysisEnd : undefined)
assert.equal((analysisSrc.match(/t\('perCallBreakTitle'\)/g) || []).length, 2, '按次回本提示:1 个标题 + 1 个 svg aria-label(重复渲染已修复)')
assert.equal((analysisSrc.match(/t\('perCallBreakHint'\)/g) || []).length, 1, '按次回本提示说明只渲染一次')
assert.equal((analysisSrc.match(/t\('ratioTitle'\)/g) || []).length, 1, '性价比标题为 block-title 元素')

// ── 8) 0.4.0 preview:范围 / 筛选按钮 / 卡片排序 / 间距 / 悬停说明 ──────────────
{
  const at = Date.UTC(2026, 11, 16, 5, 0)
  const allRange = base.__rangeBounds('all', '', '', at)
  assert.equal(allRange.fromMs, 0, '「全部」范围从 0 开始')
  assert.equal(allRange.toMs, at, '「全部」范围截止到当前时间')
  assert.equal(base.__rangeBounds('1m', '', '', at).fromMs, at - 30 * 86400000, '预设范围保持原语义')
  assert.equal(base.__rangeBounds('unknown', '', '', at).fromMs, at - 30 * 86400000, '未知范围仍回退到 30 天')
  const custom = base.__rangeBounds('custom', '2026-12-01T00:00:00Z', '2026-12-02T00:00:00Z', at)
  assert.equal(custom.fromMs, Date.parse('2026-12-01T00:00:00Z'), '自定义范围起点')
  assert.equal(custom.toMs, Date.parse('2026-12-02T00:00:00Z'), '自定义范围终点')
  for (const Component of [StatsSection, AnalysisSection]) {
    const buttons = nodesOf(Component(props)).filter((n) => hasClass(n, 'tn-chip') || hasClass(n, 'tn-query-btn'))
    assert.equal(buttons.filter((n) => hasClass(n, 'tn-chip')).length, 9, '范围按钮数量 = 9(含全部与自定义)')
    assert.equal(buttons.filter((n) => hasClass(n, 'tn-query-btn')).length, 0, '预设范围下不显示查询按钮')
    assert.ok(textOf(buttons).includes('全部') && !textOf(buttons).includes('全部时间'), '范围按钮显示「全部」')
  }
  assert.ok(SOURCE.includes('.tn-filterbar>.tn-chip{display:inline-flex') && SOURCE.includes('flex:0 0 64px;width:64px'), '日期按钮统一 64×32')
  assert.ok(SOURCE.includes('.tn-custom>.tn-query-btn{') && SOURCE.includes('margin-left:auto') && SOURCE.includes('background:var(--tn-yellow)'), '查询按钮只在自定义面板内靠右显示')
  const customRangeClient = createClient((src) => LAYOUT(src).replaceAll(
    "const [rangeId, setRangeId] = React.useState('1m')",
    "const [rangeId, setRangeId] = React.useState('custom')",
  ))
  for (const [name, Component] of [['StatsSection', customRangeClient.__components.StatsSection], ['AnalysisSection', customRangeClient.__components.AnalysisSection]]) {
    const tree = Component(props)
    const customPanel = nodesOf(tree).find((n) => hasClass(n, 'tn-custom'))
    assert.ok(customPanel, name + ' 自定义范围时展开日期面板')
    const query = nodesOf(customPanel).filter((n) => hasClass(n, 'tn-query-btn'))
    assert.equal(query.length, 1, name + ' 自定义面板内显示一个查询按钮')
    assert.equal(textOf(query[0]), '查询', name + ' 查询按钮文案保持明确')
  }

  const settingsTree = SettingsSection(props)
  const settingsGrid = nodesOf(settingsTree).find((n) => hasClass(n, 'tn-settings-grid'))
  assert.ok(settingsGrid, '设置页存在双列网格')
  assert.deepEqual(settingsGrid.children.map((card) => {
    const title = nodesOf(card).find((n) => hasClass(n, 'tn-settings-card-title'))
    return title ? textOf(title) : ''
  }), ['插件总开关', '账本保留天数'], '设置页只保留非通知配置')
  assert.ok(nodesOf(settingsTree).some((n) => hasClass(n, 'tn-settings-state') && n.children.includes('已开启')), '插件总开关显示当前开启状态')
  assert.ok(nodesOf(settingsTree).some((n) => hasClass(n, 'tn-settings-range-value')), '账本保留天数使用独立的大号数值显示')
  assert.equal(nodesOf(settingsTree).filter((n) => hasClass(n, 'tn-settings-panel')).length, 2, '设置页分为插件配置与清除数据两个外层清晰面板')
  assert.ok(nodesOf(settingsTree).some((n) => typeof n.type === 'function' && n.type.name === 'ProviderIdManageSection'), '设置页嵌入独立 Provider 管理面板')
  assert.ok(nodesOf(settingsTree).some((n) => typeof n.type === 'function' && n.type.name === 'UpdatePanel'), '设置页嵌入独立插件更新面板')
  assert.ok(nodesOf(settingsTree).some((n) => hasClass(n, 'tn-settings-danger-badge')) && !nodesOf(settingsTree).some((n) => hasClass(n, 'tn-table')), '危险操作区带独立标记，设置页不再使用宽表格')
  assert.ok(SOURCE.includes('.tn-window .tn-settings-grid>.tn-settings-card{') && SOURCE.includes('.tn-provider-row{display:grid;'), '设置页新卡片与 Provider 目录样式存在')
  assert.ok(SOURCE.includes('.tn-window .tn-settings-danger .tn-clear-panel{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(290px,.95fr)'), '清除数据改为两栏危险操作区')
  assert.ok(SOURCE.includes('.tn-update-board{display:flex;') && SOURCE.includes('.tn-window .tn-settings-update .tn-update-btn.is-primary{'), '更新面板与主操作按钮样式存在')
  const notifyTree = NotificationsSection(props)
  const notifyNodes = nodesOf(notifyTree)
  assert.ok(notifyNodes.some((n) => hasClass(n, 'tn-notify-channel')), '通知页有独立的通道状态区')
  const pinnedNotify = nodesOf(NotificationsSection({ ...props, stickyTop: true }))
  const pinWrap = pinnedNotify.find((n) => hasClass(n, 'tn-notify-channel-wrap'))
  assert.ok(pinWrap && hasClass(pinWrap, 'tn-view-top') && hasClass(pinWrap, 'tn-sticky-view-top'), '通知页吸顶时通道卡片使用与其它页相同的固定层类')
  assert.ok(nodesOf(pinWrap).some((n) => hasClass(n, 'tn-notify-channel')), '固定层只包裹通知通道卡片，事件列表仍可滚动')
  assert.ok(!hasClass(notifyNodes.find((n) => hasClass(n, 'tn-notify-channel-wrap')), 'tn-sticky-view-top'), '非弹窗 / 告警状态不启用吸顶')
  assert.ok(SOURCE.includes("el(NotificationsSection, { hooks: props.hooks, api, onDirty: onChildDirty, stickyTop: pinChrome })"), '通知页由外层与其它页一致的 pinChrome 开关驱动')
  assert.ok(SOURCE.includes('.tn-window .tn-sticky-view-top,.tn-window .tn-today-sticky-metrics{position:sticky;top:calc(var(--tn-head-height,49.4px)'), '吸顶层复用统一的页头高度 / 间距变量')
  const notifyRows = notifyNodes.filter((n) => hasClass(n, 'tn-notify-row'))
  assert.equal(notifyRows.length, 4, '提醒事件分为四行')
  for (const title of ['任务完成提醒', '目标达成提醒', '权限请求提醒', '提问提醒']) {
    assert.ok(textOf(notifyTree).includes(title), '通知页缺少提醒事件: ' + title)
  }
  assert.equal(notifyNodes.filter((n) => hasClass(n, 'tn-notify-switch')).length, 13, '通道总开关 + 四个事件开关 + 八个内容开关')
  assert.ok(textOf(notifyTree).includes('已开启 4 / 4'), '通知页显示已开启事件数量')
  const customIndex = notifyNodes.findIndex((n) => hasClass(n, 'tn-notify-custom'))
  const firstRowIndex = notifyNodes.findIndex((n) => hasClass(n, 'tn-notify-row'))
  const secondRowIndex = notifyNodes.findIndex((n, i) => i > firstRowIndex && hasClass(n, 'tn-notify-row'))
  assert.ok(customIndex > firstRowIndex && customIndex < secondRowIndex, '自定义通知内容位于任务完成提醒下方')
  assert.ok(textOf(notifyTree).includes('通知内容') && textOf(notifyTree).includes('用量明细'), '通知内容面板与分组标题存在')
  assert.ok(textOf(notifyTree).includes('已选'), '内容编排台保留克制的选择计数')
  const contentRows = notifyNodes.filter((n) => hasClass(n, 'tn-notify-content-row'))
  const contentSwitches = contentRows.map((row) => nodesOf(row).find((n) => n.type === 'input' && hasClass(n, 'tn-notify-switch')))
  assert.equal(contentRows.length, 8, '通知内容为 3 项基础信息 + 5 项用量明细，每项独占一行')
  assert.equal(contentSwitches.length, 8, '每行右侧一个内容开关')
  assert.ok(contentSwitches.every((n) => n && n.props.checked === true), '通知内容默认全部显示')
  assert.ok(SOURCE.includes('.tn-notify-content-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 24px;align-items:start;min-width:0}'), '基础信息与用量明细两组并排，填满左侧宽度')
  assert.ok(SOURCE.includes('@media (max-width:600px){.tn-notify-content-groups{grid-template-columns:1fr}}'), '窄屏时两组恢复纵向堆叠')
  assert.ok(contentRows.slice(0, 3).some((row) => hasClass(row, 'tone-yellow')) && contentRows.slice(0, 3).some((row) => hasClass(row, 'tone-red')) && contentRows.slice(0, 3).some((row) => hasClass(row, 'tone-blue')), '基础信息保留三原色小几何符号编码')
  assert.ok(contentRows.slice(0, 3).every((row) => nodesOf(row).some((x) => x.type === 'svg')), '基础信息行带几何图形符号')
  assert.ok(contentRows.slice(3).every((row) => !nodesOf(row).some((x) => x.type === 'svg')), '用量明细行保持简洁无几何符号')
  assert.ok(SOURCE.includes('.tn-notify-content-row{position:relative;display:grid;grid-template-columns:16px minmax(0,1fr) 46px;'), '内容选项每行左侧标签、右侧 46px 开关')
  const preview = notifyNodes.find((n) => hasClass(n, 'tn-notify-preview'))
  assert.ok(preview && textOf(preview).includes('第 5 轮任务已完成 · 24.59M tokens'), '自定义面板带实时通知预览')
  const previewToast = nodesOf(preview).find((n) => hasClass(n, 'tn-notify-preview-toast'))
  assert.ok(previewToast && hasClass(previewToast, 'is-win11') && previewToast.props['data-windows-version'] === '11', 'Windows 11 下使用 Win11 通知预览')
  assert.ok(nodesOf(previewToast).some((n) => hasClass(n, 'tn-notify-preview-appbar')) && textOf(previewToast).includes('DeepSeek Harness'), '预览包含应用名与顶栏')
  const previewIcon = nodesOf(previewToast).find((n) => hasClass(n, 'tn-notify-preview-appicon'))
  assert.ok(previewIcon && previewIcon.type === 'img' && String(previewIcon.props.src).includes('dsh-icon-12064ff340e6.png') && previewIcon.props.alt === '' && previewIcon.props['aria-hidden'] === 'true', 'Windows 通知预览使用 DSH 应用图标')
  assert.ok(fs.existsSync(path.join(here, '..', 'lib', 'assets', 'dsh-icon-12064ff340e6.png')), 'DSH 应用图标资源随插件一同打包')
  assert.ok(SOURCE.includes('.tn-notify-preview-appicon{display:block;flex:none;width:18px;height:18px;border-radius:4px;background:#f5f5f5;object-fit:cover}'), 'DSH 应用图标在预览中保持 18px 方形尺寸')
  assert.ok(!SOURCE.includes("className: 'tn-notify-preview-appicon', 'aria-hidden': 'true' }, 'D'"), '预览不再用字母 D 充当应用图标')
  assert.ok(nodesOf(previewToast).some((n) => hasClass(n, 'tn-notify-preview-action')) && textOf(previewToast).includes('关闭'), '预览包含底部关闭按钮')
  const inAppPreview = nodesOf(preview).find((n) => hasClass(n, 'tn-toast'))
  assert.ok(inAppPreview, '通知内容面板同时提供应用内通知预览')
  assert.ok(textOf(inAppPreview).includes('查看对话') && textOf(inAppPreview).includes('第 5 轮任务已完成'), '应用内通知预览复用真实卡片结构与标题正文')
  assert.ok(textOf(preview).includes('应用内通知（前台）') && textOf(preview).includes('Windows 11 通知（后台）'), '示例预览同时标注应用内 / Windows 11 两种通知方式')
  assert.ok(SOURCE.includes('.tn-notify-custom-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,300px);'), '示例预览列与应用内预览同宽')
  assert.ok(SOURCE.includes('.tn-notify-preview{display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;max-width:300px}'), '窄屏单列时示例预览宽度仍与真实卡片一致')
  assert.ok(SOURCE.includes('.tn-notify-preview-inapp{display:flex;min-width:0}') && SOURCE.includes('.tn-notify-preview-inapp .tn-toast{width:100%;max-width:100%;pointer-events:none;animation:none}'), '应用内预览左对齐并铺满预览列、不响应鼠标与动画')
  assert.ok(!SOURCE.includes('.tn-notify-preview-inapp{display:flex;justify-content:flex-end'), '应用内预览不再单独右对齐')
  assert.ok(SOURCE.includes('.tn-notify-content-list{display:flex;flex-direction:column;min-width:0}') && !SOURCE.includes('.tn-notify-content-list{display:flex;flex-direction:column;min-width:0;border:'), '内容选项去掉外框与分隔线，保留轻盈的行距')
  assert.ok(SOURCE.includes('.tn-notify-content-row.is-on{color:var(--tn-ink)}') && !SOURCE.includes('.tn-notify-content-row.is-on{background:') && !SOURCE.includes('.tn-notify-content-row:hover{background:'), '内容选项去掉底纹，仅用文字颜色与字重表达选中态')
  assert.ok(SOURCE.includes('.tn-notify-preview-toast{display:flex;flex-direction:column;gap:3px;min-width:0;padding:10px 12px 12px;border:1px solid #3c3c3c;border-radius:9px;background:#202020;'), '预览模拟 Win11 深色圆角通知弹窗')
  assert.ok(SOURCE.includes('.tn-notify-preview-toast.is-win10{padding:8px 10px 10px;border-radius:3px;background:#242424;box-shadow:0 3px 10px rgba(0,0,0,.3)}'), 'Windows 10 下切换为直角紧凑通知预览')
  assert.ok(SOURCE.includes('可选兼容:修正 dsh-better-sidebar 的「任务详情」弹窗排版'), '保留对任务详情弹窗的可选 CSS 兼容覆盖')
  assert.ok(SOURCE.includes('[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"]{') && SOURCE.includes('padding:var(--ds-sidebar-gutter,16px)'), '任务详情弹窗正文具备独立内边距与间距')
  assert.ok(SOURCE.includes(':has(> [class*="taskDanger"])') && SOURCE.includes('margin-left:auto'), '任务详情弹窗页脚按钮按组排列且保留删除操作隔离')
  assert.ok(!SOURCE.includes("require('dsh-better-sidebar'") && !SOURCE.includes('from \'dsh-better-sidebar\''), '弹窗兼容只用 CSS，不引入 dsh-better-sidebar 运行时代码')
  const win10Snapshot = { ...snapshot, health: { ...snapshot.health, windowsVersion: '10' } }
  const win10NotifyTree = NotificationsSection({ ...props, hooks: { taskNotice: { get: () => win10Snapshot, subscribe: () => () => {} } } })
  const win10PreviewToast = nodesOf(win10NotifyTree).find((n) => hasClass(n, 'tn-notify-preview-toast'))
  assert.ok(win10PreviewToast && hasClass(win10PreviewToast, 'is-win10') && win10PreviewToast.props['data-windows-version'] === '10', 'Windows 10 下自动切换通知预览样式')
  assert.ok(textOf(win10NotifyTree).includes('Windows 10 通知（后台）'), 'Windows 10 下示例预览标注当前系统版本')
  assert.ok(!SOURCE.includes('NOTIFICATION COMPOSER') && !SOURCE.includes('tn-notify-preview-swatches') && !SOURCE.includes('tn-notify-content-option-palette'), '已去掉过度装饰的旧编排台元素')
  assert.ok(SOURCE.includes('.tn-notify-channel{display:grid;grid-template-columns:236px minmax(0,1fr)') && SOURCE.includes('.tn-notify-switch:checked{background:var(--tn-blue)}'), '通知通道与方形开关样式存在')
  assert.ok(SOURCE.includes('.tn-notify-row:hover .tn-notify-switch:not(:disabled),.tn-notify-content-row:hover .tn-notify-switch:not(:disabled){box-shadow:2px 2px 0 var(--tn-ink)}'), '通知开关悬停统一为 2px 墨色硬阴影（悬停整行也生效）')
  assert.ok(SOURCE.includes('.tn-pm-switch-track{position:relative;display:inline-block;width:46px;height:26px;flex:none;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper);transition:background-color var(--tn-mo-1) ease,box-shadow var(--tn-mo-1) ease}'), 'Token Plan 开关与通知开关统一为 46×26 轨道')
  assert.ok(SOURCE.includes('.tn-pm-switch-thumb{position:absolute;top:2px;left:2px;width:19px;height:19px;background:var(--tn-ink);transition:transform var(--tn-mo-2) var(--tn-ease),background-color var(--tn-mo-1) ease}'), 'Token Plan 开关与通知开关统一为 19×19 滑块')
  assert.ok(SOURCE.includes('.tn-pm-switch input:checked+.tn-pm-switch-track .tn-pm-switch-thumb{transform:translateX(20px);background:var(--tn-yellow)}'), 'Token Plan 开关选中态与通知开关同色同位移')
  assert.ok(SOURCE.includes('.tn-pm-switch:hover .tn-pm-switch-track,.tn-pm-renew:hover .tn-pm-switch-track{box-shadow:2px 2px 0 var(--tn-ink)}'), 'Token Plan 开关悬停也使用同样的 2px 墨色硬阴影')
  assert.ok(SOURCE.includes('.tn-settings-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:20px;align-items:stretch}'), '设置卡片按 5:7 的十二列比例并排')
  assert.ok(SOURCE.includes('.tn-widget-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px;align-items:stretch;min-width:0}'), '工具箱卡片按 6:6 的十二列网格并排')
  assert.ok(SOURCE.includes('.tn-window .tn-toggle{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;width:46px;height:26px;'), '工具箱 ON/OFF 也统一为 46×26 滑动开关')
  assert.ok(SOURCE.includes('.tn-window .tn-toggle::after{content:"";position:absolute;top:2px;left:2px;width:19px;height:19px;background:var(--tn-ink);'), '工具箱开关也使用统一 19px 滑块')
  assert.ok(SOURCE.includes('.tn-window .tn-toggle:hover{background:var(--tn-paper);box-shadow:2px 2px 0 var(--tn-ink)}') && SOURCE.includes('.tn-window .tn-toggle.on:hover{background:var(--tn-blue);box-shadow:2px 2px 0 var(--tn-ink)}'), '工具箱开关悬停复用统一硬阴影')
  assert.ok(SOURCE.includes('.tn-window .tn-check input[type=checkbox]{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:18px;height:18px;'), '原生复选框改为方角自绘样式')
  assert.ok(SOURCE.includes('.tn-window .tn-range::-webkit-slider-runnable-track{box-sizing:border-box;height:8px;border:1.5px solid var(--tn-ink);') && SOURCE.includes('.tn-window .tn-range::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;'), '滑块统一为 8px 墨线轨道 + 18px 蓝色方滑块')
  assert.ok(SOURCE.includes('.tn-notify-events-title{margin:0;padding-left:10px;border-left:4px solid var(--tn-red);font:700 16px/1.4'), '通知页事件区标题使用全站统一的红色立标 + 16px 标题')
  assert.ok(SOURCE.includes('.tn-window .tn-settings-section>.tn-toolbar .tn-widget-name{padding-left:10px;border-left:4px solid var(--tn-red);font-size:16px;'), '工具箱二级页标题沿用统一红色立标')
  assert.ok(SOURCE.includes('.tn-window .tn-subhead{font-size:16px}') && SOURCE.includes('.tn-pm-title{font-size:16px}'), '全站小节标题统一为 16px')
  assert.ok(!SOURCE.includes('tn-price-page>.tn-cards') && !SOURCE.includes('PriceFields('), '旧价格编辑顶部配置卡与输入网格已移除')

  // 0.4.0-preview.3:Token Plan Key 管理改为「订阅卡片 + 回本概览 + 其他 Key 目录」布局
  let openedCycleEditor = 0
  const manageTree = TokenPlanKeyManageSection({ ...props, onOpenCycleEditor: () => { openedCycleEditor += 1 } })
  const manageCards = nodesOf(manageTree).filter((n) => hasClass(n, 'tn-pm-card'))
  assert.equal(manageCards.length, 1, '已配置订阅的 Key 渲染为管理卡片')
  assert.equal(nodesOf(manageTree).filter((n) => hasClass(n, 'tn-card')).length, 0, '旧 Key 卡片不再出现')
  assert.ok(nodesOf(manageTree).some((n) => hasClass(n, 'tn-pm-list')), '已启用订阅使用独立列表')
  assert.equal(nodesOf(manageTree).filter((n) => n.type === 'input' && hasClass(n, 'tn-pm-input')).length, 4, '订阅参数包含 4 个输入框')
  assert.equal(nodesOf(manageTree).filter((n) => hasClass(n, 'tn-pm-select')).length, 1, '自动重置使用下拉选择')
  assert.equal(nodesOf(manageTree).filter((n) => n.type === 'input' && n.props.role === 'switch').length, 2, '卡片提供订阅开关与连续订阅开关')
  const switchInputs = nodesOf(manageTree).filter((n) => n.type === 'input' && n.props.role === 'switch')
  assert.ok(switchInputs.every((n) => typeof n.props['aria-label'] === 'string' && n.props['aria-label'] !== ''), '所有开关都有可访问名称')
  const paybackPanel = nodesOf(manageCards[0]).find((n) => hasClass(n, 'tn-pm-payback'))
  assert.ok(paybackPanel, '卡片右栏为独立回本概览')
  assert.equal(nodesOf(paybackPanel).filter((n) => hasClass(n, 'tn-pm-metric')).length, 2, '回本概览并排展示官方按量金额 / 订阅费')
  assert.ok(nodesOf(paybackPanel).some((n) => hasClass(n, 'tn-pm-bar')), '回本概览包含进度条')
  assert.ok(textOf(paybackPanel).includes('等待用量数据'), '回本数据未返回时显示等待态,不误报未回本')
  const cycleBar = nodesOf(paybackPanel).find((n) => hasClass(n, 'tn-pm-cyclebar'))
  assert.ok(cycleBar, '回本概览提供周期导航带')
  const cycleNavButtons = nodesOf(cycleBar).filter((n) => n.type === 'button' && hasClass(n, 'tn-pm-cycle-btn'))
  assert.equal(cycleNavButtons.length, 2, '周期导航带包含上一周期 / 下一周期两个按钮')
  assert.deepEqual(cycleNavButtons.map((n) => textOf(n)), ['← 上一周期', '下一周期 →'], '周期导航按钮文案明确')
  assert.equal(cycleNavButtons[0].props.disabled, false, '当前周期存在历史周期时上一周期可用')
  assert.equal(cycleNavButtons[1].props.disabled, true, '当前周期没有下一周期时按钮禁用')
  assert.ok(textOf(cycleBar).includes('当前周期'), '默认选中并标注当前周期')
  assert.ok(typeof cycleNavButtons[0].props.onClick === 'function' && typeof cycleNavButtons[1].props.onClick === 'function', '周期导航按钮已接线')
  assert.ok(SOURCE.includes('.tn-pm-cyclebar{display:grid;grid-template-columns:auto minmax(0,1fr) auto'), '周期导航带沿用横向三段布局')
  assert.ok(SOURCE.includes('.tn-window .tn-pm .tn-pm-cycle-btn:hover:not(:disabled){background:var(--tn-yellow);color:var(--tn-ink);border-color:var(--tn-ink);box-shadow:2px 2px 0 var(--tn-ink);transform:translate(-1px,-1px)}'), '周期导航按钮悬停沿用黄色纸面、墨线与硬阴影')
  const emptyConvert = nodesOf(paybackPanel).find((n) => hasClass(n, 'tn-pm-convert'))
  assert.ok(emptyConvert && textOf(emptyConvert).includes('1 Credit ≈ — tokens'), 'Credit 换算自动显示结果，无按钮也无需点击')
  assert.ok(textOf(emptyConvert).includes('正在读取用量'), 'Credit 换算在用量加载前显示等待态')
  assert.ok(!nodesOf(manageTree).some((n) => hasClass(n, 'tn-pm-convert-btn')), 'Credit 换算按钮已移除')
  const convertSeedClient = createClient((src) => LAYOUT(src).replace(
    'const [enumData, setEnumData] = React.useState(null) // 全量消耗(进度/换算)',
    'const [enumData, setEnumData] = React.useState({ keys: [{ key: \'p1\', cacheIn: 120000, cacheOut: 0, output: 70000, cacheWrite: 10000, reasoning: 0 }] })',
  ))
  const convertTree = convertSeedClient.__components.TokenPlanKeyManageSection(props)
  const convertRate = nodesOf(convertTree).find((n) => hasClass(n, 'tn-pm-convert'))
  assert.ok(convertRate, 'Credit 换算结果自动渲染')
  const convertRateText = textOf(convertRate)
  assert.ok(convertRateText.includes('1 Credit ≈ 200 tokens'), 'Credit 换算按当前范围 tokens ÷ Credits 自动计算')
  assert.ok(convertRateText.includes('200.0K tokens ÷ 1,000 Credits'), 'Credit 换算结果下方同时展示计算依据')
  assert.ok(!SOURCE.includes('tn-pm-convert-auto'), '换算区不再单独显示「自动计算」标签')
  const rateValueCss = SOURCE.match(/\.tn-pm-rate-value\{([^}]*)\}/)
  assert.ok(rateValueCss && rateValueCss[1].includes('font-size:22px') && rateValueCss[1].includes('color:var(--tn-ink)') && !rateValueCss[1].includes('var(--tn-blue)'), '换算主数字沿用上方指标的大号墨色样式')
  assert.ok(SOURCE.includes('.tn-pm-rate-label{font-size:11.5px;line-height:1.45;font-weight:500;color:#625b50}'), '换算标签沿用上方指标标签样式')
  const convertCss = SOURCE.match(/\.tn-pm-convert\{([^}]*)\}/)
  assert.ok(convertCss && !convertCss[1].includes('border-left') && !convertCss[1].includes('background'), '换算区不再使用独立卡片框与蓝色强调条')
  const deleteAttrBtns = nodesOf(manageCards[0]).filter((n) => n.type === 'button' && hasClass(n, 'tn-pm-delete-btn'))
  assert.equal(deleteAttrBtns.length, 1, '订阅卡片只保留一个删除 Token Plan 属性按钮')
  assert.equal(textOf(deleteAttrBtns[0]), '删除 Token Plan 属性', '删除 Token Plan 属性按钮文案清晰')
  assert.ok(typeof deleteAttrBtns[0].props.onClick === 'function', '删除 Token Plan 属性按钮接到确认弹窗')
  assert.ok(!SOURCE.includes('tn-pm-danger-link'), '旧删除链接样式与入口已移除')
  assert.ok(!SOURCE.includes('tn-pm-change-btn') && !SOURCE.includes('tn-pm-change-panel'), '套餐更改入口与面板已移除')
  assert.ok(!SOURCE.includes("t('planChange')") && !SOURCE.includes('const startChange') && !SOURCE.includes('const saveChange'), '套餐更改交互已清理')
  const cycleBtn = nodesOf(manageTree).find((n) => hasClass(n, 'tn-pm-tool-primary'))
  assert.ok(cycleBtn && cycleBtn.type === 'button', '分组标题栏提供周期编辑器入口')
  cycleBtn.props.onClick()
  assert.equal(openedCycleEditor, 1, '周期编辑器入口保持原有跳转行为')
  assert.ok(SOURCE.includes('.tn-pm-body{display:grid;grid-template-columns:minmax(0,7fr) minmax(290px,5fr)'), '宽屏订阅设置与回本概览按 7:5 十二列比例对齐')
  assert.ok(SOURCE.includes('@media (max-width:960px){.tn-pm-body{grid-template-columns:1fr}'), '窄屏回本概览折为单栏')
  assert.ok(!SOURCE.includes('className: \'tn-pm-savebar\'') && !SOURCE.includes('onSaveAll: props.onSaveAll') && !SOURCE.includes('savePlansNow'), 'Token Plan 不再有区块内保存按钮,草稿只交给左下角保存')
  assert.ok(SOURCE.includes('await s.save()'), '统一保存按登记顺序逐个执行草稿保存函数')
  const switchCss = SOURCE.match(/\.tn-pm-switch\{([^}]*)\}/)
  assert.ok(switchCss && switchCss[1].includes('position:relative'), '开关自身作为隐藏 checkbox 的定位容器')
  assert.ok(SOURCE.includes('.tn-pm-switch input{position:absolute;inset:0;z-index:1;width:100%;height:100%'), '开关 checkbox 覆盖可见轨道，聚焦位置与点击位置一致')
  assert.ok(SOURCE.includes('.tn-window,.tn-page-overlay{overflow:clip}'), '外层窗口不会被聚焦滚动而整页移出视口')

  const idleSnap = { ...snapshot, config: { ...snapshot.config, plans: {} } }
  const idleProps = { ...props, hooks: { taskNotice: { get: () => idleSnap, subscribe: () => () => {} } } }
  const idleTree = TokenPlanKeyManageSection(idleProps)
  assert.equal(nodesOf(idleTree).filter((n) => hasClass(n, 'tn-pm-card')).length, 0, '无订阅时不再渲染空订阅表单')
  assert.equal(nodesOf(idleTree).filter((n) => hasClass(n, 'tn-pm-idle-item')).length, 1, '未启用订阅的 Key 以紧凑目录行展示')
  assert.equal(nodesOf(idleTree).filter((n) => hasClass(n, 'tn-pm-input')).length, 0, '未启用订阅时不展开订阅字段')
  assert.equal(nodesOf(idleTree).filter((n) => n.type === 'input' && n.props.role === 'switch').length, 1, '其他 Key 提供直接启用开关')

  const pausedSnap = { ...snapshot, config: { ...snapshot.config, plans: { p1: { ...PLAN, enabled: false } } } }
  const pausedProps = { ...props, hooks: { taskNotice: { get: () => pausedSnap, subscribe: () => () => {} } } }
  const pausedTree = TokenPlanKeyManageSection(pausedProps)
  const pausedCard = nodesOf(pausedTree).find((n) => hasClass(n, 'tn-pm-card'))
  assert.ok(pausedCard && hasClass(pausedCard, 'is-paused'), '停用的订阅以独立停用卡片展示')
  assert.ok(textOf(pausedCard).includes('未生效(没续费)'), '停用卡片展示原有状态说明')
  assert.equal(nodesOf(pausedCard).filter((n) => n.type === 'input' && hasClass(n, 'tn-pm-input')).length, 0, '停用卡片不展示可编辑订阅字段')
  const pausedDelete = nodesOf(pausedCard).filter((n) => n.type === 'button' && hasClass(n, 'tn-pm-delete-btn'))
  assert.equal(pausedDelete.length, 1, '停用卡片同样提供唯一的删除 Token Plan 属性按钮')
  assert.equal(textOf(pausedDelete[0]), '删除 Token Plan 属性', '停用卡片的删除按钮文案与启用卡片一致')

  // 0.4.0-preview.3:删除 Token Plan 属性改为插件内确认弹窗,不再调用系统 confirm
  assert.ok(!SOURCE.includes("if (!window.confirm(t('planAttrDeleteConfirm'"), '删除订阅属性不再使用系统确认弹窗')
  const deleteClient = createClient((src) => LAYOUT(src).replace(
    'const [deleteConfirm, setDeleteConfirm] = React.useState(null) // { key, label }',
    'const [deleteConfirm, setDeleteConfirm] = React.useState({ key: \'p1\', label: \'Provider 1\' })',
  ))
  const deleteTree = deleteClient.__components.TokenPlanKeyManageSection(props)
  const confirmDialog = nodesOf(deleteTree).find((n) => hasClass(n, 'tn-pm-confirm'))
  assert.ok(confirmDialog, '删除确认使用插件自绘弹窗')
  assert.equal(confirmDialog.props.role, 'alertdialog', '确认弹窗为 alertdialog')
  assert.equal(confirmDialog.props['aria-modal'], 'true', '确认弹窗声明模态')
  assert.equal(confirmDialog.props['aria-labelledby'], 'tn-pm-confirm-title', '弹窗标题与可访问名称关联')
  const confirmText = textOf(confirmDialog)
  for (const label of ['删除 Token Plan 属性？', 'Provider 1', 'p1', '已有用量记录、金额和 Provider 配置会保留。', '此操作会立即保存，且无法撤销。']) {
    assert.ok(confirmText.includes(label), '删除确认弹窗缺少: ' + label)
  }
  const confirmButtons = nodesOf(confirmDialog).filter((n) => n.type === 'button')
  assert.deepEqual(confirmButtons.map((n) => textOf(n)), ['取消', '确认删除'], '删除确认提供取消与确认两个明确动作')
  assert.ok(confirmButtons.every((n) => typeof n.props.onClick === 'function'), '删除确认按钮均已接线')
  assert.ok(SOURCE.includes("if (e.key === 'Escape')") && SOURCE.includes("if (e.key !== 'Tab') return"), '删除确认支持 Esc 关闭与 Tab 焦点圈定')
  assert.ok(SOURCE.includes("className: 'tn-pm-confirm-veil', role: 'presentation'") && SOURCE.includes('if (e.target === e.currentTarget) closeDeleteConfirm()'), '删除确认支持点击遮罩关闭')
  const deleteBusyClient = createClient((src) => {
    const seeded = LAYOUT(src).replace(
      'const [deleteConfirm, setDeleteConfirm] = React.useState(null) // { key, label }',
      'const [deleteConfirm, setDeleteConfirm] = React.useState({ key: \'p1\', label: \'Provider 1\' })',
    )
    return seeded.replace('const [deleteBusy, setDeleteBusy] = React.useState(false)', 'const [deleteBusy, setDeleteBusy] = React.useState(true)')
  })
  const deleteBusyTree = deleteBusyClient.__components.TokenPlanKeyManageSection(props)
  const busyDialog = nodesOf(deleteBusyTree).find((n) => hasClass(n, 'tn-pm-confirm'))
  const busyButtons = nodesOf(busyDialog).filter((n) => n.type === 'button')
  assert.ok(busyButtons.every((n) => n.props.disabled === true), '删除请求进行中禁用两个动作')
  assert.ok(textOf(busyButtons[1]).includes('删除中…'), '删除请求进行中显示忙碌文案')
  assert.ok(SOURCE.includes('.tn-pm-confirm-veil{position:fixed;inset:0;z-index:120;') && SOURCE.includes('box-shadow:8px 8px 0 var(--tn-red)'), '确认弹窗沿用固定遮罩、墨线与红色硬阴影')
  const helpTree = base.__helpEl('测试说明')
  assert.equal(typeof helpTree.type, 'function', '说明使用 HelpTip 组件')
  const helpRender = helpTree.type(helpTree.props)
  assert.notEqual(helpRender.type, 'details', '说明不再是点击展开的 details')
  assert.equal(helpRender.type, 'span', '说明渲染为悬停触发器')
  assert.equal(helpRender.props.tabIndex, 0, '说明支持键盘聚焦')
  assert.equal(typeof helpRender.props.onMouseEnter, 'function', '说明绑定 mouseenter')
  assert.equal(typeof helpRender.props.onMouseLeave, 'function', '说明绑定 mouseleave')
  assert.equal(helpRender.children[0].props.className, 'tn-help-trigger', 'tooltip 以可见触发器为锚点')
  assert.ok(helpRender.children[0].props.ref, '触发器 ref 存在')
  assert.ok(helpRender.children[1] === null, '未悬停时不显示说明正文')
  assert.ok(SOURCE.includes('.tn-help{display:inline-flex;align-items:center;width:max-content;max-width:100%'), '说明容器不被纵向 flex 拉伸')
  // 统一 tooltip 规范:说明(HelpTip)、图表(ChartTip)、数据悬停(data-tn-tip 单例浮层)共用同一外观
  assert.ok(SOURCE.includes('.tn-tip{position:fixed;z-index:2147483600;box-sizing:border-box;width:max-content'), '所有 tooltip 共用 .tn-tip:fixed、随内容收缩、最高层')
  assert.ok(SOURCE.includes('border:1.5px solid #161513') && SOURCE.includes('background:#161513') && SOURCE.includes('box-shadow:4px 4px 0 #f2c43c'), 'tooltip 统一为墨底、1.5px 墨线、4px 黄色硬阴影')
  assert.ok(SOURCE.includes('padding:8px 11px') && SOURCE.includes('font:500 12px/1.65 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif'), 'tooltip 统一内边距、字号、行高与字体(中文 OPPOSans)')
  // 0.4.0-preview.2:英文符号(ASCII 标点)也走 Bahnschrift;箭头等 Bahnschrift 不含的字形仍留在范围外回退。
  assert.ok(/font-family:"Bahnschrift Latin"[^}]*unicode-range:U\+0020-007E,U\+00A0-00FF[^}]*U\+2013-2015[^}]*U\+2018-201A,U\+201C-201E,U\+2020-2022,U\+2026/.test(SOURCE), 'Bahnschrift face 覆盖 ASCII 数字、字母与英文标点符号(unicode-range)')
  assert.ok(!/unicode-range:[^}]*U\+2190|unicode-range:[^}]*U\+25B8/.test(SOURCE), 'Bahnschrift 不含的箭头/三角不在 unicode-range 内(回退系统字体)')
  assert.ok(!SOURCE.includes('tn-pie-tip') && !SOURCE.includes('tn-help-body'), '旧的不一致 tooltip 样式已删除')
  assert.ok((SOURCE.match(/el\(ChartTip/g) || []).length >= 5, '各饼图统一使用 ChartTip')
  assert.equal((SOURCE.match(/className: 'tn-tip tn-tip-help'/) || []).length, 1, 'HelpTip 使用统一 .tn-tip 外观')
  assert.equal((SOURCE.match(/className: 'tn-tip tn-tip-chart'/) || []).length, 1, 'ChartTip 使用统一 .tn-tip 外观')
  // 数据型 tooltip:不再使用浏览器原生 title,改为 data-tn-tip 由 body 单例浮层显示
  assert.equal((SOURCE.match(/\btitle\s*:/g) || []).length, 3, 'DOM 上不再保留原生 title(仅审批 / 提问与预览 3 个通知帧对象有 title 字段)')
  assert.ok((SOURCE.match(/data-tn-tip/g) || []).length >= 75, '数据悬停统一走 data-tn-tip 属性')
  assert.ok(SOURCE.includes('function createDataTipLayer()') && SOURCE.includes("document.addEventListener('pointerover', onOver, true)"), 'body 级单例 tooltip 浮层处理 pointerover 事件')
  assert.ok(SOURCE.includes("box.className = 'tn-tip tn-tip-data'") && SOURCE.includes("box.id = TIP_ID"), '数据型 tooltip 也是 .tn-tip 且带 id')
  const placement = base.__tipPlacement({ left: 100, top: 200, width: 80, height: 20, bottom: 220 }, 120, 40, 1280, 800)
  assert.equal(placement.placement, 'above', '数据型 tooltip 默认在目标上方')
  assert.equal(placement.left, 80, '数据型 tooltip 水平居中于目标')
  assert.equal(placement.top, 152, '数据型 tooltip 与目标间隔 8px')
  const placementLow = base.__tipPlacement({ left: 100, top: 5, width: 80, height: 20, bottom: 25 }, 120, 40, 1280, 800)
  assert.equal(placementLow.placement, 'below', '上方空间不足时翻到下方')
  const placementEdge = base.__tipPlacement({ left: 1250, top: 500, width: 30, height: 20, bottom: 520 }, 200, 40, 1280, 800)
  assert.ok(placementEdge.left >= 8 && placementEdge.left + 200 <= 1272, '数据型 tooltip 夹在视口内')
  assert.equal(typeof base.__createDataTipLayer, 'function', '数据型 tooltip 层工厂可导出')

  const tip = base.__chartTipPosition(500, 500, 180, 70, 1280, 800)
  assert.equal(tip.left, 514, '图表 tooltip 默认在指针右上方(水平)')
  assert.equal(tip.top, 416, '图表 tooltip 默认在指针右上方(垂直)')
  const tipRight = base.__chartTipPosition(1250, 500, 180, 70, 1280, 800)
  assert.equal(tipRight.left, 1056, '右侧空间不足时翻到指针左侧')
  const tipTop = base.__chartTipPosition(100, 30, 180, 70, 1280, 800)
  assert.equal(tipTop.top, 44, '上方空间不足时翻到指针下方')
  const tipEdge = base.__chartTipPosition(1279, 799, 180, 70, 1280, 800)
  assert.ok(tipEdge.left >= 8 && tipEdge.left + 180 <= 1272 && tipEdge.top >= 8 && tipEdge.top + 70 <= 792, 'tooltip 夹在视口内')
  const tipSmall = base.__chartTipPosition(5, 5, 300, 100, 320, 240)
  assert.ok(tipSmall.left >= 8 && tipSmall.top >= 8, '窄视口仍有安全边距')
  const chartRender = base.__ChartTip({ x: 500, y: 500, children: ['指标'] })
  assert.equal(chartRender.props.className, 'tn-tip tn-tip-chart', 'ChartTip 使用统一 .tn-tip 提示样式')
  assert.equal(chartRender.props.role, 'tooltip', 'ChartTip 具有 tooltip 语义')

  const modalTree = StatsSection({ ...props, onClose: () => {} })
  const saveButtons = nodesOf(modalTree).filter((n) => hasClass(n, 'tn-save-btn'))
  assert.equal(saveButtons.length, 1, '无草稿时左下角保存按钮仍然常驻')
  assert.ok(saveButtons[0].children.some((c) => c && c.type === 'span' && c.children.includes('保存更改')), '常驻按钮文案为保存更改')
  assert.equal(saveButtons[0].props.disabled, true, '无草稿时保存按钮禁用')
  assert.equal(typeof saveButtons[0].props.onClick, 'function', '保存按钮仍绑定点击处理')
  assert.ok(SOURCE.includes('.tn-save-btn:disabled,.tn-save-btn:disabled:hover{') && SOURCE.includes('cursor:not-allowed'), '禁用状态有灰显样式')
  assert.ok(SOURCE.includes("const modalSave = el('button', {") && SOURCE.includes('disabled: !dirtyNow'), '保存按钮由 dirtyNow 控制禁用态')
  assert.ok(!SOURCE.includes('const modalSave = dirtyNow'), '保存按钮不再按草稿状态条件隐藏')
  assert.ok(!SOURCE.includes('自动保存失败'), '不再有切页 / 退出时的自动保存路径')
  const switchSrc = SOURCE.slice(SOURCE.indexOf('const switchView ='), SOURCE.indexOf('const requestClose ='))
  assert.ok(!switchSrc.includes('leaveWithDiscard') && !switchSrc.includes('saveAllDrafts(') && !switchSrc.includes('hasDirtyDrafts'), '切页不弹确认，也不隐式保存草稿')
  assert.ok(switchSrc.includes('goView(next)'), '切页直接切换视图')
  for (const [file, needle] of [
    ['08-toolbox.js', "useClientDraft('tools:draft', null)"],
    ['13-notifications-section.js', "useClientDraft('notifications:draft', null)"],
    ['15-settings-section.js', "useClientDraft('cfg:draft', null)"],
    ['16-pricing.js', "useClientDraft('pricing:draft', null)"],
    ['16-pricing.js', "useClientDraft('pricing:bulk', () => ({}))"],
    ['10-token-plan-card.js', "useClientDraft('plans:draft', null)"],
  ]) {
    assert.ok(fs.readFileSync(path.join(here, '..', 'src', 'client', file), 'utf8').includes(needle), file + ' 的设置草稿使用跨页缓存')
  }
  assert.ok(SOURCE.includes('clearClientDrafts()') && SOURCE.includes('const pageDraftDirty ='), '退出放弃时清空跨页草稿，确认状态读取跨页缓存')
  assert.ok(SOURCE.includes('if (modalCloseGuard && modalCloseGuard.hasDirty())') && SOURCE.includes('modalCloseGuard.requestClose()'), 'Esc 关闭同样先询问未保存草稿')
  assert.ok(!SOURCE.includes('confirmKeepChanges('), '旧「保留更改」隐式保存入口已移除')

  const indexEntry = path.join(here, '..', 'lib', 'index.js')
  const indexSource = fs.readFileSync(indexEntry, 'utf8')
  const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'))
  const { readPluginVersion, windowsVersionOf } = await import(pathToFileURL(indexEntry).href)
  assert.equal(typeof readPluginVersion, 'function', '宿主提供清单版本读取函数')
  assert.equal(readPluginVersion(), manifest.version, '健康信息版本与 package.json 一致')
  assert.equal(readPluginVersion(), '0.5.0_preview.1', '当前版本为 0.5.0_preview.1')
  assert.equal(windowsVersionOf('10.0.19045', 'win32'), '10', 'Windows 10 22H2 识别为 Windows 10')
  assert.equal(windowsVersionOf('10.0.22000', 'win32'), '11', 'Windows 11 21H2 识别为 Windows 11')
  assert.equal(windowsVersionOf('10.0.26200', 'win32'), '11', 'Windows 11 25H2 识别为 Windows 11')
  assert.equal(windowsVersionOf('10.0.19045', 'linux'), '', '非 Windows 宿主不返回 Windows 版本')
  assert.equal(windowsVersionOf('6.3.9600', 'win32'), '', 'Windows 8.1 不误报为 Windows 10')
  assert.ok(indexSource.includes('windowsVersion: windowsVersionOf()'), '健康信息携带宿主 Windows 版本')
  const typertSource = fs.readFileSync(path.join(here, '..', 'lib', 'typert.host.js'), 'utf8')
  assert.ok(typertSource.includes('windowsVersion: str.optional()'), '健康信息契约允许 windowsVersion 字段')
  assert.ok(!indexSource.includes('const PLUGIN_VERSION ='), '宿主不再维护手写版本常量')
  assert.ok(indexSource.includes('pluginVersion: readPluginVersion()'), 'getHealth 每次读取清单版本')
  assert.ok(SOURCE.includes("'v' + health.pluginVersion"), '左下角版本徽标继续使用宿主健康信息')
  assert.ok(SOURCE.includes("className: 'tn-rail-version' }, pluginVersion"), '版本徽标渲染在左栏底部')
  assert.ok(SOURCE.includes('const refreshHealth = async () => {') && SOURCE.includes('        refreshHealth,'), '客户端提供真实健康信息刷新接口')
  assert.ok(SOURCE.includes("window.addEventListener('focus', refresh)") && SOURCE.includes("document.addEventListener('visibilitychange', onVisible)"), '每次打开工作台、聚焦或重新可见时重读已安装清单版本')
}

// ── 9) 价格编辑新框架:模型列表 + 展开仅含 Provider ID + 下方每 Key 币种 ────────
{
  const dirProviders = [
    { id: 'p-alpha', displayName: 'Alpha', keyEnv: 'A', models: [{ id: 'model-a', name: 'Model A' }, { id: 'model-b', name: '' }] },
    { id: 'p-beta', displayName: 'Beta', keyEnv: 'B', models: [{ id: 'MODEL-A', name: '' }, { id: 'model-c', name: 'Model C' }] },
  ]
  // 账本里出现、目录里没有的旧模型(设置 + 历史账本口径)
  const ledgerStats = { keys: [{ key: 'p-ledger', provider: 'p-ledger', models: [{ provider: 'p-ledger', model: 'model-old', calls: 1 }] }] }
  const priceStore = { get: () => ({ ...snapshot, config: { ...snapshot.config, providers: dirProviders, providerCurrencies: { 'p-alpha': 'USD' } } }), subscribe: () => () => {} }
  const ledgerClient = createClient((src) => LAYOUT(src).replace(
    "      const [enumData, setEnumData] = React.useState(null)\n",
    '      const [enumData, setEnumData] = React.useState(' + JSON.stringify(ledgerStats) + ')\n',
  ))
  const tree = ledgerClient.__components.PricingSection({ ...props, hooks: { taskNotice: priceStore } })
  const nodes = nodesOf(tree)
  const cards = nodes.filter((n) => hasClass(n, 'tn-card2'))
  // 模型大小写归一:model-a 与 MODEL-A 合并为一张卡;model-old 来自账本
  const modelNames = cards.map((c) => nodesOf(c).find((n) => hasClass(n, 'tn-model-name')).children[0])
  assert.deepEqual([...modelNames].sort(), ['Model A', 'Model C', 'model-b', 'model-old'].sort(), '模型列表 = 目录模型(大小写归一并取显示名)∪ 账本模型,且不再读旧自定义价格表')
  // 默认折叠:无 tn-prov-list / 无任何旧价格编辑控件
  assert.equal(nodes.filter((n) => hasClass(n, 'tn-prov-list')).length, 0, '模型卡片默认折叠')
  assert.equal(nodes.filter((n) => hasClass(n, 'tn-card-body') || hasClass(n, 'tn-card-actions') || hasClass(n, 'tn-prov-body')).length, 0, '旧价格编辑控件已全部移除')
  for (const banned of ['已激活', '官方价', '峰谷', '添加模型', '全局默认价', '峰时倍率', '按次']) {
    assert.ok(!textOf(tree).includes(banned), '价格页不再出现旧自定义价格文案: ' + banned)
  }
  // 展开 model-a:只列包含它的两个 Provider ID(p-alpha / p-beta)
  const modelACard = cards.find((c) => nodesOf(c).some((n) => hasClass(n, 'tn-model-name') && n.children[0] === 'Model A'))
  const headA = nodesOf(modelACard).find((n) => hasClass(n, 'tn-card-head'))
  assert.equal(headA.props['aria-expanded'], false, '卡片点击前为折叠态')
  headA.props.onClick()
  // 用可变的 expanded 状态渲染:直接替换 useState 初始值不便,这里改用源码变体
  const expandedClient = createClient((src) => LAYOUT(src).replace(
    "const [expanded, setExpanded] = React.useState([])",
    'const [expanded, setExpanded] = React.useState(["model-a"])',
  ).replace(
    "      const [enumData, setEnumData] = React.useState(null)\n",
    '      const [enumData, setEnumData] = React.useState(' + JSON.stringify(ledgerStats) + ')\n',
  ))
  const expandedTree = expandedClient.__components.PricingSection({ ...props, hooks: { taskNotice: priceStore } })
  const expandedCards = nodesOf(expandedTree).filter((n) => hasClass(n, 'tn-card2'))
  const cardA = expandedCards.find((c) => nodesOf(c).some((n) => hasClass(n, 'tn-model-name') && n.children[0] === 'Model A'))
  assert.ok(hasClass(cardA, 'open'), '展开的模型卡片带 open 类')
  assert.equal(nodesOf(expandedTree).filter((n) => hasClass(n, 'tn-prov-list')).length, 1, '只展开被点击的那张模型卡片')
  const provIds = nodesOf(cardA).filter((n) => hasClass(n, 'tn-prov-id')).map((n) => n.children[0])
  assert.deepEqual(provIds, ['p-alpha', 'p-beta'], '展开区只显示包含该模型的 Provider ID,且只显示 ID')
  // 其它模型未展开
  const cardB = expandedCards.find((c) => nodesOf(c).some((n) => hasClass(n, 'tn-model-name') && n.children[0] === 'Model C'))
  assert.equal(nodesOf(cardB).filter((n) => hasClass(n, 'tn-prov-list')).length, 0, '不含该模型的模型卡片未展开')
  // 下方每 Key 币种:全部可用 Provider(目录 ∪ 账本),默认 CNY / 已保存值 USD
  const curList = nodesOf(expandedTree).find((n) => hasClass(n, 'tn-currency-list'))
  assert.ok(curList, '存在每 Key 币种列表')
  const curRows = nodesOf(curList).filter((n) => hasClass(n, 'tn-currency-row'))
  assert.deepEqual(curRows.map((r) => r.children[0].children[0]), ['p-alpha', 'p-beta', 'p-ledger'], '币种列表覆盖全部可用 Provider ID')
  const selects = curRows.map((r) => nodesOf(r).find((c) => c && c.props && c.props.className && String(c.props.className).includes('tn-currency-select')))
  assert.ok(selects.every(Boolean), '每个 Provider ID 都有币种选择')
  assert.equal(selects[0].props.value, 'USD', '已保存的每 Key 币种生效')
  assert.equal(selects[1].props.value, 'CNY', '未设置的 Provider ID 默认 CNY')
  assert.deepEqual(selects[0].children.map((o) => o.children[0]), ['¥ CNY', '$ USD'], '币种选项为 CNY / USD')
  // 改币种 → 只进入草稿,不再立即 updateConfig
  let savedPatch = null
  const saveApi = { ...api, updateConfig: async (patch) => { savedPatch = patch; return patch } }
  const saveTree = expandedClient.__components.PricingSection({ ...props, api: saveApi, hooks: { taskNotice: priceStore } })
  const saveSelects = nodesOf(nodesOf(saveTree).find((n) => hasClass(n, 'tn-currency-list'))).filter((n) => hasClass(n, 'tn-currency-select'))
  saveSelects[0].props.onChange({ target: { value: 'CNY' } })
  assert.equal(savedPatch, null, '改币种只记草稿,不立即写配置')
  // 源码级:旧 pricing 编辑写入不再出现在价格页
  const priceSrcRaw = SOURCE.slice(SOURCE.indexOf('function PricingSection(props)'), SOURCE.indexOf('// ── 使用分析视图'))
  const priceSrc = priceSrcRaw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  assert.ok(!priceSrc.includes('pricing.models') && !priceSrc.includes('pricing.default') && !priceSrc.includes('pricing.currency'), '价格页不再读写旧 pricing 自定义价格字段')
  assert.ok(priceSrc.includes('providerCurrencies: nextCurrencies,') && priceSrc.includes('priceBaselines: nextBaselines,') && priceSrc.includes('priceCustoms: nextCustoms,'), '价格页统一保存一次写入基准价 / 自定义价 / 倍率 / 币种')
  assert.ok(priceSrc.includes("props.onDirty('pricing', draft !== null, savePricingDraft)"), '价格草稿登记到左下角统一保存')
  assert.ok(priceSrc.includes('const savePricingDraft = async () => {'))
  // 宿主 config/schema:providerCurrencies 进入默认值、configView、patch、DEFAULT_CFG
  const hostSrc = fs.readFileSync(path.join(here, '..', 'lib', 'index.js'), 'utf8')
  assert.ok(hostSrc.includes('providerCurrencies: {}') && hostSrc.includes('normalizeProviderCurrencies'), '宿主默认配置与归一化存在')
  assert.ok(hostSrc.includes('priceCustoms: {}') && hostSrc.includes('normalizeCustomPrices(c.priceCustoms)') && hostSrc.includes('clean.priceCustoms = normalizeCustomPrices(patch.priceCustoms)'), '宿主 config 同步自定义基准价')
  const typertSrc = fs.readFileSync(path.join(here, '..', 'lib', 'typert.host.js'), 'utf8')
  assert.ok(typertSrc.includes("z.enum(['CNY', 'USD'])") && (typertSrc.match(/providerCurrencies: providerCurrenciesSchema/g) || []).length === 2, 'typert config/patch 契约同步 providerCurrencies')
  assert.ok(typertSrc.includes('priceCustomsSchema') && (typertSrc.match(/priceCustoms: priceCustomsSchema/g) || []).length === 2, 'typert config/patch 契约同步 priceCustoms')
  assert.ok(SOURCE.includes('providerCurrencies: {}, priceBaselines: {}, priceMultipliers: {}, priceCustoms: {} }'), '客户端 DEFAULT_CFG 同步 priceCustoms')
  assert.ok(!hostSrc.includes('providerCurrencies') || !/priceFor\([^)]*providerCurrencies/.test(hostSrc), '现有计价逻辑不读取新币种(暂不改变金额)')
  assert.ok(hostSrc.includes('notifyTurnContent: { ...NOTIFY_TURN_CONTENT_DEFAULTS }') && hostSrc.includes('notifyTurnContent: normalizeNotifyTurnContent(c.notifyTurnContent)') && hostSrc.includes('clean.notifyTurnContent = normalizeNotifyTurnContent'), '宿主默认配置 / configView / patch 同步任务完成通知内容')
  assert.ok(typertSrc.includes('notifyTurnContentSchema') && (typertSrc.match(/notifyTurnContent: notifyTurnContent/g) || []).length === 2, 'typert config/patch 契约同步任务完成通知内容')
  assert.ok(SOURCE.includes('notifyOnTurn: true, notifyTurnContent: { summary: true, cost: true, total: true, cacheIn: true, cacheOut: true, output: true, cacheWrite: true, reasoning: true }, notifyOnGoal: true'), '客户端 DEFAULT_CFG 同步任务完成通知内容')
}

// ── 9b) 自定义基准价:首项自定义、5 项单价输入、可滚动候选、0 倍率 ─────────────
{
  const testCatalog = {}
  for (const [id, name] of [
    ['deepseek-v4-flash', 'DeepSeek V4.1 Flash'],
    ['glm-5.3', 'GLM-5.3'],
    ['gpt-6.1-sol', 'GPT-6.1 Sol'],
    ['qwen4-max', 'Qwen4 Max'],
    ['kimi-k3.1-pro', 'Kimi K3.1 Pro'],
  ]) testCatalog[id] = { name, cny: { cacheIn: 1, cacheOut: 2, output: 4, cacheWrite: 0.5, reasoning: 0 } }
  const dirProviders = [
    { id: 'p-alpha', displayName: 'Alpha', keyEnv: 'A', models: [{ id: 'model-a', name: 'Model A' }] },
    { id: 'p-beta', displayName: 'Beta', keyEnv: 'B', models: [{ id: 'model-a', name: '' }] },
  ]
  const snapCustom = {
    ...snapshot,
    catalog: testCatalog,
    config: { ...snapshot.config, providers: dirProviders, providerCurrencies: {}, priceBaselines: {}, priceCustoms: {}, priceMultipliers: {} },
  }
  const customStore = { get: () => snapCustom, subscribe: () => () => {} }
  const seedDraft = {
    baselines: { 'p-alpha': { 'model-a': '__custom__' } },
    customs: { 'p-alpha': { 'model-a': { cacheIn: '0.5', cacheOut: '1', output: '2', cacheWrite: '0', reasoning: '0' } } },
    multipliers: { 'p-alpha': { 'model-a': '0' } },
    currencies: {},
  }
  const customClient = createClient((src) => LAYOUT(src)
    .replace('const [expanded, setExpanded] = React.useState([])', 'const [expanded, setExpanded] = React.useState(["model-a"])')
    .replace('      const [baseOpen, setBaseOpen] = React.useState(null)\n', '      const [baseOpen, setBaseOpen] = React.useState(' + JSON.stringify('model-a\u0000p-alpha') + ')\n')
    .replace("      const [draft, setDraft] = useClientDraft('pricing:draft', null)\n", '      const [draft, setDraft] = useClientDraft(\'pricing:draft\', ' + JSON.stringify(seedDraft) + ')\n'))
  const customTree = customClient.__components.PricingSection({ ...props, hooks: { taskNotice: customStore } })
  const options = nodesOf(customTree).filter((n) => hasClass(n, 'tn-base-option'))
  assert.ok(options.length >= 6, '候选 = 自定义 + 5 个内置价格表模型')
  assert.ok(hasClass(options[0], 'tn-base-option-custom'), '「自定义价格」固定在候选第一项')
  assert.equal(options[0].props.role, 'option')
  assert.ok(textOf(options[0]).includes('自定义价格'))
  assert.ok(options.slice(1).every((n) => !hasClass(n, 'tn-base-option-custom')), '其余候选仍是内置价格表模型')
  const customFields = nodesOf(customTree).filter((n) => hasClass(n, 'tn-custom-price-fields'))
  assert.equal(customFields.length, 1, '只有选中自定义价格的 Provider ID 显示自定义价输入区')
  const customInputs = nodesOf(customFields[0]).filter((n) => n.type === 'input')
  assert.equal(customInputs.length, 5, '自定义价格包含 5 项单价')
  assert.deepEqual(customInputs.map((i) => i.props.value), ['0.5', '1', '2', '0', '0'], '自定义价输入显示已填单价(区间 0 合法)')
  assert.ok(customInputs.every((i) => i.props.type === 'number' && i.props.min === 0 && i.props.step === 'any'), '自定义价输入允许 0 与小数')
  assert.ok(nodesOf(customTree).some((n) => hasClass(n, 'tn-mult-input') && n.props.value === '0'), '倍率输入可显示 0')
  const actualPanel = nodesOf(customTree).find((n) => hasClass(n, 'tn-price-panel') && hasClass(n, 'actual'))
  assert.ok(actualPanel, '倍率不为 1 时显示实际价格面板')
  assert.ok(nodesOf(actualPanel).some((n) => hasClass(n, 'tn-price-panel-badge') && textOf(n).includes('×0')), '0 倍率实际价格面板标示 ×0')
  assert.ok(nodesOf(actualPanel).filter((n) => hasClass(n, 'tn-price-td')).every((n) => textOf(n) === '¥0'), '0 倍率下 5 项实际单价全部为 0')
  assert.ok(SOURCE.includes('overflow-y:auto;overscroll-behavior:contain') && SOURCE.includes('.tn-collapse.is-open>.tn-collapse-inner{overflow:visible}'), '候选菜单可在折叠区内滚动,不被折叠容器裁切')
  const pSrc = SOURCE.slice(SOURCE.indexOf('function PricingSection(props)'), SOURCE.indexOf('// ── 使用分析视图'))
  assert.ok(pSrc.includes('n < 0 || n > 1000') && !pSrc.includes('n <= 0'), '倍率校验允许 0 并继续拒绝负数 / 超过 1000')
  assert.ok(pSrc.includes('if (parsed !== 1) clean[model] = parsed'), '0 倍率会写入 priceMultipliers(不会被当作默认 1 丢弃)')
  assert.ok(pSrc.includes('priceZeroMultiplierHostOutdated') && pSrc.includes('Number(saved) !== 0'), '保存后校验 0 倍率确实落盘;旧宿主丢弃 0 时保留输入并提示重启')
  assert.ok(pSrc.includes('priceCustomInvalid') && pSrc.includes('parsePriceText'), '自定义价格在保存时校验非负数字')
}

// ── 10) 0.4.0-preview.3 操作状态过渡动效 ─────────────────────────────────────
{
  // CSS:状态切换的关键帧 / 折叠网格 / 箭头旋转 / reduced-motion 兜底
  for (const frame of ['tn-fade-in', 'tn-rise-in', 'tn-rise-sm', 'tn-view-next', 'tn-view-prev', 'tn-pop-in', 'tn-window-in', 'tn-savebar-in', 'tn-tip-in']) {
    assert.ok(SOURCE.includes('@keyframes ' + frame + '{'), '缺少状态过渡关键帧: ' + frame)
  }
  assert.ok(SOURCE.includes('.tn-view-stage.is-next{animation:tn-view-next'), '向后切页有右滑入动画')
  assert.ok(SOURCE.includes('.tn-view-stage.is-prev{animation:tn-view-prev'), '向前切页有左滑入动画')
  assert.ok(SOURCE.includes('.tn-collapse{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows'), '折叠区用 grid 行高 + 透明度过渡')
  assert.ok(SOURCE.includes('@starting-style{.tn-collapse.is-open{grid-template-rows:0fr;opacity:0}}'), '首次展开也有折叠过渡')
  assert.ok(SOURCE.includes('.tn-collapse>.tn-collapse-inner{min-height:0;min-width:0;overflow:hidden}'), '折叠区内容随行高裁切')
  assert.ok(SOURCE.includes('.tn-collapse:not(.is-open){pointer-events:none}'), '离场中的折叠内容不可交互')
  assert.ok(SOURCE.includes('.tn-card2.open .tn-expand-mark{transform:rotate(90deg)}'), '价格卡片展开箭头旋转')
  assert.ok(SOURCE.includes('.tn-prov-card.open .tn-base-chevron{transform:translateY(calc(-50% - .5px)) rotate(90deg)}'), '基准价下拉箭头旋转')
  assert.ok(SOURCE.includes('.tn-window *,.tn-window *::before,.tn-window *::after'), 'reduced-motion 覆盖插件窗口内全部动效')
  assert.ok(SOURCE.includes('@media (prefers-reduced-motion:reduce){\n  .tn-window *'), 'reduced-motion 统一兜底规则存在')
  assert.ok(SOURCE.includes('animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important'), 'reduced-motion 将动画与过渡压到近 0')
  // 带 transform 的关键帧动画不能用 both / forwards 填充:结束后仍残留 transform 会把 fixed 浮层劫持为局部定位
  const motionStart = SOURCE.indexOf('/* ── 0.4.0-preview.3 操作反馈动效')
  const motionCss = SOURCE.slice(motionStart, SOURCE.indexOf('@media (prefers-reduced-motion:reduce){\n  .tn-window *'))
  assert.ok(motionStart > 0 && motionCss.length > 1500, '动效样式块存在')
  assert.ok(!/animation:[^;{}]*\bboth\b/.test(motionCss), '会位移的进入动画只用 backwards 填充,不残留 transform')

  // JSX:页面切换方向 + key=view 重挂载(不得把 cycleEditorOpen 放进 key,否则设置页草稿会丢)
  assert.ok(SOURCE.includes("const [navMotion, setNavMotion] = React.useState('')"), '页面切换方向状态存在')
  assert.ok(SOURCE.includes("setNavMotion(toIdx >= fromIdx ? 'is-next' : 'is-prev')"), '导航切换按页序设置方向类')
  assert.ok(SOURCE.includes('key: view }, content)'), '页面内容随 view 重新挂载触发过渡')
  assert.ok(SOURCE.includes("className: 'tn-page-head tn-head-enter' + (pinChrome ? ' tn-today-sticky-head' : ''), key: 'head:' + view"), '页头随切页单独进入，所有弹窗页面增加粘性固定类')
  const modalMotionTree = StatsSection({ ...props, onClose: () => {} })
  const modalStages = nodesOf(modalMotionTree).filter((n) => hasClass(n, 'tn-view-stage'))
  assert.equal(modalStages.length, 1, '弹窗模式内容包裹在 .tn-view-stage 中')
  assert.equal(modalStages[0].props.key, 'stats', '过渡舞台以 view 为 key')
  assert.ok(nodesOf(modalMotionTree).some((n) => hasClass(n, 'tn-head-enter')), '页头带进入动画类')
  assert.equal(nodesOf(modalMotionTree).filter((n) => hasClass(n, 'tn-tab')).length, 0, '弹窗模式仍不渲染横向标签')
  // 内嵌模式:content 始终位于同一个子节点位置;进入周期编辑器只是隐藏外框,不提前 return 重挂载
  const embedMotionTree = StatsSection(props)
  assert.ok(hasClass(embedMotionTree, 'tn-embed'), '无 onClose 时为内嵌模式')
  assert.equal(nodesOf(embedMotionTree).filter((n) => hasClass(n, 'tn-tab')).length, 8, '内嵌模式保留 8 个横向标签')
  assert.equal(nodesOf(embedMotionTree).filter((n) => hasClass(n, 'tn-view-stage')).length, 1, '内嵌模式同样包裹过渡舞台')
  assert.ok(!SOURCE.includes("if (cycleEditorActive) {\n        return el('div', { className: 'tn-section tn-embed'"), '内嵌模式进入周期编辑器不再走提前 return(避免 SettingsSection 重挂载丢草稿)')
  const embedEditorClient = createClient((src) => LAYOUT(src)
    .replace("const [view, setView] = React.useState('stats')", "const [view, setView] = React.useState('tokenplan')")
    .replace('const [cycleEditorOpen, setCycleEditorOpen] = React.useState(false)', 'const [cycleEditorOpen, setCycleEditorOpen] = React.useState(true)'))
  const embedEditorTree = embedEditorClient.__components.StatsSection(props)
  assert.equal(nodesOf(embedEditorTree).filter((n) => hasClass(n, 'tn-tab')).length, 0, '内嵌模式进入周期编辑器时隐藏标签')
  assert.equal(nodesOf(embedEditorTree).filter((n) => hasClass(n, 'tn-view-stage')).length, 1, '内嵌模式进入周期编辑器后仍保持同一过渡舞台')

  // 价格编辑:默认折叠不渲染折叠容器;展开态带 is-open 且保留 tn-prov-list 语义
  const closedPricing = PricingSection({ ...props })
  assert.equal(nodesOf(closedPricing).filter((n) => hasClass(n, 'tn-collapse')).length, 0, '默认折叠不渲染折叠容器')
  const marks = nodesOf(closedPricing).filter((n) => hasClass(n, 'tn-expand-mark'))
  assert.ok(marks.length >= 1 && marks.every((n) => n.children[0] === '▸'), '展开箭头统一为 ▸,靠旋转表达开合')
  const expandedPricingClient = createClient((src) => LAYOUT(src).replace(
    'const [expanded, setExpanded] = React.useState([])',
    'const [expanded, setExpanded] = React.useState(["m-big"])',
  ))
  const expandedPricing = expandedPricingClient.__components.PricingSection({ ...props })
  const priceCollapse = nodesOf(expandedPricing).filter((n) => hasClass(n, 'tn-collapse'))
  assert.equal(priceCollapse.length, 1, '展开的模型卡片用折叠容器包裹')
  assert.ok(hasClass(priceCollapse[0], 'is-open'), '展开态折叠容器带 is-open')
  assert.equal(nodesOf(priceCollapse[0]).filter((n) => hasClass(n, 'tn-prov-list')).length, 1, '折叠容器内仍是 tn-prov-list')
  assert.ok(nodesOf(priceCollapse[0]).some((n) => hasClass(n, 'tn-prov-card')), '折叠容器内保留 Provider 行')

  // Token Plan:合并订阅面板用折叠容器;默认收起时不渲染
  const closedManage = TokenPlanKeyManageSection(props)
  assert.equal(nodesOf(closedManage).filter((n) => hasClass(n, 'tn-collapse')).length, 0, '默认不渲染 Token Plan 折叠面板')
  const mergeSeedClient = createClient((src) => LAYOUT(src).replace(
    'const [mergeOpen, setMergeOpen] = React.useState(false)',
    'const [mergeOpen, setMergeOpen] = React.useState(true)',
  ))
  const mergeSeedTree = mergeSeedClient.__components.TokenPlanKeyManageSection(props)
  const mergeCollapse = nodesOf(mergeSeedTree).filter((n) => hasClass(n, 'tn-collapse') && nodesOf(n).some((c) => hasClass(c, 'tn-pm-merge-panel')))
  assert.equal(mergeCollapse.length, 1, '合并订阅面板由折叠容器包裹')
  assert.ok(hasClass(mergeCollapse[0], 'is-open'), '打开的合并订阅面板带 is-open')
  assert.equal(nodesOf(mergeSeedTree).filter((n) => hasClass(n, 'tn-pm-merge-panel') && n.props.id === 'tn-pm-merge').length, 1, '合并面板 id 保留在面板本体')
  assert.ok(SOURCE.includes("onClick: () => toggleMerge()"), '合并订阅按钮走带离场过渡的切换函数')
  assert.ok(!SOURCE.includes('changeLeaving') && !SOURCE.includes('changeElRef'), '套餐更改的折叠态与计时器已移除')

  // 时间轴 / 今日 / 分析 / 工具箱:重挂载触发点
  assert.ok(SOURCE.includes("key: 'heat:' + row.key") && SOURCE.includes("key: 'edit:' + edit.key + ':' + edit.windowId"), '热力图与编辑面板随目标重挂载触发进入动画')
  assert.ok(SOURCE.includes("key: 'day:' + selectedDate") && SOURCE.includes("key: 'total'"), '热力图汇总卡随选中日期切换重播动画')
  assert.ok(SOURCE.includes('timeline.editingId = timelineEdit.windowId') && SOURCE.includes("' is-editing'"), '编辑中的时间轴卡片带 is-editing 高亮')
  assert.ok(SOURCE.includes("className: 'tn-settings-section tn-swap'"), '工具箱一级 / 二级页切换带进入动画类')
  assert.ok(SOURCE.includes("className: 'tn-table-wrap tn-swap', key: 'entries:' + entryPageIndex"), '今日明细翻页重挂载触发进入动画')
  assert.ok(SOURCE.includes("className: 'tn-pie-box tn-other-pie'"), '「其它」下钻饼图带进入动画类')
  assert.ok(SOURCE.includes('.tn-tl-heat{animation:tn-rise-in') && SOURCE.includes('.tn-tl-edit{animation:tn-rise-in'), '热力图与编辑面板有进入动画')
  assert.ok(SOURCE.includes(".tn-cycle-editor-host>.tn-settings-section{animation:tn-rise-in"), '从周期编辑器返回设置页时重播进入动画')
  assert.ok(SOURCE.includes('.tn-tl-card.is-editing{') && SOURCE.includes('.tn-tl-day.is-selected{transform:translateY(-1px)}'), '时间轴选中态有过渡反馈')
  assert.ok(SOURCE.includes('.tn-page-overlay{animation:tn-fade-in') && SOURCE.includes('.tn-window{animation:tn-window-in'), '浮层与窗口有进入动画')
  assert.ok(SOURCE.includes('.tn-tip{animation:tn-tip-in'), '工具提示有淡入动画')
}

console.log('OK: 渲染复现通过(analysisViewOf 派生 / 分节首屏 / 周期编辑器生效时间轴 / 累计口径计划卡片 / 按次回本提示不重复 / preview UI 回归 / 状态过渡动效)')
