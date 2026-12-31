    function NotificationsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const pinTop = props.stickyTop === true
      const [perm, setPerm] = React.useState(notifyState)
      const [notifyDraft, setNotifyDraft] = useClientDraft('notifications:draft', null)
      const [err, setErr] = React.useState(null)
      React.useEffect(() => {
        const syncPerm = () => { try { setPerm(notifyState()) } catch { /* ignore */ } }
        window.addEventListener('focus', syncPerm)
        document.addEventListener('visibilitychange', syncPerm)
        return () => {
          window.removeEventListener('focus', syncPerm)
          document.removeEventListener('visibilitychange', syncPerm)
        }
      }, [])
      const cfg = { ...(snap.config || {}), ...(notifyDraft || {}) }
      const patch = (key, value) => {
        setErr(null)
        setNotifyDraft((prev) => ({ ...(prev || {}), [key]: value }))
      }
      const saveNotifications = async () => {
        if (notifyDraft === null) return
        const snapshot = notifyDraft
        const payload = snapshot
        try {
          await api.updateConfig(payload)
          // 回包前若又改了草稿,保留新输入,不能被较旧的成功回包清空。
          setNotifyDraft((prev) => (prev === snapshot ? null : prev))
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        }
      }
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('notifycfg', notifyDraft !== null, saveNotifications)
      })
      const onGrantNotify = async () => {
        const state = await requestNotifyPermission()
        setPerm(state)
        if (state === 'granted') patch('webNotify', true)
      }
      const webOn = cfg.webNotify !== false
      let channelState = 'on'
      if (perm === 'unsupported') channelState = 'unsupported'
      else if (!webOn) channelState = 'off'
      else if (RUNTIME === 'web' && perm === 'denied') channelState = 'denied'
      else if (RUNTIME === 'web' && perm === 'default') channelState = 'pending'
      const channelStatusKey = {
        on: 'notifyStatusOn',
        off: 'notifyStatusOff',
        pending: 'notifyStatusPending',
        denied: 'notifyStatusDenied',
        unsupported: 'notifyStatusUnsupported',
      }[channelState]
      const events = [
        { key: 'notifyOnTurn', label: t('notifyTurn'), desc: t('notifyTurnDesc') },
        { key: 'notifyOnGoal', label: t('notifyGoal'), desc: t('notifyGoalDesc') },
        { key: 'notifyOnApproval', label: t('notifyApproval'), desc: t('notifyApprovalDesc') },
        { key: 'notifyOnQuestion', label: t('notifyQuestion'), desc: t('notifyQuestionDesc') },
      ]
      const enabledCount = events.filter((ev) => cfg[ev.key] !== false).length
      const rawTurnContent = cfg.notifyTurnContent !== null && typeof cfg.notifyTurnContent === 'object' && !Array.isArray(cfg.notifyTurnContent) ? cfg.notifyTurnContent : {}
      const turnContent = {
        summary: rawTurnContent.summary !== false,
        cost: rawTurnContent.cost !== false,
        total: rawTurnContent.total !== false,
        cacheIn: rawTurnContent.cacheIn !== false,
        cacheOut: rawTurnContent.cacheOut !== false,
        output: rawTurnContent.output !== false,
        cacheWrite: rawTurnContent.cacheWrite !== false,
        reasoning: rawTurnContent.reasoning !== false,
      }
      const patchTurnContent = (key, value) => patch('notifyTurnContent', { ...turnContent, [key]: value })
      const contentGroups = [
        {
          label: t('notifyContentBase'),
          options: [
            { key: 'summary', label: t('notifyContentSummary'), tone: 'yellow', glyph: 'triangle' },
            { key: 'cost', label: t('notifyContentCost'), tone: 'red', glyph: 'square' },
            { key: 'total', label: t('notifyContentTotal'), tone: 'blue', glyph: 'circle' },
          ],
        },
        {
          label: t('notifyContentBreakdown'),
          options: [
            { key: 'cacheIn', label: t('cacheIn') },
            { key: 'cacheOut', label: t('cacheOut') },
            { key: 'output', label: t('output') },
            { key: 'cacheWrite', label: t('cacheWrite') },
            { key: 'reasoning', label: t('reasoning') },
          ],
        },
      ]
      const contentTotal = contentGroups.reduce((n, group) => n + group.options.length, 0)
      const selectedContentCount = Object.keys(turnContent).filter((key) => turnContent[key]).length
      const contentGlyph = (kind) => {
        const shape = kind === 'triangle'
          ? el('polygon', { points: '12 3 22 21 2 21' })
          : kind === 'square'
            ? el('rect', { x: 3.5, y: 3.5, width: 17, height: 17 })
            : el('circle', { cx: 12, cy: 12, r: 9.5 })
        return el('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' }, shape)
      }
      const previewFrame = {
        type: 'turn',
        title: t('popupTitle') + ' · ' + fmtMoney(0.7492, '¥'),
        summary: t('notifyPreviewSummary'),
        tokens: { cacheIn: 24474624, cacheOut: 65871, output: 48448, cacheWrite: 0, reasoning: 0 },
        total: 24588943, cost: 0.7492, currency: '¥',
      }
      const windowsPreviewVersion = snap.health && (snap.health.windowsVersion === '10' || snap.health.windowsVersion === '11')
        ? snap.health.windowsVersion
        : ''
      const windowsPreviewLabel = windowsPreviewVersion === '10'
        ? t('notifyPreviewWindows10')
        : windowsPreviewVersion === '11'
          ? t('notifyPreviewWindows11')
          : t('notifyPreviewWindows')
      const previewTitle = nativeNotifyTitle(previewFrame, turnContent)
      const previewLines = nativeNotifyBody(previewFrame, turnContent).split('\n').filter(Boolean)
      const previewInAppToast = el('div', { className: 'tn-toast' },
        el('div', { className: 'tn-toast-main' },
          el('span', { className: 'tn-toast-title' }, previewTitle),
          previewLines.length > 0 ? el('span', { className: 'tn-toast-body' }, previewLines.join('\n')) : null,
          el('span', { className: 'tn-toast-action' }, t('inAppToastOpen') + ' →')))
      const previewWindowsToast = el('div', {
        className: 'tn-notify-preview-toast ' + (windowsPreviewVersion === '10' ? 'is-win10' : 'is-win11'),
        'data-windows-version': windowsPreviewVersion || 'unknown',
      },
        el('div', { className: 'tn-notify-preview-appbar' },
          el('img', { className: 'tn-notify-preview-appicon', src: clientAssetUrl('dsh-icon-12064ff340e6.png'), alt: '', 'aria-hidden': 'true', draggable: false }),
          el('span', { className: 'tn-notify-preview-appname' }, 'DeepSeek Harness'),
          el('span', { className: 'tn-notify-preview-dots', 'aria-hidden': 'true' }, '···'),
          el('span', { className: 'tn-notify-preview-x', 'aria-hidden': 'true' }, '×')),
        el('div', { className: 'tn-notify-preview-title' }, previewTitle),
        previewLines.length > 0
          ? el('div', { className: 'tn-notify-preview-body' },
            previewLines.map((line, i) => el('div', { className: 'tn-notify-preview-line', key: i }, line)))
          : el('div', { className: 'tn-notify-preview-empty' }, t('notifyContentTitleOnly')),
        el('div', { className: 'tn-notify-preview-action' }, t('close')))
      const turnContentPanel = el('div', { className: 'tn-notify-custom', key: 'turn-content-options' },
        el('div', { className: 'tn-notify-custom-head' },
          el('div', { className: 'tn-notify-custom-heading' },
            el('h4', { className: 'tn-notify-custom-title' }, t('notifyContentTitle')),
            el('p', { className: 'tn-notify-custom-hint' }, t('notifyContentHint'))),
          el('div', { className: 'tn-notify-custom-counter', 'aria-live': 'polite' },
            el('span', { className: 'tn-notify-custom-counter-label' }, t('notifyContentSelected')),
            el('b', null, selectedContentCount + ' / ' + contentTotal))),
        el('div', { className: 'tn-notify-custom-body' },
          el('div', { className: 'tn-notify-content-groups' },
            contentGroups.map((group) => el('div', { className: 'tn-notify-content-group', key: group.label },
                el('div', { className: 'tn-notify-content-group-head' },
                  el('span', { className: 'tn-notify-content-group-label' }, group.label)),
                el('div', { className: 'tn-notify-content-list' },
                  group.options.map((opt) => {
                    const on = turnContent[opt.key]
                    return el('label', {
                      className: 'tn-notify-content-row' + (on ? ' is-on' : '') + (opt.tone ? ' tone-' + opt.tone : ''),
                      key: opt.key,
                    },
                      el('span', { className: 'tn-notify-content-symbol', 'aria-hidden': 'true' }, opt.glyph ? contentGlyph(opt.glyph) : null),
                      el('span', { className: 'tn-notify-content-label' }, opt.label),
                      el('input', {
                        type: 'checkbox', className: 'tn-notify-switch', checked: on,
                        'aria-label': opt.label,
                        onChange: (e) => patchTurnContent(opt.key, e.target.checked),
                      }))
                  }))))
            ),
          el('div', { className: 'tn-notify-preview' },
            el('div', { className: 'tn-notify-preview-label' }, t('notifyContentPreview')),
            el('div', { className: 'tn-notify-preview-group' },
              el('div', { className: 'tn-notify-content-group-head' },
                el('span', { className: 'tn-notify-content-group-label' }, t('notifyPreviewInApp'))),
              el('div', { className: 'tn-notify-preview-inapp' }, previewInAppToast)),
            el('div', { className: 'tn-notify-preview-group' },
              el('div', { className: 'tn-notify-content-group-head' },
                el('span', { className: 'tn-notify-content-group-label' }, windowsPreviewLabel)),
              previewWindowsToast))))
      const eventNodes = []
      events.forEach((ev, i) => {
        eventNodes.push(el('label', {
          className: 'tn-notify-row' + (cfg[ev.key] !== false ? ' is-on' : ''),
          key: ev.key,
        },
          el('span', { className: 'tn-notify-row-index', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
          el('span', { className: 'tn-notify-row-copy' },
            el('span', { className: 'tn-notify-row-title' }, ev.label),
            el('span', { className: 'tn-notify-row-desc' }, ev.desc)),
          el('input', {
            type: 'checkbox', className: 'tn-notify-switch', checked: cfg[ev.key] !== false,
            'aria-label': ev.label,
            onChange: (e) => patch(ev.key, e.target.checked),
          })))
        if (i === 0) eventNodes.push(turnContentPanel)
      })
      return el('div', { className: 'tn-notify-section' },
        err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
        el('div', { className: 'tn-notify-channel-wrap' + (pinTop ? ' tn-view-top tn-sticky-view-top' : '') },
          el('section', { className: 'tn-notify-channel' + (webOn ? '' : ' is-off') },
          el('div', { className: 'tn-notify-channel-mark' },
            el('span', { className: 'tn-notify-kicker' }, t('notifyChannelKicker')),
            el('span', { className: 'tn-notify-channel-icon', 'aria-hidden': 'true' },
              el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
                el('path', { d: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' }),
                el('path', { d: 'M10 21h4' }))),
            el('span', { className: 'tn-notify-status tn-notify-status-' + channelState }, t(channelStatusKey))),
          el('div', { className: 'tn-notify-channel-body' },
            el('div', { className: 'tn-notify-channel-head' },
              el('h3', { className: 'tn-notify-channel-title' }, t('webNotify')),
              el('label', { className: 'tn-notify-channel-toggle' },
                el('span', null, webOn ? t('notifyStatusOn') : t('notifyStatusOff')),
                el('input', {
                  type: 'checkbox', className: 'tn-notify-switch', checked: webOn,
                  disabled: perm === 'unsupported' || perm === 'denied',
                  'aria-label': t('webNotify'),
                  onChange: (e) => patch('webNotify', e.target.checked),
                }))),
            el('p', { className: 'tn-notify-channel-desc' }, RUNTIME === 'desktop' ? t('webNotifyDescDesktop') : t('webNotifyDesc')),
            perm === 'unsupported'
              ? el('p', { className: 'tn-err tn-notify-perm' }, RUNTIME === 'desktop' ? t('permUnsupportedDesktop') : t('permUnsupported'))
              : null,
            RUNTIME === 'web' && perm === 'denied'
              ? el('p', { className: 'tn-err tn-notify-perm' }, t('permDenied'))
              : null,
            RUNTIME === 'web' && perm === 'default'
              ? el('div', { className: 'tn-notify-auth' },
                el('span', { className: 'tn-hint' }, t('permDefault')),
                el('button', { className: 'tn-btn', onClick: () => { void onGrantNotify() } }, t('grantAction')))
              : null,
            RUNTIME === 'web' && perm === 'granted'
              ? el('p', { className: 'tn-hint tn-notify-perm' }, t('permGranted') + ' · ' + t('webNotifyHint'))
              : null))),
        el('section', { className: 'tn-notify-events' },
          el('div', { className: 'tn-notify-events-head' },
            el('div', { className: 'tn-notify-events-heading' },
              el('h3', { className: 'tn-notify-events-title' }, t('notifyEventsTitle')),
              el('p', { className: 'tn-notify-events-hint' }, t('notifyEventsHint'))),
            el('span', { className: 'tn-notify-tally', 'aria-live': 'polite' }, t('notifyEnabledCount', { count: enabledCount, total: events.length }))),
          el('div', { className: 'tn-notify-list' }, eventNodes)),
        el('p', { className: 'tn-note' }, t('configHint')))
    }

    // Token Plan 页面(0.4.3):从设置中独立出来,承载 Token Plan Key 管理与生效时间轴。
