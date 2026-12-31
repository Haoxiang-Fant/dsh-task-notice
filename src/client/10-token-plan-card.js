    function TokenPlanKeyManageSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [draft, setDraft] = useClientDraft('plans:draft', null) // { plans }
      const [enumData, setEnumData] = React.useState(null) // 全量消耗(进度/换算)
      const [planInfoByKey, setPlanInfoByKey] = React.useState(() => new Map()) // Token Plan 回本:Key → analysis plan(含当前与历史周期)
      const [cyclePick, setCyclePick] = React.useState({}) // Key → 选中的周期 id；缺省显示当前周期
      const [dir, setDir] = React.useState(null) // Provider 目录
      // 0.3.14:合并选择、提示
      const [mergeKeep, setMergeKeep] = React.useState('')
      const [mergeDrop, setMergeDrop] = React.useState('')
      const [mergeOpen, setMergeOpen] = React.useState(false)
      // 0.4.0-preview.3:合并面板收起时先保留一帧内容播完折叠过渡,结束后再卸载
      const [mergeClosing, setMergeClosing] = React.useState(false)
      const mergeTimerRef = React.useRef(null)
      React.useEffect(() => () => {
        if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current)
      }, [])
      const [notice, setNotice] = React.useState(null)
      const [saveErr, setSaveErr] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [deleteConfirm, setDeleteConfirm] = React.useState(null) // { key, label }
      const [deleteBusy, setDeleteBusy] = React.useState(false)
      const [deleteErr, setDeleteErr] = React.useState(null)
      const deleteTriggerRef = React.useRef(null)
      const deleteCancelRef = React.useRef(null)
      const deleteDialogRef = React.useRef(null)
      const externalRevisionRef = React.useRef(props.externalRevision || 0)
      React.useEffect(() => {
        const revision = props.externalRevision || 0
        if (revision !== externalRevisionRef.current) {
          externalRevisionRef.current = revision
          setDraft(null)
          setDeleteConfirm(null)
          setDeleteErr(null)
        }
      }, [props.externalRevision])

      // 套餐 / 价格保存后重算回本数据;与使用分析页采用同一套 priceSignature。
      const paybackSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      const load = React.useCallback(() => {
        let alive = true
        api.getUsageStats(0, Date.now()).then((res) => {
          if (!alive) return
          if (res && typeof res === 'object' && res.ok === true && res.value) setEnumData(res.value)
        }).catch(() => { /* 账目不可用仅影响进度显示 */ })
        // 回本唯一口径:直接复用使用分析的当前周期官方按量成本,不再累计该 Key 的全部历史金额。
        if (typeof api.getUsageAnalysis === 'function') {
          api.getUsageAnalysis(0, Date.now()).then((res) => {
            if (!alive) return
            if (res && typeof res === 'object' && res.ok === true && res.value) {
              const next = new Map()
              for (const row of (Array.isArray(res.value.keys) ? res.value.keys : [])) {
                if (row && row.plan && typeof row.key === 'string') next.set(row.key, row.plan)
              }
              setPlanInfoByKey(next)
            }
          }).catch(() => { /* 分析不可用时保留上次回本数据 */ })
        }
        if (typeof api.hasProviderDirectory === 'function' && api.hasProviderDirectory()) {
          api.getProviderDirectory().then((value) => {
            if (!alive) return
            if (value && Array.isArray(value.list)) setDir(value.list)
          }).catch(() => { /* 目录不可用时回退 config.providers */ })
        }
        return () => { alive = false }
      }, [api, props.refreshKey || 0, paybackSignature])
      React.useEffect(load, [load])

      const cfgPlans = (snap.config && snap.config.plans) || {}
      const planDraft = draft ? draft.plans : cfgPlans
      const basePlans = snap.config && snap.config.plans
      // 周期编辑器需要看到草稿里的最新起止/费用,否则第一次「确定」后再编辑会回退。
      React.useEffect(() => {
        if (typeof props.onPlanDraftChange === 'function') props.onPlanDraftChange(draft ? draft.plans : null)
      }, [draft, props.onPlanDraftChange])
      const patchPlans = (mutate) => {
        setDraft((prev) => {
          const base = prev ? { plans: deepClone(prev.plans) } : { plans: deepClone(basePlans || {}) }
          mutate(base)
          return base
        })
      }
      // 2026-12-18:周期间编辑器里的「确定」经此桥只修改草稿;真正落盘只走左下角「保存更改」。
      React.useEffect(() => {
        const bridge = props.draftBridge
        if (!bridge || typeof bridge !== 'object') return undefined
        const patchTimeline = (p) => {
          if (!p || typeof p.key !== 'string') return
          patchPlans((b) => {
            const target = b.plans[p.key]
            if (!target || typeof target !== 'object') return
            if (p.kind === 'current') {
              target.cycleStart = p.start
              target.cycleEnd = p.end
              target.fee = p.fee
            } else if (p.tid === 'prev') {
              if (target.prevCycle && typeof target.prevCycle === 'object') {
                target.prevCycle = { ...target.prevCycle, start: p.start, end: p.end, fee: p.fee }
              }
            } else {
              const old = target.cycles && typeof target.cycles === 'object' ? target.cycles[p.tid] : null
              if (old && typeof old === 'object') {
                const oldStart = Number(old.start)
                const oldEnd = Number(old.end)
                target.cycles[p.tid] = { ...old, start: p.start, end: p.end, fee: p.fee }
                if (target.prevCycle && typeof target.prevCycle === 'object'
                  && Number(target.prevCycle.start) === oldStart && Number(target.prevCycle.end) === oldEnd) {
                  target.prevCycle = { ...target.prevCycle, start: p.start, end: p.end, fee: p.fee }
                }
              }
            }
          })
        }
        bridge.current = { patchTimeline }
        return () => { if (bridge.current && bridge.current.patchTimeline === patchTimeline) bridge.current = null }
      })

      // Key 行身份 = Provider ID(目录 ∪ 消耗记录 ∪ 已有计划键)
      const providersCfg = (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : []
      const dirList = dir || providersCfg
      const keySet = new Set()
      for (const p of dirList) if (p && typeof p.id === 'string' && p.id !== '') keySet.add(p.id)
      for (const row of (Array.isArray(enumData && enumData.keys) ? enumData.keys : [])) if (row && typeof row.key === 'string' && row.key !== '') keySet.add(row.key)
      for (const k of Object.keys(cfgPlans)) if (k !== '') keySet.add(k)
      const keys = [...keySet].sort((a, b) => {
        const na = providerDisplayOf(dirList, a)
        const nb = providerDisplayOf(dirList, b)
        return na.localeCompare(nb) || a.localeCompare(b)
      })
      const usageRowOf = new Map((Array.isArray(enumData && enumData.keys) ? enumData.keys : []).map((r) => [r.key, r]))
      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'

      const onSavePlans = async () => {
        if (draft === null) return
        const snapshot = draft
        setSaveErr(null)
        try {
          await api.updateConfig({ plans: sanitizePlansWire(snapshot.plans) })
          setDraft((prev) => (prev === snapshot ? null : prev))
        } catch (err) {
          const message = String(err && err.message ? err.message : err)
          setSaveErr(message)
          console.error('[dsh-task-notice] Token Plan 保存失败: ' + message)
        }
      }
      // 0.3.8:向设置页容器登记 Token Plan 草稿(悬浮保存按钮 / 切换选项卡 / 退出确认共用)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('plans', draft !== null, onSavePlans)
      })
      const openDeleteConfirm = (key, trigger) => {
        deleteTriggerRef.current = trigger !== undefined ? trigger : null
        setDeleteErr(null)
        setDeleteConfirm({ key, label: providerDisplayOf(dirList, key) || key })
      }
      const closeDeleteConfirm = () => {
        if (deleteBusy) return
        setDeleteConfirm(null)
        setDeleteErr(null)
        const trigger = deleteTriggerRef.current
        deleteTriggerRef.current = null
        if (trigger && typeof trigger.focus === 'function'
          && (typeof document === 'undefined' || typeof document.contains !== 'function' || document.contains(trigger))) {
          try { trigger.focus() } catch { /* ignore */ }
        }
      }
      const confirmDeletePlanAttr = async () => {
        const target = deleteConfirm
        if (target === null || deleteBusy) return
        setDeleteBusy(true)
        setDeleteErr(null)
        try {
          const baseForDelete = draft !== null ? planDraft : cfgPlans
          const next = { ...baseForDelete }
          delete next[target.key]
          await api.updateConfig({ plans: sanitizePlansWire(next) })
          setDraft((prev) => (prev === draft ? null : prev))
          setDeleteConfirm(null)
          deleteTriggerRef.current = null
          setNotice(t('planAttrDeleted', { key: target.label }))
        } catch (err) {
          setDeleteErr(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setDeleteBusy(false)
        }
      }
      // 删除确认:Esc 关闭、Tab 留在弹窗内;忙碌时不响应关闭,避免请求中状态丢失。
      const deleteConfirmKey = deleteConfirm !== null ? deleteConfirm.key : ''
      React.useEffect(() => {
        if (deleteConfirm === null) return undefined
        const onKeyDown = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (!deleteBusy) closeDeleteConfirm()
            return
          }
          if (e.key !== 'Tab') return
          const root = deleteDialogRef.current
          if (!root || typeof root.querySelectorAll !== 'function') return
          const items = Array.from(root.querySelectorAll('button:not([disabled])'))
          if (items.length === 0) return
          const first = items[0]
          const last = items[items.length - 1]
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault()
            last.focus()
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
        // closeDeleteConfirm 使用本轮渲染的值；deleteBusy 变化时重建监听即可。
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [deleteConfirm, deleteBusy])
      React.useEffect(() => {
        if (deleteConfirmKey === '') return undefined
        const timer = setTimeout(() => {
          const node = deleteCancelRef.current
          if (node && typeof node.focus === 'function') {
            try { node.focus() } catch { /* ignore */ }
          }
        }, 0)
        return () => clearTimeout(timer)
      }, [deleteConfirmKey])
      // ── 0.3.14:连续订阅 / 手动续费 / 订阅合并 / 周期编辑 ──────────
      const planKeys = keys.filter((k) => { const p = planDraft[k]; return p && p.enabled === true })
      const nowMs = Date.now()
      const isExpiredPlan = (p) => !!(p && p.enabled === true && p.autoRenew !== true && Number(p.cycleEnd) > 0 && nowMs > Number(p.cycleEnd))
      const switchPlan = (key, checked) => {
        patchPlans((b) => {
          if (!b.plans[key]) b.plans[key] = { enabled: false, fee: 0, credits: 0, startAt: 0, periodDays: 31, resetMode: 'days' }
          const target = b.plans[key]
          target.enabled = checked
          if (checked && !(target.startAt > 0)) target.startAt = Date.now()
          if (checked && !(target.periodDays > 0)) target.periodDays = 31
          if (checked && target.resetMode !== 'monthly') target.resetMode = 'days'
        })
      }
      const closeMerge = () => {
        setMergeOpen(false)
        setMergeClosing(true)
        if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current)
        mergeTimerRef.current = setTimeout(() => {
          mergeTimerRef.current = null
          setMergeClosing(false)
        }, 240)
      }
      const toggleMerge = () => {
        if (mergeOpen) { closeMerge(); return }
        if (mergeTimerRef.current) { clearTimeout(mergeTimerRef.current); mergeTimerRef.current = null }
        setMergeClosing(false)
        setMergeOpen(true)
      }
      const onRenew = async (key) => {
        if (!(typeof api.hasRenewPlanCycle === 'function' && api.hasRenewPlanCycle())) { setNotice(t('planRenewUnavailable')); return }
        if (!window.confirm(t('planRenewNowConfirm'))) return
        setBusy(true)
        try {
          // 续费是即时动作:先把当前草稿保存掉再续费,避免续费回包后把用户输入静默清空。
          if (draft !== null) {
            const snapshot = draft
            await api.updateConfig({ plans: sanitizePlansWire(snapshot.plans) })
            setDraft((prev) => (prev === snapshot ? null : prev))
          }
          await api.renewPlanCycle(key, false, 0, Date.now())
          if (typeof api.reload === 'function') await api.reload()
          setDraft((prev) => (prev === draft ? null : prev))
          setNotice(t('planRenewDone', { key: providerDisplayOf(dirList, key) }))
        } catch (err) {
          setNotice(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setBusy(false)
        }
      }
      const onMerge = async () => {
        if (!mergeKeep || !mergeDrop || mergeKeep === mergeDrop) { setNotice(t('planMergeNeedBoth')); return }
        const keep = planDraft[mergeKeep]
        const drop = planDraft[mergeDrop]
        if (!keep || keep.enabled !== true || !drop || drop.enabled !== true) { setNotice(t('planMergeNeedPlan')); return }
        if (!window.confirm(t('planMergeConfirm', { keep: providerDisplayOf(dirList, mergeKeep), drop: providerDisplayOf(dirList, mergeDrop) }))) return
        setBusy(true)
        try {
          const next = mergePlanForKeep(planDraft, mergeKeep, mergeDrop)
          await api.updateConfig({ plans: next })
          if (typeof api.reload === 'function') await api.reload()
          setDraft((prev) => (prev === draft ? null : prev))
          setMergeDrop('')
          closeMerge()
          setNotice(t('planMergeDone'))
        } catch (err) {
          setNotice(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setBusy(false)
        }
      }
      const configuredKeys = keys.filter((k) => planDraft[k] !== null && planDraft[k] !== undefined)
      const idleKeys = keys.filter((k) => planDraft[k] === null || planDraft[k] === undefined)
      const metaOf = (key, label) => {
        const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
        const keyEnv = dirHit && typeof dirHit.keyEnv === 'string' ? dirHit.keyEnv : ''
        const bits = [key]
        if (keyEnv !== '' && keyEnv !== key && keyEnv !== label.main && bits.indexOf(keyEnv) === -1) bits.push(keyEnv)
        return bits.join(' · ')
      }
      const renderSwitch = (checked, ariaLabel, onChange, text) => el('label', { className: 'tn-pm-switch' },
        el('input', { type: 'checkbox', role: 'switch', checked: checked, 'aria-label': ariaLabel, onChange: (e) => onChange(e.target.checked) }),
        el('span', { className: 'tn-pm-switch-track', 'aria-hidden': true }, el('span', { className: 'tn-pm-switch-thumb' })),
        text ? el('span', { className: 'tn-pm-switch-label' }, text) : null)
      const renderConfigured = (key) => {
        const plan = planDraft[key]
        const enabled = plan.enabled === true
        const fee = Number(plan.fee) || 0
        const credits = Number(plan.credits) || 0
        const usage = usageRowOf.get(key)
        const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
        const label = providerRowLabel({ key, provider: key, providerName: providerDisplayOf(dirList, key), keyEnv: dirHit && dirHit.keyEnv ? dirHit.keyEnv : '' }, dirList)
        const meta = metaOf(key, label)
        const expired = enabled && isExpiredPlan(plan)
        const cycles = planCycleViewsOf(key, plan, dirList, nowMs, planInfoByKey.get(key) || null)
        const pickedId = cyclePick[key]
        let cycleIndex = typeof pickedId === 'string' && pickedId !== '' ? cycles.findIndex((c) => c.id === pickedId) : -1
        if (cycleIndex < 0) cycleIndex = 0
        const activeCycle = cycles[cycleIndex] || null
        const cycleIsCurrent = activeCycle === null || activeCycle.kind === 'current'
        const paybackFee = activeCycle !== null ? Number(activeCycle.fee) || 0 : fee
        const hasPayback = activeCycle !== null && activeCycle.cost !== null && activeCycle.cost !== undefined
        const paybackCost = hasPayback ? Number(activeCycle.cost) || 0 : 0
        const brokenEven = !!(enabled && hasPayback && paybackFee > 0 && paybackCost >= paybackFee - 1e-9)
        const pct = (enabled && paybackFee > 0) ? Math.min(100, Math.max(0, (paybackCost / paybackFee) * 100)) : 0
        const usageTokens = usage ? usage.cacheIn + usage.cacheOut + usage.output + usage.cacheWrite + usage.reasoning : 0
        const creditRate = credits > 0 && usageTokens > 0 ? Math.round(usageTokens / credits) : null
        const selectCycleAt = (index) => {
          const target = cycles[index]
          if (target === undefined) return
          setCyclePick((prev) => (prev[key] === target.id ? prev : { ...prev, [key]: target.id }))
        }
        const head = el('div', { className: 'tn-pm-card-head' },
          el('div', { className: 'tn-pm-ident' },
            el('div', { className: 'tn-pm-name-row' }, el('span', { className: 'tn-pm-name' }, label.main)),
            el('div', { className: 'tn-pm-meta' }, meta)),
          renderSwitch(enabled, t('planToggle') + ': ' + label.main, (checked) => switchPlan(key, checked), enabled ? t('planStateEnabled') : t('planStatePaused')))
        if (!enabled) {
          return el('article', { className: 'tn-pm-card is-paused', key },
            head,
            el('div', { className: 'tn-pm-paused' },
              el('div', { className: 'tn-pm-paused-copy' },
                el('strong', null, t('planInactiveBadge')),
                el('p', null, t('planInactiveHint'))),
              el('button', {
                className: 'tn-btn tn-pm-delete-btn', disabled: busy,
                onClick: (e) => openDeleteConfirm(key, e.currentTarget),
              }, t('planAttrDeleteAction'))))
        }
        let badgeClass = 'tn-pm-badge muted'
        let badgeText = t('planPaybackUnavailableBadge')
        if (!(paybackFee > 0)) {
          badgeClass = 'tn-pm-badge muted'
          badgeText = t('planFreeBadge')
        } else if (hasPayback) {
          badgeClass = brokenEven ? 'tn-pm-badge ok' : 'tn-pm-badge warn'
          badgeText = brokenEven ? t('brokenEven') : t('notBrokenEven')
        }
        const paynote = paybackFee <= 0
          ? t('planFreeHint')
          : (!hasPayback
              ? t('planPaybackUnavailable')
              : (brokenEven
                  ? t('planExceededFee', { amount: fmtMoney(paybackCost - paybackFee, currency) })
                  : t('planNeedMore', { amount: fmtMoney(paybackFee - paybackCost, currency) })))
        const inputProps = (value, onChange) => ({
          className: 'tn-pm-input tn-num-input',
          value: value !== undefined && value !== null && value !== '' ? String(value) : '',
          onChange,
        })
        const fields = el('div', { className: 'tn-pm-fields' },
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planFee')),
            el('span', { className: 'tn-pm-input-wrap' },
              el('span', { className: 'tn-pm-affix', 'aria-hidden': true }, currency),
              el('input', { ...inputProps(plan.fee, (e) => patchPlans((b) => { b.plans[key].fee = e.target.value })), type: 'number', min: 0, step: 'any', placeholder: '0' }))),
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planCredits')),
            el('input', { ...inputProps(plan.credits, (e) => patchPlans((b) => { b.plans[key].credits = e.target.value })), type: 'number', min: 0, step: 'any', placeholder: '0' })),
          el('label', { className: 'tn-pm-field tn-pm-field-wide' },
            el('span', { className: 'tn-pm-field-label' }, t('planStartAtLabel')),
            el('input', {
              ...inputProps(plan.startAt > 0 ? localInputValue(new Date(plan.startAt)) : localInputValue(new Date()), (e) => patchPlans((b) => {
                const v = new Date(e.target.value).getTime()
                b.plans[key].startAt = Number.isFinite(v) ? v : Date.now()
              })),
              type: 'datetime-local',
            })),
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planValidityLabel')),
            el('input', {
              ...inputProps(plan.periodDays !== undefined && plan.periodDays !== null && plan.periodDays !== '' ? plan.periodDays : 31, (e) => patchPlans((b) => { b.plans[key].periodDays = e.target.value })),
              type: 'number', min: 1, max: 3650, step: 1, disabled: plan.resetMode === 'monthly',
            })),
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planResetModeLabel')),
            el('select', {
              className: 'tn-pm-input tn-pm-select',
              value: plan.resetMode === 'monthly' ? 'monthly' : 'days',
              onChange: (e) => patchPlans((b) => { b.plans[key].resetMode = e.target.value }),
            },
              el('option', { value: 'days' }, t('planResetModeDays')),
              el('option', { value: 'monthly' }, t('planResetModeMonthly')))))
        return el('article', { className: 'tn-pm-card', key },
          head,
          expired
            ? el('div', { className: 'tn-pm-alert' },
                el('div', { className: 'tn-pm-alert-copy' },
                  el('strong', null, t('planExpiredBadge')),
                  el('p', null, t('planExpiredHintShort'))),
                el('button', { className: 'tn-btn', disabled: busy, onClick: () => { void onRenew(key) } }, t('planRenewNow')))
            : null,
          el('div', { className: 'tn-pm-body' },
            el('div', { className: 'tn-pm-config' },
              fields,
              el('label', { className: 'tn-pm-renew' },
                el('span', { className: 'tn-pm-renew-copy' },
                  el('strong', null, t('planAutoRenew')),
                  el('small', null, t('planAutoRenewDesc'))),
                el('span', { className: 'tn-pm-switch' },
                  el('input', {
                    type: 'checkbox', role: 'switch', checked: plan.autoRenew === true, 'aria-label': t('planAutoRenew'),
                    onChange: (e) => patchPlans((b) => { b.plans[key].autoRenew = e.target.checked }),
                  }),
                  el('span', { className: 'tn-pm-switch-track', 'aria-hidden': true }, el('span', { className: 'tn-pm-switch-thumb' })))),
              plan.nextPlan
                ? el('div', { className: 'tn-pm-next' }, t('planNextPlan', {
                    fee: fmtMoney(Number(plan.nextPlan.fee) || 0, currency),
                    days: fmt(Number(plan.nextPlan.periodDays) || 31),
                  }))
                : null,
              el('div', { className: 'tn-pm-actions' },
                el('button', {
                  className: 'tn-btn tn-pm-delete-btn', disabled: busy,
                  onClick: (e) => openDeleteConfirm(key, e.currentTarget),
                }, t('planAttrDeleteAction')))),
            el('aside', { className: 'tn-pm-payback' },
              el('div', { className: 'tn-pm-payhead' },
                el('span', { className: 'tn-pm-pay-title' }, t('breakevenTitle')),
                el('span', { className: badgeClass }, badgeText)),
              cycles.length > 0
                ? el('div', { className: 'tn-pm-cyclebar', role: 'group', 'aria-label': t('cycleRange') },
                    el('button', {
                      className: 'tn-btn tn-pm-cycle-btn', type: 'button',
                      disabled: cycleIndex >= cycles.length - 1,
                      'aria-label': t('planCycleNavPrev') + ': ' + label.main,
                      onClick: () => selectCycleAt(cycleIndex + 1),
                    }, '← ' + t('planCycleNavPrev')),
                    el('div', { className: 'tn-pm-cyclepos', 'aria-live': 'polite' },
                      el('strong', null, activeCycle === null || activeCycle.kind === 'current'
                        ? t('cycleRange')
                        : (cycleIndex === 1 ? t('planCycleNavPrev') : t('planCycleNavArchived'))),
                      activeCycle !== null && activeCycle !== undefined
                        ? el('span', null, fmtDateLocal(activeCycle.start) + ' → ' + fmtDateLocal(activeCycle.end))
                        : null),
                    el('button', {
                      className: 'tn-btn tn-pm-cycle-btn', type: 'button',
                      disabled: cycleIndex <= 0,
                      'aria-label': t('planCycleNavNext') + ': ' + label.main,
                      onClick: () => selectCycleAt(cycleIndex - 1),
                    }, t('planCycleNavNext') + ' →'))
                : null,
              el('div', { className: 'tn-pm-metrics' },
                el('div', { className: 'tn-pm-metric' },
                  el('span', null, t(cycleIsCurrent ? 'planOfficialUsed' : 'planHistoricalOfficialUsed')),
                  el('strong', null, hasPayback ? fmtMoney(paybackCost, currency) : '—')),
                el('div', { className: 'tn-pm-metric' },
                  el('span', null, t(cycleIsCurrent ? 'planFee' : 'planHistoricalFee')),
                  el('strong', null, fmtMoney(paybackFee, currency)))),
              paybackFee > 0
                ? el('div', {
                    className: 'tn-pm-bar', role: 'progressbar', 'aria-label': t('breakevenTitle') + ': ' + label.main,
                    'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct),
                  }, el('span', { className: 'tn-pm-bar-fill', style: { width: pct + '%' } }))
                : null,
              el('p', { className: 'tn-pm-paynote' }, paynote),
              el('p', { className: 'tn-pm-basis' }, t(cycleIsCurrent ? 'planPaybackBasis' : 'planHistoricalBasis')),
              credits > 0
                ? el('div', { className: 'tn-pm-convert' },
                    el('span', { className: 'tn-pm-rate-label' }, t('planConvertTitle')),
                    el('strong', {
                      className: 'tn-pm-rate-value' + (creditRate === null ? ' is-empty' : ''),
                      key: 'credit-rate:' + (creditRate === null ? 'empty' : creditRate),
                    }, t('convertResult', { tokens: creditRate === null ? '—' : fmt(creditRate) })),
                    el('p', { className: 'tn-pm-rate-formula' },
                      creditRate === null
                        ? (enumData === null ? t('convertLoading') : t('convertEmpty'))
                        : t('convertHint', { tokens: fmt(usageTokens), credits: fmt(credits) })))
                : null)))
      }
      return el('section', { className: 'tn-settings-block tn-pm', 'aria-labelledby': 'tn-pm-title' },
        el('div', { className: 'tn-pm-head' },
          el('div', { className: 'tn-pm-head-copy' },
            el('div', { className: 'tn-subhead tn-pm-title', id: 'tn-pm-title' }, t('tokenPlanKeyManageTitle')),
            el('p', { className: 'tn-pm-lead' }, t('planManageLead'))),
          el('div', { className: 'tn-pm-tools' },
            el('span', { className: 'tn-pm-summary' }, t('planSummary', { enabled: planKeys.length, total: keys.length })),
            el('button', { className: 'tn-btn tn-pm-tool-primary', onClick: () => { if (typeof props.onOpenCycleEditor === 'function') props.onOpenCycleEditor() } }, t('cycleEditor') + ' →'),
            planKeys.length > 0
              ? el('button', {
                  className: 'tn-btn tn-pm-tool-btn', 'aria-expanded': mergeOpen, 'aria-controls': 'tn-pm-merge',
                  onClick: () => toggleMerge(),
                }, t('planMerge'))
              : null)),
        notice ? el('p', { className: 'tn-saved tn-pm-notice', role: 'status', key: 'notice:' + notice }, notice) : null,
        saveErr !== null ? el('p', { className: 'tn-err tn-pm-notice', role: 'alert', key: 'saveErr:' + saveErr }, t('error', { error: saveErr })) : null,
        (mergeOpen || mergeClosing) && planKeys.length > 0
          ? el('div', { className: 'tn-collapse' + (mergeOpen ? ' is-open' : '') },
            el('div', { className: 'tn-collapse-inner' },
              el('div', { className: 'tn-pm-merge-panel', id: 'tn-pm-merge' },
              el('p', { className: 'tn-pm-merge-hint' }, t('planMergeHint')),
              el('div', { className: 'tn-pm-merge-row' },
                el('label', { className: 'tn-pm-merge-field' },
                  el('span', null, t('planMergeKeep')),
                  el('select', { className: 'tn-pm-input tn-pm-select', value: mergeKeep, onChange: (e) => setMergeKeep(e.target.value) },
                    el('option', { value: '' }, t('planMergeKeepSelect')),
                    planKeys.map((k) => el('option', { value: k, key: k }, providerDisplayOf(dirList, k))))),
                el('label', { className: 'tn-pm-merge-field' },
                  el('span', null, t('planMergeDrop')),
                  el('select', { className: 'tn-pm-input tn-pm-select', value: mergeDrop, onChange: (e) => setMergeDrop(e.target.value) },
                    el('option', { value: '' }, t('planMergeDropSelect')),
                    planKeys.map((k) => el('option', { value: k, key: k }, providerDisplayOf(dirList, k))))),
                el('button', { className: 'tn-btn tn-pm-btn-primary tn-pm-merge-btn', disabled: busy, onClick: () => { void onMerge() } }, t('planMergeBtn'))))))
          : null,
        keys.length === 0
          ? el('p', { className: 'tn-empty' }, t('noKeysHint'))
          : el(React.Fragment, null,
              configuredKeys.length > 0
                ? el('div', { className: 'tn-pm-list' }, configuredKeys.map((key) => renderConfigured(key)))
                : null,
              idleKeys.length > 0
                ? el('div', { className: 'tn-pm-idle' },
                    el('div', { className: 'tn-pm-idle-head' },
                      el('span', { className: 'tn-pm-idle-title' }, t('planIdleTitle')),
                      el('span', { className: 'tn-pm-count' }, String(idleKeys.length)),
                      el('span', { className: 'tn-pm-idle-desc' }, t('planIdleHint'))),
                    el('div', { className: 'tn-pm-idle-grid' }, idleKeys.map((key) => {
                      const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
                      const label = providerRowLabel({ key, provider: key, providerName: providerDisplayOf(dirList, key), keyEnv: dirHit && dirHit.keyEnv ? dirHit.keyEnv : '' }, dirList)
                      const meta = metaOf(key, label)
                      return el('div', { className: 'tn-pm-idle-item', key },
                        el('div', { className: 'tn-pm-ident tn-pm-idle-ident' },
                          el('span', { className: 'tn-pm-idle-name' }, label.main),
                          el('span', { className: 'tn-pm-meta' }, meta)),
                        el('div', { className: 'tn-pm-idle-actions' },
                          renderSwitch(false, t('planEnableForKey', { key: label.main }), (checked) => switchPlan(key, checked), t('planEnable'))))
                    })))
                : null),
        deleteConfirm !== null
          ? el('div', {
              className: 'tn-pm-confirm-veil', role: 'presentation',
              onMouseDown: (e) => { if (e.target === e.currentTarget) closeDeleteConfirm() },
            },
            el('div', {
              className: 'tn-pm-confirm', ref: deleteDialogRef, role: 'alertdialog', 'aria-modal': 'true',
              'aria-labelledby': 'tn-pm-confirm-title', 'aria-describedby': 'tn-pm-confirm-body',
            },
              el('div', { className: 'tn-pm-confirm-head' },
                el('span', { className: 'tn-pm-confirm-kicker' }, 'TOKEN PLAN'),
                el('h3', { className: 'tn-pm-confirm-title', id: 'tn-pm-confirm-title' }, t('planAttrDeleteTitle'))),
              el('div', { className: 'tn-pm-confirm-key' },
                el('span', { className: 'tn-pm-confirm-keymark', 'aria-hidden': true }),
                el('div', { className: 'tn-pm-confirm-keycopy' },
                  el('strong', null, deleteConfirm.label),
                  deleteConfirm.key !== deleteConfirm.label ? el('code', null, deleteConfirm.key) : null)),
              el('div', { className: 'tn-pm-confirm-body', id: 'tn-pm-confirm-body' },
                el('p', null, t('planAttrDeleteBody')),
                el('p', { className: 'tn-pm-confirm-keep' }, t('planAttrDeleteKeep'))),
              el('div', { className: 'tn-pm-confirm-warning' },
                el('span', { className: 'tn-pm-confirm-warning-mark', 'aria-hidden': true }, '!'),
                el('span', null, t('planAttrDeleteIrreversible'))),
              deleteErr !== null ? el('p', { className: 'tn-pm-confirm-err', role: 'alert' }, deleteErr) : null,
              el('div', { className: 'tn-pm-confirm-actions' },
                el('button', {
                  type: 'button', className: 'tn-btn tn-pm-confirm-cancel', ref: deleteCancelRef,
                  disabled: deleteBusy, onClick: closeDeleteConfirm,
                }, t('cancel')),
                el('button', {
                  type: 'button', className: 'tn-danger-btn tn-pm-confirm-delete', disabled: deleteBusy,
                  onClick: () => { void confirmDeletePlanAttr() },
                }, deleteBusy ? t('planAttrDeleting') : t('planAttrDeleteConfirmAction')))))
          : null)
        // 0.3.8:草稿仍由悬浮保存按钮统一保存。
    }
