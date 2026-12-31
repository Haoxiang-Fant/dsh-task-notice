    // Provider ID 管理(0.3.2):目录行(显示名 + keyEnv + 所含模型);重置 =
    // 从全局设置 + 账本重新抓取;删除失效 Provider ID(同时删除其 Token Plan)。
    function ProviderIdManageSection(props) {
      const api = props.api
      const snap = useStore(props.hooks.taskNotice)
      const el = React.createElement
      const [dir, setDir] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [msg, setMsg] = React.useState(null)
      const [err, setErr] = React.useState(null)
      const available = typeof api.hasProviderDirectory === 'function' ? api.hasProviderDirectory() : false

      const refresh = React.useCallback(async (silent) => {
        if (!available) return
        if (!silent) setBusy(true)
        setErr(null)
        try {
          const value = await api.getProviderDirectory()
          if (value && Array.isArray(value.list)) setDir(value.list)
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        } finally {
          if (!silent) setBusy(false)
        }
      }, [api, available])
      React.useEffect(() => { if (available) void refresh(true) }, [available, refresh, props.refreshKey || 0])

      const onReset = async () => {
        if (!available) return
        setBusy(true)
        setErr(null)
        setMsg(null)
        try {
          const value = await api.refreshProviderDirectory()
          if (value && Array.isArray(value.list)) {
            setDir(value.list)
            setMsg(t('providerResetOk', { count: value.list.length }))
            try { await api.reload() } catch { /* 目录已在本地,config 同步失败不影响 */ }
          }
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        } finally {
          setBusy(false)
        }
      }
      const onDelete = async (id) => {
        const label = providerDisplayOf(dir, id)
        if (!window.confirm(t('providerDeleteConfirm', { id: label || id }))) return
        setErr(null)
        setMsg(null)
        try {
          const value = await api.deleteProviderId(id)
          if (value && Array.isArray(value.list)) {
            setDir(value.list)
            setMsg(t('providerDeleted', { id: label || id }))
            try { await api.reload() } catch { /* ignore */ }
          }
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        }
      }

      const list = dir || ((snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
      // 所含模型:显示名 + 模型 ID;目录条目 models = [{ id, name }],兼容旧字符串数组。
      const modelEntries = (p) => (Array.isArray(p.models) ? p.models : []).map((m, index) => {
        if (typeof m === 'string') return { key: 's' + index, id: m, name: '' }
        if (m === null || typeof m !== 'object') return null
        const id = typeof m.id === 'string' ? m.id : ''
        const name = typeof m.name === 'string' ? m.name.trim() : ''
        if (id === '' && name === '') return null
        return { key: (id !== '' ? id : 'n' + index), id, name }
      }).filter((m) => m !== null)
      const rows = list.map((p, rowIndex) => {
        const models = modelEntries(p)
        return el('article', { className: 'tn-provider-row', key: p.id },
          el('span', { className: 'tn-provider-index', 'aria-hidden': 'true' }, String(rowIndex + 1).padStart(2, '0')),
          el('div', { className: 'tn-provider-ident' },
            el('strong', { className: 'tn-provider-name' }, p.displayName || p.id),
            el('code', { className: 'tn-provider-id' }, p.id)),
          el('div', { className: 'tn-provider-field tn-provider-env' },
            el('span', { className: 'tn-provider-field-label' }, t('providerKeyEnvColumn')),
            el('code', { className: 'tn-provider-env-value' }, p.keyEnv || '—')),
          el('div', { className: 'tn-provider-field tn-provider-models' },
            el('span', { className: 'tn-provider-field-label' }, t('providerModelsColumn')),
            models.length === 0
              ? el('span', { className: 'tn-provider-model-empty' }, t('modelsNone'))
              : el('div', { className: 'tn-provider-model-list' },
                models.map((m, i) => el('span', {
                  className: 'tn-provider-model', key: m.key + '\u0000' + i,
                  'data-tn-tip': m.name !== '' && m.id !== '' ? m.name + '(' + m.id + ')' : (m.name || m.id),
                },
                m.name !== '' ? el('strong', null, m.name) : null,
                m.id !== '' ? el('code', null, m.id) : null)))),
          el('button', {
            className: 'tn-btn tn-provider-delete',
            'aria-label': t('providerDelete') + ': ' + (p.displayName || p.id),
            onClick: () => { void onDelete(p.id) },
          }, t('providerDelete')))
      })
      return el('section', {
        className: 'tn-settings-panel tn-settings-providers',
        'aria-labelledby': 'tn-provider-manage-title',
      },
        el('div', { className: 'tn-settings-panel-head' },
          el('div', { className: 'tn-settings-panel-heading' },
            el('div', { className: 'tn-settings-title-line' },
              el('h3', { className: 'tn-subhead', id: 'tn-provider-manage-title' }, t('providerIdManageTitle')),
              el('span', { className: 'tn-settings-count' }, t('providerCount', { count: list.length })),
              helpEl(t('providerIdManageHint'))),
            el('p', { className: 'tn-settings-panel-desc' }, t('providerIdManageLead'))),
          available
            ? el('div', { className: 'tn-settings-panel-actions' },
              el('button', { className: 'tn-btn', disabled: busy, onClick: () => { void onReset() } },
                busy ? t('providerResyncing') : t('providerResync')))
            : null),
        err ? el('div', { className: 'tn-err tn-settings-feedback', role: 'alert' }, t('error', { error: err })) : null,
        msg ? el('div', { className: 'tn-saved tn-settings-feedback', role: 'status' }, msg) : null,
        list.length === 0
          ? el('div', { className: 'tn-settings-empty' }, t('providerEmpty'))
          : el('div', { className: 'tn-provider-list' }, rows))
    }
