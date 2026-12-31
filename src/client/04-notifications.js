    // ── 系统通知:自动识别运行环境,只走 Windows 系统通知 ───────────────────
    // 官方 dsh-client-shortcuts 用 <html data-platform> 判定 Desktop;这里再保底
    // 识别 DSH 注入的 window.dshDesktop。DSH Desktop 0.3.0-rc.2 没有单独的
    // dshDesktop notifications 桥,但 DSH 的 Electron 渲染进程提供原生
    // Notification 构造器(由 Electron 调用 Windows 通知平台,不是浏览器标签页通知)。
    // 浏览器部署则使用 Web Notifications API;它同样由 Windows 展示横幅/写入操作中心。
    const RUNTIME = (() => {
      try {
        if (typeof document !== 'undefined' && document.documentElement != null && document.documentElement.dataset != null && document.documentElement.dataset.platform != null) return 'desktop'
        if (typeof globalThis !== 'undefined' && globalThis.dshDesktop != null) return 'desktop'
      } catch { /* ignore */ }
      return 'web'
    })()
    const NATIVE_NOTIFY = (() => {
      try { return typeof window !== 'undefined' && 'Notification' in window && typeof window.Notification === 'function' } catch { return false }
    })()

    function notifyState() {
      if (!NATIVE_NOTIFY) return 'unsupported'
      // Electron's native Notification does not need browser-site permission.
      if (RUNTIME === 'desktop') return 'granted'
      try { return String(window.Notification.permission) } catch { return 'unsupported' }
    }

    function notifyGranted() {
      return notifyState() === 'granted'
    }

    /** 只能在用户手势(按钮点击)里调用;旧式回调 API 包一层 Promise 防抛错。 */
    async function requestNotifyPermission() {
      if (!NATIVE_NOTIFY) return 'unsupported'
      if (RUNTIME === 'desktop') return 'granted'
      try {
        const permission = await Promise.resolve(window.Notification.requestPermission())
        return String(permission)
      } catch { return 'denied' }
    }

    /** 系统通知文案:turn/fail/goal 用短行展示摘要、总量和明细;approval/question/switch/plan 只带摘要。 */
    function nativeNotifyBody(frame, content) {
      if (frame.type === 'approval' || frame.type === 'question') {
        return (frame.summary || '').replace(/\s+/g, ' ').trim()
      }
      if (frame.type === 'switch') return frame.summary || ''
      if (frame.type === 'plan') return [frame.summary || '', t('planNotifyHint')].filter(Boolean).join('\n')
      const b = frame.tokens || {}
      const opts = frame.type === 'turn' && content !== null && typeof content === 'object' && !Array.isArray(content) ? content : null
      const enabled = (key) => opts === null || opts[key] !== false
      const widthOf = (text) => Array.from(String(text || '')).reduce((n, ch) => n + (ch.codePointAt(0) > 255 ? 2 : 1), 0)
      const summary = String(frame.summary || '').replace(/\s+/g, ' ').trim()
        // 兼容旧宿主在 summary 里重复写 token 总量;新宿主已去掉该后缀。
        .replace(/[,，]\s*(?:本次消耗|共消耗|已消耗)\s+.*?\s*tokens$/i, '').trim()
      const total = typeof frame.total === 'number' && Number.isFinite(frame.total) ? frame.total : 0
      const totalLabel = total > 0 ? fmt(total) + ' tokens' : ''
      const parts = []
      if (enabled('cacheIn') && b.cacheIn > 0) parts.push(t('cacheIn') + ' ' + fmt(b.cacheIn))
      if (enabled('cacheOut') && b.cacheOut > 0) parts.push(t('cacheOut') + ' ' + fmt(b.cacheOut))
      if (enabled('output') && b.output > 0) parts.push(t('output') + ' ' + fmt(b.output))
      const extra = []
      if (enabled('cacheWrite') && b.cacheWrite > 0) extra.push(t('cacheWrite') + ' ' + fmt(b.cacheWrite))
      if (enabled('reasoning') && b.reasoning > 0) extra.push(t('reasoning') + ' ' + fmt(b.reasoning))
      const lines = []
      const showSummary = enabled('summary') && summary !== ''
      const showTotal = enabled('total') && totalLabel !== ''
      if (showSummary) {
        // Windows 通知宽度固定且会自动折行;短摘要与总量同行,放不下时让总量独占一行。
        lines.push(showTotal && widthOf(summary + ' · ' + totalLabel) <= 50 ? summary + ' · ' + totalLabel : summary)
        if (showTotal && widthOf(summary + ' · ' + totalLabel) > 50) lines.push(totalLabel)
      } else if (showTotal) {
        lines.push(totalLabel)
      }
      if (parts.length > 0) lines.push(parts.join(' · '))
      if (extra.length > 0) lines.push(extra.join(' · '))
      return lines.join('\n')
    }

    // 0.3.11:fail = 任务失败通知帧(与 turn 共用 notifyOnTurn 开关)
    const NATIVE_TYPE_TITLE = { turn: 'popupTitle', goal: 'goalTitle', approval: 'approvalTitle', question: 'questionTitle', switch: 'switchTitle', fail: 'failTitle', plan: 'planResetTitle' }

    function nativeNotifyTitle(frame, content) {
      if (frame.type === 'turn' && content !== null && typeof content === 'object' && content.cost === false) return t('popupTitle')
      return frame.title || t(NATIVE_TYPE_TITLE[frame.type])
    }

    function sendSystemNotification(title, options) {
      if (RUNTIME === 'desktop') {
        // DSH Desktop: renderer's Notification is Electron's native OS notification API.
        return new window.Notification(title, { ...options, requireInteraction: true })
      }
      // Browser deployment: Web Notifications API backed by the browser.
      return new window.Notification(title, { ...options, requireInteraction: true })
    }

    // Chromium 只弱引用原生通知对象；不持有它时，V8 回收后点击回调可能永远不再触发。
    const activeSystemNotifications = new Set()
    const MAX_ACTIVE_SYSTEM_NOTIFICATIONS = 50

    function retainSystemNotification(notification) {
      activeSystemNotifications.add(notification)
      while (activeSystemNotifications.size > MAX_ACTIVE_SYSTEM_NOTIFICATIONS) {
        activeSystemNotifications.delete(activeSystemNotifications.values().next().value)
      }
      try {
        notification.onclose = () => { activeSystemNotifications.delete(notification) }
        notification.onerror = () => { activeSystemNotifications.delete(notification) }
      } catch { /* 个别环境不允许写事件属性 */ }
    }

    // ── 0.4.1:前台应用内通知(对话区右下角,包豪斯纸面卡片;滑入动画 + 提示音)──────
    const IN_APP_TOAST_CLOSE_AFTER_MOVE_MS = 10000
    const IN_APP_TOAST_EXIT_MS = 180
    const IN_APP_TOAST_MAX = 1

    /** 通知的导航目标:带 sessionId 的帧 → 对应对话;Token Plan 帧没有固定对话。 */
    function inAppNotifyTarget(frame) {
      if (frame === null || typeof frame !== 'object') return null
      if (typeof frame.sessionId === 'string' && frame.sessionId !== '') return { kind: 'session', sessionId: frame.sessionId }
      return null
    }

    /** 前台应用内通知队列(单页共享;只有 shell.overlay 宿主挂载后才启用)。 */
    const inAppNotifications = (() => {
      const store = createStore({ items: [] })
      let hostReady = false
      let seq = 0
      return {
        store,
        isHostReady: () => hostReady,
        setHostReady(value) {
          const next = value === true
          if (hostReady === next) return
          hostReady = next
          if (!next) store.set({ items: [] })
        },
        push(item) {
          if (!hostReady) return false
          seq += 1
          const current = store.get().items
          const next = current.concat({ ...item, id: String(item.id ?? 'toast') + ':' + seq })
          store.set({ items: next.length > IN_APP_TOAST_MAX ? next.slice(next.length - IN_APP_TOAST_MAX) : next })
          return true
        },
        dismiss(id) {
          const current = store.get().items
          const next = current.filter((item) => item.id !== id)
          if (next.length !== current.length) store.set({ items: next })
        },
      }
    })()

    /** DSH 在前台 = 页面可见且窗口拥有焦点(与官方 session-status 的 viewVisible 判据一致)。 */
    function isForeground() {
      try {
        if (typeof document === 'undefined' || typeof window === 'undefined') return false
        if (document.visibilityState !== 'visible') return false
        if (typeof document.hasFocus === 'function') return document.hasFocus() !== false
        return true
      } catch { return false }
    }

    /**
     * 前台通知的落点:右边 / 宽度跟随「环境」会话面板(宽度参考该组件),底边贴住输入卡底边。
     * 没有会话(找不到面板或输入卡)时退回红框所在的固定位置,仍保持同一宽度。
     */
    function inAppToastBox() {
      const fallback = { right: 14, bottom: 27, width: 300 }
      try {
        if (typeof document === 'undefined' || typeof window === 'undefined') return fallback
        const box = { ...fallback }
        const panel = document.querySelector('[data-session-panel]')
        if (panel !== null && typeof panel.getBoundingClientRect === 'function') {
          const rect = panel.getBoundingClientRect()
          if (rect.width > 0 && rect.width < window.innerWidth) {
            box.width = Math.round(rect.width)
            box.right = Math.max(0, Math.round(window.innerWidth - rect.right))
          }
        }
        const card = document.querySelector('[data-composer-card]')
        if (card !== null && typeof card.getBoundingClientRect === 'function') {
          const rect = card.getBoundingClientRect()
          const bottom = Math.round(window.innerHeight - rect.bottom)
          if (bottom > 0 && bottom < window.innerHeight / 2) box.bottom = bottom
        }
        return box
      } catch { return fallback }
    }

    let inAppAudio = null
    /** 应用内通知提示音:轻柔的两音(B5 → C6);没有 AudioContext 的环境静默。 */
    function playInAppNotifySound() {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext
        if (typeof Ctor !== 'function') return false
        if (inAppAudio === null) inAppAudio = new Ctor()
        const audio = inAppAudio
        if (audio.state === 'suspended' && typeof audio.resume === 'function') {
          try {
            const resumed = audio.resume()
            if (resumed && typeof resumed.catch === 'function') resumed.catch(() => {})
          } catch { /* ignore */ }
        }
        const now = audio.currentTime + 0.01
        const tone = (frequency, at, duration, volume) => {
          const oscillator = audio.createOscillator()
          const gain = audio.createGain()
          oscillator.type = 'sine'
          oscillator.frequency.setValueAtTime(frequency, at)
          gain.gain.setValueAtTime(0.0001, at)
          gain.gain.exponentialRampToValueAtTime(volume, at + 0.015)
          gain.gain.exponentialRampToValueAtTime(0.0001, at + duration)
          oscillator.connect(gain)
          gain.connect(audio.destination)
          oscillator.start(at)
          oscillator.stop(at + duration + 0.02)
        }
        tone(783.99, now, 0.16, 0.05)
        tone(1046.5, now + 0.11, 0.24, 0.045)
        return true
      } catch { return false }
    }

    function InAppToastItem(props) {
      const el = React.createElement
      const item = props.item
      const api = props.api || {}
      const [leaving, setLeaving] = React.useState(false)
      const finish = () => { if (typeof api.dismissInAppToast === 'function') api.dismissInAppToast(item.id) }
      // 通知不会自动消失;只有鼠标移动后,才在最后一次移动的 10 秒后收起(每次移动重新计时)。
      React.useEffect(() => {
        if (leaving) return undefined
        let timer = null
        const onMouseMove = () => {
          if (timer !== null) clearTimeout(timer)
          timer = setTimeout(() => setLeaving(true), IN_APP_TOAST_CLOSE_AFTER_MOVE_MS)
        }
        window.addEventListener('mousemove', onMouseMove, { passive: true })
        return () => {
          window.removeEventListener('mousemove', onMouseMove)
          if (timer !== null) clearTimeout(timer)
        }
      }, [leaving])
      React.useEffect(() => {
        if (!leaving) return undefined
        const timer = setTimeout(finish, IN_APP_TOAST_EXIT_MS)
        return () => clearTimeout(timer)
      }, [leaving])
      const target = inAppNotifyTarget(item.frame)
      const tone = item.frame && typeof item.frame.type === 'string' ? item.frame.type : 'turn'
      const lines = String(item.body || '').split('\n').filter((line) => line !== '')
      const open = () => {
        if (target !== null && typeof api.openNotificationTarget === 'function') {
          try { api.openNotificationTarget(item.frame) } catch { /* ignore */ }
        }
        setLeaving(true)
      }
      return el('div', {
        className: 'tn-toast tone-' + tone + (leaving ? ' is-leaving' : ''),
        role: 'status',
      },
        el('button', {
          type: 'button',
          className: 'tn-toast-main',
          onClick: open,
          'aria-label': String(item.title || '') + (lines.length > 0 ? ': ' + lines.join(' ') : ''),
        },
          el('span', { className: 'tn-toast-title' }, item.title),
          lines.length > 0 ? el('span', { className: 'tn-toast-body' }, lines.join('\n')) : null,
          el('span', { className: 'tn-toast-action' }, target !== null ? t('inAppToastOpen') + ' →' : t('close'))),
        el('button', {
          type: 'button', className: 'tn-toast-close', onClick: () => setLeaving(true),
          'aria-label': t('close'),
        }, '×'))
    }

    function InAppToastHost(props) {
      const el = React.createElement
      const snap = useStore(inAppNotifications.store)
      const items = snap.items || []
      const hasItems = items.length > 0
      const [box, setBox] = React.useState(null)
      React.useLayoutEffect(() => {
        if (!hasItems) return undefined
        const measure = () => {
          try { setBox(inAppToastBox()) } catch { /* ignore */ }
        }
        measure()
        window.addEventListener('resize', measure)
        return () => window.removeEventListener('resize', measure)
      }, [hasItems, items])
      if (!hasItems) return null
      const placed = box || { right: 14, bottom: 27, width: 300 }
      return el('div', {
        className: 'tn-toast-layer', role: 'region', 'aria-label': t('inAppToastRegion'), 'aria-live': 'polite',
        style: { right: placed.right + 'px', bottom: placed.bottom + 'px', width: placed.width + 'px' },
        'data-tn-toast-anchor': 'session-panel',
      }, items.map((item) => el(InAppToastItem, { key: item.id, item, api: props.api })))
    }

    /** 通知帧到达时按 DSH 前后台选路:前台弹应用内通知,后台发 Windows 系统通知。任何失败静默,绝不影响主流程。 */
    function showNativeNotify(frame, cfg, openTarget, revealDesktop) {
      if (!frame || !Object.prototype.hasOwnProperty.call(NATIVE_TYPE_TITLE, frame.type)) return false
      if (!cfg) return false
      if (cfg.webNotify === false) return false
      if (frame.type === 'turn' && cfg.notifyOnTurn === false) return false
      if (frame.type === 'fail' && cfg.notifyOnTurn === false) return false
      if (frame.type === 'goal' && cfg.notifyOnGoal === false) return false
      if (frame.type === 'approval' && cfg.notifyOnApproval === false) return false
      if (frame.type === 'question' && cfg.notifyOnQuestion === false) return false
      if (frame.type === 'switch' && cfg.notifyOnSwitch === false) return false
      const foreground = isForeground()
      // 前台优先走应用内通知:不依赖站点通知授权,也不产生重复的 Windows 横幅。
      const useInApp = foreground && inAppNotifications.isHostReady()
      // 后台的 Windows 通知:浏览器需要站点授权,DSH Desktop 的 Electron 原生通知不需要。
      if (!useInApp && !NATIVE_NOTIFY) return false
      if (!useInApp && RUNTIME !== 'desktop' && !notifyGranted()) return false
      // 跨标签页去重:hub 会向每个打开的标签页推送同一帧,避免操作中心重复。
      // 0.3.5:键取 frame.dedupeKey(操作提醒 = 跨标签页稳定的内容签名),
      // 无该字段的帧(turn/goal/plan,宿主广播、id 跨页一致)回退 frame.id。
      const dedupePrefix = 'dsh-task-notice:notified:'
      const dedupeKey = dedupePrefix + String(frame.dedupeKey ?? frame.id ?? '')
      const notifiedAt = Date.now()
      try {
        const last = Number(window.localStorage.getItem(dedupeKey) || 0)
        if (notifiedAt - last < 30000) return false
      } catch { /* localStorage 不可用时跳过跨页去重 */ }
      const title = nativeNotifyTitle(frame, cfg.notifyTurnContent)
      const body = nativeNotifyBody(frame, cfg.notifyTurnContent)
      // 入队 / 构造成功后才占用 30 秒去重窗口,并顺手清理过期键,避免长期使用撑满配额。
      const rememberNotified = () => {
        try {
          window.localStorage.setItem(dedupeKey, String(notifiedAt))
          for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
            const key = window.localStorage.key(i)
            if (typeof key !== 'string' || key === dedupeKey || !key.startsWith(dedupePrefix)) continue
            const at = Number(window.localStorage.getItem(key) || 0)
            if (!(notifiedAt - at <= 60000)) window.localStorage.removeItem(key)
          }
        } catch { /* 配额 / 隐私模式不可用时仅失去跨页去重 */ }
      }
      if (useInApp) {
        const pushed = inAppNotifications.push({ frame, title, body, atMs: notifiedAt })
        if (pushed) { playInAppNotifySound(); rememberNotified(); return true }
      }
      if (!NATIVE_NOTIFY) return false
      if (RUNTIME !== 'desktop' && !notifyGranted()) return false
      try {
        const notification = sendSystemNotification(title, {
          body,
          tag: 'dsh-task-notice-' + String(frame.id ?? Date.now()),
          silent: false,
        })
        retainSystemNotification(notification)
        // 点击系统通知 → 先切到目标对话,再聚焦网页并请宿主恢复 / 置顶桌面窗口。
        // 顺序不能反:窗口回到前台时应已经显示正确的对话。
        notification.onclick = () => {
          activeSystemNotifications.delete(notification)
          try { notification.close() } catch { /* ignore */ }
          try { if (typeof openTarget === 'function') openTarget(frame) } catch { /* ignore */ }
          try { window.focus() } catch { /* ignore */ }
          try { if (typeof revealDesktop === 'function') revealDesktop() } catch { /* ignore */ }
        }
        rememberNotified()
        return true
      } catch { return false /* 权限被收回或系统拒绝时静默 */ }
    }

