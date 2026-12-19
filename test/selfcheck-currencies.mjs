/**
 * 自检:每 Key(Provider ID)计价币种 —— 宿主配置归一化 / typert 契约 / 客户端默认值。
 * 只验证配置读写两侧;币种暂不影响旧计价(见 lib/pricing.js,价格自定义重构中)。
 *
 * node test/selfcheck-currencies.mjs
 */
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const indexSrc = fs.readFileSync(path.join(here, '..', 'lib', 'index.js'), 'utf8')
const clientSrc = fs.readFileSync(path.join(here, '..', 'lib', 'client.js'), 'utf8')

// 宿主:默认值 / configView 输出 / patch 写入
assert.ok(indexSrc.includes('providerCurrencies: {},'), 'CONFIG_DEFAULTS 含 providerCurrencies')
assert.ok(indexSrc.includes('providerCurrencies: normalizeProviderCurrencies(c.providerCurrencies),'), 'configView 输出归一化后的币种表')
assert.ok(indexSrc.includes('clean.providerCurrencies = normalizeProviderCurrencies(patch.providerCurrencies)'), 'applyConfigPatch 写入 providerCurrencies')

// 从宿主源码抽出归一化函数并直接执行(避免 import index.js 触发 DSH 依赖)
{
  const start = indexSrc.indexOf('const normalizeProviderCurrencies = (raw) => {')
  const end = indexSrc.indexOf('\n  }\n', start)
  assert.ok(start > 0 && end > start, '找不到 normalizeProviderCurrencies')
  const fnSrc = indexSrc.slice(start, end + 4)
  const normalizeProviderCurrencies = new Function(fnSrc + '\nreturn normalizeProviderCurrencies')()
  assert.deepEqual(normalizeProviderCurrencies({ a: 'USD', b: 'CNY' }), { a: 'USD', b: 'CNY' }, '合法值保留')
  assert.deepEqual(normalizeProviderCurrencies({ a: 'usd', b: 'EUR', c: '', d: null }), {}, '非法值丢弃')
  assert.deepEqual(normalizeProviderCurrencies(null), {}, 'null → 空表')
  assert.deepEqual(normalizeProviderCurrencies([['a', 'USD']]), {}, '数组忽略')
  const polluted = normalizeProviderCurrencies(JSON.parse('{"__proto__":"USD","ok":"USD"}'))
  assert.deepEqual(Object.keys(polluted), ['ok'], '原型污染键丢弃')
}

// typert:config / configPatch 都声明 providerCurrencies,值为 CNY/USD 枚举
{
  const { TYPERT } = await import(new URL('../lib/typert.host.js', import.meta.url))
  const cfg = TYPERT.invocations.find((x) => x.method === 'getConfig')
  const patch = TYPERT.invocations.find((x) => x.method === 'updateConfig')
  const configSchema = cfg.result.create()
  const patchSchema = patch.parameters[0].codec.create()
  const base = {
    enabled: true, unifiedVisuals: true, notifyOnTurn: true, notifyOnGoal: true, notifyOnApproval: true,
    notifyOnQuestion: true, notifyOnSwitch: true, switchCacheInTokens: 200000, switchMinTurns: 3, storeDays: 365,
    webNotify: true, pricing: { currency: '¥', baselines: {}, multipliers: {}, customs: {} }, plans: {},
    peak: { enabled: false, windows: [], weekdaysOnly: true, boundaryMs: 0 }, providers: [],
  }
  assert.equal(configSchema.safeParse(base).success, true, '旧配置(无 providerCurrencies)仍通过 config schema')
  assert.equal(configSchema.safeParse({ ...base, providerCurrencies: { tendian: 'USD', x: 'CNY' } }).success, true, 'config 接受 CNY/USD')
  assert.equal(configSchema.safeParse({ ...base, providerCurrencies: { tendian: 'EUR' } }).success, false, 'config 拒绝非 CNY/USD')
  assert.equal(patchSchema.safeParse({ providerCurrencies: { tendian: 'USD' } }).success, true, 'ConfigPatch 接受 providerCurrencies')
  assert.equal(patchSchema.safeParse({ providerCurrencies: { tendian: 'JPY' } }).success, false, 'ConfigPatch 拒绝非 CNY/USD')
}

// 客户端:默认配置文件同步;币种与基准价 / 倍率 / 自定义价一起进入草稿,由统一保存一次写入
assert.ok(clientSrc.includes("providerCurrencies: {}, priceBaselines: {}, priceMultipliers: {}, priceCustoms: {} }"), '客户端 DEFAULT_CFG 含 priceCustoms')
assert.ok(clientSrc.includes('providerCurrencies: nextCurrencies,') && clientSrc.includes('priceCustoms: nextCustoms,'), '价格页统一保存同时写币种 / 基准价 / 自定义价')
assert.ok(!clientSrc.includes('api.updateConfig({ providerCurrencies: next })'), '币种不再选择后立即保存')
assert.ok(!clientSrc.includes('customPrice:'), '旧价格自定义 UI 文案已清除')

console.log('OK: 每 Key 币种配置(宿主归一化 / typert 契约 / 客户端保存)自检通过')
