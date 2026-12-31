    /** 真实消费金额合计:分析结果里逐模型的 actualCost 相加,缺失时回退 cost。 */
    function actualTotalOfAnalysis(analysis) {
      if (analysis === null || typeof analysis !== 'object' || !Array.isArray(analysis.models)) return null
      let total = 0
      for (const m of analysis.models) {
        if (m === null || typeof m !== 'object') continue
        if (typeof m.actualCost === 'number' && Number.isFinite(m.actualCost)) total += m.actualCost
        else if (typeof m.cost === 'number' && Number.isFinite(m.cost)) total += m.cost
      }
      return total
    }

    /** 由分析 models 建立真实消费映射:Key·模型 / Key / 模型 三种汇总。 */
    function actualSpendMapsOf(models) {
      const byKeyModel = new Map()
      const byKey = new Map()
      const byModel = new Map()
      const add = (map, name, value) => { map.set(name, (map.get(name) ?? 0) + value) }
      if (Array.isArray(models)) {
        for (const m of models) {
          if (m === null || typeof m !== 'object') continue
          const actual = (typeof m.actualCost === 'number' && Number.isFinite(m.actualCost))
            ? m.actualCost
            : ((typeof m.cost === 'number' && Number.isFinite(m.cost)) ? m.cost : null)
          if (actual === null) continue
          if (typeof m.key === 'string') add(byKey, m.key, actual)
          if (typeof m.model === 'string') add(byModel, m.model, actual)
          if (typeof m.key === 'string' && typeof m.model === 'string') add(byKeyModel, m.key + '\u0000' + m.model, actual)
        }
      }
      return { byKeyModel, byKey, byModel }
    }

    /** 真实消费金额与统计口径金额是否有差异(容忍浮点累加误差)。 */
    function actualAmountDiffers(actual, cost) {
      return typeof actual === 'number' && Number.isFinite(actual)
        && Math.abs(actual - ((typeof cost === 'number' && Number.isFinite(cost)) ? cost : 0)) > 1e-6
    }

    /** 金额单元格:实际金额与统计口径不同时,在金额下方以小字显示真实消费金额。 */
    function amountCell(cost, actual, currency) {
      const el = React.createElement
      return el('td', { className: 'num', 'data-tn-tip': fmtExact(cost) },
        fmtMoney(cost, currency),
        actualAmountDiffers(actual, cost)
          ? el('div', { className: 'tn-table-sub', 'data-tn-tip': t('actualSpendHint') },
            t('actualShortLabel') + ' ' + fmtMoney(actual, currency))
          : null)
    }

    /** 指标带 token 类标签:主标签用正文字号,单位降一级,避免「总消耗 /tokens」挤成同一层。 */
    function tokenMetricLabel(label) {
      const el = React.createElement
      return el('p', { className: 'tn-card-label' },
        el('span', { className: 'tn-card-label-text' }, label),
        ' ',
        el('span', { className: 'tn-card-unit' }, '/tokens'))
    }

    /**
     * 使用分析页的派生数据(0.3.14):纯函数 + useMemo 复用——鼠标悬停饼图会高频
     * 重渲染 AnalysisSection,饼图分块 / 全量 (Key·模型) 配色 / 每日模型图例不能再
     * 每次渲染重算。
     * @param {object|null} analysis RPC 返回值
     * @param {boolean} otherOpen 「其它」下钻是否展开
     * @param {object} config 插件配置(币种 / Provider 目录)
     * @param {object} catalog 官方价格目录(模型显示名兜底)
     */
    function analysisViewOf(analysis, otherOpen, config, catalog) {
      const currencySymbol = (analysis && typeof analysis.currency === 'string' && analysis.currency === '$')
        ? '$'
        : ((config && config.pricing && config.pricing.currency === '$') ? '$' : '¥')
      const models = (analysis && Array.isArray(analysis.models)) ? analysis.models : []
      const keys = (analysis && Array.isArray(analysis.keys)) ? analysis.keys : []
      const rankings = (analysis && Array.isArray(analysis.rankings)) ? analysis.rankings : []
      const perCallModels = (analysis && Array.isArray(analysis.perCallModels)) ? analysis.perCallModels : []
      const daily = (analysis && Array.isArray(analysis.daily)) ? analysis.daily : []
      const maxDailyCost = (analysis && typeof analysis.maxDailyCost === 'number') ? analysis.maxDailyCost : 0
      const totalCost = models.reduce((a, m) => a + (m.cost || 0), 0)
      // 0.3.14:占比不足 10% 的小额模型合并为「其它」——合计不超过 25%,超出部分
      // 仍然独立显示(只合并占比最小的那几个);点击「其它」扇形可下钻看内部占比。
      const otherThreshold = totalCost * 0.1
      const otherBudget = totalCost * 0.25
      const smallModels = models
        .filter((m) => (m.cost || 0) > 0 && (m.cost || 0) < otherThreshold)
        .sort((a, b) => a.cost - b.cost)
      const smallCost = smallModels.reduce((a, m) => a + m.cost, 0)
      const otherRows = []
      if (smallCost <= otherBudget) {
        otherRows.push(...smallModels)
      } else {
        let acc = 0
        for (const m of smallModels) {
          if (acc + m.cost > otherBudget) break
          acc += m.cost
          otherRows.push(m)
        }
      }
      const otherIds = new Set(otherRows.map((m) => chartIdOf(m)))
      const otherSum = (pick) => otherRows.reduce((a, m) => a + (pick(m) || 0), 0)
      const otherModel = otherRows.length > 0
        ? {
          key: 'other',
          model: t('otherLabel'),
          provider: '',
          other: true,
          calls: otherSum((m) => m.calls),
          tokens: otherSum((m) => m.tokens),
          cacheIn: otherSum((m) => m.cacheIn),
          cacheOut: otherSum((m) => m.cacheOut),
          output: otherSum((m) => m.output),
          cacheWrite: otherSum((m) => m.cacheWrite),
          reasoning: otherSum((m) => m.reasoning),
          cost: otherSum((m) => m.cost),
          actualCost: otherSum((m) => (m.actualCost !== undefined ? m.actualCost : m.cost)),
          officialCost: otherSum((m) => m.officialCost),
        }
        : null
      const pieModels = totalCost > 0
        ? models.filter((m) => (m.cost || 0) > 0 && !otherIds.has(chartIdOf(m))).concat(otherModel !== null ? [otherModel] : [])
        : []
      // 官方价格金额固定为外圈100%;实际消费超过后依次落入红色分段。
      const actualTotal = models.reduce((a, m) => a + (m.actualCost ?? m.cost ?? 0), 0)
      const officialTotal = models.reduce((a, m) => a + (m.officialCost || 0), 0)
      const savedAmount = Math.max(0, officialTotal - actualTotal)
      const lossAmount = Math.max(0, actualTotal - officialTotal)
      const ringTotal = officialTotal
      const excess = Math.min(lossAmount, ringTotal)
      const redAmount = Math.min(excess, ringTotal / 2)
      const darkRedAmount = excess - redAmount
      const outerParts = ringTotal > 0
        ? actualTotal <= ringTotal
          ? [
            { cost: actualTotal, color: 'var(--dsw-alias-state-business-primary,#4f8cff)', kind: 'actual' },
            { cost: savedAmount, color: 'var(--dsw-alias-state-ok-primary,#3ba272)', kind: 'saved' },
          ].filter((p) => p.cost > 0)
          : [
            { cost: ringTotal - excess, color: 'var(--dsw-alias-state-business-primary,#4f8cff)', kind: 'actual' },
            { cost: redAmount, color: 'var(--dsw-alias-state-error-primary,#e05b5b)', kind: 'excess' },
            { cost: darkRedAmount, color: 'var(--dsw-alias-state-error-secondary,#a62626)', kind: 'excess' },
          ].filter((p) => p.cost > 0)
        : []
      // 0.3.7 修复:模型显示名来自全局模型设置(analysis.models 带 provider,可精确定位)
      const modelNames = modelNameIndexOf(config && config.providers)
      const dirList = (config && Array.isArray(config.providers)) ? config.providers : []

      // 0.3.12:图例配色 = 一条 (Key · 模型) 一色——饼图与每日费用表共用同一映射
      // (先登记饼图再补每日独有模型),任意条数下颜色都不重复,同一条目跨日期同色。
      const colorOf = colorMapOf([...pieModels, ...daily.flatMap((d) => (Array.isArray(d.models) ? d.models : []))])

      // 饼图分块(单模型整圆拆半环,0.3.3)
      const slices = buildSlices(pieModels, totalCost, colorOf)
      // 外圈两段(省钱 / 亏本),复用 buildSlices 的整圆拆半环处理
      const outerArcs = buildSlices(outerParts, ringTotal, (p) => p.color)
      // 「其它」下钻饼图(0.3.14):被合并模型在其它内部的占比
      const otherTotal = otherRows.reduce((a, m) => a + (m.cost || 0), 0)
      const otherSlices = otherOpen && otherTotal > 0 ? buildSlices(otherRows, otherTotal, colorOf) : []
      return {
        analysis, catalog, currencySymbol, models, keys, rankings, perCallModels, daily, maxDailyCost,
        totalCost, otherRows, otherModel, pieModels, actualTotal, officialTotal, savedAmount, lossAmount,
        modelNames, dirList, colorOf, slices, outerArcs, otherTotal, otherSlices,
      }
    }

    /** 滚轮停稳后的吸附目标：越过对齐点最多 200px、尚未到达最多 100px，取最近且未吸附过的点。 */
    function wheelSnapTarget(current, targets, anchor) {
      let candidate = null
      let nearest = Infinity
      for (const target of targets) {
        if (anchor !== null && anchor !== undefined && Math.abs(target - anchor) < 1.5) continue
        const offset = current - target
        if (offset > 200 || offset < -100) continue
        const distance = Math.abs(offset)
        if (distance < nearest) { nearest = distance; candidate = target }
      }
      return candidate
    }

