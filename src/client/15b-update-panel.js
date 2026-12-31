    // ── 0.5.0-alpha.1 追加:设置页「插件更新」─────────────────────────────────
    // 按钮状态机: 检查更新 → (有新版) 立即更新 → 更新中 → 已安装，请重启。
    // 版本号与错误码由宿主给出; 这里只做本地化与按钮切换, 不自行猜测版本。

    const UPDATE_ERROR_KEYS = {
      network: 'updateErrNetwork',
      timeout: 'updateErrTimeout',
      'rate-limit': 'updateErrRateLimit',
      'not-found': 'updateErrNotFound',
      'invalid-response': 'updateErrInvalidResponse',
      'no-asset': 'updateErrNoAsset',
      'version-unknown': 'updateErrVersionUnknown',
      busy: 'updateErrBusy',
      'version-changed': 'updateErrVersionChanged',
      'download-failed': 'updateErrDownload',
      'download-too-large': 'updateErrDownload',
      'checksum-mismatch': 'updateErrChecksum',
      unsupported: 'updateErrUnsupported',
      'install-failed': 'updateErrInstall',
      'verify-failed': 'updateErrVerify',
      'request-failed': 'updateErrRequest',
      'host-outdated': 'updateErrHostOutdated',
    }

    const UPDATE_RETRYABLE = new Set(['busy', 'download-failed', 'download-too-large', 'checksum-mismatch', 'install-failed', 'verify-failed'])

    function UpdatePanel(props) {
      const api = props.api
      const snap = useStore(props.hooks.taskNotice)
      const el = React.createElement
      const [apiHasMethods] = React.useState(() => (typeof api.hasUpdateCheck === 'function' ? !!api.hasUpdateCheck() : false))
      const initial = { phase: 'idle', currentVersion: null, latestVersion: null, ahead: false, releaseUrl: null, errorCode: null, error: null, installable: false }
      const [state, setState] = useClientDraft('update:state', initial)
      const current = state || initial
      const health = snap && snap.health ? snap.health : null
      // 旧宿主没有 updateApi 能力标记: 直接把按钮置灰并提示重启,不发出必然 404 的 RPC。
      // health 尚未加载时先允许尝试,真正的 404 会由 requestErrorCode 映射为同类提示。
      const hostOutdated = health !== null && health.updateApi !== 1
      const available = apiHasMethods && !hostOutdated
      const shownCurrent = current.currentVersion || (health && health.pluginVersion) || ''
      const latest = current.latestVersion || ''
      const shownCurrentLabel = shownCurrent && shownCurrent !== 'unknown' ? 'v' + shownCurrent : '—'
      const shownLatestLabel = latest ? 'v' + latest : '—'
      const phase = current.phase || 'idle'
      const errorKey = current.errorCode ? (UPDATE_ERROR_KEYS[current.errorCode] || 'updateErrGeneric') : 'updateErrGeneric'
      const statusText = (() => {
        if (!available) return t(hostOutdated ? 'updateErrHostOutdated' : 'updateDshUnavailable')
        if (phase === 'checking') return t('updateChecking')
        if (phase === 'available') return t('updateAvailable', { version: latest })
        if (phase === 'uptodate') return current.ahead ? t('updateAhead') : t('updateUpToDate')
        if (phase === 'installing') return t('updateInstalling', { version: latest })
        if (phase === 'done') return t('updateRestart', { version: latest })
        if (phase === 'error') {
          if (errorKey === 'updateErrRequest' || errorKey === 'updateErrGeneric') {
            return t(errorKey, { error: current.errorCode || current.error || 'update failed' })
          }
          return t(errorKey)
        }
        return t('updateIdle')
      })()

      const canInstall = current.installable === true && latest !== ''
      const busy = phase === 'checking' || phase === 'installing'
      let buttonLabel = t('updateCheck')
      let disabled = !available || busy
      let onClick = () => { void doCheck() }
      if (!available) {
        disabled = true
      } else if (phase === 'checking') {
        buttonLabel = t('updateCheckingBtn')
      } else if (phase === 'installing') {
        buttonLabel = t('updateInstallingBtn')
      } else if (phase === 'done') {
        buttonLabel = t('updateInstalledBtn')
        disabled = true
      } else if (canInstall) {
        buttonLabel = t('updateInstall')
        onClick = () => { void doInstall() }
      }

      const resultState = (result, source) => {
        const r = result && typeof result === 'object' ? result : {}
        const next = {
          phase: 'error',
          currentVersion: r.currentVersion || shownCurrent || null,
          latestVersion: r.latestVersion || null,
          ahead: r.ahead === true,
          releaseUrl: r.releaseUrl || null,
          errorCode: r.errorCode || 'internal',
          error: r.error || null,
          installable: false,
        }
        if (r.status === 'available') return { ...next, phase: 'available', errorCode: null, error: null, installable: true }
        if (r.status === 'up-to-date') return { ...next, phase: 'uptodate', errorCode: null, error: null }
        if (r.status === 'restart-required') return { ...next, phase: 'done', errorCode: null, error: null }
        if (source === 'install' && next.latestVersion && UPDATE_RETRYABLE.has(next.errorCode)) return { ...next, installable: true }
        return next
      }

      const requestErrorCode = (error) => {
        const message = String(error && error.message ? error.message : error)
        return /HTTP\s*404|\b404\b/i.test(message) ? 'host-outdated' : 'request-failed'
      }

      async function doCheck() {
        if (!available) return
        setState((prev) => ({
          ...(prev || initial),
          phase: 'checking',
          errorCode: null,
          error: null,
          installable: false,
        }))
        try {
          const result = await api.checkUpdate()
          setState(resultState(result, 'check'))
        } catch (error) {
          setState((prev) => ({
            ...(prev || initial),
            phase: 'error',
            errorCode: requestErrorCode(error),
            error: String(error && error.message ? error.message : error),
            installable: false,
          }))
        }
      }

      async function doInstall() {
        if (!available || latest === '' || busy) return
        const target = latest
        setState((prev) => ({
          ...(prev || initial),
          phase: 'installing',
          errorCode: null,
          error: null,
          installable: true,
        }))
        try {
          const result = await api.installUpdate(target)
          setState(resultState(result, 'install'))
        } catch (error) {
          setState((prev) => ({
            ...(prev || initial),
            phase: 'error',
            errorCode: requestErrorCode(error),
            error: String(error && error.message ? error.message : error),
            installable: false,
          }))
        }
      }

      const errorDetail = phase === 'error' && current.error ? current.error : null
      return el('section', {
        className: 'tn-settings-panel tn-settings-update' + (phase === 'available' ? ' is-available' : '') + (phase === 'done' ? ' is-done' : '') + (phase === 'error' ? ' is-error' : ''),
        'aria-labelledby': 'tn-settings-update-title',
      },
        el('div', { className: 'tn-settings-panel-head' },
          el('div', { className: 'tn-settings-panel-heading' },
            el('div', { className: 'tn-settings-title-line' },
              el('h3', { className: 'tn-subhead', id: 'tn-settings-update-title' }, t('updateTitle')),
              el('span', { className: 'tn-settings-update-channel' }, t('updateChannel'))),
            el('p', { className: 'tn-settings-panel-desc' }, t('updateLead'))),
          el('div', { className: 'tn-settings-panel-actions' },
            el('button', {
              type: 'button',
              className: 'tn-btn tn-update-btn' + (canInstall ? ' is-primary' : ''),
              disabled,
              onClick,
            }, buttonLabel))),
        el('div', { className: 'tn-update-board' },
          el('div', { className: 'tn-update-versions' },
            el('div', { className: 'tn-update-version' },
              el('span', { className: 'tn-update-label' }, t('updateCurrent')),
              el('strong', null, shownCurrentLabel)),
            el('span', { className: 'tn-update-arrow', 'aria-hidden': 'true' }, '→'),
            el('div', { className: 'tn-update-version' + (latest !== '' ? ' has-latest' : '') },
              el('span', { className: 'tn-update-label' }, t('updateLatest')),
              el('strong', null, shownLatestLabel))),
          el('div', { className: 'tn-update-state' },
            el('p', {
              className: 'tn-update-status',
              role: phase === 'error' || !available ? 'alert' : 'status',
              'data-update-phase': phase,
            }, statusText),
            current.releaseUrl
              ? el('a', {
                className: 'tn-update-link',
                href: current.releaseUrl,
                target: '_blank',
                rel: 'noreferrer noopener',
              }, t('updateReleaseLink') + ' ↗')
              : null,
            errorDetail
              ? el('details', { className: 'tn-update-details' },
                el('summary', null, t('updateErrDetails')),
                el('pre', null, errorDetail))
              : null)))
    }
