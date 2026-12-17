/**
 * 0.4.0 渲染复现台(轻量):不依赖真实 React/DOM,用最小 stub 直接执行
 * client.js 的纯派生函数与各分节组件的首屏渲染,捕获引用错误 / 结构错误。
 *
 *  - analysisViewOf:使用分析页的派生数据(饼图分块 / 配色 / 其它合并 / 外圈);
 *  - AnalysisSection / TodaySection / StatsSection / TokenPlanKeyManageSection:
 *    stub hooks 渲染(含「分析数据已就绪」与「周期编辑器视图」两个变体);
 *  - 断言「按次调用回本提示」只出现一次、累计口径 / 连续订阅 / 套餐更改 /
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
  '    exports.__components = { StatsSection, TodaySection, AnalysisSection, TokenPlanKeyManageSection, SettingsSection, PricingSection }\n    exports.__analysisViewOf = analysisViewOf\n    exports.__mergePlanForKeep = mergePlanForKeep\n    exports.__fmt = fmt\n    exports.__helpEl = helpEl\n    exports.__HelpTip = HelpTip\n    exports.__ChartTip = ChartTip\n    exports.__rangeBounds = rangeBounds\n    exports.__chartTipPosition = chartTipPosition\n    exports.__tipPlacement = tipPlacement\n    exports.__createDataTipLayer = createDataTipLayer\n    exports.apply = apply',
)
const base = createClient(LAYOUT)
assert.ok(base.__analysisViewOf, '缺少 analysisViewOf')
const { StatsSection, TodaySection, AnalysisSection, TokenPlanKeyManageSection, SettingsSection, PricingSection } = base.__components
const analysisViewOf = base.__analysisViewOf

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
assert.equal(view.colorOf({ key: 'p2', model: 'm-percall' }), view.colorOf({ key: 'p2', model: 'm-percall' }), '同一条目配色稳定')
assert.notEqual(view.colorOf({ key: 'p1', model: 'm-big' }), view.colorOf({ key: 'p1', model: 'm-mid' }), '不同条目配色不同')
const view2 = analysisViewOf(analysis, true, { pricing: { currency: '¥' }, providers }, {})
assert.equal(view2.otherSlices.length, 2, '展开「其它」后的下钻分块数')
assert.equal(new Set(view2.otherSlices.map((s) => s.color)).size, 2, '下钻分块颜色互不相同')
assert.equal(analysisViewOf(null, false, null, null).perCallModels.length, 0, '空数据安全')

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
const snapshot = {
  config: {
    pricing: { currency: '¥' },
    plans: { 'p1': PLAN },
    peak: {},
    providers,
  },
  catalog: {},
  health: { enabled: true, dshVersion: 'x', nodeVersion: 'v24', pluginVersion: '0.4.0-preview.2', reasons: [] },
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

// ── 3) 首屏渲染:今日消耗 / 使用分析(idle)/ 设置页 / Token Plan Key 管理 ────────
for (const [name, Component] of [['TodaySection', TodaySection], ['AnalysisSection', AnalysisSection], ['StatsSection', StatsSection], ['TokenPlanKeyManageSection', TokenPlanKeyManageSection]]) {
  const tree = Component(props)
  assert.ok(tree !== null && typeof tree === 'object', `${name} 未渲染出元素`)
  assert.ok(JSON.stringify(tree).length > 100, `${name} 渲染树为空`)
}
const manageText = renderText(TokenPlanKeyManageSection)
for (const label of ['连续订阅', '套餐更改', '周期编辑器', '合并订阅', '下次续费生效']) {
  assert.ok(manageText.includes(label), 'Token Plan Key 管理缺少控件: ' + label)
}

// ── 4) 周期编辑器视图(把初始 view 改成 cycles 后再渲染)──────────────────────
const editorClient = createClient((src) => LAYOUT(src).replace(
  "const [view, setView] = React.useState('list')",
  "const [view, setView] = React.useState('cycles')",
))
const editorText = textOf(editorClient.__components.TokenPlanKeyManageSection(props))
for (const label of ['周期编辑器', '返回', '开始时间', '结束时间', '订阅费', '已归档周期']) {
  assert.ok(editorText.includes(label), '周期编辑器缺少内容: ' + label)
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
const readyText = textOf(readyClient.__components.AnalysisSection(props))
for (const label of ['累计', '已过期', '下次续费生效', '19.8']) {
  assert.ok(readyText.includes(label), '分析页计划卡片缺少内容: ' + label)
}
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

// ── 7) 周期编辑器可删除周期(含当前周期;源码级断言)─────────────────────────
const manageStart = SOURCE.indexOf('TokenPlanKeyManageSection')
const manageSrc = SOURCE.slice(manageStart, manageStart + 80000)
assert.ok(manageSrc.includes('const deleteCycle'), '周期编辑器:deleteCycle 接线存在')
assert.ok(/el\('button', \{ className: 'tn-btn', onClick: \(\) => deleteCycle\(key, r\.tid\) \}, t\('deleteRule'\)\)/.test(manageSrc), '周期编辑器:每个周期行(含当前)都有删除按钮')
assert.ok(/if \(tid === 'current'\) \{[^]*?p\.cycleStart = Date\.now\(\)[^]*?p\.cycleEnd = 0/.test(manageSrc), '周期编辑器:删除当前周期 = 丢弃窗口从现在重开(不归档)')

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
    assert.equal(buttons.filter((n) => hasClass(n, 'tn-query-btn')).length, 1, '查询按钮独立样式')
    assert.ok(textOf(buttons).includes('全部') && !textOf(buttons).includes('全部时间'), '范围按钮显示「全部」')
  }
  assert.ok(SOURCE.includes('.tn-filterbar>.tn-chip{display:inline-flex') && SOURCE.includes('flex:0 0 64px;width:64px'), '日期按钮统一 64×32')
  assert.ok(SOURCE.includes('.tn-filterbar>.tn-query-btn{') && SOURCE.includes('margin-left:auto') && SOURCE.includes('background:var(--tn-yellow)'), '查询按钮靠右且颜色区分')

  const settingsTree = SettingsSection(props)
  const settingsGrid = nodesOf(settingsTree).find((n) => hasClass(n, 'tn-settings-grid'))
  assert.ok(settingsGrid, '设置页存在双列网格')
  assert.deepEqual(settingsGrid.children.map((card) => card.children[0].children[0]), [
    '每轮任务系统通知', '目标完成系统通知', '操作提醒(权限 / 提问)', 'Windows 系统通知', '插件总开关', '账本保留天数',
  ], '设置页卡片按长短配对排序')
  assert.ok(SOURCE.includes('.tn-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch}'), '设置卡片同行拉伸对齐')
  assert.ok(!SOURCE.includes('tn-price-page>.tn-cards') && !SOURCE.includes('PriceFields('), '旧价格编辑顶部配置卡与输入网格已移除')

  const manageCards = nodesOf(TokenPlanKeyManageSection(props)).filter((n) => hasClass(n, 'tn-cards'))
  assert.equal(manageCards.length, 1, 'Key 管理列表存在卡片容器')
  assert.equal(manageCards[0].props.style.marginTop, '12px', '合并订阅行与首张卡片间距 12px')
  const editorCards = nodesOf(editorClient.__components.TokenPlanKeyManageSection(props)).filter((n) => hasClass(n, 'tn-cards'))
  assert.equal(editorCards.length, 1, '周期编辑器存在卡片容器')
  assert.equal(editorCards[0].props.style.marginTop, '12px', '周期编辑器工具行与首张卡片间距 12px')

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
  assert.equal((SOURCE.match(/\btitle\s*:/g) || []).length, 2, 'DOM 上不再保留原生 title(仅通知帧对象还有 2 处 title 字段)')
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

  const indexEntry = path.join(here, '..', 'lib', 'index.js')
  const indexSource = fs.readFileSync(indexEntry, 'utf8')
  const manifest = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8'))
  const { readPluginVersion } = await import(pathToFileURL(indexEntry).href)
  assert.equal(typeof readPluginVersion, 'function', '宿主提供清单版本读取函数')
  assert.equal(readPluginVersion(), manifest.version, '健康信息版本与 package.json 一致')
  assert.equal(readPluginVersion(), '0.4.0-preview.2', '当前预览版本为 0.4.0-preview.2')
  assert.ok(!indexSource.includes('const PLUGIN_VERSION ='), '宿主不再维护手写版本常量')
  assert.ok(indexSource.includes('pluginVersion: readPluginVersion()'), 'getHealth 每次读取清单版本')
  assert.ok(SOURCE.includes("'v' + health.pluginVersion"), '左下角版本徽标继续使用宿主健康信息')
  assert.ok(SOURCE.includes("className: 'tn-rail-version' }, pluginVersion"), '版本徽标渲染在左栏底部')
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
  for (const banned of ['已激活', '官方价', '峰谷', '自定义价格', '添加模型', '全局默认价', '峰时倍率', '按次']) {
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
  // 改币种 → 调 updateConfig({ providerCurrencies }) 独立保存,不触碰 pricing
  let savedPatch = null
  const saveApi = { ...api, updateConfig: async (patch) => { savedPatch = patch; return patch } }
  const saveTree = expandedClient.__components.PricingSection({ ...props, api: saveApi, hooks: { taskNotice: priceStore } })
  const saveSelects = nodesOf(nodesOf(saveTree).find((n) => hasClass(n, 'tn-currency-list'))).filter((n) => hasClass(n, 'tn-currency-select'))
  saveSelects[0].props.onChange({ target: { value: 'CNY' } })
  assert.equal(JSON.stringify(savedPatch), JSON.stringify({ providerCurrencies: { 'p-alpha': 'CNY' } }), '币种保存走独立的 providerCurrencies 字段,不动旧 pricing')
  // 源码级:旧 pricing 编辑写入不再出现在价格页
  const priceSrcRaw = SOURCE.slice(SOURCE.indexOf('function PricingSection(props)'), SOURCE.indexOf('// ── 使用分析视图'))
  const priceSrc = priceSrcRaw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  assert.ok(!priceSrc.includes('pricing.models') && !priceSrc.includes('pricing.default') && !priceSrc.includes('pricing.currency'), '价格页不再读写旧 pricing 自定义价格字段')
  assert.ok(priceSrc.includes('providerCurrencies') && priceSrc.includes('api.updateConfig({ providerCurrencies: next })'), '价格页钱包按 Key 币种走独立配置')
  // 宿主 config/schema:providerCurrencies 进入默认值、configView、patch、DEFAULT_CFG
  const hostSrc = fs.readFileSync(path.join(here, '..', 'lib', 'index.js'), 'utf8')
  assert.ok(hostSrc.includes('providerCurrencies: {}') && hostSrc.includes('normalizeProviderCurrencies'), '宿主默认配置与归一化存在')
  const typertSrc = fs.readFileSync(path.join(here, '..', 'lib', 'typert.host.js'), 'utf8')
  assert.ok(typertSrc.includes("z.enum(['CNY', 'USD'])") && (typertSrc.match(/providerCurrencies: providerCurrenciesSchema/g) || []).length === 2, 'typert config/patch 契约同步 providerCurrencies')
  assert.ok(SOURCE.includes('providerCurrencies: {}, priceBaselines: {}, priceMultipliers: {} }'), '客户端 DEFAULT_CFG 同步 providerCurrencies / priceBaselines / priceMultipliers')
  assert.ok(!hostSrc.includes('providerCurrencies') || !/priceFor\([^)]*providerCurrencies/.test(hostSrc), '现有计价逻辑不读取新币种(暂不改变金额)')
}

console.log('OK: 渲染复现通过(analysisViewOf 派生 / 分节首屏 / 周期编辑器 / 累计口径计划卡片 / 按次回本提示不重复 / 周期删除接线 / preview UI 回归)')

