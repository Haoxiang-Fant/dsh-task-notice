    function StatsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      // 弹窗态（侧栏入口打开）= 左导航工作台；无 onClose = 宿主设置页内嵌。
      const isModal = !!(props && typeof props.onClose === 'function')
      // 版本号等健康信息在每次打开工作台 / 回到窗口时向宿主重读,不沿用启动时的旧快照。
      React.useEffect(() => {
        if (typeof api.refreshHealth !== 'function') return undefined
        const refresh = () => { void api.refreshHealth() }
        const onVisible = () => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') refresh()
        }
        refresh()
        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          window.removeEventListener('focus', refresh)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [api])
      React.useEffect(() => () => { closeDiscardUnsaved() }, [])
      const [rangeId, setRangeId] = React.useState('1m')
      const now = new Date()
      const [customFrom, setCustomFrom] = React.useState(localInputValue(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)))
      const [customTo, setCustomTo] = React.useState(localInputValue(now))
      const [data, setData] = React.useState({ status: 'idle', stats: null, error: null, actualSpend: null, actualModels: null })
      // 0.3.9:消耗总览分组——'model' 按模型(原样)/ 'session' 按会话窗口;
      // 按窗口时另取单次明细(含 sessionId)在前端分组,搜索框过滤窗口。
      const [groupBy, setGroupBy] = React.useState('model')
      const [sessionQ, setSessionQ] = React.useState('')
      const [sessionQApplied, setSessionQApplied] = React.useState('')
      const [entriesData, setEntriesData] = React.useState({ status: 'idle', entries: [] })
      // 范围按钮立即查询；自定义日期只改输入不请求，点「查询」才用最新日期重新请求。
      const [queryNonce, setQueryNonce] = React.useState(0)
      // 0.3.1:顶部导航栏切换「消耗统计 / 价格编辑 / 使用分析 / 设置」
      const [view, setView] = React.useState('stats')
      // 0.4.0-preview.3:页面切换方向(is-next / is-prev),驱动内容按导航方向滑入
      const [navMotion, setNavMotion] = React.useState('')
      const viewRef = React.useRef(view)
      React.useEffect(() => { viewRef.current = view }, [view])
      // 0.4.0-preview.3:周期编辑器从设置页进入独立全屏视图(只保留返回按钮)
      const [cycleEditorOpen, setCycleEditorOpen] = React.useState(false)
      // 0.3.4:Token Plan 提示「进入重置页 / 修改套餐」→ 跨组件视图切换
      const [external, setExternal] = React.useState(null)
      // 0.5.0-alpha.1 保存机制:设置页草稿登记表(子视图经 onDirty(id, dirty, save) 注册)。
      // 草稿同时放在模块级缓存里,切选项卡只换视图、草稿继续保留;左下角统一保存。
      // 只有真正退出插件窗口 / Esc 关闭时,才询问是否放弃全部未保存草稿。
      const saveCtl = React.useRef(new Map())
      const [, bumpDirtyTick] = React.useReducer((v) => v + 1, 0)
      const onChildDirty = React.useCallback((id, dirty, save) => {
        const map = saveCtl.current
        const prev = map.get(id)
        if (prev) {
          prev.save = save
          if (prev.dirty === !!dirty) return
          prev.dirty = !!dirty
        } else {
          map.set(id, { dirty: !!dirty, save })
        }
        bumpDirtyTick()
      }, [])
      const pageDraftDirty = (id, s) => {
        if (Object.prototype.hasOwnProperty.call(CLIENT_DRAFT_PAGES, id)) return clientDraftPageDirty(id)
        return !!(s && s.dirty)
      }
      const hasDirtyDrafts = () => {
        for (const [id, s] of saveCtl.current) if (pageDraftDirty(id, s)) return true
        return false
      }
      // 唯一保存入口:只有左下角「保存更改」会调用这里。按登记顺序逐个 await,
      // 避免多个 updateConfig 并发返回时用较旧的配置快照覆盖较新的快照。
      const saveBusyRef = React.useRef(false)
      const saveAllDrafts = async () => {
        if (saveBusyRef.current) return
        saveBusyRef.current = true
        const entries = [...saveCtl.current.entries()]
          .filter(([id, s]) => pageDraftDirty(id, s) && typeof s.save === 'function')
          .map(([, s]) => s)
        try {
          for (const s of entries) {
            try {
              await s.save()
            } catch (err) {
              console.error('[dsh-task-notice] 保存失败: ' + String(err && err.message ? err.message : err))
            }
          }
        } finally {
          saveBusyRef.current = false
          // 卸载中的页面保存成功时没有组件 effect 来登记“已清空”；
          // 这里统一刷新一次,让左下角保存按钮跟随模块级草稿缓存。
          bumpDirtyTick()
        }
      }
      /** 有未保存草稿时先问是否放弃:保留更改 / 放弃更改后才执行 proceed。 */
      const leaveWithDiscard = (proceed) => {
        confirmDiscardUnsaved(() => {
          saveCtl.current.clear()
          clearClientDrafts()
          bumpDirtyTick()
          proceed()
        })
      }
      const goView = (next) => {
        // 记录切换方向:目标页在导航中的位置更靠后 → 从右侧滑入,反之从左侧
        const prevView = viewRef.current
        if (prevView !== next) {
          const fromIdx = pageDefs.findIndex((p) => p.id === prevView)
          const toIdx = pageDefs.findIndex((p) => p.id === next)
          setNavMotion(toIdx >= fromIdx ? 'is-next' : 'is-prev')
          viewRef.current = next
        }
        setCycleEditorOpen(false)
        try {
          const scroller = findScroller(sectionRef.current)
          if (scroller && typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: 0, behavior: 'auto' })
        } catch { /* ignore */ }
        setView(next)
        if (next !== 'analysis') setExternal(null)
      }
      // 切换选项卡不改动草稿:页面卸载后草稿留在模块级缓存,回来继续编辑。
      // 只有退出 / Esc 真正关闭窗口时才走 requestClose 的未保存确认。
      const switchView = (next) => {
        if (next !== viewRef.current) goView(next)
      }
      const requestClose = () => {
        if (typeof props.onClose !== 'function') return
        if (!hasDirtyDrafts()) { props.onClose(); return }
        leaveWithDiscard(() => props.onClose())
      }
      React.useEffect(() => {
        if (!isModal) return undefined
        const guard = { hasDirty: hasDirtyDrafts, requestClose }
        modalCloseGuard = guard
        return () => { if (modalCloseGuard === guard) modalCloseGuard = null }
      })
      // 有未保存草稿时 Esc 也只弹确认层。捕获阶段先于 useEscClose 的关闭处理;
      // preventDefault 后 useEscClose 会直接 return,不会把窗口关掉。
      React.useEffect(() => {
        if (!isModal) return undefined
        const onKey = (e) => {
          if (!e || e.key !== 'Escape' || e.defaultPrevented) return
          if (!hasDirtyDrafts()) return
          if (typeof e.preventDefault === 'function') e.preventDefault()
          requestClose()
        }
        window.addEventListener('keydown', onKey, true)
        return () => window.removeEventListener('keydown', onKey, true)
      })
      React.useEffect(() => {
        const onOpen = (e) => {
          const detail = e && e.detail
          if (detail === null || typeof detail !== 'object' || typeof detail.view !== 'string') return
          switchView(detail.view)
          // 只有明确跳转到「使用分析」并携带 Key 时才打开重置流程;跳到设置页的
          // 续费后引导绝不能在下一次进入分析页时被误当成重置请求。
          if (detail.view === 'analysis' && typeof detail.key === 'string' && detail.key !== '') setExternal({ key: detail.key, nonce: Date.now() })
        }
        window.addEventListener('dsh-task-notice:open-view', onOpen)
        return () => window.removeEventListener('dsh-task-notice:open-view', onOpen)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      // 清除账本后 +1,驱动统计 / 分析 / 价格编辑视图自动刷新
      const [clearVersion, setClearVersion] = React.useState(0)
      // 0.3.3:顶部导航 sticky 常驻页面顶部;往下滚动超过阈值后右侧出现回到顶部按钮
      const sectionRef = React.useRef(null)
      const workbenchRef = React.useRef(null)
      const pageHeadRef = React.useRef(null)
      const sectionDockRef = React.useRef(0)
      const sectionDockSyncRef = React.useRef(null)
      const sectionSnapAnchorRef = React.useRef(null)
      const sectionSnapTimerRef = React.useRef(null)
      const sectionSnapPendingRef = React.useRef(false)
      const sectionSnapScrolledRef = React.useRef(false)
      const [showTop, setShowTop] = React.useState(false)
      React.useEffect(() => {
        const root = sectionRef.current
        if (root === null) return
        const scroller = nearestScrollHost(root)
        const onScroll = () => {
          let top = 0
          try { top = scroller.scrollTop } catch { top = 0 }
          setShowTop(typeof top === 'number' ? top > 240 : false)
        }
        onScroll()
        scroller.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => {
          scroller.removeEventListener('scroll', onScroll)
          window.removeEventListener('scroll', onScroll)
        }
      }, [])
      // 左侧品牌分隔线跟随右侧页头底边(说明换行时高度也会变化)。
      React.useLayoutEffect(() => {
        if (!isModal) return undefined
        const workbench = workbenchRef.current
        const head = pageHeadRef.current
        if (!workbench || !head || typeof head.getBoundingClientRect !== 'function') return undefined
        const sync = () => {
          const height = head.getBoundingClientRect().height
          if (height > 0) workbench.style.setProperty('--tn-head-height', height + 'px')
          const borderBottom = getComputedStyle(head).borderBottomWidth
          if (borderBottom) workbench.style.setProperty('--tn-head-border-bottom', borderBottom)
        }
        sync()
        let observer = null
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(sync)
          observer.observe(head)
        }
        window.addEventListener('resize', sync)
        return () => {
          if (observer) observer.disconnect()
          window.removeEventListener('resize', sync)
          workbench.style.removeProperty('--tn-head-height')
          workbench.style.removeProperty('--tn-head-border-bottom')
        }
      }, [isModal, view, cycleEditorOpen])
      // 0.3.8:悬浮保存按钮位置——贴着设置页内容区(卡片范围)左缘,随滚动/窗口变化跟随
      const [fabPos, setFabPos] = React.useState(null)
      React.useEffect(() => {
        if (isModal) return undefined
        let raf = 0
        const measure = () => {
          const root = sectionRef.current
          if (root === null || typeof root.getBoundingClientRect !== 'function') return
          try {
            const r = root.getBoundingClientRect()
            const vh = (typeof window !== 'undefined' && Number.isFinite(window.innerHeight)) ? window.innerHeight : 800
            const left = Math.max(10, r.left - 66)
            const top = Math.max(64, Math.min(r.top + 96, vh - 84))
            // 滚动时位置常常不变:相同数值不制造新对象,避免整棵 StatsSection 每帧重渲染。
            setFabPos((prev) => (prev !== null && prev.left === left && prev.top === top ? prev : { left, top }))
          } catch { /* ignore */ }
        }
        const scheduleMeasure = () => {
          if (typeof requestAnimationFrame !== 'function') { measure(); return }
          if (raf !== 0) return
          raf = requestAnimationFrame(() => { raf = 0; measure() })
        }
        measure()
        let fabScroller = null
        try { fabScroller = findScroller(sectionRef.current) } catch { fabScroller = null }
        if (fabScroller) fabScroller.addEventListener('scroll', scheduleMeasure, { passive: true })
        window.addEventListener('scroll', scheduleMeasure, { passive: true })
        window.addEventListener('resize', measure)
        return () => {
          if (raf !== 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
          if (fabScroller) fabScroller.removeEventListener('scroll', scheduleMeasure)
          window.removeEventListener('scroll', scheduleMeasure)
          window.removeEventListener('resize', measure)
        }
      }, [isModal])
      const scrollToTop = () => {
        const root = sectionRef.current
        if (root === null) return
        try { findScroller(root).scrollTo({ top: 0, behavior: 'smooth' }) } catch { /* ignore */ }
      }


      const computeRange = (id) => {
        return rangeBounds(id, customFrom, customTo, Date.now())
      }

      const statsReq = React.useRef(0)
      const load = React.useCallback(async (id) => {
        const seq = ++statsReq.current
        const { fromMs, toMs } = computeRange(id)
        setData({ status: 'loading', stats: null, error: null, actualSpend: null, actualModels: null })
        const analysisPromise = Promise.resolve()
          .then(() => api.getUsageAnalysis(fromMs, toMs))
          .then((res) => (res !== null && typeof res === 'object' && res.ok === true) ? res.value : null)
          .catch(() => null)
        try {
          const result = await api.getUsageStats(fromMs, toMs)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          if (seq !== statsReq.current) return
          setData({ status: 'ready', stats: result.value, error: null, actualSpend: null, actualModels: null })
          void analysisPromise.then((analysisValue) => {
            if (analysisValue === null || seq !== statsReq.current) return
            const actualSpend = actualTotalOfAnalysis(analysisValue)
            const actualModels = (analysisValue !== null && typeof analysisValue === 'object' && Array.isArray(analysisValue.models)) ? analysisValue.models : []
            setData((prev) => (prev.status === 'ready' && prev.stats === result.value ? { ...prev, actualSpend, actualModels } : prev))
          })
        } catch (error) {
          if (seq !== statsReq.current) return
          setData({ status: 'error', stats: null, error: String(error && error.message ? error.message : error), actualSpend: null, actualModels: null })
        }
      }, [customFrom, customTo])

      React.useEffect(() => {
        void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rangeId, queryNonce])

      // 0.3.9:按窗口消耗——按当前时间范围拉取单次明细(含 sessionId),前端分组
      React.useEffect(() => {
        if (view !== 'stats' || groupBy !== 'session') return
        let cancelled = false
        setEntriesData({ status: 'loading', entries: [] })
        const { fromMs, toMs } = computeRange(rangeId)
        void (async () => {
          try {
            const er = await api.getUsageEntries(fromMs, toMs)
            if (cancelled) return
            const entries = (er !== null && typeof er === 'object' && er.ok === true && er.value && Array.isArray(er.value.entries)) ? er.value.entries : []
            setEntriesData({ status: 'ready', entries })
          } catch (error) {
            if (!cancelled) setEntriesData({ status: 'error', entries: [], error: String(error && error.message ? error.message : error) })
          }
        })()
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [view, groupBy, rangeId, queryNonce])

      // 清除记录数据后(设置页)自动重查统计
      React.useEffect(() => {
        if (clearVersion > 0) void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [clearVersion])

      // 价格/套餐/峰谷配置变化后(价格编辑页保存)立即按新价格重算金额
      // 0.3.14 性能:签名用 useMemo,避免每次输入/悬停重渲染都 JSON.stringify 配置
      const priceSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      React.useEffect(() => {
        if (data.status === 'ready' && priceSignature !== '') void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [priceSignature])

      const health = snap.health
      const stats = data.stats
      const actualMaps = React.useMemo(() => actualSpendMapsOf(data.actualModels), [data.actualModels])
      const rows = (stats && Array.isArray(stats.keys)) ? stats.keys : []
      const catalog = snap.catalog // 0.3.7:模型显示名来源(全局模型设置优先,官方目录兜底)
      const modelNames = React.useMemo(
        () => modelNameIndexOf(snap.config && snap.config.providers),
        [snap.config && snap.config.providers],
      )
      // 跨 Key 的按模型总览:把每个 Key 行内的 models 明细按「模型名」聚合为一行,
      // 与价格编辑页「同一模型只有一行价格」、使用分析饼图的口径保持一致:
      // 同一模型名无论出现在哪个 Key / 提供商下都合并展示,不同版本(不同模型名)
      // 各占一行(价格互不影响)。按 Key 表仍严格按 Key 归集该 Key 自己的模型明细。
      const modelRows = React.useMemo(() => {
        const modelMap = new Map()
        for (const row of rows) {
          const models = Array.isArray(row.models) ? row.models : []
          for (const m of models) {
            const name = (m && typeof m.model === 'string' && m.model !== '') ? m.model : 'unknown'
            let agg = modelMap.get(name)
            if (agg === undefined) {
              agg = { label: name, model: name, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, cost: 0 }
              modelMap.set(name, agg)
            }
            agg.calls += m.calls
            agg.cacheIn += m.cacheIn
            agg.cacheOut += m.cacheOut
            agg.output += m.output
            agg.cacheWrite += m.cacheWrite
            agg.reasoning += m.reasoning
            agg.cost += m.cost || 0
          }
        }
        return [...modelMap.values()].sort((a, b) =>
          (b.cacheIn + b.cacheOut + b.output + b.cacheWrite + b.reasoning) - (a.cacheIn + a.cacheOut + a.output + a.cacheWrite + a.reasoning))
      }, [rows])

      // 0.3.9:按会话窗口分组——主行 = 窗口汇总,展开的二级 = 模型消耗占比饼图,
      // 三级 = 该窗口的调用记录(0.3.9);搜索(窗口名称 / ID / 模型 / 提供商)。
      const sessionTotalOf = (r) => r.cacheIn + r.cacheOut + r.output + r.cacheWrite + r.reasoning
      // 0.3.9:窗口显示名 = 前端会话列表的标题(会话名称,无标题回退工作目录名);
      // 旧宿主或取不到时回退短 ID。渲染期读快照,不订阅(列表活动频繁,避免无谓重渲染)。
      const sessionNameOfSafe = (sid) => (typeof api.sessionNameOf === 'function' ? api.sessionNameOf(sid) : null)
      // 0.3.14 性能:明细分组只随明细数据变化;输入搜索词 / 悬停展开等交互重渲染时
      // 不重新遍历全量调用记录(大时间范围下可达数千条)。
      const sessionMap = React.useMemo(() => {
        const map = new Map()
        for (const e of entriesData.entries) {
          const sid = (e !== null && typeof e === 'object' && typeof e.sessionId === 'string' && e.sessionId !== '') ? e.sessionId : 'unknown'
          let row = map.get(sid)
          if (row === undefined) {
            row = { sid, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, cost: 0, first: 0, last: 0, records: [], sortedRecords: [] }
            map.set(sid, row)
          }
          const at = (typeof e.at === 'number') ? e.at : 0
          row.calls += 1
          row.cacheIn += e.cacheIn ?? 0
          row.cacheOut += e.cacheOut ?? 0
          row.output += e.output ?? 0
          row.cacheWrite += e.cacheWrite ?? 0
          row.reasoning += e.reasoning ?? 0
          row.cost += e.cost ?? 0
          row.first = row.first === 0 || (at > 0 && at < row.first) ? (at || row.first) : row.first
          row.last = Math.max(row.last, at)
          row.records.push(e)
        }
        for (const row of map.values()) {
          row.sortedRecords = row.records.length > 1
            ? row.records.slice().sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
            : row.records
        }
        return map
      }, [entriesData.entries])
      const sortedSessionRows = React.useMemo(() => [...sessionMap.values()].sort((a, b) => sessionTotalOf(b) - sessionTotalOf(a)), [sessionMap])
      const sessionRows = React.useMemo(() => {
        const q = sessionQApplied.trim().toLowerCase()
        if (q === '') return sortedSessionRows
        return sortedSessionRows.filter((r) =>
            r.sid.toLowerCase().includes(q) ||
            String(sessionNameOfSafe(r.sid) || '').toLowerCase().includes(q) ||
            r.records.some((m) =>
              (typeof m.model === 'string' && m.model.toLowerCase().includes(q)) ||
              (typeof m.provider === 'string' && m.provider.toLowerCase().includes(q)) ||
              (typeof m.providerName === 'string' && m.providerName.toLowerCase().includes(q)) ||
              (typeof m.key === 'string' && m.key.toLowerCase().includes(q))))
      }, [sortedSessionRows, sessionQApplied, api])
      const modelTotals = React.useMemo(() => modelRows.reduce((a, m) => ({
        calls: a.calls + m.calls,
        cacheIn: a.cacheIn + m.cacheIn,
        cacheOut: a.cacheOut + m.cacheOut,
        output: a.output + m.output,
        total: a.total + m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning,
        cost: a.cost + (m.cost || 0),
      }), { calls: 0, cacheIn: 0, cacheOut: 0, output: 0, total: 0, cost: 0 }), [modelRows])
      const sessionTotals = React.useMemo(() => sessionRows.reduce((a, r) => ({
        calls: a.calls + r.calls,
        cacheIn: a.cacheIn + r.cacheIn,
        cacheOut: a.cacheOut + r.cacheOut,
        output: a.output + r.output,
        total: a.total + sessionTotalOf(r),
        cost: a.cost + (r.cost || 0),
      }), { calls: 0, cacheIn: 0, cacheOut: 0, output: 0, total: 0, cost: 0 }), [sessionRows])

      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'

      // 0.3.9:单个会话窗口行(主行 = 窗口汇总;展开的二级 = 模型消耗占比饼图,
      // 三级 = 该窗口涉及的调用记录;0.3.9)
      const sessionRecordEl = (m, i) => el('div', { className: 'tn-model-row', key: i },
        fmtDateTime(m.at) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider) +
        ' (' + (m.providerName || m.provider || m.key || '—') + ') · ' +
        t('cacheIn') + ' ' + fmt(m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(m.cacheOut) + ' · ' +
        t('output') + ' ' + fmt(m.output) + ' · ' + fmtMoney(m.cost, currency))
      const sessionRowEl = (row) => {
        const displayName = sessionNameOfSafe(row.sid) || sessionLabelOf(row.sid)
        const total = sessionTotalOf(row)
        const cells = [
          el('td', { key: 'main' },
            el('div', { 'data-tn-tip': row.sid }, displayName),
            row.first > 0
              ? el('div', { className: 'tn-model-row' }, fmtDateTime(row.first) + ' ~ ' + fmtDateTime(row.last))
              : null,
            el('details', null,
              el('summary', null, t('sessionPieTitle') + ' · ' + fmtMoney(row.cost, currency)),
              el(SessionPie, { records: row.records, currency, catalog, names: modelNames }),
              el('details', { className: 'tn-records-l3' },
                el('summary', null, t('sessionRecords') + ' (' + fmt(row.calls) + ')'),
                (row.sortedRecords || row.records).map(sessionRecordEl)))),
          el('td', { key: 'calls', className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
          el('td', { key: 'cacheIn', className: 'num', 'data-tn-tip': fmtExact(row.cacheIn) }, fmt(row.cacheIn)),
          el('td', { key: 'cacheOut', className: 'num', 'data-tn-tip': fmtExact(row.cacheOut) }, fmt(row.cacheOut)),
          el('td', { key: 'output', className: 'num', 'data-tn-tip': fmtExact(row.output) }, fmt(row.output)),
          el('td', { key: 'total', className: 'num', 'data-tn-tip': fmtExact(total) }, fmt(total)),
          el('td', { key: 'cost', className: 'num', 'data-tn-tip': fmtExact(row.cost) }, fmtMoney(row.cost, currency)),
        ]
        return el('tr', { key: row.sid }, cells)
      }

      const pageDefs = [
        { id: 'today', titleKey: 'todayTab', descKey: 'todayHint', descVars: { date: fmtDateLocal(Date.now()) } },
        { id: 'stats', titleKey: 'usageStatsTab', descKey: 'statsPageHint' },
        { id: 'analysis', titleKey: 'analysisTab', descKey: 'analysisHint' },
        { id: 'pricing', titleKey: 'pricePageTitle', descKey: 'pricePageHint' },
        { id: 'tools', titleKey: 'toolboxTab', descKey: 'toolboxHint' },
        { id: 'notifications', titleKey: 'notificationsTab', descKey: 'notificationsPageHint' },
        { id: 'tokenplan', titleKey: 'tokenPlanTab', descKey: 'tokenPlanPageHint' },
        { id: 'settings', titleKey: 'settingsTab', descKey: 'settingsPageHint' },
      ]
      const pageIdx = Math.max(0, pageDefs.findIndex((p) => p.id === view))
      const activePage = pageDefs[pageIdx]
      const cycleEditorActive = view === 'tokenplan' && cycleEditorOpen
      const dirtyNow = hasDirtyDrafts()
      const saveIcon = el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' },
        el('path', { d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z' }),
        el('polyline', { points: '17 21 17 13 7 13 7 21' }),
        el('polyline', { points: '7 3 7 8 15 8' }))
      const modalSave = el('button', {
        type: 'button',
        className: 'tn-save-btn',
        'data-tn-tip': t('saveFab'),
        disabled: !dirtyNow,
        onClick: () => { if (dirtyNow) saveAllDrafts() },
      }, saveIcon, el('span', null, t('saveFab')))
      const embedFab = dirtyNow && fabPos
        ? el('button', { className: 'tn-save-fab', style: { left: fabPos.left + 'px', top: fabPos.top + 'px' }, 'data-tn-tip': t('saveFab'), 'aria-label': t('saveFab'), onClick: () => { saveAllDrafts() } }, saveIcon)
        : null
      const topButton = showTop && !cycleEditorActive
        ? el('button', { className: 'tn-top-btn', onClick: () => scrollToTop(), 'data-tn-tip': t('backToTop'), 'aria-label': t('backToTop') },
          el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
            el('path', { d: 'M12 19V5' }),
            el('path', { d: 'M5 12l7-7 7 7' })))
        : null
      const healthAlert = (health && health.enabled === false)
        ? el('div', { className: 'tn-health' },
          el('div', { className: 'tn-health-title' }, t('disabledTitle')),
          el('div', { className: 'tn-health-reason' }, t('disabledReasons')),
          (Array.isArray(health.reasons) ? health.reasons : []).map((r, i) =>
            el('div', { className: 'tn-health-reason', key: i }, '· ' + (r.message || r.code))),
          el('div', { className: 'tn-health-meta' }, t('versionInfo', { dsh: health.dshVersion, plugin: health.pluginVersion, node: health.nodeVersion })))
        : (snap.status === 'error' && snap.error
          ? el('div', { className: 'tn-health' },
            el('div', { className: 'tn-health-title' }, t('connError', { error: String(snap.error) })),
            el('button', { className: 'tn-retry', onClick: () => { void api.reload() } }, t('retry')))
          : null)
      // key=view:每次切页重新挂载页头,触发进入动画(周期编辑器开关不影响 view,不会误触发)
      // 弹窗态且无告警时,页头在各页吸顶不动;告警出现时不启用滚动固定,避免高度变化造成漂移。
      const pinChrome = isModal && healthAlert === null
      const pageHead = cycleEditorActive ? null : el('header', { className: 'tn-page-head tn-head-enter' + (pinChrome ? ' tn-today-sticky-head' : ''), key: 'head:' + view, ref: pageHeadRef },
        el('div', { className: 'tn-page-heading' },
          el('h2', { className: 'tn-page-title' }, t(activePage.titleKey)),
          activePage.descKey ? el('p', { className: 'tn-page-desc' }, t(activePage.descKey, activePage.descVars)) : null),
        el('span', { className: 'tn-page-count', 'aria-hidden': 'true' },
          el('b', null, String(pageIdx + 1).padStart(2, '0')),
          el('span', null, '/ ' + String(pageDefs.length).padStart(2, '0'))))
      const navButton = (p, i) => el('button', {
        type: 'button',
        key: p.id,
        className: 'tn-nav-item' + (view === p.id ? ' active' : ''),
        'aria-current': view === p.id ? 'page' : undefined,
        onClick: () => switchView(p.id),
      },
        navGlyph(p.id),
        el('span', { className: 'tn-nav-item-label' }, t(p.titleKey)))
      const railOff = !!(health && health.enabled === false) || snap.status === 'error'
      const railStatus = snap.status === 'error' ? t('statusError') : ((health && health.enabled === false) ? t('disabledTitle') : t('statusOk'))
      const pluginVersion = (health && health.pluginVersion) ? 'v' + health.pluginVersion : ''

      const content = view === 'today'
        ? el(TodaySection, { hooks: props.hooks, api, clearVersion, stickyTop: pinChrome && view === 'today' })
        : view === 'pricing'
          ? el(PricingSection, { hooks: props.hooks, api, clearVersion, onDirty: onChildDirty })
          : view === 'analysis'
            ? el(AnalysisSection, { hooks: props.hooks, api, clearVersion, externalReset: external, stickyTop: pinChrome })
            : view === 'tools'
              ? el(ToolboxSection, { hooks: props.hooks, api, onDirty: onChildDirty })
              : view === 'notifications'
                ? el(NotificationsSection, { hooks: props.hooks, api, onDirty: onChildDirty, stickyTop: pinChrome })
                : view === 'tokenplan'
                  ? el(TokenPlanPage, { hooks: props.hooks, api, onDirty: onChildDirty, cycleEditorOpen, onCycleEditorChange: setCycleEditorOpen })
                : view === 'settings'
                ? el(SettingsSection, { hooks: props.hooks, api, onCleared: () => setClearVersion((v) => v + 1), onDirty: onChildDirty })
            : el('div', { className: 'tn-stats-body' },
              el('div', { className: 'tn-view-top' + (pinChrome ? ' tn-sticky-view-top' : '') },
                // 先选范围，再看结果：范围条放在数字之前。
                el('div', { className: 'tn-toolbar tn-filterbar' },
                RANGES.map((range) =>
                  el('button', {
                    className: 'tn-chip' + (rangeId === range.id ? ' active' : ''),
                    key: range.id,
                    onClick: () => setRangeId(range.id),
                  }, t(range.key)))),
              rangeId === 'custom'
                ? el('div', { className: 'tn-custom' },
                  el('label', { className: 'tn-hint' }, t('customFrom')),
                  el('input', { className: 'tn-input', type: 'datetime-local', value: customFrom, onChange: (e) => setCustomFrom(e.target.value) }),
                  el('label', { className: 'tn-hint' }, t('customTo')),
                  el('input', { className: 'tn-input', type: 'datetime-local', value: customTo, onChange: (e) => setCustomTo(e.target.value) }),
                  el('button', { className: 'tn-btn tn-query-btn', onClick: () => setQueryNonce((n) => n + 1) }, t('query')))
                : null,
                // 汇总数字合为一条指标带：总消耗与花费用色块强调。
                el('div', { className: 'tn-metrics tn-metrics-6' },
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statTokens')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('statCalls')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.calls) : '—')),
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statCacheIn')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheIn) : '—')),
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statCacheOut')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheOut) : '—')),
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statOutput')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.output) : '—')),
                el('div', { className: 'tn-card' },
                    el('p', { className: 'tn-card-label' }, t('costChip')),
                    el('div', { className: 'tn-card-value' }, stats ? money(stats.totals.cost, currency) : '—'),
                    typeof data.actualSpend === 'number'
                      ? el('div', { className: 'tn-card-sub', 'data-tn-tip': t('actualSpendHint') }, t('realSpendLabel') + ' ', money(data.actualSpend, currency))
                      : null))),
              (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
              data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load(rangeId) } }, t('retry'))) : null,
              data.status === 'ready' && rows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
              data.status === 'ready' && rows.length > 0
                ? el('section', { className: 'tn-block' },
                  el('div', { className: 'tn-block-head' }, el('h3', { className: 'tn-block-title' }, t('byKeyTitle'))),
                  el('div', { className: 'tn-table-wrap' },
                    el('table', { className: 'tn-table' },
                      el('thead', null,
                        el('tr', null,
                          el('th', null, t('key')),
                          el('th', null, t('provider')),
                          el('th', { className: 'num' }, t('calls')),
                          el('th', { className: 'num' }, t('cacheIn')),
                          el('th', { className: 'num' }, t('cacheOut')),
                          el('th', { className: 'num' }, t('output')),
                          el('th', { className: 'num' }, t('total')),
                          el('th', { className: 'num' }, t('money')))),
                      el('tbody', null,
                        rows.map((row) => {
                          const total = row.cacheIn + row.cacheOut + row.output + row.cacheWrite + row.reasoning
                          const label = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                          return el('tr', { key: row.key },
                            el('td', null,
                              el('div', null, label.main),
                              label.sub ? el('div', { className: 'tn-model-row' }, label.sub) : null,
                              el('details', null,
                                el('summary', null, t('modelsTitle')),
                                (Array.isArray(row.models) ? row.models : []).map((m) =>
                                  el('div', { className: 'tn-model-row', key: m.model }, el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames, m.provider || row.key)), ': ' + fmt(m.calls) + ' ' + t('calls') + ' · ' + t('cacheIn') + ' ' + fmt(m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(m.cacheOut) + ' · ' + t('output') + ' ' + fmt(m.output))))),
                            el('td', null, row.keyEnv || row.provider || '—'),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cacheIn) }, fmt(row.cacheIn)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cacheOut) }, fmt(row.cacheOut)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.output) }, fmt(row.output)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(total) }, fmt(total)),
                            amountCell(row.cost, actualMaps.byKey.get(row.key), currency))
                        }),
                        el('tr', { className: 'tn-row-total' },
                          el('td', null, t('total')),
                          el('td', null, ''),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.calls) }, fmt(stats.calls)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheIn) }, fmt(stats.totals.cacheIn)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheOut) }, fmt(stats.totals.cacheOut)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.output) }, fmt(stats.totals.output)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning) }, fmt(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning)),
                          amountCell(stats.totals.cost, data.actualSpend, currency))))))
                : null,
              // 消耗总览(0.3.9):「按模型消耗」/「按窗口消耗」并排切换，表格不再包住标题。
              data.status === 'ready' && (groupBy === 'session' || modelRows.length > 0)
                ? el('section', { className: 'tn-block' },
                  el('div', { className: 'tn-block-head' },
                    el('div', { className: 'tn-block-heading' },
                      el('h3', { className: 'tn-block-title' }, t('statsOverviewTitle')),
                      helpEl(t('modelOverviewNote'))),
                    el('div', { className: 'tn-seg' },
                      el('button', { className: 'tn-chip' + (groupBy === 'model' ? ' active' : ''), onClick: () => setGroupBy('model') }, t('modelUsageTitle')),
                      el('button', { className: 'tn-chip' + (groupBy === 'session' ? ' active' : ''), onClick: () => setGroupBy('session') }, t('sessionUsageTitle')))),
                  groupBy === 'model'
                    ? [
                      el('div', { className: 'tn-table-wrap', key: 'overview-model' },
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
                            modelRows.map((m) => el('tr', { key: m.label },
                              el('td', null, el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.calls) }, fmt(m.calls)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn) }, fmt(m.cacheIn)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheOut) }, fmt(m.cacheOut)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.output) }, fmt(m.output)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning) }, fmt(m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning)),
                              amountCell(m.cost, actualMaps.byModel.get(m.model), currency))),
                            el('tr', { className: 'tn-row-total' },
                              el('td', null, t('total')),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.calls) }, fmt(modelTotals.calls)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.cacheIn) }, fmt(modelTotals.cacheIn)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.cacheOut) }, fmt(modelTotals.cacheOut)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.output) }, fmt(modelTotals.output)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.total) }, fmt(modelTotals.total)),
                              amountCell(modelTotals.cost, data.actualSpend, currency)))))
                    ]
                    : [
                      // 按窗口消耗:搜索(窗口 ID / 模型 / 提供商)+ 主行=窗口汇总,次级=该窗口的调用记录
                      el('div', { key: 'overview-session', className: 'tn-toolbar', style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
                        el('input', {
                          className: 'tn-input', type: 'text', style: { maxWidth: '320px' },
                          placeholder: t('sessionSearchPlaceholder'), value: sessionQ,
                          onChange: (e) => setSessionQ(e.target.value),
                          onKeyDown: (e) => { if (e && e.key === 'Enter') setSessionQApplied(sessionQ) },
                        }),
                        el('button', { className: 'tn-btn', onClick: () => setSessionQApplied(sessionQ) }, t('query')),
                        sessionQApplied !== ''
                          ? el('button', { className: 'tn-btn', onClick: () => { setSessionQ(''); setSessionQApplied('') } }, '×')
                          : null),
                      entriesData.status === 'loading' ? el('div', { className: 'tn-empty' }, t('loading')) : null,
                      entriesData.status === 'error' ? el('div', { className: 'tn-err' }, t('error', { error: entriesData.error })) : null,
                      entriesData.status === 'ready' && sessionRows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
                      entriesData.status === 'ready' && sessionRows.length > 0
                        ? el('div', { className: 'tn-table-wrap' },
                          el('table', { className: 'tn-table' },
                            el('thead', null,
                              el('tr', null,
                                el('th', null, t('sessionColumn')),
                                el('th', { className: 'num' }, t('calls')),
                                el('th', { className: 'num' }, t('cacheIn')),
                                el('th', { className: 'num' }, t('cacheOut')),
                                el('th', { className: 'num' }, t('output')),
                                el('th', { className: 'num' }, t('total')),
                                el('th', { className: 'num' }, t('money')))),
                            el('tbody', null,
                              sessionRows.map((row) => sessionRowEl(row)),
                              el('tr', { className: 'tn-row-total' },
                                el('td', null, t('total')),
                                el('td', { className: 'num' }, fmt(sessionTotals.calls)),
                                el('td', { className: 'num' }, fmt(sessionTotals.cacheIn)),
                                el('td', { className: 'num' }, fmt(sessionTotals.cacheOut)),
                                el('td', { className: 'num' }, fmt(sessionTotals.output)),
                                el('td', { className: 'num' }, fmt(sessionTotals.total)),
                                el('td', { className: 'num' }, fmtMoney(sessionTotals.cost, currency))))))
                        : null,
                    ])
                : null,
              helpEl(t('note')))

      // 0.4.0-preview.3:页面内容随导航方向滑入;key=view 让切换后的新内容重新挂载再播放动画。
      // 注意不要把 cycleEditorOpen 放进 key:设置页子树必须保持挂载,草稿才不会丢。
      // 各页共用同一套“固定区下沿”：量出页头 / 筛选条 / 指标带的下沿，供分节标题吸顶、遮挡层与滚轮轻吸附使用。
      // 观察整块内容并合并到下一帧，只在数值变化时写 CSS 变量，避免滚动或布局量测抖动。
      React.useLayoutEffect(() => {
        if (!pinChrome) return undefined
        const root = sectionRef.current
        if (!root) return undefined
        const scroller = nearestScrollHost(root)
        if (!scroller) return undefined
        let raf = 0
        let lastTop = -1
        const measure = () => {
          raf = 0
          const scRect = scroller.getBoundingClientRect()
          let bottom = scRect.top
          for (const node of root.querySelectorAll('.tn-page-head.tn-today-sticky-head,.tn-sticky-view-top,.tn-today-sticky-metrics')) {
            const rect = node.getBoundingClientRect()
            if (rect.height <= 0) continue
            let nodeBottom = rect.bottom
            if (node.classList.contains('tn-today-sticky-head')) {
              const after = getComputedStyle(node, '::after')
              const afterTop = parseFloat(after.top)
              const afterHeight = parseFloat(after.height)
              if (Number.isFinite(afterTop) && Number.isFinite(afterHeight)) nodeBottom = Math.max(nodeBottom, rect.top + afterTop + afterHeight)
            }
            if (nodeBottom > bottom) bottom = nodeBottom
          }
          const dock = Math.max(0, Math.round((bottom - scRect.top) * 100) / 100)
          if (Math.abs(dock - lastTop) >= 0.25) {
            lastTop = dock
            sectionDockRef.current = dock
            scroller.style.setProperty('--tn-section-dock-top', dock + 'px')
            scroller.style.scrollPaddingTop = dock + 'px'
          }
          if (typeof sectionDockSyncRef.current === 'function') sectionDockSyncRef.current()
        }
        const schedule = () => {
          if (raf === 0) raf = requestAnimationFrame(measure)
        }
        measure()
        let observer = null
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(schedule)
          observer.observe(root)
        }
        window.addEventListener('resize', schedule)
        return () => {
          if (raf !== 0) cancelAnimationFrame(raf)
          if (observer) observer.disconnect()
          window.removeEventListener('resize', schedule)
          sectionDockRef.current = 0
          scroller.style.removeProperty('--tn-section-dock-top')
          scroller.style.removeProperty('scroll-padding-top')
        }
      }, [isModal, pinChrome, view, cycleEditorOpen])

      // 所有带 .tn-block-head 的页面共用滚轮轻吸附。滚轮事件先让页面自己的逻辑（如分析页首次压缩）
      // 执行完，再在微任务里确认事件没有被禁用，才进入等待；滚动中持续顺延，停下后按 2:1 窗口吸附。
      React.useEffect(() => {
        if (!pinChrome) return undefined
        const root = sectionRef.current
        if (!root) return undefined
        const scroller = nearestScrollHost(root)
        if (!scroller) return undefined
        sectionSnapAnchorRef.current = 0
        sectionSnapPendingRef.current = false
        const settle = () => {
          sectionSnapPendingRef.current = false
          const current = Number(scroller.scrollTop) || 0
          if (current <= 1) { sectionSnapAnchorRef.current = 0; return }
          if (!sectionSnapScrolledRef.current) return
          const scRect = scroller.getBoundingClientRect()
          const edge = scRect.top + sectionDockRef.current
          const targets = [0]
          for (const wrap of root.querySelectorAll('.tn-block,.tn-price-page,.tn-today-body>.tn-spotlight')) {
            const box = wrap.getBoundingClientRect()
            if (box.height <= 0) continue
            let hasHead = false
            for (const child of wrap.children) if (child.classList && child.classList.contains('tn-block-head')) { hasHead = true; break }
            if (!hasHead) continue
            const style = getComputedStyle(wrap)
            const inset = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0)
            const target = current + box.top + inset - edge
            if (Number.isFinite(target)) targets.push(target)
          }
          targets.sort((a, b) => a - b)
          const candidate = wheelSnapTarget(current, targets, sectionSnapAnchorRef.current)
          if (candidate === null) return
          sectionSnapAnchorRef.current = candidate
          const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          try {
            scroller.scrollTo({ top: Math.max(0, Math.ceil(candidate)), behavior: reduced ? 'auto' : 'smooth' })
          } catch { /* ignore */ }
        }
        const scheduleSnap = () => {
          if (sectionSnapTimerRef.current !== null) clearTimeout(sectionSnapTimerRef.current)
          sectionSnapTimerRef.current = setTimeout(() => {
            sectionSnapTimerRef.current = null
            settle()
          }, 120)
        }
        const onWheel = (e) => {
          if ((Number(e.deltaY) || 0) === 0 || e.ctrlKey || e.metaKey) return
          const arm = () => {
            if (e.defaultPrevented) return
            sectionSnapScrolledRef.current = false
            sectionSnapPendingRef.current = true
            scheduleSnap()
          }
          if (typeof queueMicrotask === 'function') queueMicrotask(arm)
          else setTimeout(arm, 0)
        }
        let dockRaf = 0
        const onScroll = () => {
          if ((Number(scroller.scrollTop) || 0) <= 0) sectionSnapAnchorRef.current = 0
          if (dockRaf === 0) dockRaf = requestAnimationFrame(syncDockedHeads)
          if (sectionSnapPendingRef.current) {
            sectionSnapScrolledRef.current = true
            scheduleSnap()
          }
        }
        const syncDockedHeads = () => {
          dockRaf = 0
          const scTop = scroller.getBoundingClientRect().top
          const edge = scTop + sectionDockRef.current
          const heads = [...root.querySelectorAll('.tn-block-head')]
          const states = heads.map((head) => {
            const rect = head.getBoundingClientRect()
            return rect.height > 0 && rect.top <= edge + 0.5 && rect.bottom > scTop + 1
          })
          for (let i = 0; i < heads.length; i += 1) {
            heads[i].classList.toggle('is-docked', states[i])
          }
        }
        const scheduleDockedHeads = () => {
          if (dockRaf === 0) dockRaf = requestAnimationFrame(syncDockedHeads)
        }
        sectionDockSyncRef.current = scheduleDockedHeads
        syncDockedHeads()
        scroller.addEventListener('wheel', onWheel, { passive: true })
        scroller.addEventListener('scroll', onScroll, { passive: true })
        return () => {
          if (sectionDockSyncRef.current === scheduleDockedHeads) sectionDockSyncRef.current = null
          if (dockRaf !== 0) cancelAnimationFrame(dockRaf)
          scroller.removeEventListener('wheel', onWheel)
          scroller.removeEventListener('scroll', onScroll)
          for (const head of root.querySelectorAll('.tn-block-head.is-docked')) head.classList.remove('is-docked')
          if (sectionSnapTimerRef.current !== null) {
            clearTimeout(sectionSnapTimerRef.current)
            sectionSnapTimerRef.current = null
          }
          sectionSnapAnchorRef.current = null
          sectionSnapPendingRef.current = false
        }
      }, [isModal, pinChrome, view])

      const viewStage = el('div', { className: 'tn-view-stage' + (navMotion !== '' ? ' ' + navMotion : '') + (pinChrome ? ' tn-dock-sections' : ''), key: view }, content)

      if (isModal) {
        return el('div', { className: 'tn-workbench', ref: workbenchRef },
          el('aside', { className: 'tn-rail' },
            el('div', { className: 'tn-rail-brand' },
              el('p', { className: 'tn-rail-kicker' }, t('windowKicker')),
              el('strong', { className: 'tn-rail-title' }, t('sectionLabel'))),
            el('nav', { className: 'tn-nav', 'aria-label': t('sectionLabel') },
              el('span', { className: 'tn-nav-label' }, t('navExplore')),
              pageDefs.slice(0, 3).map((p, i) => navButton(p, i)),
              el('span', { className: 'tn-nav-label' }, t('navManage')),
              pageDefs.slice(3).map((p, i) => navButton(p, i + 3))),
            el('div', { className: 'tn-rail-foot' },
              modalSave,
              el('div', { className: 'tn-rail-status' },
                el('span', { className: 'tn-rail-status-mark' + (railOff ? ' off' : ''), 'aria-hidden': 'true' }),
                el('span', null, railStatus),
                pluginVersion ? el('span', { className: 'tn-rail-version' }, pluginVersion) : null),
              el('button', {
                type: 'button', className: 'tn-exit-btn', 'data-tn-tip': t('exitTitle'), 'aria-label': t('exitTitle'), onClick: requestClose, autoFocus: true,
              },
                el('span', { className: 'tn-exit-label' }, t('exitButton')),
                el('kbd', { className: 'tn-exit-key', 'aria-hidden': 'true' }, 'ESC')))),
          el('main', { className: 'tn-main' },
            el('div', { className: 'tn-window-body' + (view === 'analysis' ? ' tn-window-body-analysis' : '') },
              el('div', { className: 'tn-content', ref: sectionRef },
                pageHead,
                cycleEditorActive ? null : healthAlert,
                viewStage)),
            topButton))
      }

      // 宿主设置页内嵌模式：保留原横向标签和悬浮保存，避免破坏宿主自己的导航。
      // 周期编辑器打开时仍保持同一组子节点(仅隐藏标签/提示/浮动按钮),SettingsSection 的位置不变,不会重挂载丢状态。
      return el('div', { className: 'tn-section tn-embed', ref: sectionRef },
        cycleEditorActive ? null : el('div', { className: 'tn-tabs' },
          pageDefs.map((p) => el('button', {
            className: 'tn-tab' + (view === p.id ? ' active' : ''),
            key: p.id,
            onClick: () => switchView(p.id),
          }, t(p.titleKey)))),
        cycleEditorActive ? null : healthAlert,
        (health && health.enabled !== false && !cycleEditorActive) ? el('div', { className: 'tn-hint' }, t('healthOk')) : null,
        cycleEditorActive ? null : embedFab,
        viewStage,
        cycleEditorActive ? null : topButton)
    }
