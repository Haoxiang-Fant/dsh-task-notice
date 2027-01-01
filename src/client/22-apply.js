    function installUnifiedVisuals(theme) {
      if (typeof document === 'undefined' || theme === null || theme === undefined
        || typeof theme.overrideTokens !== 'function' || typeof theme.getTheme !== 'function'
        || typeof theme.setTheme !== 'function') return null
      let previous = 'system'
      try {
        const snap = theme.getTheme()
        if (snap !== null && snap !== undefined && typeof snap.preference === 'string' && snap.preference !== '') previous = snap.preference
      } catch { /* 读取不到原偏好时只还原样式,不猜测 */ }
      const offTheme = theme.overrideTokens(UNIFIED_VISUALS_SOURCE, UNIFIED_VISUAL_MODES)
      try {
        theme.setTheme('light')
      } catch (error) {
        console.warn('[dsh-task-notice] 统一视觉效果无法切换浅色外观: ' + String(error && error.message ? error.message : error))
      }
      const style = document.createElement('style')
      style.setAttribute(UNIFIED_VISUALS_ATTR, 'style')
      style.textContent = UNIFIED_VISUAL_CSS
      document.head.appendChild(style)
      document.documentElement.setAttribute(UNIFIED_VISUALS_ATTR, 'on')
      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        try { style.remove() } catch { /* ignore */ }
        try { document.documentElement.removeAttribute(UNIFIED_VISUALS_ATTR) } catch { /* ignore */ }
        try { offTheme() } catch { /* ignore */ }
        try {
          if (previous !== 'light' && theme.getTheme().preference === 'light') theme.setTheme(previous)
        } catch { /* 之前的主题插件可能已先释放 */ }
      }
    }

    const inject = ['remote', 'uiSession', 'slots', 'sessions']

    async function apply(ctx) {
      const remote = ctx.remote
      if (remote === undefined || typeof remote.$mount !== 'function') return
      let unmount
      try {
        unmount = await remote.$mount(CONTRIBUTION)
      } catch (error) {
        console.warn('[dsh-task-notice] 远程服务挂载失败,插件前端未启用: ' + String(error && error.message ? error.message : error))
        return
      }
      // 注意:cordis 的 ctx.effect(fn) 会立即执行 fn,只有 fn 返回的函数才会在
      // ctx 销毁时作为清理回调被调用。写成 () => { unmount() } 会在 apply 刚把
      // remote.taskNotice 挂载完成后立刻卸载它(namespace 方法随后被删除),
      // 之后设置页的 taskNotice.getUsageStats / taskNotice[method] 全部报
      // "is not a function"。必须返回清理函数,和 dsh-cost-meter 一致。
      ctx.effect(() => () => { unmount() }, 'dsh-task-notice: remote contribution')

      // 统一数据型 tooltip 浮层([data-tn-tip] 都走这里),替换浏览器原生 title。
      try {
        ctx.effect(() => {
          const disposeTip = createDataTipLayer()
          return () => { if (typeof disposeTip === 'function') disposeTip() }
        }, 'dsh-task-notice: tooltip layer')
      } catch (error) {
        console.warn('[dsh-task-notice] tooltip 层挂载失败: ' + String(error && error.message ? error.message : error))
      }

      const taskNotice = ctx.get('remote.taskNotice')
      if (taskNotice === undefined) return

      const store = createStore({ status: 'loading', health: null, config: null, error: null, catalog: null })

      // 统一视觉效果:配置未加载前不先行换肤,避免关闭该选项的用户看到闪现。
      // 保存设置 → api.updateConfig → store.set → 这里即时安装/卸载,无需重载页面。
      let unifiedTheme = null
      let unifiedVisualsOff = null
      let unifiedVisualsStopped = false
      const stopUnifiedVisuals = () => {
        if (unifiedVisualsOff === null) return
        const off = unifiedVisualsOff
        unifiedVisualsOff = null
        try { off() } catch (error) {
          console.warn('[dsh-task-notice] 统一视觉效果清理失败: ' + String(error && error.message ? error.message : error))
        }
      }
      const syncUnifiedVisuals = () => {
        if (unifiedVisualsStopped) return
        const cfg = store.get().config
        if (cfg === null || cfg === undefined || unifiedTheme === null) return
        if (unifiedVisualsWanted(cfg.unifiedVisuals)) {
          if (unifiedVisualsOff === null) {
            try { unifiedVisualsOff = installUnifiedVisuals(unifiedTheme) } catch (error) {
              console.warn('[dsh-task-notice] 统一视觉效果安装失败: ' + String(error && error.message ? error.message : error))
              unifiedVisualsOff = null
            }
          }
        } else {
          stopUnifiedVisuals()
        }
      }
      ctx.effect(() => {
        const unsubscribe = store.subscribe(syncUnifiedVisuals)
        const onPrefChange = () => { try { syncUnifiedVisuals() } catch { /* ignore */ } }
        try { window.addEventListener(UNIFIED_VISUALS_EVENT, onPrefChange) } catch { /* ignore */ }
        syncUnifiedVisuals()
        return () => {
          unsubscribe()
          try { window.removeEventListener(UNIFIED_VISUALS_EVENT, onPrefChange) } catch { /* ignore */ }
          unifiedVisualsStopped = true
          stopUnifiedVisuals()
        }
      }, 'dsh-task-notice: unified visuals option')
      try {
        ctx.inject(['theme'], (themeCtx) => {
          unifiedTheme = themeCtx.theme || (typeof themeCtx.get === 'function' ? themeCtx.get('theme') : null)
          unifiedVisualsStopped = false
          syncUnifiedVisuals()
          themeCtx.effect(() => () => {
            stopUnifiedVisuals()
            unifiedTheme = null
          }, 'dsh-task-notice: unified visuals theme service')
        })
      } catch (error) {
        console.warn('[dsh-task-notice] 主题服务不可用,统一视觉效果未启用: ' + String(error && error.message ? error.message : error))
      }

      // config 未就绪(启动瞬间)时按默认值兜底,与宿主 CONFIG_DEFAULTS 保持一致
      const DEFAULT_CFG = { unifiedVisuals: true, webNotify: true, notifyOnTurn: true, notifyTurnContent: { summary: true, cost: true, total: true, cacheIn: true, cacheOut: true, output: true, cacheWrite: true, reasoning: true }, notifyOnGoal: true, notifyOnApproval: true, notifyOnQuestion: true, notifyOnSwitch: true, switchCacheInTokens: 200000, switchMinTurns: 3, pricing: { currency: '¥', baselines: {}, customs: {} }, plans: {}, peak: { enabled: true, windows: [{ start: 1, end: 4 }, { start: 6, end: 10 }], weekdaysOnly: true, boundaryMs: Date.parse('2026-08-16T16:00:00Z') }, providers: [], providerCurrencies: {}, priceBaselines: {}, priceMultipliers: {}, priceCustoms: {} }

      // 0.3.9:窗口显示名——官方会话列表(sessions 服务)里该会话的 title
      // (全局侧的会话名称),无 title 时回退工作目录名;都不是则返回 null,
      // 调用方回退短 ID。读快照即可:标题变更会在下一次任意渲染时生效。
      const sessionsSvc = ctx.get('sessions')
      const sessionNameOf = (sid) => {
        const id = typeof sid === 'string' ? sid : ''
        if (id === '' || sessionsSvc === undefined || sessionsSvc === null) return null
        try {
          const list = (typeof sessionsSvc.list?.getSnapshot === 'function') ? sessionsSvc.list.getSnapshot() : null
          const items = (list !== null && Array.isArray(list.items)) ? list.items : []
          const hit = items.find((it) => it !== null && typeof it === 'object' && it.sessionId === id)
          if (hit === undefined || hit === null) return null
          if (typeof hit.title === 'string' && hit.title.trim() !== '') return hit.title.trim()
          if (typeof hit.cwd === 'string' && hit.cwd !== '') {
            const base = hit.cwd.replace(/[\\/]+$/, '').split(/[\\/]/).pop()
            if (typeof base === 'string' && base !== '') return base
          }
        } catch { /* 列表不可用时回退短 ID */ }
        return null
      }

      // 0.4.1:点击通知 → 立刻切到需要处理的对话(官方 uiWorkspace.openSession
      // 一次完成路由选中与对话展示)。服务缺失时只聚焦窗口,不让通知链路报错。
      let uiWorkspaceRef = null
      try { uiWorkspaceRef = ctx.get('uiWorkspace') || null } catch { uiWorkspaceRef = null }
      if (uiWorkspaceRef === null) {
        try {
          ctx.inject(['uiWorkspace'], (uiCtx) => {
            uiWorkspaceRef = uiCtx.uiWorkspace || (typeof uiCtx.get === 'function' ? uiCtx.get('uiWorkspace') : null) || null
          })
        } catch { /* uiWorkspace 不可用时点击通知只聚焦窗口 */ }
      }
      const openNotificationTarget = (frame) => {
        const target = inAppNotifyTarget(frame)
        if (target === null) return false
        let workspace = uiWorkspaceRef
        if (workspace === null || workspace === undefined || typeof workspace.openSession !== 'function') {
          try { workspace = ctx.get('uiWorkspace') } catch { workspace = null }
        }
        if (workspace === null || workspace === undefined || typeof workspace.openSession !== 'function') {
          console.warn('[dsh-task-notice] 无法切换对话:uiWorkspace.openSession 不可用')
          return false
        }
        // 插件工作台打开时会盖住对话;先走它自己的关闭流程(有未保存草稿会先确认),
        // 用户才能立刻看到点击通知切到的对话。关闭失败不能让对话导航也失败。
        try {
          if (modalCloseGuard !== null && typeof modalCloseGuard.requestClose === 'function') modalCloseGuard.requestClose()
        } catch { /* ignore */ }
        try {
          workspace.openSession(target.sessionId)
          return true
        } catch (error) {
          console.warn('[dsh-task-notice] 打开对话失败: ' + String(error && error.message ? error.message : error))
          return false
        }
      }

      // 后台系统通知点击后的宿主侧唤起:window.focus() 恢复不了最小化窗口,也绕不过 Windows 前台锁。
      const revealDesktopWindowFromClient = () => {
        if (RUNTIME !== 'desktop') return
        try {
          if (typeof taskNotice.revealDesktopWindow !== 'function') return
          const pending = taskNotice.revealDesktopWindow()
          if (pending && typeof pending.catch === 'function') pending.catch(() => { /* 唤醒失败不影响会话跳转 */ })
        } catch { /* ignore */ }
      }

      // 统一入口:前台弹应用内通知,后台发 Windows 系统通知;点击通知切到对应对话。
      const pushFrame = (frame) => {
        showNativeNotify(frame, store.get().config || DEFAULT_CFG, openNotificationTarget, revealDesktopWindowFromClient)
      }

      const call = async (method, args) => {
        const result = await taskNotice[method](...(args || []))
        if (result === null || typeof result !== 'object' || result.ok !== true) {
          throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: ' + method)
        }
        return result.value
      }

      let catalogLoading = null
      /** 拉取官方价目录:并发去重;成功写入 store.catalog(失败保留旧值,下次可重试)。 */
      const loadCatalog = () => {
        if (catalogLoading !== null) return catalogLoading
        // 宿主没有该方法(旧版宿主)时静默返回,显示层回退模型 ID。
        if (typeof taskNotice.getPriceCatalog !== 'function') return Promise.resolve(null)
        catalogLoading = Promise.resolve()
          .then(() => taskNotice.getPriceCatalog())
          .then((res) => {
            if (res !== null && typeof res === 'object' && res.ok === true && res.value && typeof res.value === 'object') {
              const cur = store.get()
              if (cur.catalog !== res.value) store.set({ ...cur, catalog: res.value })
              return res.value
            }
            return null
          })
          .catch(() => null)
          .finally(() => { catalogLoading = null })
        return catalogLoading
      }
      let reloading = false
      let reloadQueued = false
      const reload = async () => {
        if (reloading) { reloadQueued = true; return }
        reloading = true
        try {
          const [health, config] = await Promise.all([call('getHealth'), call('getConfig')])
          // 2026-12-17 修复:旧代码这里直接 store.set({status,health,config,error}) 整对象覆盖,
          // 会把已加载的 catalog 抹掉 → 重连 / 保存套餐 / 刷新目录后价格编辑页显示
          // 「内置价格表尚未加载」。改为保留现有快照字段(尤其 catalog)。
          const cur = store.get()
          store.set({ ...cur, status: 'ready', health, config, error: null })
          if (!cur.catalog) void loadCatalog()
        } catch (error) {
          const cur = store.get()
          // 失败时保留当前（可能已被 updateConfig 更新的）config / health，只标记连接状态。
          store.set({ ...cur, status: 'error', error: String(error && error.message ? error.message : error) })
        } finally {
          reloading = false
          if (reloadQueued) {
            reloadQueued = false
            void reload()
          }
        }
      }
      let healthRefreshing = false
      let healthQueued = false
      const refreshHealth = async () => {
        if (healthRefreshing) { healthQueued = true; return }
        healthRefreshing = true
        try {
          const health = await call('getHealth')
          const cur = store.get()
          // health 未变化时不制造新快照，避免每次窗口聚焦都让整个工作台重渲染。
          if (JSON.stringify(cur.health) !== JSON.stringify(health)) store.set({ ...cur, health })
        } catch { /* 保持现有状态,下次聚焦或重连再读取 */ }
        finally {
          healthRefreshing = false
          if (healthQueued) {
            healthQueued = false
            void refreshHealth()
          }
        }
      }
      void reload()
      // 0.3.7:官方价目录全局加载一次(模型显示名 / 价格编辑共用),
      // 各视图不再各自拉取目录;重连 / 重载后由 reload 兜底补拉。
      void loadCatalog()

      // 通知流:任务完成帧经 showNativeNotify 只发 Windows 系统通知。pumping 守卫防止并发双订阅。
      // 0.3.10 修复:流是单次消费的——宿主插件热重载 / 网关抖动等任何原因导致的
      // 流结束(无 connection/reset 事件)都会让通知静默失效直到刷新页面;
      // 改为自愈循环:流结束后 5 秒重连,页面卸载(controller.abort)才停止。
      const controller = new AbortController()
      let pumping = false
      const pump = async () => {
        if (pumping) return
        if (typeof taskNotice.subscribeNotifications !== 'function') return
        pumping = true
        try {
          while (!controller.signal.aborted) {
            try {
              for await (const frame of taskNotice.subscribeNotifications(controller.signal)) {
                if (frame === null || typeof frame !== 'object') continue
                pushFrame(frame)
              }
            } catch (error) {
              console.warn('[dsh-task-notice] 通知流结束,5 秒后重连: ' + String(error && error.message ? error.message : error))
            }
            if (controller.signal.aborted) break
            await new Promise((resolve) => setTimeout(resolve, 5000))
          }
        } finally {
          pumping = false
        }
      }
      void pump()
      ctx.effect(() => () => controller.abort(), 'dsh-task-notice: notify stream')

      // 0.3.5:断线重连时重拉通知流——此前流一旦随连接断开结束就不再重订阅,
      // 重连后完工 / Token Plan 通知静默失效,直到刷新页面。
      ctx.effect(() => ctx.on('connection/reset', () => { void reload(); void pump(); void loadCatalog() }), 'dsh-task-notice: reconnect reload')

      // ── 操作提醒:权限请求 / 用户提问 ──────────────────────────────────────
      // 注意:approval/request 与 user-questions/request 是 agent 作用域上的
      // waterfall 应答事件——任何监听者若不调用 next() 就会截断应答链,导致
      // 提问/授权对话框不再出现(0.2.0 曾因此回归)。所以这里**绝不**在
      // ctx.remote.$on 上注册监听;改为订阅官方 UI 的只读待处理交互存储
      // uiSession.sessionStatus 的 Map 快照包含各会话 pendingInteraction；
      // 旧版回退 uiSession.pendingInteractions。我们只读快照、订阅变化,完全不参与应答链。
      //
      // 0.3.5 去重身份:官方交互对象自带每请求唯一的 key(question:N /
      // approval:N)。此前用内容签名(问题 id 拼接 / 工具名+原因)做去重键,
      // 而问题 id 是模型自选、复用极常见——回答后 60 秒内换汤不换药地再次
      // 提问会被静默吞掉(0.3.4「偶发不弹通知」的根因)。内容签名只保留作
      // 跨标签页系统通知的 dedupeKey(各标签页计数器独立,帧 id 不再一致)。
      const interactionSeen = new Map()
      const clipText = (value, n) => {
        const s = String(value ?? '').replace(/\s+/g, ' ').trim()
        return s.length > n ? s.slice(0, n) + '…' : s
      }

      const describePending = (interaction) => {
        if (interaction === null || typeof interaction !== 'object') return null
        // dedupeKey:跨标签页稳定的内容签名(供系统通知跨页去重);
        // key:本页去重身份——优先用交互对象自带的每请求唯一 key。
        const ownKey = typeof interaction.key === 'string' && interaction.key !== '' ? interaction.key : null
        if (Array.isArray(interaction.questions) && interaction.questions.length > 0) {
          const qs = interaction.questions.filter((q) => q !== null && typeof q === 'object' && (typeof q.question === 'string' || typeof q.header === 'string'))
          if (qs.length === 0) return null
          const ids = qs.map((q, i) => (typeof q.id === 'string' && q.id !== '' ? q.id : String(i))).join(',')
          const sid = typeof interaction.sessionId === 'string' && interaction.sessionId !== '' ? interaction.sessionId : ''
          const first = clipText(((typeof qs[0].header === 'string' && qs[0].header !== '' ? qs[0].header + ' ' : '') + (typeof qs[0].question === 'string' ? qs[0].question : '')).trim(), 110)
          const summary = qs.length > 1 ? first + ' · ' + t('questionMore', { count: qs.length }) : first
          // 签名并入首题文本:仅复用 id、文本不同的新提问不再被跨页去重吞掉横幅
          const sig = 'pend:q:' + sid + ':' + ids + ':' + clipText(first, 60)
          const key = ownKey !== null ? 'pend:' + ownKey : sig
          return { type: 'question', key, frame: { id: key, dedupeKey: sig, type: 'question', atMs: Date.now(), sessionId: sid, title: t('questionTitle'), summary: clipText(summary, 170), tokens: {}, total: 0, key: null } }
        }
        const toolName = typeof interaction.toolName === 'string' ? interaction.toolName : ''
        const reason = (typeof interaction.reason === 'string' && interaction.reason.trim() !== '')
          ? interaction.reason
          : (toolName !== '' ? t('approvalSummary', { toolName }) : t('approvalGenericSummary'))
        const sid = typeof interaction.sessionId === 'string' && interaction.sessionId !== '' ? interaction.sessionId : ''
        const sig = 'pend:a:' + sid + ':' + ((typeof interaction.callId === 'string' && interaction.callId !== '') ? interaction.callId : (toolName + ':' + reason))
        const key = ownKey !== null ? 'pend:' + ownKey : sig
        return { type: 'approval', key, frame: { id: key, dedupeKey: sig, type: 'approval', atMs: Date.now(), sessionId: sid, title: t('approvalTitle'), summary: clipText(reason, 150), tokens: {}, total: 0, key: null } }
      }

      const notifyPending = (interactions) => {
        const cfg = store.get().config || DEFAULT_CFG
        const now = Date.now()
        const present = new Set()
        for (const interaction of interactions) {
          const info = describePending(interaction)
          if (!info) continue
          present.add(info.key)
          if (info.type === 'approval' && cfg.notifyOnApproval === false) continue
          if (info.type === 'question' && cfg.notifyOnQuestion === false) continue
          const last = interactionSeen.get(info.key)
          if (last !== undefined && now - last < 60000) continue
          interactionSeen.set(info.key, now)
          pushFrame(info.frame)
        }
        // 请求已离开待处理列表(已回答/已关闭)→ 清出去重表:
        // 之后即使内容签名相同(模型复用问题 id)的新请求也必定再提醒
        for (const k of interactionSeen.keys()) {
          if (!present.has(k)) interactionSeen.delete(k)
        }
      }

      const pendingWatch = ctx.get('uiSession')
      const pendingValuesOf = (ui, status, statusTable) => {
        // DSH 0.3: sessionStatus is an independent storage service.
        if (status !== undefined && status !== null && typeof status.getSnapshot === 'function') {
          const snap = status.getSnapshot()
          if (snap !== undefined && snap !== null && typeof snap.values === 'function') {
            const entries = [...snap.values()]
            // sessionStatus 的值是带 pendingInteraction 的会话状态记录；
            // legacy pendingInteractions 的值本身就是待处理交互，不能套同一层取值。
            return statusTable
              ? entries.map((entry) => entry && entry.pendingInteraction).filter(Boolean)
              : entries.filter(Boolean)
          }
        }
        // Compatibility with older UiSession builds.
        let pending = null
        try { pending = ui !== undefined && ui !== null ? ui.pendingInteractions : null } catch { pending = null }
        if (pending !== undefined && pending !== null && typeof pending.getSnapshot === 'function') {
          const snap = pending.getSnapshot()
          if (snap !== undefined && snap !== null && typeof snap.values === 'function') return [...snap.values()]
        }
        return []
      }
      let pendingBound = false
      const bindPendingWatch = (scope, ui, status, statusTable) => {
        if (pendingBound) return true
        if (status === undefined || status === null || typeof status.getSnapshot !== 'function' || typeof status.subscribe !== 'function') return false
        pendingBound = true
        const onChange = () => { try { notifyPending(pendingValuesOf(ui, status, statusTable)) } catch { /* ignore */ } }
        const offPending = status.subscribe(onChange)
        try { onChange() } catch { /* ignore */ }
        scope.effect(() => () => { try { offPending() } catch { /* ignore */ } }, 'dsh-task-notice: pending status watch')
        return true
      }
      // DSH 0.3 splits uiSession.sessionStatus into its own injectable service.
      // In 0.2 it is a property of uiSession; try that first, then wait for the
      // split service so both runtimes work without a version check.
      let directStatus = null
      try { directStatus = pendingWatch !== undefined && pendingWatch !== null ? pendingWatch.sessionStatus : null } catch { directStatus = null }
      if (!bindPendingWatch(ctx, pendingWatch, directStatus, true)) {
        try {
          ctx.inject(['uiSession.sessionStatus'], (subctx) => {
            let status = null
            try { status = subctx.get('uiSession.sessionStatus') } catch { status = null }
            if (status === null || status === undefined) {
              try { status = pendingWatch !== undefined && pendingWatch !== null ? pendingWatch.sessionStatus : null } catch { status = null }
            }
            bindPendingWatch(subctx, pendingWatch, status, true)
          })
        } catch (error) {
          console.warn('[dsh-task-notice] 订阅会话状态失败: ' + String(error && error.message ? error.message : error))
        }
      }
      let legacyPending = null
      try { legacyPending = pendingWatch !== undefined && pendingWatch !== null ? pendingWatch.pendingInteractions : null } catch { legacyPending = null }
      if (legacyPending !== undefined && legacyPending !== null) bindPendingWatch(ctx, pendingWatch, legacyPending, false)

      const api = {
        reload,
        refreshHealth,
        // 价格编辑:目录缺失时(重连 / 首次加载失败)可由组件主动补拉
        loadCatalog,
        // 0.3.9:窗口显示名(按窗口消耗的主行名称)
        sessionNameOf,
        // 0.4.1:前台应用内通知的点击导航与关闭
        openNotificationTarget,
        dismissInAppToast: (id) => inAppNotifications.dismiss(id),
        getUsageStats: (fromMs, toMs) => taskNotice.getUsageStats(fromMs, toMs),
        getUsageEntries: (fromMs, toMs) => taskNotice.getUsageEntries(fromMs, toMs),
        getUsageAnalysis: (fromMs, toMs) => taskNotice.getUsageAnalysis(fromMs, toMs),
        resetPlanCycle: (key, fromMs, toMs) => taskNotice.resetPlanCycle(key, fromMs, toMs),
        hasUndoPlanCycle: () => typeof taskNotice.undoPlanCycle === 'function',
        hasRenewPlanCycle: () => typeof taskNotice.renewPlanCycle === 'function',
        undoPlanCycle: (key, fromMs, toMs) => taskNotice.undoPlanCycle(key, fromMs, toMs),
        renewPlanCycle: (key, planChanged, fromMs, toMs) => taskNotice.renewPlanCycle(key, planChanged, fromMs, toMs),
        dismissPlanPending: (key, fromMs, toMs) => taskNotice.dismissPlanPending(key, fromMs, toMs),
        getHealth: () => taskNotice.getHealth(),
        getConfig: () => taskNotice.getConfig(),
        getPriceCatalog: () => taskNotice.getPriceCatalog(),
        hasProviderDirectory: () => typeof taskNotice.getProviderDirectory === 'function',
        getProviderDirectory: async () => {
          if (typeof taskNotice.getProviderDirectory !== 'function') throw new Error('宿主服务尚未加载 Provider 目录功能(remote.taskNotice.getProviderDirectory 不存在),请重启 DSH 后重试')
          const result = await taskNotice.getProviderDirectory()
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: getProviderDirectory')
          }
          return result.value
        },
        refreshProviderDirectory: async () => {
          if (typeof taskNotice.refreshProviderDirectory !== 'function') throw new Error('宿主服务尚未加载 Provider 目录重置功能,请重启 DSH 后重试')
          const result = await taskNotice.refreshProviderDirectory()
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: refreshProviderDirectory')
          }
          return result.value
        },
        deleteProviderId: async (id) => {
          if (typeof taskNotice.deleteProviderId !== 'function') throw new Error('宿主服务尚未加载 Provider 删除功能,请重启 DSH 后重试')
          const result = await taskNotice.deleteProviderId(id)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: deleteProviderId')
          }
          return result.value
        },
        hasClearUsage: () => typeof taskNotice.clearUsage === 'function',
        // 0.5.0_preview.1 追加:设置页检查更新 / 自动安装
        hasUpdateCheck: () => typeof taskNotice.checkUpdate === 'function' && typeof taskNotice.installUpdate === 'function',
        checkUpdate: async () => {
          if (typeof taskNotice.checkUpdate !== 'function') {
            throw new Error('宿主服务尚未加载检查更新功能(remote.taskNotice.checkUpdate 不存在),请重启 DSH 后重试')
          }
          const result = await taskNotice.checkUpdate()
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: checkUpdate')
          }
          return result.value
        },
        installUpdate: async (expectedVersion) => {
          if (typeof taskNotice.installUpdate !== 'function') {
            throw new Error('宿主服务尚未加载自动安装功能(remote.taskNotice.installUpdate 不存在),请重启 DSH 后重试')
          }
          const result = await taskNotice.installUpdate(String(expectedVersion ?? ''))
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: installUpdate')
          }
          return result.value
        },
        // 0.4.3:后台系统通知点击后唤醒 / 置顶桌面窗口
        revealDesktopWindow: async () => {
          if (typeof taskNotice.revealDesktopWindow !== 'function') return { revealed: false }
          const result = await taskNotice.revealDesktopWindow()
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: revealDesktopWindow')
          }
          return { revealed: !!(result.value && result.value.revealed === true) }
        },
        clearUsage: async () => {
          if (typeof taskNotice.clearUsage !== 'function') {
            throw new Error('宿主服务尚未加载清除功能(remote.taskNotice.clearUsage 不存在),请重启 DSH 后重试')
          }
          const result = await taskNotice.clearUsage()
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: clearUsage')
          }
          return result.value
        },
        updateConfig: async (patch) => {
          const result = await taskNotice.updateConfig(patch)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: updateConfig')
          }
          const cur = store.get()
          store.set({ ...cur, config: result.value })
          return result.value
        },
      }
      // 组件数据不再依赖框架的 inject-face 注入(props.hooks 可能缺失),
      // 直接在 apply 作用域内把 store/api 合并进组件 props,契约自持。
      const boundaryFallback = (error) => React.createElement('div', { className: 'tn-boundary', role: 'alert' },
        React.createElement('p', { className: 'tn-boundary-title' }, 'dsh-task-notice'),
        React.createElement('p', { className: 'tn-boundary-msg' }, t('error', { error: String(error && error.message ? error.message : error) })))
      /**
       * React 的 try/catch 只包得住 createElement,包不住真正发生在子组件 render 里的异常。
       * 用真正的 error boundary 包住每个运行时入口,单页数据异常时给出插件内兜底而不是让宿主白屏。
       * 测试桩没有 React.Component 时保持直接渲染,以便既有渲染复现台继续逐层断言。
       */
      const withBoundary = (Component) => {
        if (typeof React.Component !== 'function') return Component
        class TaskNoticeBoundary extends React.Component {
          constructor(props) { super(props); this.state = { error: null } }
          static getDerivedStateFromError(error) { return { error: error || new Error('render failed') } }
          componentDidCatch(error) {
            console.error('[dsh-task-notice] 组件渲染失败: ' + String(error && error.message ? error.message : error))
          }
          render() {
            if (this.state.error) return boundaryFallback(this.state.error)
            return React.createElement(Component, this.props)
          }
        }
        return function TaskNoticeBoundaryHost(props) {
          return React.createElement(TaskNoticeBoundary, props)
        }
      }
      const withRuntime = (Component) => {
        const SafeComponent = withBoundary(Component)
        return (props) => {
          try {
            return React.createElement(SafeComponent, Object.assign({}, props || {}, { hooks: { taskNotice: store }, api }))
          } catch (error) {
            console.error('[dsh-task-notice] 组件渲染失败: ' + String(error && error.message ? error.message : error))
            return boundaryFallback(error)
          }
        }
      }

      const slots = ctx.get('slots')
      if (slots === undefined) return

      // 0.4.1:前台应用内通知注册在 shell.overlay(帧级浮层,侧栏折叠时也常驻)。
      // 层自身 pointer-events:none,只有 .tn-toast 卡片可点,不遮挡 DSH 其它区域。
      try {
        slots.inject('shell.overlay', () => {
          const dispose = slots.register(
            { name: 'shell.overlay', id: 'task-notice-toast', order: 30 },
            withRuntime(InAppToastHost),
          )
          inAppNotifications.setHostReady(true)
          return () => {
            try { dispose() } catch { /* ignore */ }
            inAppNotifications.setHostReady(false)
          }
        })
      } catch (error) {
        inAppNotifications.setHostReady(false)
        console.warn('[dsh-task-notice] 应用内通知层注册失败: ' + String(error && error.message ? error.message : error))
      }

      // 0.3.10:整页浮层承载原本的插件页面(StatsSection)。包装组件只建一次,
      // 避免每次渲染生成新组件类型导致页面反复重挂载。
      const statsPage = withRuntime(StatsSection)
      const pageOverlay = (onClose) => React.createElement('div', { className: 'tn-page-overlay' },
        React.createElement('div', { className: 'tn-window', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sectionLabel') },
          React.createElement(statsPage, { onClose })))
      const useEscClose = (open, setOpen) => {
        React.useEffect(() => {
          if (!open) return undefined
          const onKey = (e) => {
            if (!e || e.key !== 'Escape' || e.defaultPrevented) return
            // 有未保存草稿时 Esc 与退出按钮走同一确认层:绝不隐式保存。
            if (modalCloseGuard && modalCloseGuard.hasDirty()) {
              modalCloseGuard.requestClose()
              return
            }
            setOpen(false)
          }
          window.addEventListener('keydown', onKey)
          return () => window.removeEventListener('keydown', onKey)
        }, [open])
      }
      // DSH 同款侧栏入口:沿用宿主字体 / 圆角 / hover / focus tokens,不带自定义 LOGO。
      function FooterEntry(props) {
        const el = React.createElement
        const [open, setOpen] = React.useState(false)
        useEscClose(open, setOpen)
        const wide = props !== null && props !== undefined && props.wide === true
        return el('div', { className: 'tn-foot-row ' + (wide ? 'wide' : 'compact') },
          el('button', {
            type: 'button',
            className: 'tn-foot-btn',
            'data-tn-tip': t('sectionLabel'),
            'aria-label': t('sectionLabel'),
            'aria-haspopup': 'dialog',
            'aria-expanded': open,
            onClick: () => setOpen((v) => !v),
          },
            el('span', { className: 'tn-foot-icon', 'aria-hidden': 'true' },
              el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
                el('path', { d: 'M21.21 15.89A10 10 0 1 1 8 2.83' }),
                el('path', { d: 'M22 12A10 10 0 0 0 12 2v10z' }))),
            wide ? el('span', { className: 'tn-foot-label' }, t('sectionLabel')) : null),
          open && pageOverlay(() => setOpen(false)))
      }
      // 0.3.11:插件页面入口按钮(紧凑图标,见 FooterEntry)。槽位占用核查:sidebar.footer.action
      // 是**插件共享行**(实测 cost-meter 6 个条目 + cordis-panel + 本插件);本插件
      // id task-notice-entry / order 10,order 末尾靠右,不抢宽度、不挤压同行条目。
      try {
        slots.inject('sidebar.footer.action', () => {
          const dispose = slots.register(
            { name: 'sidebar.footer.action', id: 'task-notice-entry', order: 10 },
            withRuntime(FooterEntry),
          )
          return dispose
        })
      } catch (error) {
        console.warn('[dsh-task-notice] 页面入口注册失败: ' + String(error && error.message ? error.message : error))
      }

      // 插件只保留侧栏底部入口，不再向 DSH 设置页面注册分节或保底入口。
    }
