    // ── Token Plan 生效时间轴(v0.4.0-preview.3)────────────────────────────────
    // 横轴=时间,纵轴=有 Token Plan 属性的 Key;每个生效周期按 [start,end] 在对应
    // Key 行画成一张卡片。只读展示当前已保存的 plans(卡片信息:状态 / 订阅费 / 起止日期)。
    const CYCLE_TIMELINE_DAY = 86400000

    // 时间轴横向拖动平移：只在时间轴确实溢出容器时启用；卡片仍是点击编辑入口，不参与拖动。
    const timelinePanDrags = new WeakMap()
    function timelinePanOverflow(scroller) {
      return scroller.scrollWidth > scroller.clientWidth + 1
    }
    function timelinePanEnter(e) {
      const scroller = e.currentTarget
      if (e.pointerType === 'touch') return
      scroller.classList.toggle('is-pannable', timelinePanOverflow(scroller))
    }
    function timelinePanStart(e) {
      const scroller = e.currentTarget
      if (e.pointerType === 'touch' || e.button !== 0) return
      const target = e.target
      if (target && typeof target.closest === 'function' && target.closest('.tn-tl-card')) return
      if (!timelinePanOverflow(scroller)) {
        scroller.classList.remove('is-pannable')
        return
      }
      timelinePanDrags.set(scroller, { pointerId: e.pointerId, startX: e.clientX, startLeft: scroller.scrollLeft })
      scroller.classList.add('is-pannable', 'is-dragging')
      if (e.cancelable) e.preventDefault()
      try { scroller.setPointerCapture(e.pointerId) } catch (_) { /* 指针可能已在其它目标上结束 */ }
    }
    function timelinePanMove(e) {
      const scroller = e.currentTarget
      const drag = timelinePanDrags.get(scroller)
      if (!drag) {
        if (e.pointerType !== 'touch') scroller.classList.toggle('is-pannable', timelinePanOverflow(scroller))
        return
      }
      if (drag.pointerId !== e.pointerId) return
      const dx = e.clientX - drag.startX
      if (dx !== 0) scroller.scrollLeft = drag.startLeft - dx
      if (e.cancelable) e.preventDefault()
    }
    function timelinePanEnd(e) {
      const scroller = e.currentTarget
      const drag = timelinePanDrags.get(scroller)
      if (!drag || drag.pointerId !== e.pointerId) return
      timelinePanDrags.delete(scroller)
      scroller.classList.remove('is-dragging')
      try {
        if (typeof scroller.hasPointerCapture === 'function' && scroller.hasPointerCapture(e.pointerId)) {
          scroller.releasePointerCapture(e.pointerId)
        }
      } catch (_) { /* 指针已释放 */ }
    }

    function cycleTimelineCycleEnd(start, resetMode, periodDays) {
      if (resetMode === 'monthly') {
        const d = new Date(start)
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
      }
      const days = Number(periodDays) > 0 ? Number(periodDays) : 31
      return start + days * CYCLE_TIMELINE_DAY
    }

    // 时间轴左右各留两个自然月缓冲；按本地日历月移动并夹住月末日期，避免 1 月 31 日 +1 月跳到 3 月。
    function cycleTimelineShiftMonths(ms, months) {
      const d = new Date(ms)
      const day = d.getDate()
      d.setDate(1)
      d.setMonth(d.getMonth() + months)
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      d.setDate(Math.min(day, lastDay))
      return d.getTime()
    }

    function cycleTimelineOf(plans, providers, now) {
      const src = plans !== null && typeof plans === 'object' ? plans : {}
      const providerList = Array.isArray(providers) ? providers : []
      const currentNow = typeof now === 'number' && Number.isFinite(now) ? now : Date.now()
      const rows = []

      for (const key of Object.keys(src)) {
        const plan = src[key]
        if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) continue
        const windows = []
        const seen = new Set()
        const addWindow = (kind, tid, startRaw, endRaw, feeRaw) => {
          const start = Number(startRaw)
          if (!(start > 0)) return
          let end = Number(endRaw)
          if (!(end > start)) end = cycleTimelineCycleEnd(start, plan.resetMode, plan.periodDays)
          if (!(end > start)) return
          const rangeKey = start + '\u0000' + end
          if (seen.has(rangeKey)) return
          seen.add(rangeKey)
          windows.push({ id: kind + ':' + tid, kind, tid, start, end, fee: Math.max(0, Number(feeRaw) || 0) })
        }
        const cycleStart = Number(plan.cycleStart) > 0 ? Number(plan.cycleStart) : Number(plan.startAt)
        addWindow('current', 'current', cycleStart, plan.cycleEnd, plan.fee)
        if (plan.cycles !== null && typeof plan.cycles === 'object' && !Array.isArray(plan.cycles)) {
          for (const tid of Object.keys(plan.cycles)) {
            const c = plan.cycles[tid]
            if (c !== null && typeof c === 'object') addWindow('archived', tid, c.start, c.end, c.fee)
          }
        }
        if (plan.prevCycle !== null && typeof plan.prevCycle === 'object') {
          addWindow('archived', 'prev', plan.prevCycle.start, plan.prevCycle.end, plan.prevCycle.fee)
        }
        if (plan.enabled !== true && windows.length === 0) continue

        const currentWindow = windows.find((w) => w.kind === 'current')
        const expired = plan.enabled === true && plan.autoRenew !== true
          && currentWindow !== undefined && currentWindow.end <= currentNow
        for (const w of windows) {
          if (w.kind !== 'current') {
            w.variant = 'archived'
            w.badgeKey = 'cycleTimelineArchived'
          } else if (plan.enabled !== true) {
            w.variant = 'inactive'
            w.badgeKey = 'cycleTimelineInactive'
          } else if (expired) {
            w.variant = 'expired'
            w.badgeKey = 'cycleTimelineExpired'
          } else {
            w.variant = 'current'
            w.badgeKey = 'cycleTimelineCurrent'
          }
        }
        windows.sort((a, b) => a.start - b.start || a.end - b.end)

        const label = providerDisplayOf(providerList, key) || key
        const rowStatus = plan.enabled !== true ? 'inactive' : (expired ? 'expired' : 'active')
        rows.push({
          key,
          label,
          sub: label !== key ? key : '',
          status: rowStatus,
          statusKey: rowStatus === 'inactive' ? 'cycleTimelineInactive' : (rowStatus === 'expired' ? 'cycleTimelineExpired' : 'cycleTimelineActive'),
          windows,
        })
      }

      rows.sort((a, b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key))
      let dataMin = Infinity
      let dataMax = -Infinity
      let cycleCount = 0
      for (const row of rows) {
        for (const w of row.windows) {
          if (w.start < dataMin) dataMin = w.start
          if (w.end > dataMax) dataMax = w.end
          cycleCount += 1
        }
      }
      if (!(dataMax > dataMin)) {
        dataMin = currentNow - 14 * CYCLE_TIMELINE_DAY
        dataMax = currentNow + 14 * CYCLE_TIMELINE_DAY
      }
      // 时间轴范围 = 第一个 Token Plan 生效起点往前 2 个月 ~ 最后一个 Token Plan 失效终点往后 2 个月。
      // dataMin / dataMax 仍是旧版的默认可见区间：初次打开时将视口停在 dataMin ~ dataMax，
      // 左右两侧的缓冲月只有拖动时间轴后才进入视野。
      const min = cycleTimelineShiftMonths(dataMin, -2)
      const max = cycleTimelineShiftMonths(dataMax, 2)
      const span = max - min
      const dataSpan = dataMax - dataMin
      const dataFrac = span > 0 ? dataSpan / span : 1
      const leftFrac = span > 0 ? (dataMin - min) / span : 0
      const rightFrac = span > 0 ? (max - dataMax) / span : 0
      // 旧版的 5 个刻度仍严格落在 dataMin ~ dataMax，默认视口的日期 / 网格位置与之前完全一致；
      // 仅在左右缓冲月的两个新边界各补一个刻度（共 7 个），拖动到缓冲时才进入视野。
      const dataEndFrac = leftFrac + dataFrac
      const tickFracs = [0, leftFrac, leftFrac + dataFrac * 0.25, leftFrac + dataFrac * 0.5, leftFrac + dataFrac * 0.75, dataEndFrac, 1]
      const ticks = []
      for (const f of tickFracs) {
        if (ticks.some((tick) => Math.abs(tick.f - f) < 1e-9)) continue
        const at = min + span * f
        // 视口边界上的旧刻度仍沿用旧版的 start / end 对齐；缓冲月边界的标签也向内对齐。
        let align = 'center'
        if (Math.abs(f) < 1e-9 || Math.abs(f - leftFrac) < 1e-9) align = 'start'
        else if (Math.abs(f - 1) < 1e-9 || Math.abs(f - dataEndFrac) < 1e-9) align = 'end'
        ticks.push({
          f,
          pct: f * 100,
          align,
          label: span < 2 * CYCLE_TIMELINE_DAY ? fmtDateTime(at).slice(0, 16) : fmtDateLocal(at),
        })
      }
      const nowPct = currentNow >= min && currentNow <= max ? ((currentNow - min) / span) * 100 : null
      return { rows, cycleCount, min, max, span, ticks, nowPct, dataMin, dataMax, dataFrac, leftFrac, rightFrac }
    }

    // Token Plan 页回本卡片的周期切换：以当前草稿的周期窗口为准，最新在前；
    // 再从 analysis 对应周期窗口取 tokens / 官方按量金额，草稿改了窗口尚未保存时不误配旧数据。
    function planCycleViewsOf(key, plan, providers, now, planInfo) {
      if (plan === null || typeof plan !== 'object' || plan.enabled !== true) return []
      const row = cycleTimelineOf({ [key]: plan }, providers, now).rows.find((r) => r.key === key)
      if (row === undefined || row === null) return []
      const info = planInfo !== null && typeof planInfo === 'object' ? planInfo : null
      const statsByRange = new Map()
      const addStats = (start, end, tokens, cost) => {
        const s = Number(start)
        const e = Number(end)
        if (!(s > 0) || !(e > s)) return
        const rk = s + '\u0000' + e
        if (statsByRange.has(rk)) return
        statsByRange.set(rk, { tokens: Number(tokens) || 0, cost: Number(cost) || 0 })
      }
      if (info !== null) {
        addStats(info.cycleStart, info.cycleEnd, info.cycleTokens, info.cycleCost)
        for (const c of (Array.isArray(info.cycles) ? info.cycles : [])) addStats(c.start, c.end, c.tokens, c.cost)
        if (info.prevCycle) addStats(info.prevCycle.start, info.prevCycle.end, info.prevCycle.tokens, info.prevCycle.cost)
      }
      return row.windows
        .slice()
        .sort((a, b) => b.start - a.start || b.end - a.end)
        .map((w) => {
          const stat = info !== null && w.kind === 'current'
            ? { tokens: Number(info.cycleTokens) || 0, cost: Number(info.cycleCost) || 0 }
            : statsByRange.get(w.start + '\u0000' + w.end)
          return {
            ...w,
            tokens: stat !== undefined ? stat.tokens : null,
            cost: stat !== undefined ? stat.cost : null,
          }
        })
    }

    // 给时间轴每张周期卡片派生“已用 tokens”：启用中的 plan 直接用 analysis.keys[].plan
    // 的周期口径（当前 period / prevCycle / cycles.tokens，和回本卡片完全一致）；
    // 已停用 plan 不在 analysis 的 plan 口径里，回退为同日期的 daily 原始 tokens 求和。
    function cycleTimelineTokenCountsOf(analysis, timeline) {
      const counts = new Map()
      if (analysis === null || typeof analysis !== 'object' || timeline === null || typeof timeline !== 'object') return counts
      const planByKey = new Map()
      const keyRows = Array.isArray(analysis.keys) ? analysis.keys : []
      for (const row of keyRows) {
        if (row !== null && typeof row === 'object' && typeof row.key === 'string' && row.plan !== null && row.plan !== undefined) {
          planByKey.set(row.key, row.plan)
        }
      }
      const daily = Array.isArray(analysis.daily) ? analysis.daily : []
      const rows = Array.isArray(timeline.rows) ? timeline.rows : []
      for (const row of rows) {
        if (row === null || typeof row !== 'object' || typeof row.key !== 'string' || !Array.isArray(row.windows)) continue
        const plan = planByKey.get(row.key)
        for (const w of row.windows) {
          if (w === null || typeof w !== 'object') continue
          let tokens = null
          if (plan !== undefined) {
            if (w.kind === 'current' && plan.cycleStart === w.start && plan.cycleEnd === w.end && Number.isFinite(Number(plan.cycleTokens))) {
              tokens = Number(plan.cycleTokens)
            }
            if (tokens === null && plan.prevCycle && plan.prevCycle.start === w.start && plan.prevCycle.end === w.end && Number.isFinite(Number(plan.prevCycle.tokens))) {
              tokens = Number(plan.prevCycle.tokens)
            }
            if (tokens === null && Array.isArray(plan.cycles)) {
              const hit = plan.cycles.find((cycle) => cycle !== null && cycle !== undefined
                && cycle.start === w.start && cycle.end === w.end && Number.isFinite(Number(cycle.tokens)))
              if (hit) tokens = Number(hit.tokens)
            }
          }
          if (tokens === null) {
            // 停用 / 已合并来源 / 草稿改了边界时按本地日桶回退。同一日期区间内只取
            // 该 Key 的 tokens：启用 plan 优先周期加权部分，未启用 plan 取全部实际用量。
            const startDate = fmtDateLocal(w.start)
            const endDate = fmtDateLocal(w.end)
            let sum = 0
            for (const day of daily) {
              if (!day || typeof day.date !== 'string' || day.date < startDate || day.date > endDate) continue
              for (const m of (Array.isArray(day.models) ? day.models : [])) {
                if (!m || m.key !== row.key) continue
                const value = plan !== undefined
                  ? (m.planWeighted === true ? Number(m.weightedTokens !== undefined ? m.weightedTokens : m.tokens) : 0)
                  : Number(m.tokens)
                if (Number.isFinite(value) && value > 0) sum += value
              }
            }
            tokens = sum
          }
          counts.set(row.key + '\u0000' + w.id, tokens)
        }
      }
      return counts
    }

    function renderCycleTimeline(timeline, currency, onBack, onEdit, scrollRef) {
      const el = React.createElement
      // 只放大画布宽度来容纳左右缓冲月：保持旧版可见区间在默认视口里的像素宽度不变，
      // 多出来的宽度全部落在 dataMin 之前 / dataMax 之后的缓冲区间，供拖动平移。
      const canvasStyle = timeline.dataFrac > 0 && timeline.dataFrac < 1
        ? { width: 'calc(180px + max(100% - 180px, 580px) / ' + timeline.dataFrac.toFixed(10) + ')' }
        : undefined
      const header = el('header', { className: 'tn-tl-header', key: 'header' },
        el('div', { className: 'tn-tl-heading' },
          el('button', { type: 'button', className: 'tn-btn tn-tl-back', autoFocus: true, onClick: onBack }, '← ' + t('cycleEditorBack')),
          el('div', { className: 'tn-tl-titleblock' },
            el('p', { className: 'tn-tl-kicker' }, 'TOKEN PLAN'),
            el('h2', { className: 'tn-tl-title' }, t('cycleTimelineTitle')))),
        el('div', { className: 'tn-tl-headmeta' },
          el('span', { className: 'tn-tl-count' }, t('cycleTimelineSummary', { keys: timeline.rows.length, cycles: timeline.cycleCount })),
          el('div', { className: 'tn-tl-legend' },
            el('span', null, el('i', { className: 'tn-tl-swatch current' }), t('cycleTimelineCurrent')),
            el('span', null, el('i', { className: 'tn-tl-swatch archived' }), t('cycleTimelineArchived')))))
      const hint = el('p', { className: 'tn-tl-desc', key: 'hint' }, t('cycleTimelineHint'))
      if (timeline.rows.length === 0) {
        return [header, hint, el('div', { className: 'tn-tl-empty', key: 'empty' }, t('cycleTimelineEmpty'))]
      }

      const axisChildren = []
      for (let i = 0; i < timeline.ticks.length; i += 1) {
        const tick = timeline.ticks[i]
        axisChildren.push(el('span', { className: 'tn-tl-tick', key: 'tick' + i, style: { left: tick.pct + '%' } },
          el('i', { className: 'tn-tl-tick-mark' }),
          el('span', {
            className: 'tn-tl-tick-label',
            style: { transform: tick.align === 'start' ? 'none' : (tick.align === 'end' ? 'translateX(-100%)' : 'translateX(-50%)') },
          }, tick.label)))
      }
      if (timeline.nowPct !== null) {
        axisChildren.push(el('span', {
          className: 'tn-tl-now-label',
          key: 'now-label',
          style: {
            left: timeline.nowPct + '%',
            transform: timeline.nowPct > 86 ? 'translateX(-100%)' : (timeline.nowPct < 14 ? 'none' : 'translateX(-50%)'),
          },
        }, t('cycleTimelineNow')))
      }

      const grid = [
        el('div', { className: 'tn-tl-corner', key: 'corner' },
          el('span', { className: 'tn-tl-corner-key' }, t('cycleTimelineKeyAxis')),
          el('span', { className: 'tn-tl-corner-time' }, t('cycleTimelineTimeAxis') + ' →')),
        el('div', { className: 'tn-tl-axis', key: 'axis' }, axisChildren),
      ]
      for (let r = 0; r < timeline.rows.length; r += 1) {
        const row = timeline.rows[r]
        const lastClass = r === timeline.rows.length - 1 ? ' tn-tl-last' : ''
        grid.push(el('div', { className: 'tn-tl-key' + lastClass, key: 'key:' + row.key },
          el('span', { className: 'tn-tl-key-name', 'data-tn-tip': row.sub !== '' ? row.label + ' · ' + row.key : row.key }, row.label),
          row.sub !== '' ? el('span', { className: 'tn-tl-key-id', 'data-tn-tip': row.key }, row.sub) : null,
          el('span', { className: 'tn-plan-badge ' + (row.status === 'active' ? 'ok' : 'warn') + ' tn-tl-row-status' }, t(row.statusKey))))

        const laneChildren = []
        for (let i = 0; i < timeline.ticks.length; i += 1) {
          const tick = timeline.ticks[i]
          if (tick.pct > 0 && tick.pct < 100) laneChildren.push(el('span', { className: 'tn-tl-gridline', key: 'grid' + i, style: { left: tick.pct + '%' } }))
        }
        if (timeline.nowPct !== null) laneChildren.push(el('span', { className: 'tn-tl-now-line', key: 'now', style: { left: timeline.nowPct + '%' } }))
        if (row.windows.length === 0) laneChildren.push(el('span', { className: 'tn-tl-lane-empty', key: 'empty' }, t('cycleTimelineNoWindow')))
        for (let i = 0; i < row.windows.length; i += 1) {
          const w = row.windows[i]
          const leftPct = ((w.start - timeline.min) / timeline.span) * 100
          const rightPct = ((timeline.max - w.end) / timeline.span) * 100
          const tokenKnown = typeof w.tokensUsed === 'number' && Number.isFinite(w.tokensUsed)
          const tip = row.label + (row.sub !== '' ? ' (' + row.sub + ')' : '') + ' · ' + t(w.badgeKey)
            + ' · ' + fmtDateTime(w.start) + ' ~ ' + fmtDateTime(w.end) + ' · ' + t('planFee') + ' ' + fmtMoney(w.fee, currency)
            + (tokenKnown ? ' · ' + t('cycleTimelineTokensTip', { tokens: fmtExact(w.tokensUsed) }) : '')
          laneChildren.push(el('button', {
            type: 'button',
            className: 'tn-tl-card ' + w.variant + (timeline.editingId === w.id ? ' is-editing' : ''),
            key: w.id,
            'data-tn-tip': tip,
            'aria-label': tip,
            onClick: () => { if (typeof onEdit === 'function') onEdit(row, w) },
            style: {
              // 卡片边框必须落在与轴刻度相同的百分比坐标上；不能再为硬阴影留像素内缩，
              // 否则卡片会比真实周期窄一截，边界日也无法与首尾刻度 / 网格线对齐。
              left: leftPct.toFixed(4) + '%',
              right: Math.max(0, rightPct).toFixed(4) + '%',
            },
          },
            el('span', { className: 'tn-tl-card-top' },
              el('span', { className: 'tn-tl-card-status' }, t(w.badgeKey)),
              el('span', { className: 'tn-tl-card-fee' }, fmtMoney(w.fee, currency))),
            el('span', { className: 'tn-tl-card-usage' },
              el('span', { className: 'tn-tl-card-usage-label' }, t('cycleTimelineTokensUsed')),
              el('strong', { className: 'tn-tl-card-usage-count' }, tokenKnown ? fmt(w.tokensUsed) : (timeline.tokenStatus === 'error' ? '—' : '…')),
              el('span', { className: 'tn-tl-card-usage-unit' }, 'tokens')),
            el('span', { className: 'tn-tl-card-date' }, fmtDateLocal(w.start) + ' → ' + fmtDateLocal(w.end))))
        }
        grid.push(el('div', { className: 'tn-tl-lane' + lastClass, key: 'lane:' + row.key }, laneChildren))
      }
      return [header, hint, el('div', {
        className: 'tn-tl-scroll', key: 'scroll',
        ref: scrollRef,
        'data-tl-left-frac': timeline.leftFrac,
        onPointerEnter: timelinePanEnter,
        onPointerDown: timelinePanStart,
        onPointerMove: timelinePanMove,
        onPointerUp: timelinePanEnd,
        onPointerCancel: timelinePanEnd,
        onLostPointerCapture: timelinePanEnd,
      },
        el('div', { className: 'tn-timeline', role: 'group', 'aria-label': t('cycleTimelineTitle'), style: canvasStyle }, grid))]
    }

    function renderCycleTimelineEdit(edit, row, win, currency, busy, error, onChange, onSave, onCancel) {
      const el = React.createElement
      return el('section', { className: 'tn-tl-edit', key: 'edit:' + edit.key + ':' + edit.windowId, role: 'region', 'aria-label': t('cycleTimelineEditTitle') },
        el('div', { className: 'tn-tl-edit-head' },
          el('div', { className: 'tn-tl-edit-copy' },
            el('p', { className: 'tn-tl-kicker' }, t('cycleTimelineEditKicker')),
            el('h3', { className: 'tn-tl-edit-title' }, t('cycleTimelineEditTitle')),
            el('div', { className: 'tn-tl-edit-sub' },
              el('strong', { className: 'tn-tl-edit-key', 'data-tn-tip': row.sub !== '' ? row.label + ' · ' + row.key : row.key }, row.label),
              row.sub !== '' ? el('span', { className: 'tn-tl-key-id', 'data-tn-tip': row.key }, row.sub) : null,
              el('span', { className: 'tn-plan-badge ' + (win.variant === 'archived' ? 'ok' : 'warn') }, t(win.badgeKey)))),
          el('span', { className: 'tn-tl-edit-amount' }, fmtMoney(win.fee, currency))),
        el('p', { className: 'tn-tl-edit-hint' }, t('cycleTimelineEditHint')),
        el('div', { className: 'tn-tl-edit-fields' },
          el('label', { className: 'tn-price-field tn-tl-edit-field' },
            el('span', null, t('cycleStartLabel')),
            el('input', {
              className: 'tn-input tn-num-input', type: 'datetime-local', autoFocus: true, value: edit.start,
              onChange: (e) => onChange('start', e.target.value),
            })),
          el('label', { className: 'tn-price-field tn-tl-edit-field' },
            el('span', null, t('cycleEndLabel')),
            el('input', {
              className: 'tn-input tn-num-input', type: 'datetime-local', value: edit.end,
              onChange: (e) => onChange('end', e.target.value),
            })),
          el('label', { className: 'tn-price-field tn-tl-edit-field tn-tl-edit-fee' },
            el('span', null, t('cycleFeeLabel')),
            el('input', {
              className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any', value: edit.fee,
              onChange: (e) => onChange('fee', e.target.value),
            }))),
        error ? el('p', { className: 'tn-err', role: 'alert' }, error) : null,
        el('div', { className: 'tn-tl-edit-actions' },
          el('button', { type: 'button', className: 'tn-btn', disabled: busy, onClick: onSave }, busy ? t('cycleTimelineEditBusy') : t('cycleTimelineEditSave')),
          el('button', { type: 'button', className: 'tn-btn', disabled: busy, onClick: onCancel }, t('cancel'))))
    }

    function cycleTimelineHeatDays(row, now) {
      const windows = row !== null && row !== undefined && Array.isArray(row.windows) ? row.windows : []
      if (windows.length === 0) return { days: [], start: 0, end: 0, spanEnd: 0 }
      let min = Infinity
      let max = -Infinity
      for (const w of windows) {
        if (w.start < min) min = w.start
        if (w.end > max) max = w.end
      }
      const currentNow = typeof now === 'number' && Number.isFinite(now) ? now : Date.now()
      const capped = Math.min(max, currentNow)
      if (!(capped > min)) return { days: [], start: min, end: capped, spanEnd: max }
      const cursor = new Date(min)
      cursor.setHours(0, 0, 0, 0)
      const last = new Date(capped)
      last.setHours(0, 0, 0, 0)
      const days = []
      let guard = 0
      while (cursor.getTime() <= last.getTime() && guard < 3700) {
        days.push({ date: fmtDateLocal(cursor.getTime()), ts: cursor.getTime() })
        cursor.setDate(cursor.getDate() + 1)
        guard += 1
      }
      return { days, start: min, end: capped, spanEnd: max }
    }

    function heatAlphaOf(ratio) {
      if (!(ratio > 0)) return 0
      return 0.12 + 0.74 * Math.sqrt(Math.min(1, ratio))
    }

    function cycleTimelineHeatOf(daily, key) {
      const buckets = {}
      let maxTokens = 0
      let totalTokens = 0
      let totalCost = 0
      let activeDays = 0
      for (const day of (Array.isArray(daily) ? daily : [])) {
        let tokens = 0
        let cost = 0
        const models = day && Array.isArray(day.models) ? day.models : []
        for (const m of models) {
          if (m === null || m === undefined || m.key !== key || m.planWeighted !== true) continue
          // 同一 (Key·模型) 在同一天可能既有周期内加权用量、又有周期外普通用量:
          // tokens/cost 是当天合计,不能当作纯加权值;优先读分析层单独累计的加权部分。
          tokens += Number(m.weightedTokens ?? m.tokens) || 0
          cost += Number(m.weightedCost ?? m.cost) || 0
        }
        if (!(tokens > 0 || cost > 0)) continue
        buckets[day.date] = { tokens, cost }
        if (tokens > maxTokens) maxTokens = tokens
        totalTokens += tokens
        totalCost += cost
        activeDays += 1
      }
      return { days: buckets, maxTokens, totalTokens, totalCost, activeDays }
    }

    function renderCycleTimelineHeat(row, heat, currency, range, selectedDate, onPickDay) {
      const el = React.createElement
      const days = range !== null && range !== undefined && Array.isArray(range.days) ? range.days : []
      const rangeLabel = range !== null && range !== undefined && range.start > 0
        ? fmtDateLocal(range.start) + ' → ' + fmtDateLocal(range.spanEnd)
        : ''
      const ariaLabel = row.label + ' · ' + t('cycleTimelineHeatTitle') + (rangeLabel !== '' ? ' · ' + rangeLabel : '')
      const buckets = heat.days !== null && typeof heat.days === 'object' ? heat.days : {}
      const steps = [0.25, 0.5, 0.75, 1].map((ratio, i) => el('i', {
        key: i, className: 'tn-tl-heat-step',
        style: { background: 'rgba(36,81,216,' + heatAlphaOf(ratio).toFixed(2) + ')' },
      }))
      const legend = el('div', { className: 'tn-tl-heat-legend' },
        el('span', null, t('cycleTimelineHeatLow')),
        el('i', { className: 'tn-tl-heat-step is-zero' }),
        steps,
        el('span', null, t('cycleTimelineHeatHigh')))

      let body = null
      if (days.length === 0) {
        // 计划窗口尚未开始(没有已过去的日期)时不会发起查询;此时不能停在加载中。
        body = el('div', { className: 'tn-tl-heat-loading' }, t('cycleTimelineHeatEmpty'))
      } else if (heat.status === 'loading' || heat.status === 'idle' || heat.key !== row.key) {
        body = el('div', { className: 'tn-tl-heat-loading' }, t('cycleTimelineHeatLoading'))
      } else if (heat.status === 'error') {
        body = el('p', { className: 'tn-err', role: 'alert' }, t('error', { error: heat.error || '' }))
      } else {
        const cells = days.map((day) => {
          const stat = buckets[day.date] || { tokens: 0, cost: 0 }
          const ratio = heat.maxTokens > 0 ? stat.tokens / heat.maxTokens : 0
          const alpha = heatAlphaOf(ratio)
          const tip = t('cycleTimelineHeatTip', { date: day.date, tokens: fmt(stat.tokens), cost: fmtMoney(stat.cost, currency) })
          const selected = selectedDate === day.date
          return el('button', {
            type: 'button',
            className: 'tn-tl-day' + (stat.tokens > 0 ? ' has-usage' : '') + (selected ? ' is-selected' : ''),
            key: day.date,
            'data-tn-tip': tip,
            'aria-label': tip,
            'aria-pressed': selected,
            onClick: () => { if (typeof onPickDay === 'function') onPickDay(day.date) },
            style: stat.tokens > 0 ? { background: 'rgba(36,81,216,' + alpha.toFixed(2) + ')' } : undefined,
          })
        })
        const selected = typeof selectedDate === 'string' && selectedDate !== ''
        const dayStat = selected ? (buckets[selectedDate] || { tokens: 0, cost: 0 }) : null
        const share = selected && heat.totalTokens > 0 ? (dayStat.tokens / heat.totalTokens) * 100 : 0
        body = el('div', { className: 'tn-tl-heat-ready' },
          el('div', { className: 'tn-tl-heat-days-scroll' },
            el('div', {
              className: 'tn-tl-heat-days',
              style: { gridTemplateColumns: 'repeat(' + days.length + ', minmax(18px, 30px))' },
            }, cells)),
          selected
            ? el('div', { className: 'tn-tl-heat-summary', key: 'day:' + selectedDate },
              el('div', { className: 'tn-tl-heat-stat is-day' },
                el('span', null, t('cycleTimelineHeatDayTokens') + ' · ' + selectedDate),
                el('strong', { 'data-tn-tip': fmtExact(dayStat.tokens) }, fmt(dayStat.tokens)),
                el('span', { className: 'tn-tl-heat-stat-sub' }, t('cycleTimelineHeatPeriodTotal') + ' ' + fmt(heat.totalTokens))),
              el('div', { className: 'tn-tl-heat-stat is-day' },
                el('span', null, t('cycleTimelineHeatDayCost')),
                el('strong', { 'data-tn-tip': fmtExact(dayStat.cost) }, fmtMoney(dayStat.cost, currency)),
                el('span', { className: 'tn-tl-heat-stat-sub' }, t('cycleTimelineHeatPeriodTotal') + ' ' + fmtMoney(heat.totalCost, currency))),
              el('div', { className: 'tn-tl-heat-stat is-day' },
                el('span', null, t('cycleTimelineHeatDayShare')),
                el('strong', null, share.toFixed(1) + '%'),
                el('span', { className: 'tn-tl-heat-stat-sub' }, t('cycleTimelineHeatDaysWithUsage', { days: fmt(heat.activeDays) }))))
            : el('div', { className: 'tn-tl-heat-summary', key: 'total' },
              el('div', { className: 'tn-tl-heat-stat' },
                el('span', null, t('cycleTimelineHeatTotalTokens')),
                el('strong', { 'data-tn-tip': fmtExact(heat.totalTokens) }, fmt(heat.totalTokens))),
              el('div', { className: 'tn-tl-heat-stat' },
                el('span', null, t('cycleTimelineHeatTotalCost')),
                el('strong', { 'data-tn-tip': fmtExact(heat.totalCost) }, fmtMoney(heat.totalCost, currency))),
              el('div', { className: 'tn-tl-heat-stat' },
                el('span', null, t('cycleTimelineHeatActiveDays')),
                el('strong', null, fmt(heat.activeDays)))))
      }
      return el('section', { className: 'tn-tl-heat', key: 'heat:' + row.key, 'aria-label': ariaLabel },
        body,
        el('div', { className: 'tn-tl-heat-foot' },
          el('p', { className: 'tn-tl-edit-hint' }, t('cycleTimelineHeatHint')),
          legend))
    }

