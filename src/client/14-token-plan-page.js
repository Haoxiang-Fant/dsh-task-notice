    function TokenPlanPage(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      // 时间轴卡片编辑:仅保存单次周期的开始 / 结束 / 订阅费,不涉及整份计划设置。
      const [timelineEdit, setTimelineEdit] = React.useState(null) // { key, windowId, start, end, fee }
      const [timelineEditErr, setTimelineEditErr] = React.useState(null)
      const [timelineEditBusy, setTimelineEditBusy] = React.useState(false)
      // TokenPlan 草稿的只读镜像:让周期编辑器 / 时间轴看到尚未落盘的周期修改。
      const [planDraftMirror, setPlanDraftMirror] = React.useState(null)
      // 周期编辑器的修改通过它写进 TokenPlanKeyManageSection 的 plans 草稿(不直接落盘)。
      const planDraftBridge = React.useRef(null)
      const timelineScrollRef = React.useRef(null)
      const [timelineHeat, setTimelineHeat] = React.useState({ status: 'idle', key: '', days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null })
      const [timelineTokens, setTimelineTokens] = React.useState({ status: 'idle', analysis: null, error: null })
      const [heatSelectedDate, setHeatSelectedDate] = React.useState(null)
      const cycleEditorOpen = props.cycleEditorOpen === true
      const openCycleEditor = () => { if (typeof props.onCycleEditorChange === 'function') props.onCycleEditorChange(true) }
      const closeCycleEditor = () => {
        setTimelineEdit(null)
        setTimelineEditErr(null)
        setHeatSelectedDate(null)
        if (typeof props.onCycleEditorChange === 'function') props.onCycleEditorChange(false)
      }
      const timelineCurrency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'
      const timelinePlans = planDraftMirror || (snap.config && snap.config.plans)
      const timeline = cycleEditorOpen
        ? cycleTimelineOf(timelinePlans, snap.config && snap.config.providers, Date.now())
        : null
      const timelineEditRow = timelineEdit !== null && timeline !== null
        ? timeline.rows.find((r) => r.key === timelineEdit.key)
        : null
      const timelineEditWindow = timelineEditRow !== undefined && timelineEditRow !== null
        ? timelineEditRow.windows.find((w) => w.id === timelineEdit.windowId)
        : null
      // 0.4.0-preview.3:正在编辑的时间窗 → 时间轴对应卡片加高亮(is-editing)
      if (timeline !== null && timelineEdit !== null) timeline.editingId = timelineEdit.windowId
      // 时间轴左右各带两个月缓冲：初次打开 / 重新打开时把视口停在 dataMin ~ dataMax，
      // 与旧版默认看到的周期区间完全一致；缓冲月只有拖动时间轴后才进入视野。
      React.useLayoutEffect(() => {
        if (!cycleEditorOpen) return
        const scroller = timelineScrollRef.current
        if (!scroller) return
        const lane = scroller.querySelector('.tn-tl-lane')
        const leftFrac = Number(scroller.dataset.tlLeftFrac)
        if (lane && Number.isFinite(leftFrac)) scroller.scrollLeft = leftFrac * lane.getBoundingClientRect().width
      }, [
        cycleEditorOpen,
        timeline !== null ? timeline.rows.length : 0,
        timeline !== null ? timeline.leftFrac : 0,
        timeline !== null ? timeline.dataFrac : 0,
      ])
      // 周期卡片的“已用 tokens”：进入编辑器时按当前时间轴范围拉一次使用分析，
      // 使用现有 analysis 周期口径（不新增 RPC / 不改 host）；加载失败只显示占位，不影响时间轴。
      const timelineTokenRangeKey = timeline !== null ? timeline.min + ':' + timeline.max : ''
      React.useEffect(() => {
        if (!cycleEditorOpen || timeline === null || timeline.rows.length === 0 || timelineTokenRangeKey === '') {
          setTimelineTokens({ status: 'idle', analysis: null, error: null })
          return undefined
        }
        let alive = true
        setTimelineTokens({ status: 'loading', analysis: null, error: null })
        void Promise.resolve()
          .then(() => api.getUsageAnalysis(timeline.min, timeline.max))
          .then((res) => {
            if (!alive) return
            if (res === null || typeof res !== 'object' || res.ok !== true || !res.value) {
              throw new Error(res && res.error && res.error.message ? res.error.message : 'RPC failed')
            }
            setTimelineTokens({ status: 'ready', analysis: res.value, error: null })
          })
          .catch((error) => {
            if (alive) setTimelineTokens({ status: 'error', analysis: null, error: String(error && error.message ? error.message : error) })
          })
        return () => { alive = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [cycleEditorOpen, timelineTokenRangeKey])
      if (timeline !== null) {
        timeline.tokenStatus = timelineTokens.status
        if (timelineTokens.status === 'ready') {
          const tokenCounts = cycleTimelineTokenCountsOf(timelineTokens.analysis, timeline)
          for (const row of timeline.rows) {
            for (const w of row.windows) w.tokensUsed = tokenCounts.get(row.key + '\u0000' + w.id)
          }
        }
      }
      const timelineHeatKey = timelineEditRow !== null && timelineEditRow !== undefined ? timelineEditRow.key : ''
      // 用"今天结束"作上限而不是 Date.now():同一渲染日内保持稳定,避免 effect 依赖抖动。
      const heatNow = new Date()
      heatNow.setHours(23, 59, 59, 999)
      const timelineHeatRange = timelineEditRow !== null && timelineEditRow !== undefined
        ? cycleTimelineHeatDays(timelineEditRow, heatNow.getTime())
        : null
      const timelineHeatStart = timelineHeatRange !== null && timelineHeatRange !== undefined ? timelineHeatRange.start : 0
      const timelineHeatEnd = timelineHeatRange !== null && timelineHeatRange !== undefined ? timelineHeatRange.end : 0
      React.useEffect(() => {
        let alive = true
        if (!cycleEditorOpen || timelineHeatKey === '' || timelineHeatRange === null || timelineHeatRange.days.length === 0) {
          setTimelineHeat({ status: 'idle', key: '', days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null })
          return () => { alive = false }
        }
        if (typeof api.getUsageAnalysis !== 'function') {
          setTimelineHeat({ status: 'error', key: timelineHeatKey, days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: t('cycleTimelineHeatEmpty') })
          return () => { alive = false }
        }
        setTimelineHeat({ status: 'loading', key: timelineHeatKey, days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null })
        api.getUsageAnalysis(timelineHeatStart, timelineHeatEnd).then((res) => {
          if (!alive) return
          if (res === null || typeof res !== 'object' || res.ok !== true || !res.value) {
            throw new Error(res && res.error && res.error.message ? res.error.message : 'RPC failed')
          }
          const heatData = cycleTimelineHeatOf(res.value.daily, timelineHeatKey)
          setTimelineHeat({ status: 'ready', key: timelineHeatKey, ...heatData, error: null })
        }).catch((error) => {
          if (!alive) return
          setTimelineHeat({ status: 'error', key: timelineHeatKey, days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: String(error && error.message ? error.message : error) })
        })
        return () => { alive = false }
      }, [cycleEditorOpen, timelineHeatKey, timelineHeatStart, timelineHeatEnd])
      const openTimelineEdit = (row, win) => {
        if (timelineEditBusy) return
        setHeatSelectedDate(null)
        setTimelineEdit({
          key: row.key,
          windowId: win.id,
          start: localInputValue(new Date(win.start)),
          end: localInputValue(new Date(win.end)),
          fee: String(win.fee),
        })
        setTimelineEditErr(null)
      }
      const cancelTimelineEdit = () => {
        if (timelineEditBusy) return
        setTimelineEdit(null)
        setTimelineEditErr(null)
        setHeatSelectedDate(null)
      }
      const pickTimelineHeatDay = (date) => {
        setHeatSelectedDate((prev) => (prev === date ? null : date))
      }
      const saveTimelineEdit = () => {
        if (timelineEdit === null || timelineEditRow === null || timelineEditRow === undefined || timelineEditWindow === null || timelineEditWindow === undefined) return
        const start = cycleEditBoundaryMs(timelineEdit.start, timelineEditWindow.start)
        const end = cycleEditBoundaryMs(timelineEdit.end, timelineEditWindow.end)
        const fee = Number(timelineEdit.fee)
        if (!Number.isFinite(start) || !Number.isFinite(end) || !(end > start)) {
          setTimelineEditErr(t('cycleTimelineEditRangeInvalid'))
          return
        }
        if (!Number.isFinite(fee) || fee < 0) {
          setTimelineEditErr(t('cycleTimelineEditFeeInvalid'))
          return
        }
        const savedPlans = timelinePlans || {}
        const target = savedPlans[timelineEdit.key]
        if (target === null || target === undefined || typeof target !== 'object') {
          setTimelineEditErr(t('cycleTimelineEditMissing'))
          return
        }
        setTimelineEditErr(null)
        const bridge = planDraftBridge.current
        if (!bridge || typeof bridge.patchTimeline !== 'function') {
          setTimelineEditErr(t('cycleTimelineEditMissing'))
          return
        }
        // 只把修改写进 plans 草稿;左下角「保存更改」之前配置保持原值。
        bridge.patchTimeline({
          key: timelineEdit.key,
          kind: timelineEditWindow.kind,
          tid: timelineEditWindow.tid,
          start,
          end,
          fee,
        })
        setTimelineEdit(null)
        setHeatSelectedDate(null)
      }
      // 进入周期编辑器时只隐藏 Token Plan 页面,保持挂载以免未保存草稿丢失。
      return el('div', { className: 'tn-cycle-editor-host' },
        el('div', { className: 'tn-settings-section', style: cycleEditorOpen ? { display: 'none' } : undefined },
          el(TokenPlanKeyManageSection, {
            hooks: props.hooks, api, onDirty: props.onDirty, onOpenCycleEditor: openCycleEditor,
            draftBridge: planDraftBridge, onPlanDraftChange: setPlanDraftMirror,
          })),
        cycleEditorOpen
          ? el('div', { className: 'tn-cycle-editor' },
            renderCycleTimeline(timeline, timelineCurrency, closeCycleEditor, openTimelineEdit, timelineScrollRef),
            timelineEditRow !== null && timelineEditRow !== undefined && timelineHeatRange !== null
              ? renderCycleTimelineHeat(timelineEditRow, timelineHeat, timelineCurrency, timelineHeatRange, heatSelectedDate, pickTimelineHeatDay)
              : null,
            timelineEdit !== null && timelineEditRow !== null && timelineEditRow !== undefined && timelineEditWindow !== null && timelineEditWindow !== undefined
              ? renderCycleTimelineEdit(
                timelineEdit, timelineEditRow, timelineEditWindow, timelineCurrency, timelineEditBusy, timelineEditErr,
                (field, value) => { setTimelineEditErr(null); setTimelineEdit((prev) => (prev === null ? prev : { ...prev, [field]: value })) },
                () => { void saveTimelineEdit() },
                cancelTimelineEdit)
              : null)
          : null)
    }

