import assert from 'node:assert/strict'
import { CATALOG_UPDATED_AT, canonicalModelName, lookupCatalogModel, catalogPriceFor, OFFICIAL_PRICE_CATALOG } from '../lib/pricing-catalog.js'
import { CUSTOM_BASELINE_ID, costOf, DEFAULT_PEAK, normalizeBaselines, normalizeCustomPrices, normalizeMultipliers, normalizePricing, officialPriceFor, priceFor, tierForEntry } from '../lib/pricing.js'

const same = (a, b) => assert.equal(canonicalModelName(a), canonicalModelName(b))
same('gpt-6.0-Astra', 'gpt-v6-astra')
assert.ok(lookupCatalogModel('deepseek-flash'))
assert.ok(lookupCatalogModel('DeepSeek-V4.1-Flash'))
assert.ok(lookupCatalogModel('DeepSeek-V4-Pro-0813'))
assert.ok(lookupCatalogModel('DEEPSEEK-V4.1-FLASH'))

// 2026-12-15 市价回归:gpt-6.1-sol / gpt-6-sol / glm-5.3 等目录价。
assert.equal(CATALOG_UPDATED_AT, '2026-12-15')
assert.deepEqual(catalogPriceFor(lookupCatalogModel('gpt-6.1-sol'), '$'), { cacheIn: 0.1, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 })
assert.deepEqual(catalogPriceFor(lookupCatalogModel('gpt-6-sol'), '$'), { cacheIn: 0.2, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 })
assert.equal(catalogPriceFor(lookupCatalogModel('gpt-6.3-astra'), '$').output, 40)
assert.equal(catalogPriceFor(lookupCatalogModel('claude-fable-5.2'), '$').output, 40)
assert.deepEqual(catalogPriceFor(lookupCatalogModel('glm-5.3'), '¥'), { cacheIn: 2, cacheOut: 8, output: 28, cacheWrite: 0, reasoning: 0 })
assert.equal(catalogPriceFor(lookupCatalogModel('grok-4.7'), '$').output, 6)
assert.equal(catalogPriceFor(lookupCatalogModel('qwen4-max'), '$').output, 4.24)
assert.equal(catalogPriceFor(lookupCatalogModel('kimi-k3.1-pro'), '$').output, 10)
assert.equal(catalogPriceFor(lookupCatalogModel('MiniMax-M4'), '$').output, 3.1)

// ── 2026-12-16 新计价引擎:只按基准价 / 官方目录 + 人民币 + 供应商倍率 ─────────
const official = catalogPriceFor(lookupCatalogModel('deepseek-v4.1-flash'), '¥')
assert.equal(official.output, 4)

// 旧的自定义价 / 旧 models 字段一律不再生效。
const legacyCustom = normalizePricing({ models: { 'deepseek-v4.1-flash': { enabled: true, price: { output: 99 } } } })
assert.equal(priceFor(legacyCustom, 'key', 'DEEPSEEK-V4.1-FLASH').output, 4)
assert.equal(legacyCustom.baselines ? Object.keys(legacyCustom.baselines).length : 0, 0)
assert.equal(legacyCustom.multipliers ? Object.keys(legacyCustom.multipliers).length : 0, 0)

// 未选基准价 → 按模型名自动匹配官方目录(人民币)。
const empty = normalizePricing({})
assert.equal(priceFor(empty, 'any', 'unknown-model-zzz').output, 0)
assert.equal(priceFor(empty, 'any', 'glm-5.3').output, 28)
assert.ok(priceFor(empty, 'any', 'glm-5.3').cacheOut > 0)

// 选了基准价 → 使用所选条目(与传入的 (Provider ID, 模型) 绑定),模型名不再参与匹配。
const baseline = normalizePricing({ baselines: { key: { 'my-model': 'deepseek-v4-flash' } } })
assert.equal(priceFor(baseline, 'key', 'my-model').output, 4)
assert.equal(priceFor(baseline, 'key', 'MY-MODEL').output, 4, '模型名大小写不敏感')
assert.equal(priceFor(baseline, 'other', 'my-model').output, 0, '基准价按 Provider ID 隔离')
assert.equal(priceFor(baseline, 'key', 'other-model').output, 0, '只对所选模型生效')

// 供应商倍率:基准价 × 倍率;峰谷子档同比例缩放。
const priced = normalizePricing({
  baselines: { key: { m: 'deepseek-v4-flash' } },
  multipliers: { key: { m: 2 } },
})
const basePrice = priceFor(priced, 'key', 'm')
assert.equal(basePrice.output, 8, '4 × 2')
const offPeak = Date.parse('2026-10-14T12:00:00Z') // 周三 20:00 北京时间,谷时
const peakAt = Date.parse('2026-10-14T02:00:00Z') // 周三 10:00 北京时间,峰时
assert.equal(tierForEntry(basePrice, offPeak, DEFAULT_PEAK).output, 8, '谷时 output = 基准 × 倍率')
assert.equal(tierForEntry(basePrice, peakAt, DEFAULT_PEAK).output, 16, '峰时 output = 基准 × 倍率 × 2')
assert.equal(tierForEntry(basePrice, offPeak, DEFAULT_PEAK).cacheOut, 2)
assert.equal(tierForEntry(basePrice, peakAt, DEFAULT_PEAK).cacheOut, 4)

// normalizeMultipliers:保留 [0,1000] 内的有效值(0 = 免费);1 / 非法值丢弃;字符串数字接受。
assert.deepEqual(
  normalizeMultipliers({ p: { a: 1, b: 0.5, c: 0, d: '2', e: 'abc', f: 1e-7, g: 1001, h: '0.25' }, q: [] }),
  { p: { b: 0.5, c: 0, d: 2, f: 0, g: 1000, h: 0.25 } },
)
const tiny = normalizePricing({ multipliers: { p: { m: 1e-7 } } })
assert.deepEqual(tiny.multipliers, { p: { m: 0 } }, '小于 0.000001 的倍率四舍五入为 0(免费,仍可落盘)')
assert.equal(priceFor(tiny, 'p', 'm').output, 0, '0 倍率实际价格为 0')

// 自定义基准价:基准价选项为 CUSTOM_BASELINE_ID 时,按用户填写的 5 项单价计价(人民币)。
assert.equal(CUSTOM_BASELINE_ID, '__custom__')
assert.deepEqual(normalizeBaselines({ p: { m: CUSTOM_BASELINE_ID } }), { p: { m: CUSTOM_BASELINE_ID } })
assert.deepEqual(
  normalizeCustomPrices({ p: { m: { output: '6', cacheIn: -1, junk: 9 }, bad: { junk: 1 } } }),
  { p: { m: { cacheIn: 0, cacheOut: 0, output: 6, cacheWrite: 0, reasoning: 0 } } },
  '自定义价只保留 5 项非负数字,缺失 / 非法按 0',
)
const customPrices = { cacheIn: 1, cacheOut: 2, output: 6, cacheWrite: 0.5, reasoning: 0.3 }
const customPriced = normalizePricing({
  baselines: { key: { 'my-model': CUSTOM_BASELINE_ID } },
  customs: { key: { 'my-model': customPrices } },
  multipliers: { key: { 'my-model': 2 } },
})
assert.deepEqual(priceFor(customPriced, 'key', 'my-model'), { cacheIn: 2, cacheOut: 4, output: 12, cacheWrite: 1, reasoning: 0.6 }, '自定义基准价 × 2')
assert.equal(priceFor(customPriced, 'key', 'MY-MODEL').output, 12, '自定义价模型名大小写不敏感')
assert.equal(priceFor(customPriced, 'other', 'my-model').output, 0, '自定义价按 Provider ID 隔离')
assert.equal(officialPriceFor(customPriced, 'key', 'my-model').output, 6, '官方按量口径使用自定义基准价但不含供应商倍率')
assert.equal(priceFor(normalizePricing({ baselines: { key: { m: CUSTOM_BASELINE_ID } }, customs: { key: { m: customPrices } }, multipliers: { key: { m: 0 } } }), 'key', 'm').output, 0, '自定义基准价也可以设置 0 倍率')

// normalizeBaselines:只保留字符串 id,过滤原型污染键;不存在的目录 id 在计价时安全回退自动匹配。
const nb = normalizeBaselines(JSON.parse('{"__proto__":{"m":"x"},"p":{"m":"deepseek-v4-flash","bad":3}}'))
assert.deepEqual(Object.keys(nb), ['p'])
assert.deepEqual(nb.p, { m: 'deepseek-v4-flash' })
const badBaseline = normalizePricing({ baselines: { p: { m: 'does-not-exist' } } })
assert.equal(priceFor(badBaseline, 'p', 'deepseek-v4-flash').output, 4, '无效目录 id 回退按模型名自动匹配')

// 费用与倍率计算一致:1M output × 8 CNY/M = 8。
assert.equal(costOf({ output: 1e6 }, basePrice), 8)

// 新目录必须有真实价格,不能被算成 0。
assert.ok(Object.keys(OFFICIAL_PRICE_CATALOG).length > 200)
assert.ok(costOf({ output: 1e6 }, priceFor(empty, 'any', 'gpt-6.1-sol')) > 0)

console.log('OK: 模型规范化、官方目录回归、基准价 / 倍率 / 峰谷 / 旧自定义价停用通过')
