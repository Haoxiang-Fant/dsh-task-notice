/**
 * 内置官方价格目录(0.3.8):主流 LLM 的官方 API 价格,单位「每 1M tokens」。
 *
 * 0.3.8 起默认价格基准为《大模型API定价对比(7).csv》(参考数据),列映射:
 *   输入价格 → cacheOut(缓外输入)、输出价格 → output、缓存命中输入 → cacheIn、
 *   缓存写入 → cacheWrite、推理过程 → reasoning;DeepSeek 官方 (空闲)/(高峰)
 *   成对行内嵌为 peak 子档(基础价 = 谷时价,按调用时刻取档)。
 * 0.4.0 滚动更新(2026-12-15):按官方最新价格页复核;补入 GPT-6.1/6.x、Claude
 *   Fable/Opus/Sonnet/Haiku 5.x 新代、Gemini 4、GLM-5.3/5.4、Qwen4、Kimi K3.1、
 *   MiniMax M4、Grok 4.7、Mistral Large 4、Step 5 等当前市售模型;纠正
 *   GLM-5.3 / Grok-4.3 / GPT-5.6 的零价或过期优惠缓存价;DeepSeek 官方
 *   deepseek-flash 已于 2026-12-14 升级到 V4.1-Flash-1214,旧名仍按 Flash 计费。
 *   OpenAI 等境外价以美元为标准,人民币按 CNY_PER_USD 折算;智谱/DeepSeek
 *   以官方人民币页为准。详细来源见 CATALOG_SOURCE_URLS。
 * 0.3.8 更新:CSV(7) 新增的 9 条硅基流动代理平台条目补入(键加 sf- 前缀);
 *   V4-Flash-Vision 按 CSV(7) 的 空闲/高峰 成对价重列(2026-09 降价)。
 * 0.3.7:name = 显示名(厂商 + 模型名称),显示层优先用它替代模型 ID。
 * 0.3.4 目录中 CSV 未收录的条目保留为补充(标「0.3.4 目录补充」)。
 * USD 价 = CNY ÷ 7.2 推导(目录只有人民币价)。本模块零外部依赖。
 */

export const CNY_PER_USD = 7.2

/** 官方价格来源(供文档引用)。 */
export const CATALOG_SOURCE_URLS = [
  '《大模型API定价对比(7).csv》(0.3.8 起插件内置目录默认价格基准)',
  'DeepSeek 官方: https://api-docs.deepseek.com/zh-cn/quick_start/pricing(峰谷计价)',
  'DeepSeek V4.1-Flash-1214 公告: https://api-docs.deepseek.com/zh-cn/news/news261214/',
  '智谱官方定价: https://docs.bigmodel.cn/cn/guide/start/pricing.md',
  '阿里云百炼 Qwen4-Max: https://www.alibabacloud.com/help/zh/model-studio/qwen4-max',
  '阿里云百炼 Qwen4-35B-A3B: https://www.alibabacloud.com/help/zh/model-studio/qwen4-35b-a3b',
  'Kimi K3.1 Pro 定价: https://www.kimi.ai/zh-hans/resources/kimi-k3-1-pro-pricing',
  'xAI 定价: https://docs.grok.com/developers/pricing',
  'Anthropic Claude Fable 5.2: https://platform.claude.com/docs/en/models/fable-5-2/overview',
  '市价目录快照: https://models.dev/api.json(2026-12-15 下载)',
]

/** 内置市价目录最近一次按官方/市场报价复核的日期。 */
export const CATALOG_UPDATED_AT = '2026-12-15'

function mul(p, k) {
  const out = {}
  for (const key of Object.keys(p || {})) out[key] = round4(p[key] * k)
  return out
}
function round4(n) {
  return Math.round(n * 10000) / 10000
}

/**
 * 构造一条目录项。
 * @param {object} spec { cny?, usd?, match?, source?, peak?: { offPeak?, peak? } }
 *   至少给出 cny 或 usd 之一;缺失一侧按 CNY_PER_USD 折算。
 */
function entry(spec) {
  const cny = spec.cny ? { ...spec.cny } : mul(spec.usd, CNY_PER_USD)
  const usd = spec.usd ? { ...spec.usd } : mul(spec.cny, 1 / CNY_PER_USD)
  const e = { cny, usd, source: spec.source || '' }
  if (typeof spec.name === 'string' && spec.name !== '') e.name = spec.name
  if (Array.isArray(spec.match) && spec.match.length > 0) e.match = spec.match
  if (spec.peak) {
    const peak = {}
    if (spec.peak.offPeak) {
      const o = spec.peak.offPeak
      peak.offPeak = { cny: o.cny ? { ...o.cny } : mul(o.usd, CNY_PER_USD), usd: o.usd ? { ...o.usd } : mul(o.cny, 1 / CNY_PER_USD) }
    }
    if (spec.peak.peak) {
      const p = spec.peak.peak
      peak.peak = { cny: p.cny ? { ...p.cny } : mul(p.usd, CNY_PER_USD), usd: p.usd ? { ...p.usd } : mul(p.cny, 1 / CNY_PER_USD) }
    }
    e.peak = peak
  }
  return e
}

export const OFFICIAL_PRICE_CATALOG = {
  // ── 《大模型API定价对比(7).csv》基准价(0.3.8) ────────────────────────
  'v4-flash-vision': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "DeepSeek V4-Flash-Vision", source: "DeepSeek · 《大模型API定价对比(7).csv》", peak: { offPeak: { cny: {"cacheIn":0.02,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0} }, peak: { cny: {"cacheIn":0.04,"cacheOut":2,"output":8,"cacheWrite":0,"reasoning":0} } } }),
  'deepseek-v4-flash': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "DeepSeek V4-Flash", match: ["deepseek-chat","DeepSeek-V4-Flash-0731","deepseek-flash","DeepSeek-V4.1-Flash"], source: "DeepSeek · 《大模型API定价对比(7).csv》;模型名以官方文档为准", peak: { offPeak: { cny: {"cacheIn":0.02,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0} }, peak: { cny: {"cacheIn":0.04,"cacheOut":2,"output":8,"cacheWrite":0,"reasoning":0} } } }),
  'deepseek-v4-pro': entry({ cny: {"cacheIn":0.15,"cacheOut":4.5,"output":13.5,"cacheWrite":0,"reasoning":0}, name: "DeepSeek V4-Pro", match: ["deepseek-reasoner","DeepSeek-V4-Pro-0813"], source: "DeepSeek · 《大模型API定价对比(7).csv》", peak: { offPeak: { cny: {"cacheIn":0.15,"cacheOut":4.5,"output":13.5,"cacheWrite":0,"reasoning":0} }, peak: { cny: {"cacheIn":0.3,"cacheOut":9,"output":27,"cacheWrite":0,"reasoning":0} } } }),
  'gpt-5.6-sol': entry({ cny: {"cacheIn":9.06,"cacheOut":36.25,"output":217.5,"cacheWrite":45.31,"reasoning":0}, name: "OpenAI GPT-5.6 Sol", match: ["gpt-5-6-sol"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-sol-fast': entry({ cny: {"cacheIn":0,"cacheOut":72.5,"output":435,"cacheWrite":90.62,"reasoning":0}, name: "OpenAI GPT-5.6 Sol Fast", match: ["gpt-5-6-sol-fast"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-terra': entry({ cny: {"cacheIn":1.81,"cacheOut":14.5,"output":87,"cacheWrite":18.12,"reasoning":0}, name: "OpenAI GPT-5.6 Terra", match: ["gpt-5-6-terra"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-luna': entry({ cny: {"cacheIn":0.18,"cacheOut":1.45,"output":8.7,"cacheWrite":1.81,"reasoning":0}, name: "OpenAI GPT-5.6 Luna", match: ["gpt-5-6-luna"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.5': entry({ cny: {"cacheIn":3.63,"cacheOut":36.25,"output":217.5,"cacheWrite":45.31,"reasoning":0}, name: "OpenAI GPT-5.5", match: ["gpt-5-5"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.4': entry({ cny: {"cacheIn":1.81,"cacheOut":18.13,"output":108.75,"cacheWrite":22.66,"reasoning":0}, name: "OpenAI GPT-5.4", match: ["gpt-5-4"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.4-mini': entry({ cny: {"cacheIn":0.54,"cacheOut":5.44,"output":32.63,"cacheWrite":6.8,"reasoning":0}, name: "OpenAI GPT-5.4 mini", match: ["gpt-5-4-mini"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-4o': entry({ cny: {"cacheIn":0,"cacheOut":18.13,"output":72.5,"cacheWrite":22.66,"reasoning":0}, name: "OpenAI GPT-4o", source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-4.1': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":58,"cacheWrite":18.12,"reasoning":0}, name: "OpenAI GPT-4.1", match: ["gpt-4-1"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-4.1-mini': entry({ cny: {"cacheIn":0,"cacheOut":2.9,"output":11.6,"cacheWrite":3.62,"reasoning":0}, name: "OpenAI GPT-4.1 mini", match: ["gpt-4-1-mini"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'o4-mini': entry({ cny: {"cacheIn":0,"cacheOut":7.98,"output":31.9,"cacheWrite":9.98,"reasoning":31.9}, name: "OpenAI o4-mini", source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-realtime-2-audio': entry({ cny: {"cacheIn":0,"cacheOut":232,"output":464,"cacheWrite":290,"reasoning":0}, name: "OpenAI GPT-Realtime-2(音频)", source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-realtime-2-text': entry({ cny: {"cacheIn":0,"cacheOut":29,"output":174,"cacheWrite":36.25,"reasoning":0}, name: "OpenAI GPT-Realtime-2(文本)", match: ["gpt-realtime-2"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-realtime-2-image': entry({ cny: {"cacheIn":0,"cacheOut":36.25,"output":0,"cacheWrite":45.31,"reasoning":0}, name: "OpenAI GPT-Realtime-2(图像)", source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-image-2': entry({ cny: {"cacheIn":0,"cacheOut":58,"output":217.5,"cacheWrite":72.5,"reasoning":0}, name: "OpenAI GPT-Image-2", source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'claude-fable-5': entry({ cny: {"cacheIn":7.25,"cacheOut":72.5,"output":362.5,"cacheWrite":90.62,"reasoning":0}, name: "Anthropic Claude Fable 5", source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-4.8': entry({ cny: {"cacheIn":3.63,"cacheOut":36.25,"output":181.25,"cacheWrite":45.3125,"reasoning":0}, name: "Anthropic Claude Opus 4.8", match: ["claude-opus-4-8"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-4.7': entry({ cny: {"cacheIn":3.63,"cacheOut":36.25,"output":181.25,"cacheWrite":45.31,"reasoning":0}, name: "Anthropic Claude Opus 4.7", match: ["claude-opus-4-7"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-4.6': entry({ cny: {"cacheIn":3.63,"cacheOut":36.25,"output":181.25,"cacheWrite":45.31,"reasoning":0}, name: "Anthropic Claude Opus 4.6", match: ["claude-opus-4-6"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-4.5': entry({ cny: {"cacheIn":3.63,"cacheOut":36.25,"output":181.25,"cacheWrite":45.31,"reasoning":0}, name: "Anthropic Claude Opus 4.5", match: ["claude-opus-4-5"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-4.1': entry({ cny: {"cacheIn":0,"cacheOut":108.75,"output":543.75,"cacheWrite":135.94,"reasoning":0}, name: "Anthropic Claude Opus 4.1", match: ["claude-opus-4-1"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-4': entry({ cny: {"cacheIn":0,"cacheOut":108.75,"output":543.75,"cacheWrite":135.94,"reasoning":0}, name: "Anthropic Claude Opus 4", source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-opus-3': entry({ cny: {"cacheIn":0,"cacheOut":108.75,"output":543.75,"cacheWrite":135.94,"reasoning":0}, name: "Anthropic Claude Opus 3", source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-sonnet-4.6': entry({ cny: {"cacheIn":2.18,"cacheOut":21.75,"output":108.75,"cacheWrite":27.19,"reasoning":0}, name: "Anthropic Claude Sonnet 4.6", match: ["claude-sonnet-4-6"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-sonnet-4.5': entry({ cny: {"cacheIn":2.18,"cacheOut":21.75,"output":108.75,"cacheWrite":27.19,"reasoning":0}, name: "Anthropic Claude Sonnet 4.5", match: ["claude-sonnet-4-5"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-sonnet-4': entry({ cny: {"cacheIn":2.18,"cacheOut":21.75,"output":108.75,"cacheWrite":27.19,"reasoning":0}, name: "Anthropic Claude Sonnet 4", source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-sonnet-3.7': entry({ cny: {"cacheIn":2.18,"cacheOut":21.75,"output":108.75,"cacheWrite":27.19,"reasoning":0}, name: "Anthropic Claude Sonnet 3.7", match: ["claude-sonnet-3-7"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-haiku-4.5': entry({ cny: {"cacheIn":0,"cacheOut":7.25,"output":36.25,"cacheWrite":9.06,"reasoning":0}, name: "Anthropic Claude Haiku 4.5", match: ["claude-haiku-4-5"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'claude-haiku-3.5': entry({ cny: {"cacheIn":0,"cacheOut":5.8,"output":29,"cacheWrite":7.25,"reasoning":0}, name: "Anthropic Claude Haiku 3.5", match: ["claude-haiku-3-5"], source: "Anthropic · 《大模型API定价对比(7).csv》" }),
  'gemini-3.8-flash': entry({ cny: {"cacheIn":0,"cacheOut":5.44,"output":27.19,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.8 Flash", match: ["gemini-3-8-flash"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-3.7-flash': entry({ cny: {"cacheIn":0,"cacheOut":5.44,"output":27.19,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.7 Flash", match: ["gemini-3-7-flash"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-3.6-flash': entry({ cny: {"cacheIn":0,"cacheOut":10.88,"output":54.38,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.6 Flash", match: ["gemini-3-6-flash"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-3.5-flash-lite': entry({ cny: {"cacheIn":0,"cacheOut":2.18,"output":18.13,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.5 Flash-Lite", match: ["gemini-3-5-flash-lite"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-3.1-flash-lite': entry({ cny: {"cacheIn":0,"cacheOut":1.81,"output":10.88,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.1 Flash-Lite", match: ["gemini-3-1-flash-lite"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-2.5-flash-lite': entry({ cny: {"cacheIn":0,"cacheOut":0.73,"output":2.9,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 2.5 Flash-Lite", match: ["gemini-2-5-flash-lite"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-2.5-flash': entry({ cny: {"cacheIn":0,"cacheOut":2.18,"output":18.13,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 2.5 Flash", match: ["gemini-2-5-flash"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-2.5-pro': entry({ cny: {"cacheIn":0,"cacheOut":9.06,"output":72.5,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 2.5 Pro(≤200K)", match: ["gemini-2.5-pro","gemini-2-5-pro"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-2.5-pro-long': entry({ cny: {"cacheIn":0,"cacheOut":18.13,"output":108.75,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 2.5 Pro(>200K)", match: ["gemini-2-5-pro-long"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-3.1-pro': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":87,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.1 Pro", match: ["gemini-3.1-pro-preview","gemini-3-1-pro"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-2.0-flash': entry({ cny: {"cacheIn":0,"cacheOut":1.09,"output":4.35,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 2.0 Flash", match: ["gemini-2-0-flash"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gemini-2.0-pro': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 2.0 Pro", match: ["gemini-2-0-pro"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'grok-4.6': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":43.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 4.6", match: ["grok-4-6"], source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-4.5': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":43.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 4.5", match: ["grok-4-5"], source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-4.3': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 4.3", match: ["grok-4-3"], source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-4': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":43.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 4", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-3-beta': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":72.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 3 Beta", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-3-fast-beta': entry({ cny: {"cacheIn":0,"cacheOut":18.13,"output":90.63,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 3 Fast Beta", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-3-mini-beta': entry({ cny: {"cacheIn":0,"cacheOut":2.18,"output":3.63,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 3 Mini Beta", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-3-mini-fast-beta': entry({ cny: {"cacheIn":0,"cacheOut":3.63,"output":14.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok 3 Mini Fast Beta", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-2-1212': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":72.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok-2-1212", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'grok-2-vision-1212': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":72.5,"cacheWrite":0,"reasoning":0}, name: "xAI Grok-2-vision-1212", source: "xAI · 《大模型API定价对比(7).csv》" }),
  'qwen3.8-max': entry({ cny: {"cacheIn":0,"cacheOut":14.5,"output":43.5,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3.8-Max", match: ["qwen3-8-max"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3.7-max': entry({ cny: {"cacheIn":0,"cacheOut":6,"output":18,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3.7-Max", match: ["qwen3-7-max"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3-max': entry({ cny: {"cacheIn":0,"cacheOut":2.5,"output":10,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3-Max", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-plus': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":4.8,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3.5-Plus", match: ["qwen3-5-plus"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen-plus': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":2,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen-Plus", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-flash': entry({ cny: {"cacheIn":0,"cacheOut":0.2,"output":2,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3.5-Flash", match: ["qwen3-5-flash"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen-flash': entry({ cny: {"cacheIn":0,"cacheOut":0.15,"output":1.5,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen-Flash", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen-turbo': entry({ cny: {"cacheIn":0,"cacheOut":0.3,"output":0.6,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen-Turbo", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen-long': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":2,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen-Long", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwq-plus': entry({ cny: {"cacheIn":0,"cacheOut":1.6,"output":4,"cacheWrite":0,"reasoning":4}, name: "阿里通义 QwQ-Plus", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3-coder-plus': entry({ cny: {"cacheIn":0,"cacheOut":4,"output":16,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3-Coder-Plus", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3-coder-flash': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3-Coder-Flash", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3-omni-flash': entry({ cny: {"cacheIn":0,"cacheOut":1.8,"output":6.9,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3-Omni-Flash", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen-omni-turbo': entry({ cny: {"cacheIn":0,"cacheOut":0.4,"output":1.6,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen-Omni-Turbo", source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen3.6-plus': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":12,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen3.6-Plus", match: ["qwen3-6-plus"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen-max': entry({ cny: {"cacheIn":0,"cacheOut":2.4,"output":9.6,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen-Max(旧)", match: ["qwen-max","qwen-max-latest"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen2.5-72b-instruct': entry({ cny: {"cacheIn":0,"cacheOut":4,"output":12,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen2.5-72B-Instruct", match: ["qwen2-5-72b-instruct"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'qwen2.5-7b': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "阿里通义 Qwen2.5-7B及以下", match: ["qwen2-5-7b"], source: "阿里通义 · 《大模型API定价对比(7).csv》" }),
  'glm-5.2': entry({ cny: {"cacheIn":2,"cacheOut":8,"output":28,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5.2", match: ["glm-5-2"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5.1-pro': entry({ cny: {"cacheIn":1.3,"cacheOut":6,"output":24,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5.1(Pro)(≤32K)", match: ["glm-5.1","glm-5-1-pro"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5.1-pro-long': entry({ cny: {"cacheIn":2,"cacheOut":8,"output":28,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5.1(Pro)(>32K)", match: ["glm-5-1-pro-long"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5-turbo': entry({ cny: {"cacheIn":1.2,"cacheOut":5,"output":22,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5-Turbo(≤32K)", source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5-turbo-long': entry({ cny: {"cacheIn":1.8,"cacheOut":7,"output":26,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5-Turbo(>32K)", source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5': entry({ cny: {"cacheIn":1,"cacheOut":4,"output":18,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5(≤32K)", source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5-long': entry({ cny: {"cacheIn":1.5,"cacheOut":6,"output":22,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5(>32K)", source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.7': entry({ cny: {"cacheIn":0.4,"cacheOut":2,"output":8,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.7(≤32K)(短输出)", match: ["glm-4.7","glm-4-7"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.7-long': entry({ cny: {"cacheIn":0.6,"cacheOut":3,"output":14,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.7(≤32K)(长输出)", match: ["glm-4-7-long"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.7-longctx': entry({ cny: {"cacheIn":0.8,"cacheOut":4,"output":16,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.7(32-200K)", match: ["glm-4-7-longctx"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.5-air': entry({ cny: {"cacheIn":0.16,"cacheOut":0.8,"output":2,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.5-Air(≤32K)(短输出)", match: ["glm-4.5-air","glm-4-5-air"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.5-air-long': entry({ cny: {"cacheIn":0.16,"cacheOut":0.8,"output":6,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.5-Air(≤32K)(长输出)", match: ["glm-4-5-air-long"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.5-air-longctx': entry({ cny: {"cacheIn":0.24,"cacheOut":1.2,"output":8,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.5-Air(32-128K)", match: ["glm-4-5-air-longctx"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.7-flashx': entry({ cny: {"cacheIn":0.1,"cacheOut":0.5,"output":3,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.7-FlashX", match: ["glm-4-7-flashx"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4.7-flash': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4.7-Flash", match: ["glm-4-7-flash"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-4-flash': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-4-Flash", source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'deepseek-v4-flash-vision': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "DeepSeek V4-Flash-Vision", match: ["deepseek-v4-flash-vision-exp"], source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'deepseek-v3': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":8,"cacheWrite":0,"reasoning":0}, name: "DeepSeek V3", source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'deepseek-r1': entry({ cny: {"cacheIn":0.25,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":4}, name: "DeepSeek R1", source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'deepseek-r1-distill': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":2,"cacheWrite":0,"reasoning":2}, name: "DeepSeek R1(蒸馏版)", source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'deepseek-1.3b-7b': entry({ cny: {"cacheIn":0,"cacheOut":0.008,"output":0,"cacheWrite":0,"reasoning":0}, name: "DeepSeek 1.3B/7B", match: ["deepseek-1-3b-7b"], source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'deepseek-coder-math': entry({ cny: {"cacheIn":0,"cacheOut":0.012,"output":0,"cacheWrite":0,"reasoning":0}, name: "DeepSeek Coder/Math", source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'hunyuan-t1': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 T1", match: ["hunyuan-t1"], source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-turbos': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":2,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 TurboS", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hy2.0-instruct': entry({ cny: {"cacheIn":0,"cacheOut":0.004505,"output":0.01113,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 HY2.0 Instruct", match: ["hy2-0-instruct"], source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hy2.0-think': entry({ cny: {"cacheIn":0,"cacheOut":0.0053,"output":0.0212,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 HY2.0 Think", match: ["hy2-0-think"], source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-standard': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":1,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Standard", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-lite': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Lite", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-a13b': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":2,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-a13b", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-role-latest': entry({ cny: {"cacheIn":0,"cacheOut":2.4,"output":9.6,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-role-latest", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-translation': entry({ cny: {"cacheIn":0,"cacheOut":1.2,"output":3.6,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-translation", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-translation-lite': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":3,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-translation-lite", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hy-vision-1.5-instruct': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":9,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 HY Vision 1.5 Instruct", match: ["hy-vision-1-5-instruct"], source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-turbos-vision': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":9,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-turbos-vision", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-t1-vision': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":9,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-t1-vision", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-turbos-vision-video': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":9,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-turbos-vision-video", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-embedding': entry({ cny: {"cacheIn":0,"cacheOut":0.7,"output":0.7,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hunyuan-embedding", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'hunyuan-hy3': entry({ cny: {"cacheIn":0.25,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "腾讯混元 Hy3", source: "腾讯混元 · 《大模型API定价对比(7).csv》" }),
  'kimi-k3': entry({ cny: {"cacheIn":2,"cacheOut":20,"output":100,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) K3", match: ["k3"], source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'kimi-k2.7-code': entry({ cny: {"cacheIn":1.3,"cacheOut":6.5,"output":27,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) K2.7 Code", match: ["kimi-k2-7-code"], source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'kimi-k2': entry({ cny: {"cacheIn":0,"cacheOut":4,"output":16,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) K2", source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'kimi-k2.6-pro': entry({ cny: {"cacheIn":1.1,"cacheOut":6.5,"output":27,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) K2.6(Pro)", match: ["kimi-k2.6","k2.6","kimi-k2-6-pro"], source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'moonshot-v1-128k': entry({ cny: {"cacheIn":0,"cacheOut":5,"output":20,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) Moonshot v1-128k", source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'moonshot-v1-32k': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":8,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) Moonshot v1-32k", source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'moonshot-v1-8k': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "月之暗面(Kimi) Moonshot v1-8k", source: "月之暗面(Kimi) · 《大模型API定价对比(7).csv》" }),
  'ernie-5.1': entry({ cny: {"cacheIn":0,"cacheOut":4,"output":18,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE 5.1", match: ["ernie-5-1"], source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-5.0': entry({ cny: {"cacheIn":0,"cacheOut":4,"output":8,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE 5.0", match: ["ernie-5-0"], source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-4.5': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":2.4,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE 4.5", match: ["ernie-4-5"], source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-4.0-turbo': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":9,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE 4.0 Turbo", match: ["ernie-4-0-turbo"], source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-x1': entry({ cny: {"cacheIn":0,"cacheOut":0.2,"output":0.8,"cacheWrite":0,"reasoning":0.8}, name: "百度文心 ERNIE X1", source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-3.5': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":2,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE 3.5", match: ["ernie-3-5"], source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-speed': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE Speed", source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-lite': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE Lite", source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'ernie-tiny': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "百度文心 ERNIE Tiny", source: "百度文心 · 《大模型API定价对比(7).csv》" }),
  'minimax-m3': entry({ cny: {"cacheIn":0.84,"cacheOut":4.2,"output":16.8,"cacheWrite":0,"reasoning":0}, name: "MiniMax M3(标准)", match: ["minimax-m3"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m3-priority': entry({ cny: {"cacheIn":0.42,"cacheOut":2.1,"output":8.4,"cacheWrite":0,"reasoning":0}, name: "MiniMax M3(优先/五折)", source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m3-long': entry({ cny: {"cacheIn":1.68,"cacheOut":8.4,"output":33.6,"cacheWrite":0,"reasoning":0}, name: "MiniMax M3(标准>512K)", source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m3-priority-long': entry({ cny: {"cacheIn":0.84,"cacheOut":4.2,"output":16.8,"cacheWrite":0,"reasoning":0}, name: "MiniMax M3(优先>512K)", source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m2.7': entry({ cny: {"cacheIn":0.42,"cacheOut":2.1,"output":8.4,"cacheWrite":2.625,"reasoning":0}, name: "MiniMax M2.7", match: ["minimax-m2.7","minimax-m2-7"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m2.7-highspeed': entry({ cny: {"cacheIn":0.42,"cacheOut":4.2,"output":16.8,"cacheWrite":0,"reasoning":0}, name: "MiniMax M2.7-highspeed", match: ["minimax-m2-7-highspeed"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m2.5': entry({ cny: {"cacheIn":0.21,"cacheOut":2.1,"output":8.4,"cacheWrite":0,"reasoning":0}, name: "MiniMax M2.5/M2.1/M2", match: ["minimax-m2.5","minimax-m2.1","minimax-m2","minimax-m2-5"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'minimax-m2.5-highspeed': entry({ cny: {"cacheIn":0.21,"cacheOut":4.2,"output":16.8,"cacheWrite":0,"reasoning":0}, name: "MiniMax M2.5/M2.1/M2-highspeed", match: ["minimax-m2.5-highspeed","minimax-m2.1-highspeed","minimax-m2-highspeed","minimax-m2-5-highspeed"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'abab7-chat': entry({ cny: {"cacheIn":0,"cacheOut":5,"output":20,"cacheWrite":0,"reasoning":0}, name: "MiniMax abab7-chat", source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'abab6.5s': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":1,"cacheWrite":0,"reasoning":0}, name: "MiniMax abab6.5s", match: ["abab6-5s"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'abab5.5-chat': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":0.5,"cacheWrite":0,"reasoning":0}, name: "MiniMax abab5.5-chat", match: ["abab5-5-chat"], source: "MiniMax · 《大模型API定价对比(7).csv》" }),
  'm3-plus': entry({ cny: {"cacheIn":0,"cacheOut":5,"output":9,"cacheWrite":0,"reasoning":0}, name: "百川智能 M3-Plus", source: "百川智能 · 《大模型API定价对比(7).csv》" }),
  'baichuan-4': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":12,"cacheWrite":0,"reasoning":0}, name: "百川智能 Baichuan-4", source: "百川智能 · 《大模型API定价对比(7).csv》" }),
  'baichuan-3-turbo': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":8,"cacheWrite":0,"reasoning":0}, name: "百川智能 Baichuan-3-Turbo", source: "百川智能 · 《大模型API定价对比(7).csv》" }),
  'baichuan-2-turbo': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":2,"cacheWrite":0,"reasoning":0}, name: "百川智能 Baichuan-2-Turbo", source: "百川智能 · 《大模型API定价对比(7).csv》" }),
  'yi-lightning': entry({ cny: {"cacheIn":0,"cacheOut":0.99,"output":0.99,"cacheWrite":0,"reasoning":0}, name: "零一万物 Yi-Lightning", source: "零一万物 · 《大模型API定价对比(7).csv》" }),
  'yi-medium': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":0.5,"cacheWrite":0,"reasoning":0}, name: "零一万物 Yi-Medium", source: "零一万物 · 《大模型API定价对比(7).csv》" }),
  'yi-vision': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":1,"cacheWrite":0,"reasoning":0}, name: "零一万物 Yi-Vision", source: "零一万物 · 《大模型API定价对比(7).csv》" }),
  'yi-large': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":2,"cacheWrite":0,"reasoning":0}, name: "零一万物 Yi-Large", source: "零一万物 · 《大模型API定价对比(7).csv》" }),
  'step-3.7-flash': entry({ cny: {"cacheIn":0.27,"cacheOut":1.35,"output":8.1,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-3.7-Flash", match: ["step-3-7-flash"], source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-3.5-flash': entry({ cny: {"cacheIn":0.14,"cacheOut":0.7,"output":2.1,"cacheWrite":0,"reasoning":2.1}, name: "阶跃星辰 Step-3.5-Flash", match: ["step-3-5-flash"], source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-2': entry({ cny: {"cacheIn":0,"cacheOut":6,"output":18,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-2", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-2-mini': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":3,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-2-mini", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-1': entry({ cny: {"cacheIn":0,"cacheOut":4,"output":12,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-1", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-1.5v': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":9,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-1.5V", match: ["step-1-5v"], source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-r': entry({ cny: {"cacheIn":0,"cacheOut":8,"output":24,"cacheWrite":0,"reasoning":24}, name: "阶跃星辰 Step-R", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-cc': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":2,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-CC", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-1o-turbo-vision': entry({ cny: {"cacheIn":0.5,"cacheOut":2.5,"output":8,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 Step-1o-turbo-vision", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'stepaudio-2.5-realtime': entry({ cny: {"cacheIn":2,"cacheOut":10,"output":70,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 stepaudio-2.5-realtime", match: ["stepaudio-2-5-realtime"], source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'stepaudio-2.5-chat': entry({ cny: {"cacheIn":2,"cacheOut":10,"output":25,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 stepaudio-2.5-chat", match: ["stepaudio-2-5-chat"], source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-1o-audio': entry({ cny: {"cacheIn":5,"cacheOut":25,"output":60,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 step-1o-audio", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-audio-2': entry({ cny: {"cacheIn":2,"cacheOut":10,"output":70,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 step-audio-2", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-audio-r1.5': entry({ cny: {"cacheIn":2,"cacheOut":10,"output":105,"cacheWrite":0,"reasoning":105}, name: "阶跃星辰 step-audio-r1.5", match: ["step-audio-r1-5"], source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-2x-large': entry({ cny: {"cacheIn":0,"cacheOut":0.1,"output":0,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 step-2x-large(生图)", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'step-image-edit-2': entry({ cny: {"cacheIn":0,"cacheOut":0.02,"output":0,"cacheWrite":0,"reasoning":0}, name: "阶跃星辰 step-image-edit-2(图编辑)", source: "阶跃星辰 · 《大模型API定价对比(7).csv》" }),
  'sensenova-6.5': entry({ cny: {"cacheIn":0,"cacheOut":4.5,"output":9,"cacheWrite":0,"reasoning":0}, name: "商汤科技 SenseNova 6.5", match: ["sensenova-6-5"], source: "商汤科技 · 《大模型API定价对比(7).csv》" }),
  'sensenova-5.5': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":5,"cacheWrite":0,"reasoning":0}, name: "商汤科技 SenseNova 5.5", match: ["sensenova-5-5"], source: "商汤科技 · 《大模型API定价对比(7).csv》" }),
  'sensechat': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":3,"cacheWrite":0,"reasoning":0}, name: "商汤科技 SenseChat", source: "商汤科技 · 《大模型API定价对比(7).csv》" }),
  'sensechat-5': entry({ cny: {"cacheIn":0,"cacheOut":0.12,"output":0.48,"cacheWrite":0,"reasoning":0}, name: "商汤科技 SenseChat-5", source: "商汤科技 · 《大模型API定价对比(7).csv》" }),
  'spark-x2-flash': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":2,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark-X2-Flash", source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'spark-x2': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":3,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark X2", source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'spark-4.0-ultra': entry({ cny: {"cacheIn":0,"cacheOut":5,"output":10,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark 4.0 Ultra", match: ["spark-4-0-ultra"], source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'spark-4.0-pro': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":6,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark 4.0 Pro", match: ["spark-4-0-pro"], source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'spark-max': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":5,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark Max", source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'spark-pro': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":3,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark Pro", source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'spark-lite': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "科大讯飞 Spark Lite", source: "科大讯飞 · 《大模型API定价对比(7).csv》" }),
  'mimo-v2.5-pro': entry({ cny: {"cacheIn":0.025,"cacheOut":3,"output":6,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2.5-Pro", match: ["mimo-v2-5-pro"], source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'mimo-v2.5-pro-ultraspeed': entry({ cny: {"cacheIn":0,"cacheOut":9,"output":18,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2.5-Pro-UltraSpeed", match: ["mimo-v2-5-pro-ultraspeed"], source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'mimo-v2.5': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":2,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2.5", match: ["mimo-v2-5"], source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'mimo-v2.5-tts': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2.5-TTS", match: ["mimo-v2-5-tts"], source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'mimo-v2.5-asr': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2.5-ASR", match: ["mimo-v2-5-asr"], source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'mimo-v2-pro': entry({ cny: {"cacheIn":0,"cacheOut":7.25,"output":21.75,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2-Pro(已停服)", source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'mimo-v2-flash': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "小米MiMo MiMo-V2-Flash", source: "小米MiMo · 《大模型API定价对比(7).csv》" }),
  'seed-2.0-pro': entry({ cny: {"cacheIn":0,"cacheOut":3.2,"output":16,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Seed-2.0-Pro", match: ["seed-2-0-pro"], source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'seed-2.0-pro-32k-128k': entry({ cny: {"cacheIn":0,"cacheOut":4.8,"output":24,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Seed-2.0-Pro(32K-128K)", match: ["seed-2-0-pro-32k-128k"], source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'seed-2.1-pro': entry({ cny: {"cacheIn":0,"cacheOut":6,"output":30,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Seed-2.1-Pro", match: ["seed-2-1-pro"], source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'seed-2.1-turbo': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":15,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Seed-2.1-Turbo", match: ["seed-2-1-turbo"], source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'doubao-pro-128k-32k': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":2,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Doubao-Pro(128K/32K)", source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'doubao-lite-128k-32k': entry({ cny: {"cacheIn":0,"cacheOut":0.1,"output":0.1,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Doubao-Lite(128K/32K)", source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'seed-2.0-mini': entry({ cny: {"cacheIn":0,"cacheOut":0.2,"output":2,"cacheWrite":0,"reasoning":0}, name: "字节跳动(豆包) Seed-2.0-Mini", match: ["seed-2-0-mini"], source: "字节跳动(豆包) · 《大模型API定价对比(7).csv》" }),
  'openpangu-2.0-pro': entry({ cny: {"cacheIn":0.8,"cacheOut":3.2,"output":14.5,"cacheWrite":0,"reasoning":0}, name: "华为云 openPangu-2.0-Pro(≤32K)", match: ["openpangu-2-0-pro"], source: "华为云 · 《大模型API定价对比(7).csv》" }),
  'openpangu-2.0-pro-long': entry({ cny: {"cacheIn":1.2,"cacheOut":4.8,"output":17.6,"cacheWrite":0,"reasoning":0}, name: "华为云 openPangu-2.0-Pro(>32K)", match: ["openpangu-2-0-pro-long"], source: "华为云 · 《大模型API定价对比(7).csv》" }),
  'openpangu-basic': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":2,"cacheWrite":0,"reasoning":0}, name: "华为云 盘古大模型(基础版)", source: "华为云 · 《大模型API定价对比(7).csv》" }),
  'openpangu-flagship': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":12,"cacheWrite":0,"reasoning":0}, name: "华为云 盘古大模型(旗舰版)", source: "华为云 · 《大模型API定价对比(7).csv》" }),
  'deepseek-v3.2': entry({ cny: {"cacheIn":0.4,"cacheOut":4,"output":6,"cacheWrite":0,"reasoning":0}, name: "硅基流动 DeepSeek-V3.2", match: ["deepseek-v3-2"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'deepseek-v3.1-terminus': entry({ cny: {"cacheIn":0.4,"cacheOut":4,"output":12,"cacheWrite":0,"reasoning":0}, name: "硅基流动 DeepSeek-V3.1-Terminus", match: ["deepseek-v3-1-terminus"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-397b-a17b-128k': entry({ cny: {"cacheIn":0,"cacheOut":1.2,"output":7.2,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen3.5-397B-A17B(≤128K)", match: ["qwen3-5-397b-a17b-128k"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-397b-a17b-128k-long': entry({ cny: {"cacheIn":0,"cacheOut":3,"output":18,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen3.5-397B-A17B(>128K)", match: ["qwen3-5-397b-a17b-128k-long"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-122b-a10b-128k': entry({ cny: {"cacheIn":0,"cacheOut":0.8,"output":6.4,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen3.5-122B-A10B(≤128K)", match: ["qwen3-5-122b-a10b-128k"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-122b-a10b-128k-long': entry({ cny: {"cacheIn":0,"cacheOut":2,"output":16,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen3.5-122B-A10B(>128K)", match: ["qwen3-5-122b-a10b-128k-long"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-35b-a3b-128k': entry({ cny: {"cacheIn":0,"cacheOut":0.4,"output":3.2,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen3.5-35B-A3B(≤128K)", match: ["qwen3-5-35b-a3b-128k"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'qwen3.5-35b-a3b-128k-long': entry({ cny: {"cacheIn":0,"cacheOut":1.6,"output":12.8,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen3.5-35B-A3B(>128K)", match: ["qwen3-5-35b-a3b-128k-long"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'glm-5.1-pro-32k': entry({ cny: {"cacheIn":1.3,"cacheOut":6,"output":24,"cacheWrite":0,"reasoning":0}, name: "硅基流动 GLM-5.1 Pro(≤32K)", match: ["glm-5-1-pro-32k"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'glm-5.1-pro-32k-long': entry({ cny: {"cacheIn":2,"cacheOut":8,"output":28,"cacheWrite":0,"reasoning":0}, name: "硅基流动 GLM-5.1 Pro(>32K)", match: ["glm-5-1-pro-32k-long"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'longcat-2.0': entry({ cny: {"cacheIn":0.1,"cacheOut":5,"output":20,"cacheWrite":0,"reasoning":0}, name: "硅基流动 LongCat-2.0", match: ["longcat-2-0"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'ling-mini-2.0': entry({ cny: {"cacheIn":0,"cacheOut":0.5,"output":2,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Ling-mini-2.0", match: ["ling-mini-2-0"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'glm-z1-9b-0414': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "硅基流动 GLM-Z1-9B-0414", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'paddleocr-vl-1.5': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "硅基流动 PaddleOCR-VL-1.5", match: ["paddleocr-vl-1-5"], source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'deepseek-v4.1-flash': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":4,"cacheWrite":0,"reasoning":0}, name: "DeepSeek V4.1 Flash(内测)", match: ["deepseek-flash","deepseek-v4-1-flash"], source: "DeepSeek · 《大模型API定价对比(7).csv》" }),
  'glm-5.3-flash': entry({ cny: {"cacheIn":0.23,"cacheOut":0.8,"output":2.8,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5.3-Flash", match: ["glm-5-3-flash"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'glm-5.3': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "智谱AI GLM-5.3", match: ["glm-5-3"], source: "智谱AI · 《大模型API定价对比(7).csv》" }),
  'gemini-3.5-flash': entry({ cny: {"cacheIn":0,"cacheOut":5.44,"output":27.19,"cacheWrite":0,"reasoning":0}, name: "Google Gemini 3.5 Flash", match: ["gemini-3-5-flash"], source: "Google · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-sol-272k': entry({ cny: {"cacheIn":9.06,"cacheOut":36.25,"output":217.5,"cacheWrite":45.31,"reasoning":0}, name: "OpenAI GPT-5.6 Sol(≤272K)", match: ["gpt-5-6-sol-272k"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-sol-272k-long': entry({ cny: {"cacheIn":18.13,"cacheOut":72.5,"output":435,"cacheWrite":90.62,"reasoning":0}, name: "OpenAI GPT-5.6 Sol(>272K)", match: ["gpt-5-6-sol-272k-long"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-terra-272k': entry({ cny: {"cacheIn":1.81,"cacheOut":14.5,"output":87,"cacheWrite":18.12,"reasoning":0}, name: "OpenAI GPT-5.6 Terra(≤272K)", match: ["gpt-5-6-terra-272k"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-terra-272k-long': entry({ cny: {"cacheIn":3.63,"cacheOut":29,"output":174,"cacheWrite":36.25,"reasoning":0}, name: "OpenAI GPT-5.6 Terra(>272K)", match: ["gpt-5-6-terra-272k-long"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-luna-272k': entry({ cny: {"cacheIn":0.18,"cacheOut":1.45,"output":8.7,"cacheWrite":1.81,"reasoning":0}, name: "OpenAI GPT-5.6 Luna(≤272K)", match: ["gpt-5-6-luna-272k"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),
  'gpt-5.6-luna-272k-long': entry({ cny: {"cacheIn":0.36,"cacheOut":2.9,"output":17.4,"cacheWrite":3.62,"reasoning":0}, name: "OpenAI GPT-5.6 Luna(>272K)", match: ["gpt-5-6-luna-272k-long"], source: "OpenAI · 《大模型API定价对比(7).csv》" }),

  // ── CSV(7) 新增:硅基流动代理平台条目(0.3.8;键加 sf- 前缀避免与官方键冲突) ──
  'sf-deepseek-v4-flash': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":2,"cacheWrite":0,"reasoning":0}, name: "硅基流动 DeepSeek-V4-Flash", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-deepseek-v4-pro': entry({ cny: {"cacheIn":1,"cacheOut":12,"output":24,"cacheWrite":0,"reasoning":0}, name: "硅基流动 DeepSeek-V4-Pro", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-glm-5.2': entry({ cny: {"cacheIn":2,"cacheOut":8,"output":28,"cacheWrite":0,"reasoning":0}, name: "硅基流动 GLM-5.2", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-glm-4.5-air': entry({ cny: {"cacheIn":0,"cacheOut":1,"output":6,"cacheWrite":0,"reasoning":0}, name: "硅基流动 GLM-4.5-Air", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-kimi-k2.7-code': entry({ cny: {"cacheIn":1.3,"cacheOut":6.5,"output":27,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Kimi-K2.7-Code", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-kimi-k2.6-pro': entry({ cny: {"cacheIn":1.1,"cacheOut":6.5,"output":27,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Kimi-K2.6 Pro", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-minimax-m2.5': entry({ cny: {"cacheIn":0.21,"cacheOut":2.1,"output":8.4,"cacheWrite":0,"reasoning":0}, name: "硅基流动 MiniMax-M2.5", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-step-3.5-flash': entry({ cny: {"cacheIn":0,"cacheOut":0.7,"output":2.1,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Step-3.5-Flash", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),
  'sf-qwen2.5-7b': entry({ cny: {"cacheIn":0,"cacheOut":0,"output":0,"cacheWrite":0,"reasoning":0}, name: "硅基流动 Qwen2.5-7B及以下", source: "硅基流动 · 《大模型API定价对比(7).csv》" }),

  // ── 0.3.4 目录补充(CSV 未收录) ────────────────────────────────────────
  'deepseek-v4-flash-vision-exp': entry({ cny: {"cacheIn":0.02,"cacheOut":1,"output":2}, usd: {"cacheIn":0.0028,"cacheOut":0.1389,"output":0.2778}, source: "DeepSeek 官方(峰谷;基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)", peak: { offPeak: { cny: {"cacheIn":0.02,"cacheOut":1,"output":2}, usd: {"cacheIn":0.0028,"cacheOut":0.1389,"output":0.2778} }, peak: { cny: {"cacheIn":0.04,"cacheOut":2,"output":4}, usd: {"cacheIn":0.0056,"cacheOut":0.2778,"output":0.5556} } } }),
  'deepseek-v3.1': entry({ cny: {"cacheOut":2,"output":8}, usd: {"cacheOut":0.2778,"output":1.1111}, source: "DeepSeek 官方(峰谷;基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)", peak: { offPeak: { cny: {"cacheOut":2,"output":8}, usd: {"cacheOut":0.2778,"output":1.1111} }, peak: { cny: {"cacheOut":4,"output":16}, usd: {"cacheOut":0.5556,"output":2.2222} } } }),
  'gpt-4o-mini': entry({ cny: {"cacheIn":0.54,"cacheOut":1.08,"output":4.32}, usd: {"cacheIn":0.075,"cacheOut":0.15,"output":0.6}, source: "OpenAI 官方(0.3.4 目录补充)" }),
  'o3': entry({ cny: {"cacheIn":3.6,"cacheOut":14.4,"output":57.6}, usd: {"cacheIn":0.5,"cacheOut":2,"output":8}, match: ["gpt-5-o3"], source: "OpenAI 官方(0.3.4 目录补充)" }),
  'gpt-5': entry({ cny: {"cacheIn":0.9,"cacheOut":9,"output":72}, usd: {"cacheIn":0.125,"cacheOut":1.25,"output":10}, match: ["gpt-5.1"], source: "OpenAI 官方(0.3.4 目录补充)" }),
  'gpt-5-mini': entry({ cny: {"cacheIn":0.18,"cacheOut":1.8,"output":14.4}, usd: {"cacheIn":0.025,"cacheOut":0.25,"output":2}, source: "OpenAI 官方(0.3.4 目录补充)" }),
  'gpt-5-nano': entry({ cny: {"cacheIn":0.036,"cacheOut":0.36,"output":2.88}, usd: {"cacheIn":0.005,"cacheOut":0.05,"output":0.4}, source: "OpenAI 官方(0.3.4 目录补充)" }),
  'gpt-5.4-nano': entry({ cny: {"cacheIn":0.144,"cacheOut":1.44,"output":9}, usd: {"cacheIn":0.02,"cacheOut":0.2,"output":1.25}, source: "OpenAI 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'claude-opus-4-7': entry({ cny: {"cacheIn":3.6,"cacheOut":36,"output":180}, usd: {"cacheIn":0.5,"cacheOut":5,"output":25}, source: "Anthropic 官方(0.3.4 目录补充)" }),
  'claude-opus-4-6': entry({ cny: {"cacheIn":3.6,"cacheOut":36,"output":180}, usd: {"cacheIn":0.5,"cacheOut":5,"output":25}, source: "Anthropic 官方(0.3.4 目录补充)" }),
  'claude-opus-4-5': entry({ cny: {"cacheIn":3.6,"cacheOut":36,"output":180}, usd: {"cacheIn":0.5,"cacheOut":5,"output":25}, match: ["claude-opus-4-1"], source: "Anthropic 官方(0.3.4 目录补充)" }),
  'claude-sonnet-4-6': entry({ cny: {"cacheIn":2.16,"cacheOut":21.6,"output":108}, usd: {"cacheIn":0.3,"cacheOut":3,"output":15}, source: "Anthropic 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'claude-sonnet-4-5': entry({ cny: {"cacheIn":2.16,"cacheOut":21.6,"output":108}, usd: {"cacheIn":0.3,"cacheOut":3,"output":15}, match: ["claude-3-7-sonnet","claude-3-5-sonnet"], source: "Anthropic 官方(0.3.4 目录补充)" }),
  'claude-haiku-4-5': entry({ cny: {"cacheIn":0.72,"cacheOut":7.2,"output":36}, usd: {"cacheIn":0.1,"cacheOut":1,"output":5}, match: ["claude-3-5-haiku"], source: "Anthropic 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'claude-opus-5': entry({ cny: {"cacheIn":3.6,"cacheOut":36,"output":180}, usd: {"cacheIn":0.5,"cacheOut":5,"output":25}, source: "Anthropic 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'claude-sonnet-5': entry({ cny: {"cacheIn":2.16,"cacheOut":21.6,"output":72}, usd: {"cacheIn":0.3,"cacheOut":3,"output":10}, source: "Anthropic 官方(推广期;基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'gemini-3-pro-preview': entry({ cny: {"cacheIn":2.88,"cacheOut":28.8,"output":129.6}, usd: {"cacheIn":0.4,"cacheOut":4,"output":18}, source: "Google 官方(0.3.4 目录补充)" }),
  'gemini-3.1-pro-preview': entry({ cny: {"cacheIn":3.6,"cacheOut":14.4,"output":86.4}, usd: {"cacheIn":0.5,"cacheOut":2,"output":12}, source: "Google 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'gemini-3-flash-preview': entry({ cny: {"cacheIn":0.36,"cacheOut":3.6,"output":21.6}, usd: {"cacheIn":0.05,"cacheOut":0.5,"output":3}, source: "Google 官方(0.3.4 目录补充)" }),
  'gemini-1.5-flash': entry({ cny: {"cacheOut":0.54,"output":2.16}, usd: {"cacheOut":0.075,"output":0.3}, source: "Google 官方(0.3.4 目录补充)" }),
  'kimi-k2.6': entry({ cny: {"cacheIn":1.1,"cacheOut":6.5,"output":27}, usd: {"cacheIn":0.1528,"cacheOut":0.9028,"output":3.75}, source: "Kimi 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'kimi-k2.5': entry({ cny: {"cacheIn":0.7,"cacheOut":4,"output":21}, usd: {"cacheIn":0.0972,"cacheOut":0.5556,"output":2.9167}, source: "Kimi 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'kimi-k2-turbo-preview': entry({ cny: {"cacheIn":2,"cacheOut":8,"output":32}, usd: {"cacheIn":0.2778,"cacheOut":1.1111,"output":4.4444}, source: "Kimi 官方(特惠价,2026-09)(0.3.4 目录补充)" }),
  'qwen3.6-flash': entry({ cny: {"cacheOut":0.37,"output":2.9}, usd: {"cacheOut":0.0514,"output":0.4028}, source: "百炼官方(¥0.37~1.2 / ¥2.9~7.2 区间取基础价;基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'qwen-vl-max': entry({ cny: {"cacheOut":1.5,"output":4.5}, usd: {"cacheOut":0.2083,"output":0.625}, source: "百炼官方(0.3.4 目录补充)" }),
  'qwen-vl-plus': entry({ cny: {"cacheOut":0.75,"output":2.25}, usd: {"cacheOut":0.1042,"output":0.3125}, source: "百炼官方(0.3.4 目录补充)" }),
  'seed-2.0-lite': entry({ cny: {"cacheOut":0.6,"output":3.66}, usd: {"cacheOut":0.0833,"output":0.5083}, source: "火山方舟官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'seed-1.6-flash': entry({ cny: {"cacheOut":0.075,"output":0.75}, usd: {"cacheOut":0.0104,"output":0.1042}, source: "火山方舟官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'doubao-lite': entry({ cny: {"cacheOut":0.1,"output":0.1}, usd: {"cacheOut":0.0139,"output":0.0139}, source: "火山方舟官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'glm-5.1': entry({ cny: {"cacheOut":6,"output":24}, usd: {"cacheOut":0.8333,"output":3.3333}, source: "Z.AI 官方(≤32K 价 ¥6/¥24;基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'glm-4-plus': entry({ cny: {"cacheOut":5,"output":5}, usd: {"cacheOut":0.6944,"output":0.6944}, source: "Z.AI 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'glm-4-air': entry({ cny: {"cacheOut":0.6,"output":0.6}, usd: {"cacheOut":0.0833,"output":0.0833}, source: "Z.AI 官方(¥0.6~1 / ¥0.6~2 区间取基础价;基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'glm-4.6': entry({ cny: {"cacheIn":0.792,"cacheOut":4.32,"output":15.84}, usd: {"cacheIn":0.11,"cacheOut":0.6,"output":2.2}, source: "Z.AI 官方(0.3.4 目录补充)" }),
  'glm-4.5': entry({ cny: {"cacheIn":0.792,"cacheOut":4.32,"output":15.84}, usd: {"cacheIn":0.11,"cacheOut":0.6,"output":2.2}, source: "Z.AI 官方(0.3.4 目录补充)" }),
  'glm-4.5-x': entry({ cny: {"cacheIn":3.24,"cacheOut":15.84,"output":64.08}, usd: {"cacheIn":0.45,"cacheOut":2.2,"output":8.9}, source: "Z.AI 官方(0.3.4 目录补充)" }),
  'glm-4.5-airx': entry({ cny: {"cacheIn":1.584,"cacheOut":7.92,"output":32.4}, usd: {"cacheIn":0.22,"cacheOut":1.1,"output":4.5}, source: "Z.AI 官方(0.3.4 目录补充)" }),
  'ernie-4.5-turbo': entry({ cny: {"cacheOut":0.8,"output":3.2}, usd: {"cacheOut":0.1111,"output":0.4444}, source: "百度智能云官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'MiniMax-M3': entry({ cny: {"cacheIn":0.42,"cacheOut":2.1,"output":8.4,"cacheWrite":2.625}, usd: {"cacheIn":0.0583,"cacheOut":0.2917,"output":1.1667,"cacheWrite":0.3646}, source: "MiniMax 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'MiniMax-M2.7': entry({ cny: {"cacheIn":0.42,"cacheOut":2.1,"output":8.4,"cacheWrite":2.625}, usd: {"cacheIn":0.0583,"cacheOut":0.2917,"output":1.1667,"cacheWrite":0.3646}, source: "MiniMax 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'MiniMax-M2.7-highspeed': entry({ cny: {"cacheIn":0.42,"cacheOut":2.1,"output":16.8,"cacheWrite":2.625}, usd: {"cacheIn":0.0583,"cacheOut":0.2917,"output":2.3333,"cacheWrite":0.3646}, source: "MiniMax 官方(0.3.4 目录补充)" }),
  'MiniMax-M2.5': entry({ cny: {"cacheIn":0.21,"cacheOut":2.1,"output":8.4,"cacheWrite":2.625}, usd: {"cacheIn":0.0292,"cacheOut":0.2917,"output":1.1667,"cacheWrite":0.3646}, source: "MiniMax 官方(0.3.4 目录补充)" }),
  'MiniMax-M2.5-highspeed': entry({ cny: {"cacheIn":0.21,"cacheOut":2.1,"output":16.8,"cacheWrite":2.625}, usd: {"cacheIn":0.0292,"cacheOut":0.2917,"output":2.3333,"cacheWrite":0.3646}, source: "MiniMax 官方(0.3.4 目录补充)" }),
  'MiniMax-M2': entry({ cny: {"cacheIn":0.21,"cacheOut":2.1,"output":8.4,"cacheWrite":2.625}, usd: {"cacheIn":0.0292,"cacheOut":0.2917,"output":1.1667,"cacheWrite":0.3646}, source: "MiniMax 官方(0.3.4 目录补充)" }),
  'MiniMax-abab6.5s': entry({ cny: {"cacheOut":1,"output":1}, usd: {"cacheOut":0.1389,"output":0.1389}, source: "MiniMax 官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
  'baichuan-m3-plus': entry({ cny: {"cacheOut":5,"output":9}, usd: {"cacheOut":0.6944,"output":1.25}, source: "百川智能官方(基准《主流大模型API官方价格汇总》2026-09)(0.3.4 目录补充)" }),
}

// ── 2026-12-15 市价复核 ───────────────────────────────────────────────────
// 官方价格页优先;官网返回 403 / 无公开人民币页时用 models.dev 对应厂商官方
// 提供商条目(2026-12-15 快照)的美元标准基础档。价格单位为每 1M tokens。
// 只记录标准档;超过上下文阶梯/快速档/Batch/缓存 1 小时存储等不并入基础价。
// 覆盖既有键时保留/补齐别名,避免旧目录别名继续指向零价或旧优惠价。
const SOURCE_OPENAI = 'OpenAI 官方 · models.dev OpenAI 条目(2026-12-15 市价快照)'
const SOURCE_ANTHROPIC = 'Anthropic 官方 · models.dev Anthropic 条目(2026-12-15 市价快照)'
const SOURCE_GOOGLE = 'Google 官方 · models.dev Google 条目(2026-12-15 市价快照)'
const SOURCE_ZHIPU = '智谱AI 官方《API 定价》(2026-12-15 复核);美元为 Z.AI 官方国际区标准价'
const SOURCE_DEEPSEEK = 'DeepSeek 官方《模型 & 价格》(2026-12-15 复核;deepseek-flash = V4.1-Flash-1214,旧名继续按 Flash 计费)'
const SOURCE_QWEN = '阿里云百炼官方 Qwen 模型定价(2026-12-15 复核);美元标准价按官网全球部署档,人民币为 7.2 折算'
const SOURCE_KIMI = '月之暗面(Kimi)官方 K3.1 Pro 定价页(2026-12-08 更新;官网/Models.dev 官方条目)'
const SOURCE_MINIMAX = 'MiniMax 官方 · models.dev MiniMax 条目(2026-12-15 市价快照)'
const SOURCE_XAI = 'xAI 官方定价页 · models.dev xAI 条目(2026-12-15 复核)'
const SOURCE_MISTRAL = 'Mistral AI 官方 · models.dev Mistral 条目(2026-12-15 市价快照)'
const SOURCE_STEPFUN = '阶跃星辰官方 · models.dev StepFun 条目(2026-12-15 市价快照)'

const MARKET_PRICES_2026_12_15 = {
  // OpenAI:2026-11-30 促销结束后的当前标准价;新代 6.1/6.2/6.3 基础档。
  'gpt-6.3-astra': entry({ usd: { cacheIn: 0.4, cacheOut: 8, output: 40, cacheWrite: 10, reasoning: 0 }, name: 'OpenAI GPT-6.3 Astra', match: ['gpt-6-3-astra'], source: SOURCE_OPENAI }),
  'gpt-6.2-astra': entry({ usd: { cacheIn: 0.4, cacheOut: 8, output: 40, cacheWrite: 10, reasoning: 0 }, name: 'OpenAI GPT-6.2 Astra', match: ['gpt-6-2-astra'], source: SOURCE_OPENAI }),
  'gpt-6.2-sol': entry({ usd: { cacheIn: 0.1, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 }, name: 'OpenAI GPT-6.2 Sol', match: ['gpt-6-2-sol'], source: SOURCE_OPENAI }),
  'gpt-6.1-terra': entry({ usd: { cacheIn: 0.05, cacheOut: 1, output: 5, cacheWrite: 1.25, reasoning: 0 }, name: 'OpenAI GPT-6.1 Terra', match: ['gpt-6-1-terra'], source: SOURCE_OPENAI }),
  'gpt-6.1-sol': entry({ usd: { cacheIn: 0.1, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 }, name: 'OpenAI GPT-6.1 Sol', match: ['gpt-6-1-sol'], source: SOURCE_OPENAI }),
  'gpt-6-astra': entry({ usd: { cacheIn: 1, cacheOut: 10, output: 50, cacheWrite: 12.5, reasoning: 0 }, name: 'OpenAI GPT-6 Astra', match: ['gpt-6-astra'], source: SOURCE_OPENAI }),
  'gpt-6-sol': entry({ usd: { cacheIn: 0.2, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 }, name: 'OpenAI GPT-6 Sol', match: ['gpt-6-sol'], source: SOURCE_OPENAI }),
  'gpt-6-luna': entry({ usd: { cacheIn: 0.01, cacheOut: 0.1, output: 0.5, cacheWrite: 0.125, reasoning: 0 }, name: 'OpenAI GPT-6 Luna', match: ['gpt-6-luna'], source: SOURCE_OPENAI }),
  'gpt-5.6-sol': entry({ usd: { cacheIn: 0.5, cacheOut: 5, output: 30, cacheWrite: 6.25, reasoning: 0 }, name: 'OpenAI GPT-5.6 Sol', match: ['gpt-5-6-sol'], source: SOURCE_OPENAI }),
  'gpt-5.6-terra': entry({ usd: { cacheIn: 0.2, cacheOut: 2, output: 12, cacheWrite: 2.5, reasoning: 0 }, name: 'OpenAI GPT-5.6 Terra', match: ['gpt-5-6-terra'], source: SOURCE_OPENAI }),
  'gpt-5.6-luna': entry({ usd: { cacheIn: 0.02, cacheOut: 0.2, output: 1.2, cacheWrite: 0.25, reasoning: 0 }, name: 'OpenAI GPT-5.6 Luna', match: ['gpt-5-6-luna'], source: SOURCE_OPENAI }),

  // Anthropic:5.x 新代;旧名/新名均按官方美元标准档。
  'claude-fable-5.2': entry({ usd: { cacheIn: 0.2, cacheOut: 8, output: 40, cacheWrite: 10, reasoning: 0 }, name: 'Anthropic Claude Fable 5.2', match: ['claude-fable-5-2'], source: SOURCE_ANTHROPIC }),
  'claude-fable-5.1': entry({ usd: { cacheIn: 0.25, cacheOut: 10, output: 50, cacheWrite: 12.5, reasoning: 0 }, name: 'Anthropic Claude Fable 5.1', match: ['claude-fable-5-1'], source: SOURCE_ANTHROPIC }),
  'claude-opus-5.5': entry({ usd: { cacheIn: 0.2, cacheOut: 4, output: 20, cacheWrite: 5, reasoning: 0 }, name: 'Anthropic Claude Opus 5.5', match: ['claude-opus-5-5'], source: SOURCE_ANTHROPIC }),
  'claude-sonnet-5.5': entry({ usd: { cacheIn: 0.1, cacheOut: 2, output: 10, cacheWrite: 2.5, reasoning: 0 }, name: 'Anthropic Claude Sonnet 5.5', match: ['claude-sonnet-5-5'], source: SOURCE_ANTHROPIC }),
  'claude-haiku-5.5': entry({ usd: { cacheIn: 0.01, cacheOut: 0.1, output: 0.5, cacheWrite: 0.125, reasoning: 0 }, name: 'Anthropic Claude Haiku 5.5', match: ['claude-haiku-5-5'], source: SOURCE_ANTHROPIC }),

  // Google Gemini 4 新代与 Flash 现价/缓存读价。
  'gemini-4-neon': entry({ usd: { cacheIn: 0.15, cacheOut: 3, output: 15, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 4 Neon', match: ['gemini-4-neon'], source: SOURCE_GOOGLE }),
  'gemini-4-hydrogen': entry({ usd: { cacheIn: 0.075, cacheOut: 1.5, output: 7.5, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 4 Hydrogen', match: ['gemini-4-hydrogen'], source: SOURCE_GOOGLE }),
  'gemini-4-carbon': entry({ usd: { cacheIn: 0.2, cacheOut: 4, output: 20, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 4 Carbon', match: ['gemini-4-carbon'], source: SOURCE_GOOGLE }),
  'gemini-4-argon': entry({ usd: { cacheIn: 0.2, cacheOut: 4, output: 20, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 4 Argon', match: ['gemini-4-argon'], source: SOURCE_GOOGLE }),
  'gemini-3.8-flash': entry({ usd: { cacheIn: 0.075, cacheOut: 0.75, output: 3.75, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 3.8 Flash', match: ['gemini-3-8-flash'], source: SOURCE_GOOGLE }),
  'gemini-3.6-flash': entry({ usd: { cacheIn: 0.075, cacheOut: 0.75, output: 3.75, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 3.6 Flash', match: ['gemini-3-6-flash'], source: SOURCE_GOOGLE }),
  'gemini-3.5-flash-lite': entry({ usd: { cacheIn: 0.03, cacheOut: 0.3, output: 2.5, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 3.5 Flash-Lite', match: ['gemini-3-5-flash-lite'], source: SOURCE_GOOGLE }),
  'gemini-3.1-pro': entry({ usd: { cacheIn: 0.2, cacheOut: 2, output: 12, cacheWrite: 0, reasoning: 0 }, name: 'Google Gemini 3.1 Pro', match: ['gemini-3.1-pro-preview', 'gemini-3-1-pro', 'gemini-3-1-pro-preview'], source: SOURCE_GOOGLE }),

  // DeepSeek 官方价(人民币)与峰谷档;兼容旧模型名和 1017/1214 快照名(后者走子串匹配)。
  'deepseek-v4-flash': entry({
    cny: { cacheIn: 0.02, cacheOut: 1, output: 4, cacheWrite: 0, reasoning: 0 },
    name: 'DeepSeek V4.1 Flash',
    match: ['deepseek-chat', 'DeepSeek-V4-Flash-0731', 'deepseek-flash', 'DeepSeek-V4.1-Flash', 'deepseek-v4-1-flash'],
    source: SOURCE_DEEPSEEK,
    peak: {
      offPeak: { cny: { cacheIn: 0.02, cacheOut: 1, output: 4, cacheWrite: 0, reasoning: 0 } },
      peak: { cny: { cacheIn: 0.04, cacheOut: 2, output: 8, cacheWrite: 0, reasoning: 0 } },
    },
  }),
  'deepseek-v4.1-flash': entry({
    cny: { cacheIn: 0.02, cacheOut: 1, output: 4, cacheWrite: 0, reasoning: 0 },
    name: 'DeepSeek V4.1 Flash',
    match: ['DeepSeek-V4.1-Flash-1214', 'DeepSeek-V4.1-Flash-1017'],
    source: SOURCE_DEEPSEEK,
    peak: {
      offPeak: { cny: { cacheIn: 0.02, cacheOut: 1, output: 4, cacheWrite: 0, reasoning: 0 } },
      peak: { cny: { cacheIn: 0.04, cacheOut: 2, output: 8, cacheWrite: 0, reasoning: 0 } },
    },
  }),

  // 智谱:官方人民币价;修复 GLM-5.3 被写成全零、补 GLM-5.4 / FlashX。
  'glm-5.4': entry({ cny: { cacheIn: 2, cacheOut: 8, output: 28, cacheWrite: 0, reasoning: 0 }, usd: { cacheIn: 0.26, cacheOut: 1.4, output: 4.4, cacheWrite: 0, reasoning: 0 }, name: '智谱AI GLM-5.4', match: ['glm-5-4'], source: SOURCE_ZHIPU }),
  'glm-5.3': entry({ cny: { cacheIn: 2, cacheOut: 8, output: 28, cacheWrite: 0, reasoning: 0 }, usd: { cacheIn: 0.26, cacheOut: 1.4, output: 4.4, cacheWrite: 0, reasoning: 0 }, name: '智谱AI GLM-5.3', match: ['glm-5-3'], source: SOURCE_ZHIPU }),
  'glm-5.3-flash': entry({ cny: { cacheIn: 0.23, cacheOut: 0.8, output: 2.8, cacheWrite: 0, reasoning: 0 }, usd: { cacheIn: 0.03, cacheOut: 0.15, output: 0.5, cacheWrite: 0, reasoning: 0 }, name: '智谱AI GLM-5.3-Flash', match: ['glm-5-3-flash'], source: SOURCE_ZHIPU }),
  'glm-5.3-flashx': entry({ cny: { cacheIn: 0.57, cacheOut: 2, output: 7, cacheWrite: 0, reasoning: 0 }, usd: { cacheIn: 0.075, cacheOut: 0.37, output: 1.25, cacheWrite: 0, reasoning: 0 }, name: '智谱AI GLM-5.3-FlashX', match: ['glm-5-3-flashx'], source: SOURCE_ZHIPU }),
  'glm-5.3-flashx-legal': entry({ cny: { cacheIn: 0.57, cacheOut: 2, output: 7, cacheWrite: 0, reasoning: 0 }, usd: { cacheIn: 0.075, cacheOut: 0.37, output: 1.25, cacheWrite: 0, reasoning: 0 }, name: '智谱AI GLM-5.3-FlashX-Legal', match: ['glm-5-3-flashx-legal'], source: SOURCE_ZHIPU }),

  // 阿里通义:Qwen4-Max / Qwen4-35B-A3B;Qwen3.8-Max 补缓存读写。
  'qwen4-max': entry({ usd: { cacheIn: 0.071, cacheOut: 1.413, output: 4.24, cacheWrite: 1.767, reasoning: 0 }, name: '阿里通义 Qwen4-Max', match: ['qwen4-max'], source: SOURCE_QWEN }),
  'qwen4-35b-a3b': entry({ usd: { cacheIn: 0.003, cacheOut: 0.06, output: 0.36, cacheWrite: 0.075, reasoning: 0 }, name: '阿里通义 Qwen4-35B-A3B', match: ['qwen4-35b-a3b'], source: SOURCE_QWEN }),
  'qwen3.8-max': entry({ usd: { cacheIn: 0.25, cacheOut: 2, output: 6, cacheWrite: 2.5, reasoning: 0 }, name: '阿里通义 Qwen3.8-Max', match: ['qwen3-8-max'], source: SOURCE_QWEN }),

  // Kimi / MiniMax / xAI / Mistral / StepFun:当前旗舰的市价与缓存读写。
  'kimi-k3.1-pro': entry({ usd: { cacheIn: 0.2, cacheOut: 2, output: 10, cacheWrite: 2, reasoning: 0 }, name: '月之暗面(Kimi) K3.1 Pro', match: ['kimi-k3-1-pro'], source: SOURCE_KIMI }),
  'kimi-k3.1-pro-highspeed': entry({ usd: { cacheIn: 0.2, cacheOut: 4, output: 20, cacheWrite: 4, reasoning: 0 }, name: '月之暗面(Kimi) K3.1 Pro Highspeed', match: ['kimi-k3-1-pro-highspeed'], source: SOURCE_KIMI }),
  'kimi-k3': entry({ usd: { cacheIn: 0.3, cacheOut: 3, output: 15, cacheWrite: 3, reasoning: 0 }, name: '月之暗面(Kimi) K3', match: ['kimi-k3'], source: SOURCE_KIMI }),
  'minimax-m4': entry({ usd: { cacheIn: 0.05, cacheOut: 0.8, output: 3.1, cacheWrite: 0, reasoning: 0 }, name: 'MiniMax M4', match: ['MiniMax-M4', 'minimax-m4'], source: SOURCE_MINIMAX }),
  'minimax-m4-highspeed': entry({ usd: { cacheIn: 0.1, cacheOut: 1.6, output: 6.2, cacheWrite: 0, reasoning: 0 }, name: 'MiniMax M4 Highspeed', match: ['MiniMax-M4-Highspeed', 'minimax-m4-highspeed'], source: SOURCE_MINIMAX }),
  'minimax-m3.1-flash': entry({ usd: { cacheIn: 0.015, cacheOut: 0.15, output: 0.6, cacheWrite: 0, reasoning: 0 }, name: 'MiniMax M3.1 Flash', match: ['MiniMax-M3.1-Flash', 'minimax-m3-1-flash'], source: SOURCE_MINIMAX }),
  'minimax-m3': entry({ usd: { cacheIn: 0.06, cacheOut: 0.3, output: 1.2, cacheWrite: 0, reasoning: 0 }, name: 'MiniMax M3', match: ['MiniMax-M3', 'minimax-m3'], source: SOURCE_MINIMAX }),
  'grok-4.7': entry({ usd: { cacheIn: 0.5, cacheOut: 2, output: 6, cacheWrite: 0, reasoning: 0 }, name: 'xAI Grok 4.7', match: ['grok-4-7'], source: SOURCE_XAI }),
  'grok-4.6': entry({ usd: { cacheIn: 0.5, cacheOut: 2, output: 6, cacheWrite: 0, reasoning: 0 }, name: 'xAI Grok 4.6', match: ['grok-4-6'], source: SOURCE_XAI }),
  'grok-4.5': entry({ usd: { cacheIn: 0.3, cacheOut: 2, output: 6, cacheWrite: 0, reasoning: 0 }, name: 'xAI Grok 4.5', match: ['grok-4-5'], source: SOURCE_XAI }),
  'grok-4.3': entry({ usd: { cacheIn: 0.2, cacheOut: 1.25, output: 2.5, cacheWrite: 0, reasoning: 0 }, name: 'xAI Grok 4.3', match: ['grok-4-3'], source: SOURCE_XAI }),
  'mistral-large-4': entry({ usd: { cacheIn: 0.07, cacheOut: 0.7, output: 2.1, cacheWrite: 0, reasoning: 0 }, name: 'Mistral AI Large 4', match: ['mistral-large-latest'], source: SOURCE_MISTRAL }),
  'mistral-small-2603': entry({ usd: { cacheIn: 0.015, cacheOut: 0.15, output: 0.6, cacheWrite: 0, reasoning: 0 }, name: 'Mistral AI Small 4', match: ['mistral-small-latest'], source: SOURCE_MISTRAL }),
  'step-5': entry({ usd: { cacheIn: 0.10504, cacheOut: 1.05043, output: 3.00124, cacheWrite: 0, reasoning: 0 }, name: '阶跃星辰 Step 5', match: ['stepfun/step-5'], source: SOURCE_STEPFUN }),
}

// 覆盖/补充同一对象(而不是替换 export 绑定),避免已有导入与别名失效。
Object.assign(OFFICIAL_PRICE_CATALOG, MARKET_PRICES_2026_12_15)

// ── 查询索引(性能,0.3.14)──────────────────────────────────────────────────
// 目录是静态数据:规范化只做一次,查询从「逐条 O(268) 扫描 + 每条重复规范化」
// 降为一次 Map 命中。匹配规则与旧扫描完全一致——按目录顺序,先 id 再别名,
// 先命中者生效;都未命中时才做「target 包含目录 id」的最长匹配兜底。
const CATALOG_INDEX = new Map()
const CATALOG_SUBSTR = []
for (const [id, catalogEntry] of Object.entries(OFFICIAL_PRICE_CATALOG)) {
  const canonId = canonicalModelName(id)
  if (!CATALOG_INDEX.has(canonId)) CATALOG_INDEX.set(canonId, catalogEntry)
  if (canonId.length >= 5) CATALOG_SUBSTR.push([canonId.length, canonId, catalogEntry])
  for (const alias of Array.isArray(catalogEntry.match) ? catalogEntry.match : []) {
    const canonAlias = canonicalModelName(alias)
    if (!CATALOG_INDEX.has(canonAlias)) CATALOG_INDEX.set(canonAlias, catalogEntry)
  }
}
/** 未收录模型名(每次调用都要做子串兜底)的查询结果缓存,避免重复扫描。 */
const LOOKUP_CACHE = new Map()
const LOOKUP_CACHE_MAX = 1024

/**
 * 统一模型名:大小写、分隔符、版本前缀 v 与 .0 差异不影响匹配。
 * 只做保守规范化,不删除版本/尺寸/变体信息;特殊别名放 entry.match。
 */
export function canonicalModelName(model) {
  if (typeof model !== 'string') return ''
  return model.trim().toUpperCase()
    .replace(/[\s_/:]+/g, '-')
    .replace(/-V(?=\d)/g, '-')
    .replace(/(\d+)\.0+(?=-|$)/g, '$1')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

/**
 * 按模型名查官方价:规范化后的 id / 别名精确匹配,最后才做带边界的具体子串匹配。
 * @returns {object|null} 目录项(含 cny / usd / 可选 peak)
 */
export function lookupCatalogModel(model) {
  const target = canonicalModelName(model)
  if (target === '') return null
  const cached = LOOKUP_CACHE.get(target)
  if (cached !== undefined) return cached.entry
  let hit = CATALOG_INDEX.get(target)
  if (hit === undefined && target.length >= 5) {
    // 最长匹配兜底:同长度时保留目录顺序靠前者(与旧 sort 的稳定排序一致)
    let bestLen = 0
    for (const [len, canonId, entry] of CATALOG_SUBSTR) {
      if (len > bestLen && target.includes(canonId)) {
        bestLen = len
        hit = entry
      }
    }
  }
  if (hit === undefined) hit = null
  if (LOOKUP_CACHE.size >= LOOKUP_CACHE_MAX) LOOKUP_CACHE.clear()
  LOOKUP_CACHE.set(target, { entry: hit })
  return hit
}

/** 取目录项在指定币种下的基础价(cny / usd)。 */
export function catalogPriceFor(entry, currency) {
  if (entry === null || typeof entry !== 'object') return null
  return currency === '$' ? (entry.usd ?? null) : (entry.cny ?? null)
}

/** 取目录项在指定币种下的峰谷子档 { offPeak?, peak? }。 */
export function catalogPeakFor(entry, currency) {
  if (entry === null || typeof entry !== 'object' || entry.peak === undefined) return null
  const side = currency === '$' ? 'usd' : 'cny'
  const out = {}
  if (entry.peak.offPeak) out.offPeak = entry.peak.offPeak[side] ?? null
  if (entry.peak.peak) out.peak = entry.peak.peak[side] ?? null
  return (out.offPeak || out.peak) ? out : null
}
