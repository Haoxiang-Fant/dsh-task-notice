    // ── 工具箱(0.3.9):插件小工具的统一入口 ────────────────────────────────
    // 一级页 = 小工具卡片列表(名称 + 简介 + 开关,开关先入草稿,由左下角统一保存);
    // 点击卡片进入二级页 = 该工具的设置。注册表就是这一行,新工具加一个条目 +
    // 一个分支即可。目前只有「窗口切换提醒」(复用 notifyOnSwitch / switchCacheInTokens /
    // switchMinTurns 配置;0.3.10 起其设置项只在此小工具内提供,设置页不再重复;
    // 0.3.11 起二级页数字项走草稿 + 统一悬浮保存按钮,内联保存按钮已删)。
    const TOOLBOX_WIDGETS = [
      { id: 'visuals', icon: '01', nameKey: 'unifiedVisuals', descKey: 'unifiedVisualsDesc' },
      { id: 'switch', icon: '02', nameKey: 'switchWidgetName', descKey: 'switchWidgetDesc' },
    ]

    function ToolboxSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [open, setOpen] = React.useState(null) // null = 一级页 | 工具 id = 二级页
      const [draft, setDraft] = useClientDraft('tools:draft', null) // 工具箱草稿(null = 未改动)
      const [err, setErr] = React.useState(null)
      const cfg = snap.config || {}
      const widget = (open !== null) ? TOOLBOX_WIDGETS.find((w) => w.id === open) : null
      // 2026-12-18:一级页开关也先记入草稿,只有左下角「保存更改」才写盘并生效。
      const d = draft || {
        notifyOnSwitch: cfg.notifyOnSwitch !== false,
        switchCacheInTokens: typeof cfg.switchCacheInTokens === 'number' ? cfg.switchCacheInTokens : 200000,
        switchMinTurns: typeof cfg.switchMinTurns === 'number' ? cfg.switchMinTurns : 3,
        unifiedVisuals: unifiedVisualsWanted(cfg.unifiedVisuals),
      }
      const switchOn = d.notifyOnSwitch !== false
      const visualsOn = d.unifiedVisuals !== false
      const save = async () => {
        setErr(null)
        const snapshot = draft
        try {
          const payload = {
            notifyOnSwitch: d.notifyOnSwitch !== false,
            switchCacheInTokens: Number(d.switchCacheInTokens) || 200000,
            switchMinTurns: Number(d.switchMinTurns) || 3,
            unifiedVisuals: d.unifiedVisuals !== false,
          }
          await api.updateConfig(payload)
          writeUnifiedVisualsPref(payload.unifiedVisuals)
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
          setDraft((prev) => (prev === snapshot ? null : prev))
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        }
      }
      // 0.3.11:工具草稿并入设置页统一保存机制(悬浮保存按钮 / 切换选项卡 / 退出确认)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('tools', draft !== null, save)
      })
      // 二级页:「窗口切换提醒」设置(草稿;保存交给统一机制,内联保存按钮已删)
      if (widget !== null && widget !== undefined) {
        if (widget.id === 'visuals') {
          return el('div', { className: 'tn-settings-section tn-swap', key: 'tools:visuals' },
            el('div', { className: 'tn-toolbar' },
              el('button', { className: 'tn-btn', onClick: () => { setOpen(null); setErr(null) } }, '← ' + t('backToWidgets')),
              el('span', { className: 'tn-widget-name' }, widget.icon + ' ' + t(widget.nameKey))),
            err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
            el('div', { className: 'tn-card' },
              el('label', { className: 'tn-check' },
                el('input', { type: 'checkbox', checked: visualsOn, onChange: (e) => setDraft({ ...d, unifiedVisuals: e.target.checked }) }),
                t('unifiedVisualsDesc'))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '6px' } }, t('visualsToolboxHint')))
        }
        return el('div', { className: 'tn-settings-section tn-swap', key: 'tools:' + widget.id },
          el('div', { className: 'tn-toolbar' },
            // 0.3.11:返回保留草稿,由悬浮保存按钮 / 切换选项卡统一保存
            el('button', { className: 'tn-btn', onClick: () => { setOpen(null); setErr(null) } }, '← ' + t('backToWidgets')),
            el('span', { className: 'tn-widget-name' }, widget.icon + ' ' + t(widget.nameKey))),
          err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
          el('div', { className: 'tn-card' },
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: d.notifyOnSwitch !== false, onChange: (e) => setDraft({ ...d, notifyOnSwitch: e.target.checked }) }),
              t('switchNotifyDesc')),
            el('div', { className: 'tn-custom', style: { marginTop: '8px' } },
              el('input', {
                className: 'tn-input tn-num-input', type: 'number', min: 1000, step: 1000, style: { maxWidth: '160px' },
                value: d.switchCacheInTokens, onChange: (e) => setDraft({ ...d, switchCacheInTokens: e.target.value }),
              }),
              el('span', { className: 'tn-hint' }, t('switchCacheInTokens'))),
            el('div', { className: 'tn-custom', style: { marginTop: '8px' } },
              el('input', {
                className: 'tn-input tn-num-input', type: 'number', min: 1, max: 50, step: 1, style: { maxWidth: '90px' },
                value: d.switchMinTurns, onChange: (e) => setDraft({ ...d, switchMinTurns: e.target.value }),
              }),
              el('span', { className: 'tn-hint' }, t('switchMinTurns'))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '6px' } }, t('switchMinTurnsHint'))))
      }
      // 一级页:小工具卡片(名称 + 简介 + 开关)
      return el('div', { className: 'tn-settings-section tn-swap', key: 'tools:root' },
        err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
        el('div', { className: 'tn-widget-list' },
          TOOLBOX_WIDGETS.map((w) => el('div', {
            className: 'tn-widget-card',
            key: w.id,
            onClick: () => { setOpen(w.id); setErr(null) },
          },
            el('div', { className: 'tn-widget-head' },
              el('button', {
                type: 'button',
                className: 'tn-widget-open',
                onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation(); setOpen(w.id); setErr(null) },
              },
                el('span', { className: 'tn-widget-icon', 'aria-hidden': 'true' }, w.icon),
                el('span', { className: 'tn-widget-name' }, t(w.nameKey))),
              el('button', {
                type: 'button',
                'aria-pressed': !!(w.id === 'switch' ? switchOn : (w.id === 'visuals' ? visualsOn : false)),
                className: 'tn-toggle' + ((w.id === 'switch' ? switchOn : (w.id === 'visuals' ? visualsOn : false)) ? ' on' : ''),
                onClick: (e) => {
                  e.stopPropagation()
                  setErr(null)
                  if (w.id === 'switch') setDraft({ ...d, notifyOnSwitch: !switchOn })
                  else if (w.id === 'visuals') setDraft({ ...d, unifiedVisuals: !visualsOn })
                },
              }, (w.id === 'switch' ? switchOn : (w.id === 'visuals' ? visualsOn : false)) ? 'ON' : 'OFF')),
            el('div', { className: 'tn-widget-desc' }, t(w.descKey)))))
      )
    }
