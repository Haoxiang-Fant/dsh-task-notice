    // ── 今日消耗(0.3.3):顶部导航第一个标签页 ────────────────────────────────
    // 展示:今天的模型消耗金额占比饼图 + 各模型 tokens 消耗量 + 今天的消费情况。
    // 复用 getUsageStats(今日 00:00 → 现在)与饼图绘制(pieArc / colorMapOf)。
    function TodaySection(props) {
      const api = props.api
      const snap = useStore(props.hooks.taskNotice)
      const el = React.createElement
      const clearVersion = props.clearVersion || 0
      const stickyTop = props.stickyTop === true
      const [data, setData] = React.useState({ status: 'idle', stats: null, entries: [], error: null, entriesError: null, actualSpend: null, actualModels: null })
      const [hover, setHover] = React.useState(null)
      const [entryPage, setEntryPage] = React.useState(0) // 明细翻页:每页最多 20 条

      const todayStart = () => {
        const d = new Date()
        d.setHours(0, 0, 0, 0)
        return d.getTime()
      }

      const todayReq = React.useRef(0)
      const load = React.useCallback(async () => {
        const seq = ++todayReq.current
        setData({ status: 'loading', stats: null, entries: [], error: null, entriesError: null, actualSpend: null, actualModels: null })
        const start = todayStart()
        const end = Date.now()
        const analysisPromise = Promise.resolve()
          .then(() => api.getUsageAnalysis(start, end))
          .then((res) => (res !== null && typeof res === 'object' && res.ok === true) ? res.value : null)
          .catch(() => null)
        // 两次 RPC 相互独立:同时发出,少等一次往返;明细失败仍不影响统计结果。
        let entriesError = null
        const entriesPromise = Promise.resolve()
          .then(() => api.getUsageEntries(start, end))
          .then((er) => {
            if (er !== null && typeof er === 'object' && er.ok === false) {
              throw new Error((er.error && er.error.message) ? er.error.message : 'RPC failed: getUsageEntries')
            }
            return (er !== null && typeof er === 'object' && er.ok === true && er.value && Array.isArray(er.value.entries)) ? er.value.entries : []
          })
          .catch((error) => {
            entriesError = String(error && error.message ? error.message : error)
            return []
          })
        try {
          const result = await api.getUsageStats(start, end)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          const entries = await entriesPromise
          if (seq !== todayReq.current) return
          setData({ status: 'ready', stats: result.value, entries, error: null, entriesError, actualSpend: null, actualModels: null })
          void analysisPromise.then((analysisValue) => {
            if (analysisValue === null || seq !== todayReq.current) return
            const actualSpend = actualTotalOfAnalysis(analysisValue)
            const actualModels = (analysisValue !== null && typeof analysisValue === 'object' && Array.isArray(analysisValue.models)) ? analysisValue.models : []
            setData((prev) => (prev.status === 'ready' && prev.stats === result.value ? { ...prev, actualSpend, actualModels } : prev))
          })
        } catch (error) {
          if (seq !== todayReq.current) return
          setData({ status: 'error', stats: null, entries: [], error: String(error && error.message ? error.message : error), entriesError: null, actualSpend: null, actualModels: null })
        }
      }, [api])

      React.useEffect(() => { void load() }, [load])
      React.useEffect(() => { if (clearVersion > 0) void load() }, [clearVersion, load])

      // 价格/套餐变化后重算今日金额
      // 0.3.14 性能:签名只依赖三份配置对象——悬停饼图会高频重渲染本组件,
      // 不能在每次渲染时 JSON.stringify 整份价格/套餐配置。
      const priceSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      React.useEffect(() => {
        if (data.status === 'ready' && priceSignature !== '') void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [priceSignature])

      const stats = data.stats
      const actualMaps = React.useMemo(() => actualSpendMapsOf(data.actualModels), [data.actualModels])
      const entries = (data && Array.isArray(data.entries)) ? data.entries : []
      const rows = (stats && Array.isArray(stats.keys)) ? stats.keys : []
      // 明细翻页(0.3.7):每页最多 20 条,数据刷新后页码越界自动收敛
      const pageCount = Math.max(1, Math.ceil(entries.length / 20))
      const entryPageIndex = Math.min(entryPage, pageCount - 1)
      const pageEntries = entries.slice(entryPageIndex * 20, entryPageIndex * 20 + 20)
      const pagerEl = entries.length > 20
        ? el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px' } },
          el('button', { className: 'tn-btn', disabled: entryPageIndex === 0, onClick: () => setEntryPage(entryPageIndex - 1) }, t('pagerPrev')),
          el('span', { className: 'tn-hint' }, t('pagerInfo', { page: entryPageIndex + 1, pages: pageCount, n: entries.length })),
          el('button', { className: 'tn-btn', disabled: entryPageIndex >= pageCount - 1, onClick: () => setEntryPage(entryPageIndex + 1) }, t('pagerNext')))
        : null
      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency === '$') ? '$' : '¥'
      const catalog = snap.catalog // 0.3.7:模型显示名来源(全局模型设置优先,官方目录兜底)
      const modelNames = React.useMemo(
        () => modelNameIndexOf(snap.config && snap.config.providers),
        [snap.config && snap.config.providers],
      )
      const dirList = (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : []
      // 0.3.14 性能:聚合 / 配色 / 饼图分块只依赖统计结果与显示配置。鼠标在饼图上
      // 移动会高频重渲染本组件,这些派生数据用 useMemo 复用,不再每次渲染重算。
      const derived = React.useMemo(() => {
        // 按 (Key · 模型) 聚合:今日各模型 tokens 与金额(0.3.12:不同 Key 的同名模型
        // 各成一条,不再跨 Key 合并)
        const modelMap = new Map()
        for (const row of rows) {
          const models = Array.isArray(row.models) ? row.models : []
          const rowKey = (row && typeof row.key === 'string' && row.key !== '') ? row.key : ''
          for (const m of models) {
            const name = (m && typeof m.model === 'string' && m.model !== '') ? m.model : 'unknown'
            const provider = (m && typeof m.provider === 'string' && m.provider !== '') ? m.provider : rowKey
            const gkey = rowKey + '\u0000' + name
            let agg = modelMap.get(gkey)
            if (agg === undefined) {
              agg = { key: rowKey, label: name, model: name, provider, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, tokens: 0, cost: 0 }
              modelMap.set(gkey, agg)
            }
            agg.calls += m.calls
            agg.cacheIn += m.cacheIn
            agg.cacheOut += m.cacheOut
            agg.output += m.output
            agg.cacheWrite += m.cacheWrite
            agg.reasoning += m.reasoning
            agg.tokens += (m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning)
            agg.cost += m.cost || 0
          }
        }
        const modelRows = [...modelMap.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens)
        // 模型配色(0.3.12):一条 (Key · 模型) 一色,同一张图内互不相同
        const colorOf = colorMapOf(modelRows)
        // Provider 色块(仅用于 Provider 图例):按出现顺序取色,不再取模以免第 15 项起重复
        const providerColorMap = new Map()
        for (const m of modelRows) {
          if (!providerColorMap.has(m.provider)) providerColorMap.set(m.provider, colorAt(providerColorMap.size))
        }
        const providerColorOf = (m) => providerColorMap.get(m.provider)
        const totalCost = modelRows.reduce((a, m) => a + (m.cost || 0), 0)
        // 图例项(0.3.7):色块 + Provider 显示名 · ID(不区分模型、不显示模型名与用量)
        const legendItems = [...providerColorMap.keys()].map((pid) => {
          const lbl = providerRowLabel({ key: pid, provider: pid, providerName: providerDisplayOf(dirList, pid) }, dirList)
          return { pid, color: providerColorMap.get(pid), text: lbl.main + (lbl.sub ? ' · ' + lbl.sub : '') }
        })
        // 图例列宽按最长标签的字数自适应(12px 字号:CJK ≈12px/字、拉丁 ≈7px/字,另加色块与间距 22px);
        // min(…px, 50%) 保证每行至少 2 项,grid 上下行对齐——ID 越短每行放的图例越多
        const legendTrackPx = Math.max(140, ...legendItems.map((it) => {
          let w = 22
          for (const ch of it.text) w += ch.charCodeAt(0) > 0x2e80 ? 12 : 7
          return w
        }))
        // 饼图分块(今日 (Key · 模型) 金额占比;单模型整圆拆半环,0.3.3)
        const pieModels = totalCost > 0 ? modelRows.filter((m) => (m.cost || 0) > 0) : []
        const slices = buildSlices(pieModels, totalCost, colorOf)
        const totals = modelRows.reduce((a, m) => ({
          calls: a.calls + m.calls,
          cacheIn: a.cacheIn + m.cacheIn,
          cacheOut: a.cacheOut + m.cacheOut,
          output: a.output + m.output,
          tokens: a.tokens + m.tokens,
          cost: a.cost + (m.cost || 0),
        }), { calls: 0, cacheIn: 0, cacheOut: 0, output: 0, tokens: 0, cost: 0 })
        return { modelRows, colorOf, providerColorOf, legendItems, legendTrackPx, pieModels, slices, totalCost, totals }
        // rows 只在统计刷新时变化;snap.config 变化会带来新的显示名/币种
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rows, snap.config])
      const { modelRows, colorOf, providerColorOf, legendItems, legendTrackPx, pieModels, slices, totalCost, totals } = derived
      // 悬停索引在数据刷新(切片变少/清空)后可能越界,越界时不渲染气泡
      const hovered = (hover !== null && slices[hover.idx] !== undefined) ? slices[hover.idx] : null

      return el('div', { className: 'tn-analysis' },
        (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
        data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load() } }, t('retry'))) : null,
        data.status === 'ready' && modelRows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
        data.status === 'ready' && modelRows.length > 0
          ? el('div', { className: 'tn-analysis-body tn-today-body' },
            // 今日三项核心数字合为一条指标带：总消耗黄、花费蓝。
            el('div', { className: stickyTop ? 'tn-today-sticky-metrics' : undefined },
              el('div', { className: 'tn-metrics tn-metrics-3' },
              el('div', { className: 'tn-card' },
                tokenMetricLabel(t('statTokens')),
                el('div', { className: 'tn-card-value' }, num(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning))),
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('statCalls')),
                el('div', { className: 'tn-card-value' }, num(stats.calls))),
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('costChip')),
                el('div', { className: 'tn-card-value' }, money(stats.totals.cost, currency)),
                typeof data.actualSpend === 'number'
                  ? el('div', { className: 'tn-card-sub', 'data-tn-tip': t('actualSpendHint') }, t('realSpendLabel') + ' ', money(data.actualSpend, currency))
                  : null))),
            // 比例图放在浅色焦点面板里，图例与表格不再各自成为孤岛。
            el('section', { className: 'tn-spotlight' },
              el('div', { className: 'tn-block-head' },
                el('h3', { className: 'tn-block-title' }, t('todayPieTitle'))),
              el('div', { className: 'tn-pie-wrap' },
                el('div', { className: 'tn-pie-box', onMouseLeave: () => setHover(null) },
                  el('svg', { width: 180, height: 180, viewBox: '0 0 180 180' },
                    slices.map((s, si) => el('path', {
                      key: chartIdOf(s.m) + ':' + si,
                      d: pieArc(90, 90, 74, 46, s.start, s.end),
                      fill: s.color,
                      stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                      strokeWidth: s.seam ? 0 : 1.5,
                      style: { cursor: 'pointer', opacity: hovered !== null && hovered.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
                      onMouseMove: (e) => {
                        setHover({ idx: si, x: e.clientX, y: e.clientY })
                      },
                      onMouseLeave: () => setHover(null),
                    })),
                    el('text', { x: 90, y: 90, textAnchor: 'middle', fontSize: 14, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))', 'aria-label': fmtExact(totalCost) }, fmtMoney(totalCost, currency)),
                    el('text', { x: 90, y: 107, textAnchor: 'middle', fontSize: 10, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('total'))),
                  hovered !== null
                    ? el(ChartTip, { x: hover.x, y: hover.y },
                      el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hovered.m.model }, modelDisplayName(hovered.m.model, catalog, modelNames, hovered.m.provider)),
                      el('div', null, t('total') + ' ' + fmt(hovered.m.tokens) + ' ' + t('tokensUnit')),
                      el('div', null, t('money') + ' ' + fmtMoney(hovered.m.cost, currency) + ' · ' + ((hovered.m.cost / totalCost) * 100).toFixed(1) + '%'))
                    : null),
                el('div', { className: 'tn-legend' },
                  pieModels.map((m) => el('div', { className: 'tn-legend-item', key: chartIdOf(m) },
                    el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
                    el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames, m.provider) + (m.key ? ' · ' + providerDisplayOf(dirList, m.key) : '')),
                    el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currency) + ' · ' + ((m.cost / totalCost) * 100).toFixed(1) + '%'))),
                  el('div', { className: 'tn-legend-item' },
                    el('span', { className: 'tn-legend-name', style: { fontWeight: 600 } }, t('total')),
                    el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(totalCost) }, fmtMoney(totalCost, currency)))))),
            // 各模型 tokens
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('h3', { className: 'tn-block-title' }, t('todayModelTokensTitle'))),
              el('div', { className: 'tn-table-wrap' },
                el('table', { className: 'tn-table' },
                  el('thead', null,
                    el('tr', null,
                      el('th', null, t('modelColumn')),
                      el('th', { className: 'num' }, t('calls')),
                      el('th', { className: 'num' }, t('cacheIn')),
                      el('th', { className: 'num' }, t('cacheOut')),
                      el('th', { className: 'num' }, t('output')),
                      el('th', { className: 'num' }, t('total')),
                      el('th', { className: 'num' }, t('money')))),
                  el('tbody', null,
                    modelRows.map((m) => el('tr', { key: chartIdOf(m) },
                      el('td', null,
                        el('span', { className: 'tn-legend-dot', style: { background: providerColorOf(m), display: 'inline-block', marginRight: '6px', verticalAlign: '-1px' } }),
                        el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames, m.provider)),
                        m.provider ? el('span', { className: 'tn-model-meta', style: { marginLeft: '6px' } }, m.provider) : null),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.calls) }, fmt(m.calls)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn) }, fmt(m.cacheIn)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheOut) }, fmt(m.cacheOut)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.output) }, fmt(m.output)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.tokens) }, fmt(m.tokens)),
                      amountCell(m.cost, actualMaps.byKeyModel.get(m.key + '\u0000' + m.model), currency))),
                    el('tr', { className: 'tn-row-total' },
                      el('td', null, t('total')),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.calls) }, fmt(totals.calls)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.cacheIn) }, fmt(totals.cacheIn)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.cacheOut) }, fmt(totals.cacheOut)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.output) }, fmt(totals.output)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.tokens) }, fmt(totals.tokens)),
                      amountCell(totals.cost, data.actualSpend, currency))))),
              // 图例:色块 = Provider ID(同 Provider 同色;不区分模型、不显示模型名与用量)
              el('div', { className: 'tn-legend-grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(min(' + legendTrackPx + 'px, 50%), 1fr))' } },
                legendItems.map((it) => el('div', { className: 'tn-legend-item', key: it.pid },
                  el('span', { className: 'tn-legend-dot', style: { background: it.color } }),
                  el('span', { className: 'tn-legend-name', 'data-tn-tip': it.pid }, it.text))))),
            // 今日消耗明细(0.3.3):每次产生消耗的单次记录(时间倒序)
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('todayEntriesTitle')),
                  helpEl(t('todayEntriesHint')))),
              data.entriesError
                ? el('div', { className: 'tn-toolbar' },
                  el('span', { className: 'tn-err' }, t('error', { error: data.entriesError })),
                  el('button', { className: 'tn-btn', onClick: () => { void load() } }, t('retry')))
                : el('div', { className: 'tn-table-wrap tn-swap', key: 'entries:' + entryPageIndex },
                el('table', { className: 'tn-table' },
                  el('thead', null,
                    el('tr', null,
                      el('th', null, t('timeColumn')),
                      el('th', null, t('modelColumn')),
                      el('th', null, t('key')),
                      el('th', { className: 'num' }, t('cacheIn')),
                      el('th', { className: 'num' }, t('cacheOut')),
                      el('th', { className: 'num' }, t('output')),
                      el('th', { className: 'num' }, t('total')),
                      el('th', { className: 'num' }, t('money')))),
                  el('tbody', null,
                    entries.length === 0
                      ? el('tr', null, el('td', { colSpan: 8, className: 'tn-empty' }, t('empty')))
                      : pageEntries.map((en, ei) => {
                        const total = (en.cacheIn || 0) + (en.cacheOut || 0) + (en.output || 0) + (en.cacheWrite || 0) + (en.reasoning || 0)
                        const lbl = providerRowLabel(en, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                        return el('tr', { key: ei },
                          el('td', null, fmtDateTime(en.at)),
                          el('td', null, el('span', { 'data-tn-tip': en.model }, modelDisplayName(en.model, catalog, modelNames, en.provider))),
                          el('td', null, lbl.main, lbl.sub ? el('div', { className: 'tn-model-row' }, lbl.sub) : null),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.cacheIn) }, fmt(en.cacheIn)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.cacheOut) }, fmt(en.cacheOut)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.output) }, fmt(en.output)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(total) }, fmt(total)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.cost) }, fmtMoney(en.cost, currency)))
                      })))),
              pagerEl))
          : null)
    }

