import assert from 'node:assert/strict'
import { CATALOG_UPDATED_AT, canonicalModelName, lookupCatalogModel, catalogPriceFor } from '../lib/pricing-catalog.js'
import { costOf, normalizePricing, priceFor, tierForEntry } from '../lib/pricing.js'

const same = (a, b) => assert.equal(canonicalModelName(a), canonicalModelName(b))
same('gpt-6.0-Astra', 'gpt-v6-astra')
assert.ok(lookupCatalogModel('deepseek-flash'))
assert.ok(lookupCatalogModel('DeepSeek-V4.1-Flash'))
assert.ok(lookupCatalogModel('DeepSeek-V4-Pro-0813'))
assert.ok(lookupCatalogModel('DEEPSEEK-V4.1-FLASH'))

const official = catalogPriceFor(lookupCatalogModel('deepseek-v4.1-flash'), '¥')
const custom = normalizePricing({ models: { 'deepseek-v4.1-flash': { enabled: true, price: { output: 99 } } } })
assert.equal(priceFor(custom, 'key', 'DEEPSEEK-V4.1-FLASH').output, 99)
assert.equal(official.output, 4)

// 2026-12-15 市价回归:此前 gpt-6.1-sol / gpt-6-sol 未收录导致价格编辑卡片
// 与无自定义价的报价回退到全零;GLM-5.3 曾以全零价写入旧 CSV 目录。
assert.equal(CATALOG_UPDATED_AT, '2026-12-15')
assert.deepEqual(catalogPriceFor(lookupCatalogModel('gpt-6.1-sol'), '$'), { cacheIn: 0.1, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 })
assert.deepEqual(catalogPriceFor(lookupCatalogModel('gpt-6-sol'), '$'), { cacheIn: 0.2, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 })
assert.equal(catalogPriceFor(lookupCatalogModel('gpt-6.3-astra'), '$').output, 40)
assert.equal(catalogPriceFor(lookupCatalogModel('claude-fable-5.2'), '$').output, 40)
assert.equal(catalogPriceFor(lookupCatalogModel('gemini-4-neon'), '$').input, undefined)
assert.equal(catalogPriceFor(lookupCatalogModel('gemini-4-neon'), '$').cacheOut, 3)
assert.deepEqual(catalogPriceFor(lookupCatalogModel('glm-5.3'), '¥'), { cacheIn: 2, cacheOut: 8, output: 28, cacheWrite: 0, reasoning: 0 })
assert.equal(catalogPriceFor(lookupCatalogModel('glm-5.4'), '¥').output, 28)
assert.equal(catalogPriceFor(lookupCatalogModel('grok-4.7'), '$').output, 6)
assert.equal(catalogPriceFor(lookupCatalogModel('qwen4-max'), '$').output, 4.24)
assert.equal(catalogPriceFor(lookupCatalogModel('kimi-k3.1-pro'), '$').output, 10)
assert.equal(catalogPriceFor(lookupCatalogModel('MiniMax-M4'), '$').output, 3.1)

// 新目录价必须真正进入真实计价:无自定义价格时 GPT-6.1 Sol 不再被算成 0。
const freeDefault = normalizePricing({ default: {}, models: {} })
const quoted = tierForEntry(priceFor(freeDefault, 'any', 'gpt-6.1-sol'), Date.now(), { enabled: false })
assert.equal(quoted.output, 72)
assert.ok(costOf({ cacheIn: 1e6, cacheOut: 1e6, output: 1e6, cacheWrite: 1e6 }, quoted) > 0)
const glmQuoted = priceFor(freeDefault, 'any', 'glm-5.3')
assert.equal(glmQuoted.output, 28)
assert.ok(glmQuoted.cacheOut > 0)
console.log('OK: 模型规范化、官方别名、自定义/官方价格隔离与 2026-12-15 市价回归通过')

