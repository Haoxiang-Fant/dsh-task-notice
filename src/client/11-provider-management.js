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
      // 所含模型:显示名(模型 ID)——目录条目 models = [{ id, name }],兼容旧字符串数组
      const modelLabels = (p) => (Array.isArray(p.models) ? p.models : []).map((m) => {
        if (typeof m === 'string') return m
        if (m === null || typeof m !== 'object') return ''
        const id = typeof m.id === 'string' ? m.id : ''
        const name = typeof m.name === 'string' ? m.name.trim() : ''
        return name !== '' ? name + '(' + id + ')' : id
      }).filter((s) => s !== '')
      const rows = list.map((p) => {
        const labels = modelLabels(p)
        return el('tr', { key: p.id },
          el('td', null, p.id),
          el('td', null, p.displayName || p.id),
          el('td', null, p.keyEnv || '—'),
          // 0.3.11:所含模型每个单独一行(仍限制在本单元格内,不再截断前 6 个)
          el('td', null, labels.length > 0
            ? el('div', { className: 'tn-model-lines' }, labels.map((s, i) => el('div', { key: i }, s)))
            : t('modelsNone')),
          el('td', null,
            el('button', { className: 'tn-danger-btn', onClick: () => { void onDelete(p.id) } }, t('providerDelete'))))
      })
      return el('div', { className: 'tn-settings-block' },
        el('div', { className: 'tn-subhead' }, t('providerIdManageTitle')),
        el('p', { className: 'tn-price-note' }, t('providerIdManageHint')),
        !available
          ? el('p', { className: 'tn-empty' }, t('providerEmpty'))
          : el('div', { className: 'tn-save-row', style: { marginBottom: '6px' } },
            el('button', { className: 'tn-btn', disabled: busy, onClick: () => { void onReset() } }, busy ? t('providerResetting') : t('providerReset'))),
        err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
        msg ? el('div', { className: 'tn-saved' }, msg) : null,
        list.length === 0
          ? el('p', { className: 'tn-empty' }, t('providerEmpty'))
          : el('div', { className: 'tn-table-wrap' },
            el('table', { className: 'tn-table' },
              el('thead', null,
                el('tr', null,
                  el('th', null, t('providerIdLabel')),
                  el('th', null, t('providerNameColumn')),
                  el('th', null, t('providerKeyEnvColumn')),
                  el('th', null, t('providerModelsColumn')),
                  el('th', null, ''))),
              el('tbody', null, rows))),
        el('p', { className: 'tn-note' }, t('providerFirstRun')))
    }

