/**
 * taskNotice Typert host manifest (Host face, zod v4 strict codecs).
 *
 * Registered through the typert-loader automatic scan: package.json exports
 * `./typert` and this module default-exports the TYPERT contribution object,
 * exactly like dsh-cost-meter / the generated @deepseek-ai packages. That
 * loader path is what publishes the namespace to the client Remote gateway —
 * a manual `ctx.typert.register()` alone never exposes the service methods
 * to the browser half.
 *
 * IMPORTANT (安全启动): lib/index.js never imports this module, so a zod
 * resolution failure only makes the typert-loader log one registration
 * error for this package; DSH keeps booting and the host-side accounting /
 * notifications still run (only the Remote settings surface degrades).
 */

import { z } from 'zod'

  const num = z.number()
  const str = z.string()

  const bucketSchema = z.object({
    cacheIn: num,
    cacheOut: num,
    output: num,
    cacheWrite: num,
    reasoning: num,
  })

  const reasonSchema = z.object({
    code: str,
    message: str,
    detail: str.optional(),
  })

  const healthSchema = z.object({
    enabled: z.boolean(),
    dshVersion: str,
    nodeVersion: str,
    pluginVersion: str,
    updateApi: num.optional(), // 0.5.0_preview.1 追加:宿主支持检查更新 RPC 的能力标记
    windowsVersion: str.optional(),
    reasons: z.array(reasonSchema),
  })

  // 价格与 Token Plan 订阅(0.3):pricing = 自定义单价,plans = 按 Key 的订阅
  const priceSchema = z.object({
    cacheIn: num.optional(),
    cacheOut: num.optional(),
    output: num.optional(),
    cacheWrite: num.optional(),
    reasoning: num.optional(),
    peak: z.object({
      offPeak: z.record(z.string(), num).optional(),
      peak: z.record(z.string(), num).optional(),
    }).optional(),
  })

  // 0.3.5:主体峰谷规则(条件格式式:自上而下,首个命中规则生效)
  // 0.3.7:tz = 主体时区(UTC 偏移小时,默认 8);规则含生效日(dayScope/days,
  // 兼容旧 weekdaysOnly)与峰时价格方式(mode = multiplier 倍率 / custom 自定义价)
  const subjectPeakSchema = z.object({
    enabled: z.boolean(),
    tz: num.optional(),
    rules: z.array(z.object({
      windows: z.array(z.object({ start: num, end: num })),
      weekdaysOnly: z.boolean().optional(),
      dayScope: z.enum(['weekday', 'everyday', 'custom']).optional(),
      days: z.array(num).optional(),
      mode: z.enum(['multiplier', 'custom']).optional(),
      multiplier: num,
      peakPrice: priceSchema.optional(),
    })),
  })

  // 0.3.5:Provider ID 子价(useCollective = 是否使用集体价格,默认 true)
  // 0.3.7:multiplier = 该 Provider ID 的价格倍率(默认 1)
  const providerPriceSchema = z.object({
    useCollective: z.boolean(),
    price: priceSchema,
    multiplier: num.optional(),
    peak: subjectPeakSchema.optional(),
  })

  // 0.3.1:模型价格跨 Key 合并;enabled=false(未激活)的模型按官方价计费,不入库
  // 0.3.5:providers = Provider ID 子价;peak = 主体(集体)峰谷规则
  // 0.3.7:mode = 自定义方式(custom 逐字段价 / multiplier 倍率),multiplier = 倍率
  const modelPricingSchema = z.object({
    enabled: z.boolean(),
    price: priceSchema,
    mode: z.enum(['custom', 'multiplier']).optional(),
    multiplier: num.optional(),
    billing: z.enum(['token', 'perCall']).optional(),
    callPrice: num.optional(),
    providers: z.record(z.string(), providerPriceSchema).optional(),
    peak: subjectPeakSchema.optional(),
  })

  // 2026-12-16 新版价格快照:只含 currency(固定 ¥) + baselines(选中的官方目录条目 id),
  // 旧自定义价字段(custom-pricing.json)不再进入配置视图。
  const pricingSchema = z.object({
    currency: z.enum(['¥']),
    baselines: z.record(z.string(), z.record(z.string(), z.string())),
    multipliers: z.record(z.string(), z.record(z.string(), z.number())),
    customs: z.record(z.string(), z.record(z.string(), z.object({
      cacheIn: num, cacheOut: num, output: num, cacheWrite: num, reasoning: num,
    }))),
  })
  // 新版基准价: { [providerId]: { [model]: catalogId } },可为空对象。
  const priceBaselinesSchema = z.record(z.string(), z.record(z.string(), z.string())).nullable()
  // 供应商倍率: { [providerId]: { [model]: number >= 0 } },默认 1;0 表示免费。
  const priceMultipliersSchema = z.record(z.string(), z.record(z.string(), z.number())).nullable()
  // 自定义基准价: { [providerId]: { [model]: { 5 项 >= 0 的单价 } } }。
  const priceCustomSchema = z.object({
    cacheIn: num, cacheOut: num, output: num, cacheWrite: num, reasoning: num,
  })
  const priceCustomsSchema = z.record(z.string(), z.record(z.string(), priceCustomSchema)).nullable()

  // 0.3.1 Token Plan 计费周期:startAt 套餐起效时间 / periodDays 有效期(默认 31 天)
  // / resetMode 'monthly' = 每月 1 号(UTC+0)自动重置;cycleStart/cycleEnd 由服务端
  // 惰性维护;prevCycle 记录上一轮周期窗口(自动轮换或手动重置归档)。
  // 0.3.12:tokens/cost 不落盘(配置里的周期只有窗口 + 订阅费);分析返回值里的
  // tokens/cost 由账本 × 当前价格实时算出 → 这里声明为可选,两个方向都兼容。
  const planPrevCycleSchema = z.object({
    start: num,
    end: num,
    fee: num,
    tokens: num.optional(),
    cost: num.optional(),
  })
  const planStateSchema = z.object({
    enabled: z.boolean(),
    fee: num,
    credits: num,
    startAt: num.optional(),
    periodDays: num.optional(),
    resetMode: z.enum(['days', 'monthly']).optional(),
    cycleStart: num.optional(),
    cycleEnd: num.optional(),
    prevCycle: planPrevCycleSchema.nullable().optional(),
    _undo: z.object({ // 0.3.3:重置撤回快照(重置前的周期边界与上一轮)
      cycleStart: num,
      cycleEnd: num,
      prevCycle: planPrevCycleSchema.nullable(),
      tid: str.optional(), // 0.3.4:重置前的 TID(撤回时恢复)
    }).optional(),
    // 0.3.4:周期唯一身份 TID(内部,不向用户显示)+ 冻结历史周期 + 429/402 待确认
    tid: str.optional(),
    cycles: z.record(z.string(), planPrevCycleSchema).optional(),
    pending: z.object({ at: num }).optional(),
    // 0.3.14:连续订阅(到期自动开下一轮)/ 下次续费生效的套餐更改 / 合并进来的来源 Key
    autoRenew: z.boolean().optional(),
    nextPlan: z.object({
      fee: num,
      credits: num,
      periodDays: num,
      resetMode: z.enum(['days', 'monthly']),
    }).nullable().optional(),
    mergedKeys: z.array(str).optional(),
  })

  const plansSchema = z.record(z.string(), planStateSchema)

  // 峰谷计价配置(DeepSeek 等按时段取价)
  const peakCfgSchema = z.object({
    enabled: z.boolean(),
    windows: z.array(z.object({ start: num, end: num })),
    weekdaysOnly: z.boolean(),
    boundaryMs: num,
  })

  // 0.3.2 Provider 目录:Key 身份 = Provider ID(route),显示名 = displayName,
  // keyEnv = 环境变量名(辅助展示),models = 该 Provider 所含模型
  // (0.3.7:{ id, name },name = 全局模型设置里的模型显示名,未配置为空)。
  const providerModelSchema = z.object({
    id: str,
    name: str.optional(),
  })
  const providerEntrySchema = z.object({
    id: str,
    displayName: str,
    keyEnv: str.optional(),
    models: z.array(providerModelSchema).optional(),
    source: str.optional(),
  })
  const providerDirectorySchema = z.object({
    version: num,
    updatedAt: num,
    removed: z.array(str).optional(),
    list: z.array(providerEntrySchema),
  })

  // 内置官方价格目录(双币种 + 峰谷子档);0.3.7:name = 显示名(显示层优先于模型 ID)
  const catalogEntrySchema = z.object({
    cny: z.record(z.string(), num),
    usd: z.record(z.string(), num),
    name: str.optional(),
    match: z.array(str).optional(),
    source: str.optional(),
    peak: z.object({
      offPeak: z.object({ cny: z.record(z.string(), num), usd: z.record(z.string(), num) }).optional(),
      peak: z.object({ cny: z.record(z.string(), num), usd: z.record(z.string(), num) }).optional(),
    }).optional(),
  })
  const priceCatalogSchema = z.record(z.string(), catalogEntrySchema)

  // 2026-12-16:每 Provider ID(Key)的计价币种(独立于旧 pricing.currency)。
  const providerCurrencySchema = z.enum(['CNY', 'USD'])
  const providerCurrenciesSchema = z.record(z.string(), providerCurrencySchema).nullable()
  const notifyTurnContentSchema = z.object({
    summary: z.boolean(),
    cost: z.boolean(),
    total: z.boolean(),
    cacheIn: z.boolean(),
    cacheOut: z.boolean(),
    output: z.boolean(),
    cacheWrite: z.boolean(),
    reasoning: z.boolean(),
  })
  const notifyTurnContentPatchSchema = notifyTurnContentSchema.partial()

  const configSchema = z.object({
    enabled: z.boolean(),
    unifiedVisuals: z.boolean(), // 2026-12-15:全局统一视觉效果开关
    notifyOnTurn: z.boolean(),
    notifyTurnContent: notifyTurnContentSchema.optional(), // 任务完成通知可选显示内容
    notifyOnGoal: z.boolean(),
    notifyOnApproval: z.boolean(),
    notifyOnQuestion: z.boolean(),
    notifyOnSwitch: z.boolean(),      // 0.3.9:缓存输入过高 → 建议切换新对话提醒
    switchCacheInTokens: num,         // 0.3.9:单轮任务缓存输入阈值(tokens)
    switchMinTurns: num,              // 0.3.9:窗口内最少完成任务轮数(提醒时机)
    storeDays: num,
    webNotify: z.boolean(),
    pricing: pricingSchema,
    plans: plansSchema,
    peak: peakCfgSchema,
    providers: z.array(providerEntrySchema).optional(), // 0.3.2:Provider 目录(前端显示名来源)
    providerCurrencies: providerCurrenciesSchema.optional(), // 2026-12-16:每 Key 币种
    priceBaselines: priceBaselinesSchema.optional(), // 2026-12-16:新版基准价
    priceMultipliers: priceMultipliersSchema.optional(), // 2026-12-16:供应商倍率
    priceCustoms: priceCustomsSchema.optional(), // 2026-12-18:自定义基准价
  })

  const configPatchSchema = z.object({
    enabled: z.boolean().optional(),
    unifiedVisuals: z.boolean().optional(),
    notifyOnTurn: z.boolean().optional(),
    notifyTurnContent: notifyTurnContentPatchSchema.optional(),
    notifyOnGoal: z.boolean().optional(),
    notifyOnApproval: z.boolean().optional(),
    notifyOnQuestion: z.boolean().optional(),
    notifyOnSwitch: z.boolean().optional(),
    switchCacheInTokens: num.min(1000).max(10000000).optional(),
    switchMinTurns: num.min(1).max(50).optional(),
    storeDays: num.min(1).max(3650).optional(),
    webNotify: z.boolean().optional(),
    pricing: pricingSchema.optional(),
    plans: plansSchema.optional(),
    peak: peakCfgSchema.optional(),
    providerCurrencies: providerCurrenciesSchema.optional(), // 2026-12-16:每 Key 币种
    priceBaselines: priceBaselinesSchema.optional(), // 2026-12-16:新版基准价
    priceMultipliers: priceMultipliersSchema.optional(), // 2026-12-16:供应商倍率
    priceCustoms: priceCustomsSchema.optional(), // 2026-12-18:自定义基准价
  })

  const modelStatSchema = z.object({
    provider: str,
    model: str,
    calls: num,
    cacheIn: num,
    cacheOut: num,
    output: num,
    cacheWrite: num,
    reasoning: num,
    cost: num,
    callCost: num.optional(),
    actualCost: num.optional(),
  })

  const keyStatSchema = z.object({
    key: str,
    provider: str,
    keyEnv: str.optional(),          // 0.3.2:环境变量名(辅助展示)
    providerName: str.optional(),    // 0.3.2:Provider 显示名(目录兜底)
    calls: num,
    cacheIn: num,
    cacheOut: num,
    output: num,
    cacheWrite: num,
    reasoning: num,
    cost: num,
    plan: planStateSchema.nullable(),
    models: z.array(modelStatSchema),
  })

  const costedBucketSchema = bucketSchema.extend({ cost: num })

  const usageStatsSchema = z.object({
    fromMs: num,
    toMs: num,
    calls: num,
    totals: costedBucketSchema,
    keys: z.array(keyStatSchema),
  })

  // 0.3.3:单次消耗明细(每次模型调用一条记录,时间倒序)
  const usageEntrySchema = z.object({
    at: num,
    sessionId: str, // 0.3.9:按会话(窗口)分组用
    key: str,
    keyEnv: str.optional(),
    provider: str,
    providerName: str.optional(),
    model: str,
    cacheIn: num,
    cacheOut: num,
    output: num,
    cacheWrite: num,
    reasoning: num,
    cost: num,
  })
  const usageEntriesSchema = z.object({
    fromMs: num,
    toMs: num,
    entries: z.array(usageEntrySchema),
  })

  const goalFrameSchema = z.object({
    objective: str,
    roundsStarted: num.optional(),
  }).nullable()

  // 0.3.4:Token Plan 提示帧(action = reset 需要重置 / renew 续费确认)
  const planFrameSchema = z.object({
    action: z.enum(['reset', 'renew']),
    key: str,
    provider: str.optional(),
    model: str.optional(),
    atMs: num,
  }).nullable()

  const frameSchema = z.object({
    id: str,
    // 0.3.9:switch = 单轮任务缓存输入过高,建议切换新对话
    // 0.3.11:fail = 任务失败轮次(error / max-tokens / blocked)
    type: z.enum(['turn', 'goal', 'plan', 'switch', 'fail']),
    atMs: num,
    sessionId: str,
    title: str,
    summary: str,
    tokens: bucketSchema,
    total: num,
    cost: num,
    currency: str,
    key: str.nullable(),
    provider: str.nullable(),
    model: str.nullable(),
    goal: goalFrameSchema,
    plan: planFrameSchema.optional(),
  })

  // ── 使用分析(0.3.1)──────────────────────────────────────────────────────
  // 0.3.12:models / daily.models 的聚合身份 = (key, model) —— 不同 Key 的同名
  // 模型各成一条,图例/配色随之按 (Key · 模型) 区分。
  const analysisModelSchema = z.object({
    key: str,
    brand: str,
    provider: str,
    model: str,
    calls: num,
    cacheIn: num,
    cacheOut: num,
    output: num,
    cacheWrite: num,
    reasoning: num,
    tokens: num,
    cost: num,
    officialCost: num.optional(),
    callCost: num.optional(),
    payable: num.optional(),
    perCall: z.boolean().optional(),
    actualCost: num.optional(),
  })

  const analysisPlanSchema = z.object({
    enabled: z.boolean(),
    fee: num,
    credits: num,
    startAt: num,
    periodDays: num,
    resetMode: z.enum(['days', 'monthly']),
    cycleStart: num,
    cycleEnd: num,
    cycleTokens: num,
    cycleCost: num,
    brokenEven: z.boolean(),
    tokensPerCredit: num.nullable(),
    effectiveRate: num,
    prevCycle: planPrevCycleSchema.nullable(),
    // 0.3.4:429/402 待确认(临时账本)+ 冻结历史周期(旧 TID 数据,历史按钮查阅)
    pending: z.object({ since: num, tokens: num, cost: num }).nullable(),
    cycles: z.array(planPrevCycleSchema),
    // 0.3.14:连续订阅 / 到期状态 / 待生效套餐更改 / 合并来源 + 累计口径
    autoRenew: z.boolean(),
    expired: z.boolean(),
    nextPlan: z.object({
      fee: num,
      credits: num,
      periodDays: num,
      resetMode: z.enum(['days', 'monthly']),
    }).nullable(),
    mergedKeys: z.array(str),
    cumulativeTokens: num,
    cumulativeCost: num,
    cumulativeFee: num,
    rangeWeightedCost: num,
    rangePaygCost: num,
  })

  const analysisKeyModelSchema = z.object({
    model: str,
    provider: str,
    calls: num,
    tokens: num,
    cost: num,
    officialCost: num.optional(),
    cacheIn: num.optional(),
    cacheOut: num.optional(),
    output: num.optional(),
    cacheWrite: num.optional(),
    reasoning: num.optional(),
    callCost: num.optional(),
    payable: num.optional(),
    perCall: z.boolean().optional(),
    actualCost: num.optional(),
  })

  const analysisKeySchema = z.object({
    key: str,
    provider: str,
    keyEnv: str.optional(),          // 0.3.2:环境变量名(辅助展示)
    providerName: str.optional(),    // 0.3.2:Provider 显示名(目录兜底)
    calls: num,
    tokens: num,
    cost: num,
    models: z.array(analysisKeyModelSchema),
    plan: analysisPlanSchema.nullable(),
  })

  const analysisRankingSchema = z.object({
    key: str,
    model: str,
    brand: str,
    usingPrev: z.boolean(),
    collecting: z.boolean(),
    tokens: num,
    amount: num,
    ratio: num,
  })

  const analysisDailyModelSchema = z.object({
    key: str,
    model: str,
    tokens: num,
    cost: num,
    actualCost: num.optional(),
    planWeighted: z.boolean(),
    weightedTokens: num.optional(),
    weightedCost: num.optional(),
    pending: z.boolean(), // 0.3.4:429/402 临时账本(待确认)
  })

  const analysisDailySchema = z.object({
    date: str,
    ts: num,
    tokens: num,
    cost: num,
    models: z.array(analysisDailyModelSchema),
  })

  // 0.3.14:按次付费模型的两种计价对比(按量价 vs 按次价,韦恩图数据源)
  const analysisPerCallSchema = z.object({
    key: str,
    model: str,
    provider: str,
    brand: str,
    calls: num,
    tokens: num,
    tokenCost: num,
    callCost: num,
  })

  const usageAnalysisSchema = z.object({
    fromMs: num,
    toMs: num,
    currency: str,
    models: z.array(analysisModelSchema),
    keys: z.array(analysisKeySchema),
    rankings: z.array(analysisRankingSchema),
    daily: z.array(analysisDailySchema),
    maxDailyCost: num,
    perCallModels: z.array(analysisPerCallSchema),
  })

  // 清除记录数据(0.3.1):返回被清除的账目条数
  const clearResultSchema = z.object({
    cleared: num,
  })

  // 检查更新 / 自动安装(0.5.0_preview.1 追加):GitHub 最新正式版与安装结果
  const updateResultSchema = z.object({
    status: z.enum(['available', 'up-to-date', 'restart-required', 'error']),
    currentVersion: str,
    latestVersion: str.optional(),
    ahead: z.boolean().optional(),
    releaseUrl: str.optional(),
    assetName: str.optional(),
    errorCode: str.optional(),
    error: str.optional(),
  })

  const revealResultSchema = z.object({
    revealed: z.boolean(),
  })

  // DSH 0.1.7-rc.2 typert-loader 要求 strict codec 提供 create() 工厂
  // (网关以 codec.create().parse(value) 校验);保留 schema 字段兼容旧版宿主。
  const _healthCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#HealthState', schema: healthSchema, create: () => healthSchema }
  const _configCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#ConfigState', schema: configSchema, create: () => configSchema }
  const _patchCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#ConfigPatch', schema: configPatchSchema, create: () => configPatchSchema }
  const _usageCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#UsageStats', schema: usageStatsSchema, create: () => usageStatsSchema }
  const _entriesCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#UsageEntries', schema: usageEntriesSchema, create: () => usageEntriesSchema }
  const _frameCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#NotificationFrame', schema: frameSchema, create: () => frameSchema }
  const _catalogCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#PriceCatalog', schema: priceCatalogSchema, create: () => priceCatalogSchema }
  const _fromCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#FromMs', schema: num, create: () => num }
  const _toCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#ToMs', schema: num, create: () => num }
  const _analysisCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#UsageAnalysis', schema: usageAnalysisSchema, create: () => usageAnalysisSchema }
  const _keyCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#PlanKey', schema: str, create: () => str }
  const _flagCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#Flag', schema: z.boolean(), create: () => z.boolean() }
  const _clearResultCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#ClearResult', schema: clearResultSchema, create: () => clearResultSchema }
  const _updateResultCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#UpdateResult', schema: updateResultSchema, create: () => updateResultSchema }
  const _revealResultCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#RevealResult', schema: revealResultSchema, create: () => revealResultSchema }
  const _directoryCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#ProviderDirectory', schema: providerDirectorySchema, create: () => providerDirectorySchema }
  const _idCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#ProviderId', schema: str, create: () => str }
  const _versionCodec = { mode: 'strict', typeSymbol: 'dsh-task-notice#VersionString', schema: str, create: () => str }

  const TYPERT = {
    package: 'dsh-task-notice',
    face: 'host',
    schemas: [],
    invocations: [
      {
        id: 'dsh-task-notice#taskNotice/getHealth',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getHealth',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _healthCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/getConfig',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getConfig',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _configCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/updateConfig',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'updateConfig',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'patch', wire: 'patch', source: 'json', codec: _patchCodec },
        ],
        result: _configCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/getUsageStats',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getUsageStats',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _usageCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/getUsageEntries',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getUsageEntries',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _entriesCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/subscribeNotifications',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'subscribeNotifications',
        invocation: { kind: 'direct' },
        mode: 'stream',
        parameters: [],
        cancellation: { parameter: 'signal' },
        result: _frameCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/getPriceCatalog',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getPriceCatalog',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _catalogCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/getUsageAnalysis',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getUsageAnalysis',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _analysisCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/resetPlanCycle',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'resetPlanCycle',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'key', wire: 'key', source: 'json', codec: _keyCodec },
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _analysisCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/undoPlanCycle',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'undoPlanCycle',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'key', wire: 'key', source: 'json', codec: _keyCodec },
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _analysisCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/renewPlanCycle',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'renewPlanCycle',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'key', wire: 'key', source: 'json', codec: _keyCodec },
          { name: 'planChanged', wire: 'planChanged', source: 'json', codec: _flagCodec },
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _analysisCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/dismissPlanPending',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'dismissPlanPending',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'key', wire: 'key', source: 'json', codec: _keyCodec },
          { name: 'fromMs', wire: 'fromMs', source: 'json', codec: _fromCodec },
          { name: 'toMs', wire: 'toMs', source: 'json', codec: _toCodec },
        ],
        result: _analysisCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/clearUsage',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'clearUsage',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _clearResultCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/checkUpdate',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'checkUpdate',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _updateResultCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/installUpdate',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'installUpdate',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'expectedVersion', wire: 'expectedVersion', source: 'json', codec: _versionCodec },
        ],
        result: _updateResultCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/getProviderDirectory',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'getProviderDirectory',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _directoryCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/refreshProviderDirectory',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'refreshProviderDirectory',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _directoryCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/deleteProviderId',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'deleteProviderId',
        invocation: { kind: 'direct' },
        parameters: [
          { name: 'id', wire: 'id', source: 'json', codec: _idCodec },
        ],
        result: _directoryCodec,
      },
      {
        id: 'dsh-task-notice#taskNotice/revealDesktopWindow',
        service: 'taskNotice',
        namespace: 'taskNotice',
        method: 'revealDesktopWindow',
        invocation: { kind: 'direct' },
        parameters: [],
        result: _revealResultCodec,
      },
    ],
    model: {
      services: [
        {
          description: 'dsh-task-notice 任务通知与消耗统计服务(task completion notifications and per-provider token usage statistics).',
          summary: 'dsh-task-notice 服务',
          tags: [],
          jsDoc: '/** dsh-task-notice 服务 */',
          key: 'taskNotice',
          exportName: 'TaskNoticeService',
          members: [
            { kind: 'method', name: 'getHealth', signature: 'getHealth(): HealthState', summary: '读取插件健康状态与安全启动原因。', jsDoc: '/** 读取插件健康状态 */' },
            { kind: 'method', name: 'getConfig', signature: 'getConfig(): ConfigState', summary: '读取当前配置。', jsDoc: '/** 读取当前配置 */' },
            { kind: 'method', name: 'updateConfig', signature: 'updateConfig(patch: ConfigPatch): ConfigState', summary: '更新通知与统计配置。', jsDoc: '/** 更新通知与统计配置 */' },
            { kind: 'method', name: 'getUsageStats', signature: 'getUsageStats(fromMs: number, toMs: number): UsageStats', summary: '按时间范围查询各 Provider(Key)的 Token 消耗。', jsDoc: '/** 按时间范围查询各 Provider(Key)的 Token 消耗 */' },
            { kind: 'method', name: 'getUsageEntries', signature: 'getUsageEntries(fromMs: number, toMs: number): UsageEntries', summary: '按时间范围查询每次模型调用的单次消耗明细(时间倒序,含按当前价格现算的金额)。', jsDoc: '/** 查询单次消耗明细 */' },
            { kind: 'method', name: 'getUsageAnalysis', signature: 'getUsageAnalysis(fromMs: number, toMs: number): UsageAnalysis', summary: '使用分析:模型金额占比 / Provider 额度 / Token Plan 回本与计费周期 / 性价比排名(所有 Provider·模型)/ 每日消耗。', jsDoc: '/** 使用分析 */' },
            { kind: 'method', name: 'resetPlanCycle', signature: 'resetPlanCycle(key: string, fromMs: number, toMs: number): UsageAnalysis', summary: '手动重置指定 Provider 的 Token Plan 当前计费周期(归档为上一轮,旧 TID 冻结)。', jsDoc: '/** 重置 Token Plan 计费周期 */' },
            { kind: 'method', name: 'undoPlanCycle', signature: 'undoPlanCycle(key: string, fromMs: number, toMs: number): UsageAnalysis', summary: '撤回上一次 Token Plan 周期重置(恢复周期边界与 TID,重置期间消耗并入当前周期)。', jsDoc: '/** 撤回 Token Plan 周期重置 */' },
            { kind: 'method', name: 'renewPlanCycle', signature: 'renewPlanCycle(key: string, planChanged: boolean, fromMs: number, toMs: number): UsageAnalysis', summary: '续费确认重置(429/402 提示流程):冻结旧 TID 周期、开启新周期并清除待确认标记;planChanged 供客户端决定是否进入套餐修改。', jsDoc: '/** 续费确认后重置 Token Plan 周期 */' },
            { kind: 'method', name: 'dismissPlanPending', signature: 'dismissPlanPending(key: string, fromMs: number, toMs: number): UsageAnalysis', summary: '未续费确认:清除 429/402 待确认标记,临时账本消耗并回当前周期统计。', jsDoc: '/** 清除 Token Plan 待确认标记(不重置) */' },
            { kind: 'method', name: 'clearUsage', signature: 'clearUsage(): ClearResult', summary: '清除全部 Token 消耗统计账目(usage.json),返回清除条数;价格/套餐/峰谷配置保留。', jsDoc: '/** 清除消耗统计账本 */' },
            { kind: 'method', name: 'checkUpdate', signature: 'checkUpdate(): Promise<UpdateResult>', summary: '检查 GitHub 最新正式发行版并与当前插件版本比较;不下载、不安装。', jsDoc: '/** 检查 GitHub 最新发行版 */' },
            { kind: 'method', name: 'installUpdate', signature: 'installUpdate(expectedVersion: string): Promise<UpdateResult>', summary: '下载并安装指定的最新发行版;安装后需要重启 DSH。', jsDoc: '/** 下载并安装最新发行版 */' },
            { kind: 'method', name: 'getProviderDirectory', signature: 'getProviderDirectory(): ProviderDirectory', summary: '读取 Provider 目录(Key 身份 = Provider ID,含显示名与所含模型)。', jsDoc: '/** 读取 Provider 目录 */' },
            { kind: 'method', name: 'refreshProviderDirectory', signature: 'refreshProviderDirectory(): ProviderDirectory', summary: '从全局模型设置与账本重新抓取 Provider 目录并持久化(重置 Provider ID 管理)。', jsDoc: '/** 重置/重抓 Provider 目录 */' },
            { kind: 'method', name: 'deleteProviderId', signature: 'deleteProviderId(id: string): ProviderDirectory', summary: '手动删除失效的 Provider ID(移出目录 + 删除其 Token Plan,重扫不复活)。', jsDoc: '/** 删除失效 Provider ID */' },
            { kind: 'method', name: 'revealDesktopWindow', signature: 'revealDesktopWindow(): RevealResult', summary: '点击后台系统通知时，在 DSH Desktop 宿主侧恢复、置顶并聚焦主窗口。', jsDoc: '/** 唤起 DSH 桌面窗口 */' },
            { kind: 'method', name: 'subscribeNotifications', signature: 'subscribeNotifications(signal?: AbortSignal): AsyncIterable<NotificationFrame>', summary: '订阅任务完成通知流。', jsDoc: '/** 订阅任务完成通知流 */' },
            { kind: 'method', name: 'getPriceCatalog', signature: 'getPriceCatalog(): PriceCatalog', summary: '内置官方价格目录(双币种+峰谷子档),供一键填充。', jsDoc: '/** 读取内置官方价格目录 */' },
          ],
          types: [],
        },
      ],
      events: [],
      objects: [],
    },
  }

export { TYPERT }
export default TYPERT
