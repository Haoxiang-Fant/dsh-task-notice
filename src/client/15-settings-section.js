    function SettingsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [cfgErr, setCfgErr] = React.useState(null)
      // 清除记录数据流程:图形验证码拖动滑块(captchaValue 0..100,拖到底 = 验证通过);
      // clearCode = 随机 8 位验证码;clearInput = 用户输入;clearStage = 0 未确认 / 1 第一次确认
      const [captchaValue, setCaptchaValue] = React.useState(0)
      const [captchaSpan, setCaptchaSpan] = React.useState(0)
      const [captchaArmed, setCaptchaArmed] = React.useState(false)
      const [clearCode, setClearCode] = React.useState('')
      const [clearInput, setClearInput] = React.useState('')
      const [clearStage, setClearStage] = React.useState(0)
      const [clearBusy, setClearBusy] = React.useState(false)
      const [clearMsg, setClearMsg] = React.useState(null)
      const [clearErr, setClearErr] = React.useState(null)
      const dragRef = React.useRef(null)
      const CAPTCHA_KNOB = 46
      // 宿主是否已暴露 clearUsage(未重启 DSH 时旧进程的 remote 没有该方法)
      const [clearAvailable] = React.useState(() => (typeof api.hasClearUsage === 'function' ? api.hasClearUsage() : false))

      const genCode = () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
        let s = ''
        for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)]
        return s
      }

      const beginDrag = (e) => {
        if (!clearAvailable || captchaArmed || clearBusy) return
        const track = e.currentTarget
        if (track === null || typeof track.getBoundingClientRect !== 'function') return
        const rect = track.getBoundingClientRect()
        setCaptchaSpan(Math.max(1, rect.width - CAPTCHA_KNOB))
        dragRef.current = { rect }
        if (typeof track.setPointerCapture === 'function') {
          try { track.setPointerCapture(e.pointerId) } catch { /* ignore */ }
        }
        setClearErr(null)
        setClearMsg(null)
        if (typeof e.preventDefault === 'function') e.preventDefault()
      }

      const moveDrag = (e) => {
        const d = dragRef.current
        if (d === null || d === undefined || d.rect === undefined) return
        const span = Math.max(1, d.rect.width - CAPTCHA_KNOB)
        const x = Math.max(0, Math.min(d.rect.width, e.clientX - d.rect.left - CAPTCHA_KNOB / 2))
        setCaptchaValue(Math.round((x / span) * 100))
      }

      const endDrag = (e) => {
        const d = dragRef.current
        if (d === null || d === undefined) return
        dragRef.current = null
        const span = Math.max(1, d.rect.width - CAPTCHA_KNOB)
        const x = Math.max(0, Math.min(d.rect.width, (typeof e.clientX === 'number' ? e.clientX : d.rect.left) - d.rect.left - CAPTCHA_KNOB / 2))
        if (Math.round((x / span) * 100) >= 97) {
          // 拖到底 → 验证通过(锁定绿色),进入输码确认阶段
          setCaptchaArmed(true)
          setCaptchaValue(100)
          if (clearCode === '') setClearCode(genCode())
        } else {
          setCaptchaValue(0)
        }
      }

      const onConfirm = async () => {
        setClearErr(null)
        setClearMsg(null)
        if (!clearAvailable) { setClearErr(t('clearHostUnavailable')); return }
        if (!captchaArmed) { setClearErr(t('clearSlideFirst')); return }
        if (clearInput !== clearCode) { setClearErr(t('clearCodeMismatch')); return }
        if (clearStage === 0) { setClearStage(1); return }
        // 第二次确认 → 真正清除
        setClearBusy(true)
        try {
          const value = await api.clearUsage()
          const count = (value && typeof value.cleared === 'number') ? value.cleared : 0
          setClearStage(0)
          setClearInput('')
          setClearCode('')
          setCaptchaArmed(false)
          setCaptchaValue(0)
          setCaptchaSpan(0)
          setClearMsg(t('clearedOk', { count }))
          if (typeof props.onCleared === 'function') props.onCleared()
        } catch (error) {
          setClearStage(1)
          setClearErr(String(error && error.message ? error.message : error))
        } finally {
          setClearBusy(false)
        }
      }

      // 0.3.8:插件配置改为草稿模式——更改先写入本地草稿(界面即时按草稿值显示),
      // 经悬浮保存按钮 / 切换选项卡 / 退出确认统一保存,不再逐项立即 updateConfig
      const [cfgDraft, setCfgDraft] = useClientDraft('cfg:draft', null)
      const localUnifiedPref = readUnifiedVisualsPref()
      const cfg = {
        ...(snap.config || {}),
        ...(localUnifiedPref !== null ? { unifiedVisuals: localUnifiedPref } : {}),
        ...(cfgDraft || {}),
      }
      const cfgEnabled = cfg ? cfg.enabled !== false : true
      const storeDaysValue = cfg && Number.isFinite(Number(cfg.storeDays)) ? Number(cfg.storeDays) : 365
      const patchCfg = (key, value) => {
        // 视觉效果开关直接作用于当前界面(localStorage 同步写入,旧宿主也生效),
        // 同时进入草稿,由保存按钮写回宿主配置。
        if (key === 'unifiedVisuals' && typeof value === 'boolean') {
          writeUnifiedVisualsPref(value)
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
        }
        setCfgDraft((prev) => ({ ...(prev || {}), [key]: value }))
      }
      const savePluginConfig = async () => {
        if (cfgDraft === null) return
        const snapshot = cfgDraft
        const payload = snapshot
        try {
          if (typeof payload.unifiedVisuals === 'boolean') writeUnifiedVisualsPref(payload.unifiedVisuals)
          await api.updateConfig(payload)
          setCfgDraft((prev) => (prev === snapshot ? null : prev))
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
        } catch (err) {
          setCfgErr(String(err && err.message ? err.message : err))
        }
      }
      // 0.3.8:向设置页容器登记草稿状态与保存函数(每次渲染保持最新闭包)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('cfg', cfgDraft !== null, savePluginConfig)
      })
      return el('div', { className: 'tn-settings-section' },
        el('section', { className: 'tn-settings-panel tn-settings-preferences', 'aria-labelledby': 'tn-settings-pref-title' },
          el('div', { className: 'tn-settings-panel-head' },
            el('div', { className: 'tn-settings-panel-heading' },
              el('h3', { className: 'tn-subhead', id: 'tn-settings-pref-title' }, t('settingsSectionTitle')))),
          cfgErr ? el('div', { className: 'tn-err tn-settings-feedback', role: 'alert' }, t('error', { error: cfgErr })) : null,
          el('div', { className: 'tn-settings-grid' },
            el('div', { className: 'tn-card tn-settings-card' },
              el('div', { className: 'tn-settings-card-head' },
                el('span', { className: 'tn-settings-card-index', 'aria-hidden': 'true' }, '01'),
                el('h4', { className: 'tn-settings-card-title' }, t('pluginEnabled'))),
              el('p', { className: 'tn-settings-card-desc' }, t('pluginEnabledDesc')),
              el('div', { className: 'tn-settings-card-control' },
                el('label', { className: 'tn-pm-switch tn-settings-switch' },
                  el('input', {
                    type: 'checkbox', role: 'switch', checked: cfgEnabled,
                    'aria-label': t('pluginEnabled'),
                    onChange: (e) => patchCfg('enabled', e.target.checked),
                  }),
                  el('span', { className: 'tn-pm-switch-track', 'aria-hidden': true },
                    el('span', { className: 'tn-pm-switch-thumb' }))),
                el('span', { className: 'tn-settings-state' + (cfgEnabled ? ' is-on' : ' is-off') },
                  cfgEnabled ? t('settingsStateOn') : t('settingsStateOff')))),
            el('div', { className: 'tn-card tn-settings-card' },
              el('div', { className: 'tn-settings-card-head' },
                el('span', { className: 'tn-settings-card-index', 'aria-hidden': 'true' }, '02'),
                el('h4', { className: 'tn-settings-card-title' }, t('storeDays'))),
              el('p', { className: 'tn-settings-card-desc' }, t('storeDaysDesc')),
              el('div', { className: 'tn-settings-card-control tn-settings-range-row' },
                el('input', {
                  className: 'tn-range', type: 'range', min: 1, max: 3650, step: 1, value: storeDaysValue,
                  'aria-label': t('storeDays'),
                  onChange: (e) => patchCfg('storeDays', Number(e.target.value)),
                }),
                el('span', { className: 'tn-settings-range-value' },
                  el('strong', null, fmt(storeDaysValue)),
                  el('small', null, 'd')))),
          )),

        // 插件更新(GitHub Releases)
        el(UpdatePanel, { hooks: props.hooks, api }),

        // Provider ID 管理
        el(ProviderIdManageSection, { hooks: props.hooks, api }),

        // 清除记录数据
        el('section', { className: 'tn-settings-panel tn-settings-danger', 'aria-labelledby': 'tn-settings-danger-title' },
          el('div', { className: 'tn-settings-panel-head' },
            el('div', { className: 'tn-settings-panel-heading' },
              el('div', { className: 'tn-settings-title-line' },
                el('h3', { className: 'tn-subhead', id: 'tn-settings-danger-title' }, t('clearDataTitle')),
                el('span', { className: 'tn-settings-danger-badge' }, t('clearDangerBadge'))))),
          el('div', { className: 'tn-clear-panel' },
            el('div', { className: 'tn-clear-copy' },
              el('p', { className: 'tn-clear-desc' }, t('clearDataDesc')),
              el('div', { className: 'tn-clear-steps-kicker' }, t('clearHowTo')),
              el('ol', { className: 'tn-clear-steps' },
                el('li', null, t('clearStep1')),
                el('li', null, t('clearStep2')),
                el('li', null, t('clearStep3')))),
            el('div', { className: 'tn-clear-action' },
              el('div', { className: 'tn-clear-action-title' }, t('clearVerifyTitle')),
              !clearAvailable
                ? el('p', { className: 'tn-clear-err' }, t('clearHostUnavailable'))
                : el('div', { className: 'tn-captcha-row' },
                  el('div', {
                    className: 'tn-captcha' + (captchaArmed ? ' done' : '') + (!clearAvailable ? ' disabled' : ''),
                    onPointerDown: beginDrag,
                    onPointerMove: moveDrag,
                    onPointerUp: endDrag,
                    onPointerCancel: endDrag,
                  },
                    el('div', { className: 'tn-captcha-fill', style: { width: captchaValue + '%' } }),
                    el('div', { className: 'tn-captcha-hint' }, captchaArmed ? t('clearSlideDone') : t('clearSlideHint')),
                    el('div', { className: 'tn-captcha-knob', style: { left: Math.round(captchaSpan > 0 ? (captchaValue / 100) * captchaSpan : 0) + 'px' } }, captchaArmed ? '✓' : '»'))),
              el('div', { className: 'tn-clear-code-row' },
                clearCode !== '' && captchaArmed
                  ? el('span', { className: 'tn-clear-code' }, clearCode)
                  : el('span', { className: 'tn-hint' }, captchaArmed ? t('clearCodeHint') : t('clearSlideFirst')),
                clearCode !== '' && captchaArmed
                  ? el('button', { className: 'tn-btn', onClick: () => setClearCode(genCode()) }, t('clearCodeRefresh'))
                  : null),
              el('input', {
                className: 'tn-input tn-clear-code-input',
                placeholder: t('clearCodePlaceholder'), value: clearInput,
                disabled: !clearAvailable || !captchaArmed || clearBusy,
                onChange: (e) => setClearInput(e.target.value),
              }),
              clearErr ? el('p', { className: 'tn-clear-err', role: 'alert' }, clearErr) : null,
              clearMsg ? el('p', { className: 'tn-clear-ok', role: 'status' }, clearMsg) : null,
              clearStage === 0
                ? el('button', { className: 'tn-danger-btn tn-clear-submit', disabled: !clearAvailable || !captchaArmed || clearInput === '' || clearBusy, onClick: () => { void onConfirm() } }, t('clearConfirm1'))
                : el('button', { className: 'tn-danger-btn tn-clear-submit', disabled: clearBusy, onClick: () => { void onConfirm() } }, clearBusy ? t('clearing') : t('clearConfirm2')))))
      )
    }
