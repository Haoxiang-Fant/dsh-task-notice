    function AnalysisSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const pinTop = props.stickyTop === true
      const [rangeId, setRangeId] = React.useState('1m')
      const [customFrom, setCustomFrom] = React.useState(localInputValue(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)))
      const [customTo, setCustomTo] = React.useState(localInputValue(new Date()))
      const [data, setData] = React.useState({ status: 'idle', analysis: null, error: null })
      const [hover, setHover] = React.useState(null)
      const [hoverOther, setHoverOther] = React.useState(null)
      const [hoverOuter, setHoverOuter] = React.useState(null)
      const [otherOpen, setOtherOpen] = React.useState(false)
      const [hoverDay, setHoverDay] = React.useState(null)
      const [resetting, setResetting] = React.useState(null)
      const [actionErr, setActionErr] = React.useState(null)
      const [queryNonce, setQueryNonce] = React.useState(0)
      const [compactSpotlight, setCompactSpotlight] = React.useState(false)
      const analysisRootRef = React.useRef(null)
      const donutShareRef = React.useRef(null)
      const barsShareRef = React.useRef(null)
      const [shareHeights, setShareHeights] = React.useState({ donut: 0, bars: 0 })
      const compactRef = React.useRef(false)
      const wheelLockRef = React.useRef(false)
      const wheelTimerRef = React.useRef(null)
      const wheelLockSeqRef = React.useRef(0)
      // 清除账本后(设置页)自动重查分析
      const clearVersion = props.clearVersion || 0

      const computeRange = (id) => {
        return rangeBounds(id, customFrom, customTo, Date.now())
      }

      const analysisReq = React.useRef(0)
      const load = React.useCallback(async (id) => {
        const seq = ++analysisReq.current
        const { fromMs, toMs } = computeRange(id)
        setActionErr(null)
        setData({ status: 'loading', analysis: null, error: null })
        try {
          const result = await api.getUsageAnalysis(fromMs, toMs)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          if (seq !== analysisReq.current) return
          setData({ status: 'ready', analysis: result.value, error: null })
        } catch (error) {
          if (seq !== analysisReq.current) return
          setData({ status: 'error', analysis: null, error: String(error && error.message ? error.message : error) })
        }
      }, [customFrom, customTo])

      React.useEffect(() => {
        void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rangeId, queryNonce])

      React.useEffect(() => {
        if (clearVersion > 0) void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [clearVersion])

      // 使用分析页顶部饼图面板:第一次鼠标下滑先锁住滚动,把圆环压缩成分段图,
      // 过渡结束后解除锁定,让后续滚轮正常滚动页面;回到顶部恢复圆环。
      React.useEffect(() => {
        if (!pinTop) { compactRef.current = false; setCompactSpotlight(false); return undefined }
        const root = analysisRootRef.current
        if (!root) return undefined
        // 首次加载时内容可能还不足以溢出,不能按当前 scrollHeight 找滚动容器;直接找最近的滚动宿主。
        const scroller = nearestScrollHost(root)
        if (!scroller) return undefined
        const syncScroll = () => {
          let top = 0
          try { top = Number(scroller.scrollTop) || 0 } catch { top = 0 }
          if (wheelLockRef.current) {
            if (top !== 0) {
              try { scroller.scrollTop = 0 } catch { /* ignore */ }
            }
            return
          }
          if (top > 0) {
            if (!compactRef.current) { compactRef.current = true; setCompactSpotlight(true) }
          } else if (compactRef.current) {
            compactRef.current = false
            setCompactSpotlight(false)
          }
        }
        const activeShareAnimations = (stack) => {
          if (!stack || typeof stack.getAnimations !== 'function') return null
          return stack.getAnimations({ subtree: true }).filter((animation) => {
            if (animation.playState !== 'running' && animation.playState !== 'pending') return false
            const timing = animation.effect && typeof animation.effect.getComputedTiming === 'function'
              ? animation.effect.getComputedTiming()
              : null
            return timing === null || timing.iterations !== Infinity
          })
        }
        const waitForCompactionEnd = async (seq) => {
          while (wheelLockRef.current && wheelLockSeqRef.current === seq) {
            const stack = root.querySelector('.tn-share-stack')
            if (!stack || !stack.classList.contains('is-bars')) {
              await new Promise((resolve) => requestAnimationFrame(resolve))
              continue
            }
            if (typeof stack.getAnimations !== 'function') {
              await new Promise((resolve) => setTimeout(resolve, 420))
              break
            }
            const animations = activeShareAnimations(stack)
            if (animations.length === 0) {
              // 给 ResizeObserver / 重测触发的新过渡一点启动时间，再确认没有在跑的动画。
              await new Promise((resolve) => requestAnimationFrame(resolve))
              const rest = activeShareAnimations(root.querySelector('.tn-share-stack'))
              if (!rest || rest.length === 0) break
              continue
            }
            await Promise.all(animations.map((animation) => animation.finished.catch(() => {})))
          }
          if (wheelLockSeqRef.current === seq && wheelLockRef.current) {
            wheelLockRef.current = false
            if (wheelTimerRef.current !== null) {
              clearTimeout(wheelTimerRef.current)
              wheelTimerRef.current = null
            }
          }
        }
        const onWheel = (e) => {
          const raw = Number(e.deltaY) || 0
          if (raw === 0) return
          const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? Math.max(240, scroller.clientHeight || 0) : 1
          const dy = raw * unit
          if (wheelLockRef.current) {
            if (e.cancelable) e.preventDefault()
            return
          }
          let top = 0
          try { top = Number(scroller.scrollTop) || 0 } catch { top = 0 }
          if (!compactRef.current && top <= 0 && dy > 0 && donutShareRef.current) {
            // 先压缩:过渡期间吞掉滚轮,页面保持不动;动画结束后的下一次滚轮再滚动页面。
            if (e.cancelable) e.preventDefault()
            const seq = ++wheelLockSeqRef.current
            wheelLockRef.current = true
            compactRef.current = true
            setCompactSpotlight(true)
            if (wheelTimerRef.current !== null) {
              clearTimeout(wheelTimerRef.current)
            }
            // 安全兜底：动画异常不结束时避免永久锁滚轮；正常路径由 waitForCompactionEnd 解锁。
            wheelTimerRef.current = setTimeout(() => {
              if (wheelLockSeqRef.current !== seq) return
              wheelTimerRef.current = null
              wheelLockRef.current = false
            }, 12000)
            void waitForCompactionEnd(seq)
            return
          }
          if (compactRef.current && top <= 0 && dy < 0) {
            // 已经在顶部再向上滚:直接恢复圆环。
            if (e.cancelable) e.preventDefault()
            compactRef.current = false
            setCompactSpotlight(false)
            return
          }
        }
        syncScroll()
        scroller.addEventListener('scroll', syncScroll, { passive: true })
        scroller.addEventListener('wheel', onWheel, { passive: false })
        return () => {
          scroller.removeEventListener('scroll', syncScroll)
          scroller.removeEventListener('wheel', onWheel)
          if (wheelTimerRef.current !== null) {
            clearTimeout(wheelTimerRef.current)
            wheelTimerRef.current = null
          }
          wheelLockSeqRef.current += 1
          wheelLockRef.current = false
        }
      }, [pinTop])

      // 圆环 ↔ 分段直线图的高度动画:先量出两套内容的真实高度,再用明确的 max-height
      // 做线性插值,避免 grid 的 fr 行高在收起过程中把另一侧撑高产生回弹 / 空白。
      React.useLayoutEffect(() => {
        const measure = () => {
          const donut = donutShareRef.current ? donutShareRef.current.offsetHeight : 0
          const bars = barsShareRef.current ? barsShareRef.current.offsetHeight : 0
          setShareHeights((prev) => (prev.donut === donut && prev.bars === bars ? prev : { donut, bars }))
        }
        measure()
        if (typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver(measure)
        if (donutShareRef.current) observer.observe(donutShareRef.current)
        if (barsShareRef.current) observer.observe(barsShareRef.current)
        return () => observer.disconnect()
      }, [data.status, otherOpen, rangeId, queryNonce])

      // 价格 / 套餐 / 峰谷变化后(价格编辑页保存)立即重算分析
      const priceSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      React.useEffect(() => {
        if (data.status === 'ready' && priceSignature !== '') void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [priceSignature])

      // ── Token Plan 重置保护(0.3.3)+ 续费确认(0.3.4)─────────────────────
      // 重置/撤回需要:① 输入随机 4 位数字验证码 → ② 两次点击不同位置的确认
      // 按钮才执行。resetFlow = { key, mode: 'reset'|'undo'|'renew'|'dismiss',
      // code, input, stage };renew/dismiss 无需验证码(两段确认即可)。
      const [resetFlow, setResetFlow] = React.useState(null)
      // 已重置、可撤回的 Key(以服务端 plan._undo 快照为准;本地跟踪 + 启动时兜底)
      const [undoKeys, setUndoKeys] = React.useState(() => {
        const s = new Set()
        try {
          const plans = snap.config && snap.config.plans ? snap.config.plans : {}
          for (const k of Object.keys(plans)) {
            if (plans[k] && plans[k]._undo) s.add(k)
          }
        } catch { /* ignore */ }
        return s
      })
      const markUndoable = (key) => setUndoKeys((prev) => new Set(prev).add(key))
      const clearUndoable = (key) => setUndoKeys((prev) => { const n = new Set(prev); n.delete(key); return n })

      const startResetFlow = (key, mode) => {
        setActionErr(null)
        if (mode === 'undo' && !(api.hasUndoPlanCycle ? api.hasUndoPlanCycle() : false)) {
          setActionErr(String(t('undoHostUnavailable')))
          return
        }
        setResetFlow({ key, mode, code: mode === 'reset' || mode === 'undo' ? gen4() : '', input: '', stage: 0 })
      }
      const cancelResetFlow = () => setResetFlow(null)

      // 第一次确认:reset/undo 需验证码正确才进入第二次确认(不同位置);
      // renew/dismiss 无需验证码,首次点击即进入确认步骤。
      const confirmResetStep = () => {
        const flow = resetFlow
        if (flow === null) return
        if ((flow.mode === 'reset' || flow.mode === 'undo') && flow.input !== flow.code) return
        setResetFlow({ ...flow, stage: 1 })
      }

      // 第二次确认:真正执行重置 / 撤回 / 续费重置 / 清除待确认
      const executeReset = async () => {
        const flow = resetFlow
        if (flow === null || flow.stage !== 1 || resetting !== null) return
        const key = flow.key
        setActionErr(null)
        setResetting(key)
        try {
          const { fromMs, toMs } = computeRange(rangeId)
          const result = flow.mode === 'undo'
            ? await api.undoPlanCycle(key, fromMs, toMs)
            : flow.mode === 'renew'
              ? await api.renewPlanCycle(key, false, fromMs, toMs)
              : flow.mode === 'dismiss'
                ? await api.dismissPlanPending(key, fromMs, toMs)
                : await api.resetPlanCycle(key, fromMs, toMs)
          if (result !== null && typeof result === 'object' && result.ok === true && result.value) {
            setData({ status: 'ready', analysis: result.value, error: null })
            if (flow.mode === 'undo') clearUndoable(key)
            else markUndoable(key)
            // 0.3.4:renew/dismiss 改了 pending 状态,刷新配置快照;续费后再问套餐是否变更
            if (flow.mode === 'renew' || flow.mode === 'dismiss') {
              try { await api.reload() } catch { /* ignore */ }
              if (flow.mode === 'renew') openPluginView('tokenplan')
            }
          }
        } catch (error) {
          // 动作失败不清空已有分析内容与滚动位置,只在页内提示并提供重试入口。
          setActionErr(String(error && error.message ? error.message : error))
        } finally {
          setResetting(null)
          setResetFlow(null)
        }
      }

      // 0.3.4:「进入重置页」→ 切到使用分析并打开该 Key 的重置流程
      const externalReset = props.externalReset
      React.useEffect(() => {
        if (externalReset !== null && externalReset !== undefined && typeof externalReset.key === 'string') {
          startResetFlow(externalReset.key, 'reset')
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [externalReset !== null && externalReset !== undefined ? externalReset.nonce : 0])

      // 0.3.14 性能:分析页的派生数据(饼图分块 / 全量 (Key·模型) 配色 / 每日模型
      // 图例)只依赖分析结果与「其它」下钻状态。鼠标在饼图上移动会高频重渲染本组件,
      // 这些计算必须复用——由 analysisViewOf 纯函数 + useMemo 完成。
      const view = React.useMemo(
        () => analysisViewOf(data.analysis, otherOpen, snap.config, snap.catalog),
        [data.analysis, otherOpen, snap.config, snap.catalog],
      )
      const {
        analysis, catalog, currencySymbol, models, keys, rankings, perCallModels, daily, maxDailyCost,
        totalCost, otherRows, otherModel, pieModels, actualTotal, officialTotal, savedAmount, lossAmount,
        modelNames, dirList, colorOf, slices, outerArcs, otherTotal, otherSlices,
      } = view
      // 悬停索引在数据刷新(切片变少/清空)后可能越界,越界时不渲染气泡。
      const hovered = (hover !== null && slices[hover.idx] !== undefined) ? slices[hover.idx] : null
      const hoveredOther = (hoverOther !== null && otherSlices[hoverOther.idx] !== undefined) ? otherSlices[hoverOther.idx] : null
      const hoveredOuter = (hoverOuter !== null && outerArcs[hoverOuter.idx] !== undefined) ? outerArcs[hoverOuter.idx] : null
      const ringLabelOf = (kind) => kind === 'saved' ? t('ringSaved') : kind === 'excess' ? t('ringExcess') : t('actualMoneyLabel')

      // 日历:展示范围结束所在月份;格子的颜色深度 = 当天消耗 / 最大日消耗
      const calendar = React.useMemo(() => {
        const toMsEnd = (analysis && typeof analysis.toMs === 'number') ? analysis.toMs : Date.now()
        const fromMs0 = (analysis && typeof analysis.fromMs === 'number') ? analysis.fromMs : 0
        const calDate = new Date(toMsEnd)
        const calYear = calDate.getFullYear()
        const calMonth = calDate.getMonth()
        const firstDow = (new Date(calYear, calMonth, 1).getDay() + 6) % 7
        const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
        const dailyMap = new Map()
        for (const d of daily) dailyMap.set(d.date, d)
        const todayKey = fmtDateLocal(Date.now())
        const weekHeaders = t('dayOfWeekHeaders')
        const calCells = []
        for (let i = 0; i < firstDow; i += 1) calCells.push(null)
        for (let d = 1; d <= daysInMonth; d += 1) {
          const ts = new Date(calYear, calMonth, d).getTime()
          calCells.push({ d, ts, inRange: ts >= fromMs0 && ts <= toMsEnd })
        }
        return { dailyMap, todayKey, weekHeaders, calCells }
      }, [analysis, daily])
      const { dailyMap, todayKey, weekHeaders, calCells } = calendar
      const focusDay = hoverDay !== null ? hoverDay : (daily.length > 0 ? daily[0].date : null)
      const focusInfo = focusDay !== null ? dailyMap.get(focusDay) : null


      const planKeys = keys.filter((k) => k.plan !== null)
      const ready = data.status === 'ready' && analysis !== null
      const barData = React.useMemo(() => {
        const otherBarRows = [...otherRows].sort((a, b) => (b.cost || 0) - (a.cost || 0))
        const barRows = []
        const barSegments = []
        for (const m of pieModels) {
          barRows.push({ m, sub: false })
          if (m.other === true && otherOpen) {
            for (const sub of otherBarRows) barRows.push({ m: sub, sub: true })
            barSegments.push(...otherBarRows)
          } else {
            barSegments.push(m)
          }
        }
        return { barRows, barSegments }
      }, [pieModels, otherOpen, otherRows])
      const { barRows, barSegments } = barData
      const keyTotals = React.useMemo(() => keys.reduce((a, r) => ({
        calls: a.calls + r.calls,
        tokens: a.tokens + r.tokens,
        cost: a.cost + r.cost,
      }), { calls: 0, tokens: 0, cost: 0 }), [keys])

      return el('div', { className: 'tn-analysis', ref: analysisRootRef },
        el('div', { className: 'tn-view-top' + (pinTop ? ' tn-sticky-view-top' : '') },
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
          ready
            ? el('section', { className: 'tn-spotlight' + (compactSpotlight ? ' is-compact' : '') },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('pieTitle')),
                  helpEl(t('pieHint') + ' ' + t('actualMoneyHint') + ' ' + t('otherPieHint'))),
                compactSpotlight
                  ? el('span', { className: 'tn-share-total' }, t('total') + ' ' + fmtMoney(totalCost, currencySymbol) + ' → ' + fmtMoney(actualTotal, currencySymbol))
                  : null),
              el('div', { className: 'tn-share-stack' + (compactSpotlight ? ' is-bars' : '') },
                el('div', { className: 'tn-share-pane tn-share-pane-donut', style: { maxHeight: shareHeights.donut > 0 ? (compactSpotlight ? 0 : shareHeights.donut) + 'px' : undefined } },
                  el('div', { className: 'tn-share-pane-inner', ref: donutShareRef },
                    el('div', { className: 'tn-pie-wrap' },
                    el('div', { className: 'tn-pie-box', onMouseLeave: () => { setHover(null); setHoverOther(null); setHoverOuter(null) } },
                el('svg', { width: 180, height: 180, viewBox: '0 0 180 180' },
                  // 外圈:固定两段(实际消费 ↔ 省下 / 亏损),整圈 = max(按量, 实际)
                  outerArcs.map((s, si) => el('path', {
                    key: 'outer-' + si,
                    d: pieArc(90, 90, 88, 73, s.start, s.end),
                    fill: s.color,
                    stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                    strokeWidth: s.seam ? 0 : 1,
                    'aria-label': ringLabelOf(s.m.kind) + ' ' + fmtMoney(s.m.cost, currencySymbol) + ' · ' + ((s.m.cost / officialTotal) * 100).toFixed(1) + '%',
                    onMouseMove: (e) => {
                      setHover(null)
                      setHoverOuter({ idx: si, x: e.clientX, y: e.clientY })
                    },
                    onMouseLeave: () => setHoverOuter(null),
                  })),
                  // 内圈:消耗金额占比
                  slices.map((s, si) => el('path', {
                    key: chartIdOf(s.m) + ':' + si,
                    onClick: () => { if (s.m.other === true) setOtherOpen(true) },
                    d: pieArc(90, 90, 71, 46, s.start, s.end),
                    fill: s.color,
                    stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                    strokeWidth: s.seam ? 0 : 1.5,
                    style: { cursor: 'pointer', opacity: hovered !== null && hovered.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
                    onMouseMove: (e) => {
                      setHoverOuter(null)
                      setHover({ idx: si, x: e.clientX, y: e.clientY })
                    },
                    onMouseLeave: () => setHover(null),
                  })),
                  el('text', { x: 90, y: 90, textAnchor: 'middle', fontSize: 13, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))', 'aria-label': fmtExact(actualTotal) + ' / ' + fmtExact(officialTotal) }, fmtMoney(actualTotal, currencySymbol)),
                  el('text', { x: 90, y: 104, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('actualMoneyLabel'))),
                lossAmount > 0
                  ? el('div', { className: 'tn-block-note', style: { color: 'var(--dsw-alias-state-error-primary,#e05b5b)' } }, t('lossHint', { amount: fmtMoney(lossAmount, currencySymbol), pct: ((lossAmount / officialTotal) * 100).toFixed(1) }))
                  : savedAmount > 0
                    ? el('div', { className: 'tn-block-note', style: { color: 'var(--dsw-alias-state-ok-primary,#3ba272)' } }, t('savedHint', { amount: fmtMoney(savedAmount, currencySymbol), pct: ((savedAmount / officialTotal) * 100).toFixed(1) }))
                    : null,
                hovered !== null && hovered !== undefined
                  ? el(ChartTip, { x: hover.x, y: hover.y },
                    el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hovered.m.model }, hovered.m.other === true
                      ? t('otherLabel')
                      : providerDisplayOf(dirList, hovered.m.key) + ' · ' + modelDisplayName(hovered.m.model, catalog, modelNames, hovered.m.provider)),
                    el('div', null, t('calls') + ' ' + fmt(hovered.m.calls) + ' · ' + t('total') + ' ' + fmt(hovered.m.tokens) + ' ' + t('tokensUnit')),
                    el('div', null, t('cacheIn') + ' ' + fmt(hovered.m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(hovered.m.cacheOut) + ' · ' + t('output') + ' ' + fmt(hovered.m.output)),
                    hovered.m.cacheWrite > 0 || hovered.m.reasoning > 0
                      ? el('div', null, t('cacheWrite') + ' ' + fmt(hovered.m.cacheWrite) + ' · ' + t('reasoning') + ' ' + fmt(hovered.m.reasoning))
                      : null,
                    el('div', null, t('money') + ' ' + fmtMoney(hovered.m.cost, currencySymbol) + ' · ' + ((hovered.m.cost / totalCost) * 100).toFixed(1) + '%'),
                    el('div', null, t('actualMoneyLabel') + ' ' + fmtMoney(hovered.m.actualCost, currencySymbol) + (actualTotal > 0 ? ' · ' + ((hovered.m.actualCost / actualTotal) * 100).toFixed(1) + '%' : '')))
                  : null,
                hoveredOuter !== null
                  ? el(ChartTip, { x: hoverOuter.x, y: hoverOuter.y },
                    el('div', { style: { fontWeight: 600 } }, ringLabelOf(hoveredOuter.m.kind)),
                    el('div', null, fmtMoney(hoveredOuter.m.cost, currencySymbol) + ' · ' + ((hoveredOuter.m.cost / officialTotal) * 100).toFixed(1) + '%'))
                  : null),
              // 「其它」下钻饼图(0.3.14):被合并模型在「其它」内部的占比
              otherOpen && otherModel !== null
                ? el('div', { className: 'tn-pie-box tn-other-pie', key: 'other-pie', onMouseLeave: () => setHoverOther(null) },
                  el('div', { className: 'tn-block-note' }, t('otherPieTitle') + ' · ' + fmtMoney(otherTotal, currencySymbol)),
                  el('svg', { width: 150, height: 150, viewBox: '0 0 150 150' },
                    otherSlices.map((s, si) => el('path', {
                      key: 'o' + chartIdOf(s.m) + ':' + si,
                      d: pieArc(75, 75, 62, 38, s.start, s.end),
                      fill: colorOf(s.m),
                      stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                      strokeWidth: s.seam ? 0 : 1.5,
                      style: { cursor: 'pointer', opacity: hoveredOther !== null && hoveredOther.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
                      onMouseMove: (e) => {
                        setHoverOther({ idx: si, x: e.clientX, y: e.clientY })
                      },
                      onMouseLeave: () => setHoverOther(null),
                    })),
                    el('text', { x: 75, y: 75, textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))' }, fmtMoney(otherTotal, currencySymbol)),
                    el('text', { x: 75, y: 89, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('otherLabel'))),
                  hoveredOther !== null
                    ? el(ChartTip, { x: hoverOther.x, y: hoverOther.y },
                      el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hoveredOther.m.model }, providerDisplayOf(dirList, hoveredOther.m.key) + ' · ' + modelDisplayName(hoveredOther.m.model, catalog, modelNames, hoveredOther.m.provider)),
                      el('div', null, t('money') + ' ' + fmtMoney(hoveredOther.m.cost, currencySymbol) + ' · ' + t('otherShareOfOther', { pct: ((hoveredOther.m.cost / otherTotal) * 100).toFixed(1) })))
                    : null)
                : null,
              el('div', { className: 'tn-legend' },
                pieModels.map((m) => el('div', { className: 'tn-legend-item', key: chartIdOf(m) },
                  el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
                  m.other === true
                    ? el('button', { type: 'button', className: 'tn-legend-name tn-link-btn', 'data-tn-tip': t('otherPieHint'), 'aria-expanded': otherOpen, onClick: () => setOtherOpen(!otherOpen) },
                      t('otherLabel') + ' (' + String(otherRows.length) + ')')
                    : el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model },
                      providerDisplayOf(dirList, m.key) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider)),
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currencySymbol) + ' · ' + ((m.cost / totalCost) * 100).toFixed(1) + '%'),
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.actualCost) }, '→ ' + fmtMoney(m.actualCost, currencySymbol)))),
                el('div', { className: 'tn-legend-item' },
                  el('span', { className: 'tn-legend-name', style: { fontWeight: 600 } }, t('total')),
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(totalCost) }, fmtMoney(totalCost, currencySymbol) + ' → ' + fmtMoney(actualTotal, currencySymbol))))))),
                el('div', { className: 'tn-share-pane tn-share-pane-bars', style: { maxHeight: (compactSpotlight ? shareHeights.bars : 0) + 'px' } },
                  el('div', { className: 'tn-share-pane-inner', ref: barsShareRef },
                    el('div', { className: 'tn-share-bar-panel' },
                      el('div', { className: 'tn-share-segments', 'aria-hidden': true },
                        barSegments.map((m, si) => el('span', {
                          className: 'tn-share-segment',
                          key: 'segment:' + chartIdOf(m) + ':' + si,
                          style: { flexGrow: Math.max(0, Number(m.cost) || 0), background: colorOf(m) },
                        }))),
                      el('div', { className: 'tn-share-legend', role: 'list', 'aria-label': t('pieTitle') },
                        barRows.map((row) => {
                          const m = row.m
                          const pct = totalCost > 0 ? (m.cost / totalCost) * 100 : 0
                          return el('div', {
                            className: 'tn-legend-item' + (row.sub ? ' is-sub' : ''),
                            key: (row.sub ? 'sub:' : 'row:') + chartIdOf(m),
                            role: 'listitem',
                          },
                            el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
                            m.other === true
                              ? el('button', { type: 'button', className: 'tn-legend-name tn-link-btn', 'data-tn-tip': t('otherPieHint'), 'aria-expanded': otherOpen, onClick: () => setOtherOpen(!otherOpen) },
                                t('otherLabel') + ' (' + String(otherRows.length) + ')')
                              : el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model },
                                providerDisplayOf(dirList, m.key) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider)),
                            el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currencySymbol) + ' · ' + pct.toFixed(1) + '%'),
                            el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.actualCost) }, '→ ' + fmtMoney(m.actualCost, currencySymbol)))
                        }))
                    )
                  )
                )
              )) : null),
        (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
        data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load(rangeId) } }, t('retry'))) : null,
        actionErr !== null ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err', role: 'alert' }, actionErr)) : null,
        ready && models.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
        ready
          ? el('div', { className: 'tn-analysis-body' },
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('h3', { className: 'tn-block-title' }, t('keyQuotaTitle'))),
              el('div', { className: 'tn-table-wrap' },
              el('table', { className: 'tn-table' },
                el('thead', null,
                  el('tr', null,
                    el('th', null, t('key')),
                    el('th', null, t('provider')),
                    el('th', { className: 'num' }, t('calls')),
                    el('th', { className: 'num' }, t('total')),
                    el('th', { className: 'num' }, t('money')))),
                el('tbody', null,
                  keys.map((row) => {
                    const lbl = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                    return el('tr', { key: row.key },
                      el('td', null, lbl.main, lbl.sub ? el('div', { className: 'tn-model-row' }, lbl.sub) : null),
                      el('td', null, row.provider || '—'),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(row.tokens) }, fmt(row.tokens)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cost) }, fmtMoney(row.cost, currencySymbol)))
                  }),
                  el('tr', { className: 'tn-row-total' },
                    el('td', null, t('total')),
                    el('td', null, ''),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keyTotals.calls) }, fmt(keyTotals.calls)),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keyTotals.tokens) }, fmt(keyTotals.tokens)),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keyTotals.cost) }, fmtMoney(keyTotals.cost, currencySymbol))))))),

            // ── 第二部分:Token Plan 回本提示 ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('planBreakTitle')),
                  helpEl(t('planBreakHint')))),
              planKeys.length === 0
              ? el('p', { className: 'tn-empty' }, t('noPlan'))
              : el('div', { className: 'tn-plan-cards tn-plan-subscriptions' },
                planKeys.map((row, planIndex) => {
                  const p = row.plan
                  const planFee = Number(p.fee) || 0
                  const rangeWeighted = Number(p.rangeWeightedCost) || 0
                  const rangePayg = Number(p.rangePaygCost) || 0
                  const noRangeUsage = rangeWeighted <= 0 && rangePayg <= 0
                  // 以筛选范围内实际分摊的订阅费判断是否免费；不能只看当前套餐。
                  const feeZero = rangeWeighted <= 0 && (rangePayg > 0 || planFee <= 0)
                  const rawPct = !feeZero && !noRangeUsage ? Math.max(0, (rangePayg / rangeWeighted) * 100) : 0
                  const pct = Math.min(100, rawPct)
                  const lbl = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                  const rangePayback = !feeZero && !noRangeUsage && rangePayg >= rangeWeighted
                  const payBadgeClass = feeZero ? 'neutral' : (noRangeUsage ? 'neutral' : (rangePayback ? 'ok' : 'neutral'))
                  const payBadgeText = feeZero
                    ? t('planFreeBadge')
                    : (noRangeUsage ? t('planRangeNoUsageBadge') : (rangePayback ? t('brokenEven') : t('notBrokenEven')))
                  const payNote = feeZero
                    ? t('planFreeHint')
                    : (noRangeUsage
                        ? t('planRangeNoUsage')
                        : (rangePayback
                            ? t('planRangeExceeded', { amount: fmtMoney(rangePayg - rangeWeighted, currencySymbol) })
                            : t('planRangeNeedMore', { amount: fmtMoney(rangeWeighted - rangePayg, currencySymbol) })))
                  const endMs = Number(p.cycleEnd)
                  const hasEnd = Number.isFinite(endMs)
                  const msToEnd = hasEnd ? endMs - Date.now() : 0
                  const validityText = !hasEnd
                    ? ''
                    : (msToEnd > 0
                        ? t('planDaysLeft', { days: fmt(Math.max(1, Math.ceil(msToEnd / 86400000))) })
                        : (msToEnd <= -86400000
                            ? t('planDaysExpired', { days: fmt(Math.floor(-msToEnd / 86400000)) })
                            : t('planExpiredJustNow')))
                  const validityExpired = hasEnd && msToEnd <= 0
                  // 历史区优先用全部归档周期；没有 cycles 的旧数据回退到上一轮，避免与上一轮重复展示。
                  const historyRows = Array.isArray(p.cycles) && p.cycles.length > 0
                    ? p.cycles
                    : (p.prevCycle !== null && p.prevCycle !== undefined
                        ? [{ start: p.prevCycle.start, end: p.prevCycle.end, fee: p.prevCycle.fee, tokens: p.prevCycle.tokens || 0, cost: p.prevCycle.cost || 0 }]
                        : [])
                  const resetFlowEl = resetFlow !== null && resetFlow.key === row.key
                    ? el('div', { className: 'tn-plan-actions' },
                      (resetFlow.mode === 'renew' || resetFlow.mode === 'dismiss')
                        ? el('div', { className: 'tn-reset-flow' },
                          el('div', { className: 'tn-reset-flow-hint' },
                            resetFlow.mode === 'renew' ? t('planRenewSummary') : t('planNoRenewConfirm')),
                          el('div', { className: 'tn-reset-flow-row' },
                            el('button', { className: 'tn-danger-btn', disabled: resetting === row.key, onClick: () => { void executeReset() } },
                              resetting === row.key ? t('resetting') : (resetFlow.mode === 'renew' ? t('planRenewConfirm') : t('planNoRenewConfirm'))),
                            el('button', { className: 'tn-btn tn-reset-cancel', onClick: () => cancelResetFlow() }, t('resetCancel'))))
                        : el('div', { className: 'tn-reset-flow' },
                          el('div', { className: 'tn-reset-flow-hint' },
                            resetFlow.mode === 'undo' ? t('undoCycleHint') : t('resetCycleHint'),
                            ' ' + t('resetCodeLabel') + ': ',
                            el('b', { className: 'tn-reset-code' }, resetFlow.code)),
                          el('div', { className: 'tn-reset-flow-row' },
                            el('input', {
                              className: 'tn-input tn-num-input',
                              type: 'number', min: 0, max: 9999, step: 1,
                              placeholder: t('resetCodePlaceholder'),
                              value: resetFlow.input,
                              onChange: (e) => { const v = e.target.value; setResetFlow((f) => (f === null ? f : { ...f, input: v.length > 4 ? v.slice(0, 4) : v })) },
                            }),
                            resetFlow.stage === 0
                              ? el('button', { className: 'tn-btn', disabled: resetFlow.input !== resetFlow.code, onClick: () => confirmResetStep() }, t('resetConfirmA'))
                              : el('button', { className: 'tn-danger-btn', disabled: resetting === row.key, onClick: () => { void executeReset() } }, resetFlow.mode === 'undo' ? t('undoConfirmB') : t('resetConfirmB'))),
                          resetFlow.stage === 0
                            ? el('button', { className: 'tn-btn tn-reset-cancel', onClick: () => cancelResetFlow() }, t('resetCancel'))
                            : null))
                    : null
                  return el('article', {
                    className: 'tn-plan-card tn-plan-subscription', key: row.key,
                    'aria-labelledby': 'tn-plan-title-' + planIndex,
                  },
                    el('div', { className: 'tn-plan-head' },
                      el('div', { className: 'tn-plan-ident' },
                        el('div', { className: 'tn-plan-name-row' },
                          el('h4', { className: 'tn-plan-key', id: 'tn-plan-title-' + planIndex }, lbl.main)),
                        lbl.sub ? el('div', { className: 'tn-plan-meta' }, lbl.sub) : null),
                      el('div', { className: 'tn-plan-head-tags' },
                        p.autoRenew ? el('span', { className: 'tn-plan-tag' }, t('planAutoRenew')) : null,
                        Array.isArray(p.mergedKeys) && p.mergedKeys.length > 0
                          ? el('span', { className: 'tn-plan-tag' }, t('planMerge') + ' ×' + p.mergedKeys.length)
                          : null,
                        validityText !== ''
                          ? el('span', { className: 'tn-plan-validity' + (validityExpired ? ' is-expired' : '') }, validityText)
                          : null)),
                    p.expired
                      ? el('div', { className: 'tn-plan-alert', role: 'note' },
                        el('strong', null, t('planExpiredBadge')),
                        el('span', null, t('planExpiredAnalysisHint')))
                      : null,
                    el('div', { className: 'tn-plan-body' },
                      el('section', { className: 'tn-plan-pay', 'aria-label': t('breakevenTitle') },
                        el('div', { className: 'tn-plan-payhead' },
                          el('span', { className: 'tn-plan-pay-title' }, t('breakevenTitle')),
                          el('span', { className: 'tn-plan-badge ' + payBadgeClass }, payBadgeText)),
                        el('div', { className: 'tn-plan-metrics' },
                          el('div', { className: 'tn-plan-metric' },
                            el('span', null, t('planRangeWeighted')),
                            el('strong', { 'data-tn-tip': fmtExact(rangeWeighted) }, fmtMoney(rangeWeighted, currencySymbol))),
                          el('div', { className: 'tn-plan-metric' },
                            el('span', null, t('planRangePayg')),
                            el('strong', { 'data-tn-tip': fmtExact(rangePayg) }, fmtMoney(rangePayg, currencySymbol)))),
                        feeZero || noRangeUsage
                          ? null
                          : el('div', {
                            className: 'tn-plan-bar', role: 'progressbar',
                            'aria-label': t('breakevenTitle') + ': ' + lbl.main,
                            'aria-valuemin': 0,
                            'aria-valuemax': Math.max(100, Math.ceil(rawPct)),
                            'aria-valuenow': Math.round(rawPct),
                            'aria-valuetext': Math.round(rawPct) + '%',
                          }, el('span', { className: 'tn-plan-fill', style: { width: pct + '%' } })),
                        el('p', { className: 'tn-plan-paynote' }, payNote),
                        feeZero || noRangeUsage ? null : el('p', { className: 'tn-plan-basis' }, t('planRangeBasis'))),
                      el('div', { className: 'tn-plan-facts-col' },
                        el('dl', { className: 'tn-plan-facts' },
                          el('div', { className: 'tn-plan-fact' },
                            el('dt', null, t('tokensPerCreditLabel')),
                            el('dd', null, p.tokensPerCredit !== null && p.tokensPerCredit !== undefined
                              ? fmt(Math.round(p.tokensPerCredit)) + ' ' + t('tokensUnit')
                              : '—')),
                          el('div', { className: 'tn-plan-fact' },
                            el('dt', null, t('planCumulative')),
                            el('dd', null, fmt(p.cumulativeTokens) + ' ' + t('tokensUnit') + ' / ' + t('planFee') + ' ' + fmtMoney(p.cumulativeFee, currencySymbol)))),
                        p.nextPlan !== null && p.nextPlan !== undefined
                          ? el('div', { className: 'tn-plan-next' },
                            t('planNextPlan', { fee: fmtMoney(p.nextPlan.fee, currencySymbol), days: fmt(p.nextPlan.periodDays) }))
                          : null,
                        el('div', { className: 'tn-plan-models' },
                          el('div', { className: 'tn-plan-models-title' }, t('planModelCostTitle')),
                          row.models.length === 0
                            ? el('div', { className: 'tn-plan-models-empty' }, t('empty'))
                            : el('div', { className: 'tn-plan-model-list' },
                              row.models.map((m, modelIndex) => el('div', { className: 'tn-plan-model-row', key: (m.model || '') + '\u0000' + modelIndex },
                                el('span', { className: 'tn-plan-model-name', 'data-tn-tip': m.model },
                                  modelDisplayName(m.model, catalog, modelNames, m.provider || row.key)),
                                el('span', { className: 'tn-plan-model-cost', 'data-tn-tip': fmtExact(m.cost) },
                                  fmtMoney(m.cost, currencySymbol)),
                                el('span', { className: 'tn-plan-model-tokens', 'data-tn-tip': fmtExact(m.tokens) },
                                  fmt(m.tokens) + ' ' + t('tokensUnit')))))))),
                    // 0.3.4:429/402 待确认横幅(临时账本 + 续费/未续费入口)
                    p.pending !== null && p.pending !== undefined
                      ? el('div', { className: 'tn-pending' },
                        el('div', null, t('planPendingBanner')),
                        el('div', { className: 'tn-plan-pending-line' },
                          t('total') + ': ' + fmt(p.pending.tokens) + ' ' + t('tokensUnit') + ' · ' + t('money') + ' ' + fmtMoney(p.pending.cost, currencySymbol)),
                        el('div', { className: 'tn-pending-flow' },
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'renew') } }, t('planRenew')),
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'dismiss') } }, t('planNotRenew'))))
                      : null,
                    el('div', { className: 'tn-plan-foot' },
                      historyRows.length > 0
                        ? el('details', { className: 'tn-plan-hist' },
                          el('summary', { 'data-tn-tip': t('planHistoryTitle') }, t('planHistory') + ' · ' + historyRows.length),
                          el('div', { className: 'tn-hist-list' },
                            historyRows.map((c, i) => el('div', { className: 'tn-hist-row', key: i },
                              t('planHistRow', {
                                start: fmtDateTime(c.start),
                                end: fmtDateTime(c.end),
                                fee: fmtMoney(c.fee, currencySymbol),
                                tokens: fmt(c.tokens),
                                cost: fmtMoney(c.cost, currencySymbol),
                              })))))
                        : null,
                      resetFlowEl))
                }))),

            // ── 第二部分之二:按次调用回本提示
             el('section', { className: 'tn-block' },
               el('div', { className: 'tn-block-head' },
                 el('div', { className: 'tn-block-heading' },
                   el('h3', { className: 'tn-block-title' }, t('perCallBreakTitle')),
                   helpEl(t('perCallBreakHint')))),
               perCallModels.length === 0 ? el('p', { className: 'tn-empty' }, t('noPerCall')) : el('div', { className: 'tn-plan-cards' }, perCallModels.map((r) => {
               const cheaper = r.callCost <= r.tokenCost
               const high = Math.max(r.callCost, r.tokenCost)
               const ratio = high > 0 ? Math.max(0.12, Math.min(1, Math.min(r.callCost, r.tokenCost) / high)) : 1
               const label = providerRowLabel(r, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
               return el('div', { className: 'tn-plan-card', key: r.key + '\u0000' + r.model },
                 el('div', { className: 'tn-plan-head' }, el('span', { className: 'tn-plan-key' }, label.main + ' · ' + modelDisplayName(r.model, catalog, modelNames, r.provider)), el('span', { className: 'tn-plan-badge ' + (cheaper ? 'ok' : 'warn') }, cheaper ? t('perCallCheaperCall') : t('perCallCheaperToken'))),
                 el('div', { className: 'tn-plan-meta' }, t('perCallCalls', { n: fmt(r.calls) }) + ' · ' + fmt(r.tokens) + ' ' + t('tokensUnit')),
                 el('div', { className: 'tn-tier-row' }, el('span', null, t('perCallTokenPrice') + ': ' + fmtMoney(r.tokenCost, currencySymbol)), el('span', null, t('perCallCallPrice') + ': ' + fmtMoney(r.callCost, currencySymbol))),
                 el('svg', { width: 150, height: 86, viewBox: '0 0 150 86', role: 'img', 'aria-label': t('perCallBreakTitle') }, el('circle', { cx: 75, cy: 43, r: 35, fill: 'rgba(217,161,59,.12)', stroke: 'var(--dsw-alias-state-warn-primary,#d9a13b)', strokeWidth: 1.5 }), el('circle', { cx: 75, cy: 43, r: 35 * ratio, fill: 'rgba(59,162,114,.35)', stroke: 'var(--dsw-alias-state-ok-primary,#3ba272)', strokeWidth: 1.5 }), el('text', { x: 75, y: 40, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))' }, t('perCallVennLow')), el('text', { x: 75, y: 53, textAnchor: 'middle', fontSize: 8, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('perCallVennHigh'))),
                 el('div', { className: 'tn-plan-meta' }, t('perCallDiff', { diff: fmtMoney(Math.abs(r.tokenCost - r.callCost), currencySymbol) }))
               )
             }))),

            // ── 第三部分:性价比计算(所有 Key·模型 一起排名比较) ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('ratioTitle')),
                  helpEl(t('ratioHint')))),
              rankings.length > 0
              ? el('div', { className: 'tn-table-wrap' },
                el('table', { className: 'tn-table' },
                  el('thead', null,
                    el('tr', null,
                      el('th', { className: 'num' }, t('rankColumn')),
                      el('th', null, t('keyModelColumn')),
                      el('th', { className: 'num' }, t('total')),
                      el('th', { className: 'num' }, t('spend')),
                      el('th', { className: 'num' }, t('tokensPerCny')))),
                  el('tbody', null,
                    rankings.map((r, i) => {
                      const lbl = providerRowLabel(r, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                      return el('tr', { key: r.key + '\u0000' + r.model },
                        el('td', { className: 'num' }, fmt(i + 1)),
                        el('td', null, lbl.main + ' · ', el('span', { 'data-tn-tip': r.model }, modelDisplayName(r.model, catalog, modelNames, r.key))),
                        el('td', { className: 'num', 'data-tn-tip': fmtExact(r.tokens) }, fmt(r.tokens)),
                        el('td', { className: 'num', 'data-tn-tip': fmtExact(r.amount) }, fmtMoney(r.amount, currencySymbol)),
                        el('td', { className: 'num', 'data-tn-tip': r.ratio > 0 ? fmtExact(r.ratio) : undefined }, r.ratio > 0 ? fmt(r.ratio) : '—'))
                    }))))
              : null),

            // ── 第四部分:每日费用消耗表 ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('dailyTitle')),
                  helpEl(t('dailyHint')))),
              el('div', { className: 'tn-daily-layout' },
                el('div', { className: 'tn-daily-side' },
                  el('div', { className: 'tn-calendar' },
              weekHeaders.map((w, i) => el('div', { className: 'tn-cal-head', key: 'h' + i }, w)),
              calCells.map((c, i) => {
                if (c === null) return el('div', { className: 'tn-cal-cell out', key: 'e' + i }, '')
                const dayKey = fmtDateLocal(c.ts)
                const info = c.inRange ? dailyMap.get(dayKey) : undefined
                const bg = (c.inRange && info && info.cost > 0)
                  ? 'rgba(79,140,255,' + (0.10 + 0.80 * (maxDailyCost > 0 ? Math.min(1, info.cost / maxDailyCost) : 0)).toFixed(3) + ')'
                  : 'transparent'
                const isToday = dayKey === todayKey
                return el('div', {
                  className: 'tn-cal-cell' + (c.inRange ? '' : ' out') + (isToday ? ' today' : ''),
                  key: 'd' + i,
                  style: { background: bg },
                  'data-tn-tip': c.inRange && info ? dayKey + ': ' + fmtMoney(info.cost, currencySymbol) + ' · ' + fmt(info.tokens) + ' ' + t('tokensUnit') : dayKey,
                  onMouseEnter: () => { if (c.inRange) setHoverDay(dayKey) },
                  onMouseLeave: () => setHoverDay(null),
                }, String(c.d))
              })),
                  focusInfo !== null && focusInfo !== undefined
                    ? el('div', { className: 'tn-block-note' },
                      '· ' + focusDay + ': ' + fmtMoney(focusInfo.cost, currencySymbol) + ' · ' + fmt(focusInfo.tokens) + ' ' + t('tokensUnit'))
                    : null,
                  el('p', { className: 'tn-block-note' }, t('dailyScrollHint'))),
                el('div', { className: 'tn-daily-scroll' },
              daily.map((d) => el('div', { className: 'tn-daily-day', key: d.date },
                el('div', { className: 'tn-daily-head' },
                  el('span', { className: 'tn-daily-date' }, d.date),
                  el('span', { className: 'tn-daily-total' }, fmtMoney(d.cost, currencySymbol) + ' · ' + fmt(d.tokens) + ' ' + t('tokensUnit'))),
                d.cost > 0
                  ? el('div', { className: 'tn-daily-stack' },
                    d.models.map((m, i) => el('div', {
                      className: 'tn-daily-seg',
                      key: chartIdOf(m) + '\u0000' + i,
                      style: { width: (d.cost > 0 ? (m.cost / d.cost) * 100 : 0) + '%', background: colorOf(m) },
                    })))
                  : null,
                d.models.map((m) => el('div', { className: 'tn-daily-model', key: chartIdOf(m) },
                  el('span', { className: 'tn-daily-dot', style: { background: colorOf(m) } }),
                  el('span', { className: 'tn-daily-model-name', 'data-tn-tip': m.model }, providerDisplayOf(dirList, m.key) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider)),
                  m.planWeighted ? el('span', { className: 'tn-badge weighted' }, t('weightedBadge')) : null,
                  m.pending ? el('span', { className: 'tn-badge pending' }, t('pendingBadge')) : null,
                  el('span', { 'data-tn-tip': fmtExact(m.tokens) }, fmt(m.tokens) + ' ' + t('tokensUnit')),
                  el('b', { 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currencySymbol))))))))))
          : null)
    }
