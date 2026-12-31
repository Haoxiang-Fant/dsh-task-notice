    // ── RPC 贡献(与服务端 ./typert 清单一一对应) ───────────────────────────

    function codecOf(parse, typeSymbol) {
      // DSH 0.1.7-rc.2 客户端 typert 注册表同样要求 strict codec 携带 create()
      // 工厂——缺失会让 remote.$mount 整体失败,插件前端(入口/设置分节)
      // 全部不激活;保留 schema 字段兼容旧版宿主。
      const schema = { parse }
      return { mode: 'strict', typeSymbol, schema, create: () => schema }
    }
    const objCodec = (symbol) => codecOf((v) => {
      if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error(symbol + ': expected object')
      return v
    }, symbol)
    const numCodec = codecOf((v) => {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error('expected number')
      return v
    }, 'dsh-task-notice#Number')
    const strCodec = codecOf((v) => {
      if (typeof v !== 'string') throw new Error('expected string')
      return v
    }, 'dsh-task-notice#String')
    const boolCodec = codecOf((v) => {
      if (typeof v !== 'boolean') throw new Error('expected boolean')
      return v
    }, 'dsh-task-notice#Flag')

    const CONTRIBUTION = {
      package: 'dsh-task-notice',
      descriptors: [
        {
          id: 'dsh-task-notice#taskNotice/getHealth', service: 'taskNotice', namespace: 'taskNotice', method: 'getHealth',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#HealthState'),
        },
        {
          id: 'dsh-task-notice#taskNotice/getConfig', service: 'taskNotice', namespace: 'taskNotice', method: 'getConfig',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#ConfigState'),
        },
        {
          id: 'dsh-task-notice#taskNotice/updateConfig', service: 'taskNotice', namespace: 'taskNotice', method: 'updateConfig',
          invocation: { kind: 'direct' },
          parameters: [{ name: 'patch', wire: 'patch', source: 'json', codec: objCodec('dsh-task-notice#ConfigPatch') }],
          result: objCodec('dsh-task-notice#ConfigState'),
        },
        {
          id: 'dsh-task-notice#taskNotice/getUsageStats', service: 'taskNotice', namespace: 'taskNotice', method: 'getUsageStats',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageStats'),
        },
        {
          id: 'dsh-task-notice#taskNotice/getUsageEntries', service: 'taskNotice', namespace: 'taskNotice', method: 'getUsageEntries',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageEntries'),
        },
        {
          id: 'dsh-task-notice#taskNotice/subscribeNotifications', service: 'taskNotice', namespace: 'taskNotice', method: 'subscribeNotifications',
          invocation: { kind: 'direct' }, mode: 'stream', parameters: [], cancellation: { parameter: 'signal' },
          result: objCodec('dsh-task-notice#NotificationFrame'),
        },
        {
          id: 'dsh-task-notice#taskNotice/getPriceCatalog', service: 'taskNotice', namespace: 'taskNotice', method: 'getPriceCatalog',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#PriceCatalog'),
        },
        {
          id: 'dsh-task-notice#taskNotice/getUsageAnalysis', service: 'taskNotice', namespace: 'taskNotice', method: 'getUsageAnalysis',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageAnalysis'),
        },
        {
          id: 'dsh-task-notice#taskNotice/resetPlanCycle', service: 'taskNotice', namespace: 'taskNotice', method: 'resetPlanCycle',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'key', wire: 'key', source: 'json', codec: strCodec },
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageAnalysis'),
        },
        {
          id: 'dsh-task-notice#taskNotice/undoPlanCycle', service: 'taskNotice', namespace: 'taskNotice', method: 'undoPlanCycle',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'key', wire: 'key', source: 'json', codec: strCodec },
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageAnalysis'),
        },
        {
          id: 'dsh-task-notice#taskNotice/renewPlanCycle', service: 'taskNotice', namespace: 'taskNotice', method: 'renewPlanCycle',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'key', wire: 'key', source: 'json', codec: strCodec },
            { name: 'planChanged', wire: 'planChanged', source: 'json', codec: boolCodec },
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageAnalysis'),
        },
        {
          id: 'dsh-task-notice#taskNotice/dismissPlanPending', service: 'taskNotice', namespace: 'taskNotice', method: 'dismissPlanPending',
          invocation: { kind: 'direct' },
          parameters: [
            { name: 'key', wire: 'key', source: 'json', codec: strCodec },
            { name: 'fromMs', wire: 'fromMs', source: 'json', codec: numCodec },
            { name: 'toMs', wire: 'toMs', source: 'json', codec: numCodec },
          ],
          result: objCodec('dsh-task-notice#UsageAnalysis'),
        },
        {
          id: 'dsh-task-notice#taskNotice/clearUsage', service: 'taskNotice', namespace: 'taskNotice', method: 'clearUsage',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#ClearResult'),
        },
        {
          id: 'dsh-task-notice#taskNotice/checkUpdate', service: 'taskNotice', namespace: 'taskNotice', method: 'checkUpdate',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#UpdateResult'),
        },
        {
          id: 'dsh-task-notice#taskNotice/installUpdate', service: 'taskNotice', namespace: 'taskNotice', method: 'installUpdate',
          invocation: { kind: 'direct' },
          parameters: [{ name: 'expectedVersion', wire: 'expectedVersion', source: 'json', codec: strCodec }],
          result: objCodec('dsh-task-notice#UpdateResult'),
        },
        {
          id: 'dsh-task-notice#taskNotice/revealDesktopWindow', service: 'taskNotice', namespace: 'taskNotice', method: 'revealDesktopWindow',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#RevealResult'),
        },
        {
          id: 'dsh-task-notice#taskNotice/getProviderDirectory', service: 'taskNotice', namespace: 'taskNotice', method: 'getProviderDirectory',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#ProviderDirectory'),
        },
        {
          id: 'dsh-task-notice#taskNotice/refreshProviderDirectory', service: 'taskNotice', namespace: 'taskNotice', method: 'refreshProviderDirectory',
          invocation: { kind: 'direct' }, parameters: [],
          result: objCodec('dsh-task-notice#ProviderDirectory'),
        },
        {
          id: 'dsh-task-notice#taskNotice/deleteProviderId', service: 'taskNotice', namespace: 'taskNotice', method: 'deleteProviderId',
          invocation: { kind: 'direct' },
          parameters: [{ name: 'id', wire: 'id', source: 'json', codec: strCodec }],
          result: objCodec('dsh-task-notice#ProviderDirectory'),
        },
      ],
    }

    // ── 微型 observable store ────────────────────────────────────────────────

    function createStore(initial) {
      let state = initial
      const listeners = new Set()
      return {
        get: () => state,
        set: (next) => {
          if (Object.is(state, next)) return
          state = next
          for (const listener of [...listeners]) {
            try { listener() } catch { /* ignore */ }
          }
        },
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      }
    }

    function useStore(store) {
      const [snap, setSnap] = React.useState(store.get())
      React.useEffect(() => {
        const sync = () => setSnap(store.get())
        // 订阅前补一次同步,避免首次 render 与 effect 之间到达的更新被漏掉。
        sync()
        return store.subscribe(sync)
      }, [store])
      return snap
    }

    /** 本地随机 4 位数字验证码(重置保护)。 */
    function gen4() {
      return String(Math.floor(1000 + Math.random() * 9000))
    }

    /** 通知设置页视图切换(设置页已挂载时生效;未挂载时用户按提示手动进入)。 */
    function openPluginView(view, key) {
      try {
        window.dispatchEvent(new CustomEvent('dsh-task-notice:open-view', { detail: { view, key } }))
      } catch { /* 跨窗口事件不可用时忽略 */ }
    }
