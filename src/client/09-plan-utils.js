    // ── 设置视图(0.3.1):顶部导航「设置」选项卡 ─────────────────────────────
    // 原「消耗统计」视图中的插件配置项移至此处;另含「清除记录数据」:
    // 滑条拖到底 → 输入随机 8 位验证码 → 连续点击两次确认,才真正清空账本。
    // 0.3.2:设置页新增 Token Plan Key 管理(取代价格编辑-Token订阅)+ Provider ID 管理。

    // 从 snap.config.providers 提取 provider 显示名(目录兜底)
    const PROVIDER_NAME_CACHE = new WeakMap()
    function providerDisplayOf(providers, key) {
      const list = Array.isArray(providers) ? providers : []
      let names = PROVIDER_NAME_CACHE.get(list)
      if (names === undefined) {
        names = new Map()
        for (const p of list) {
          if (p && typeof p.id === 'string' && typeof p.displayName === 'string' && p.displayName !== '') names.set(p.id, p.displayName)
        }
        PROVIDER_NAME_CACHE.set(list, names)
      }
      return names.get(key) || (key || '')
    }

    // 归一化 plans 为可保存结构(周期字段保留,与服务端 normalizePlans 一致)
    // 0.3.12:周期只保留「窗口 + 订阅费」,tokens/cost 不落盘(读取时按账本实时算)
    function sanitizePlansWire(plans) {
      const out = {}
      for (const k of Object.keys(plans || {})) {
        const v = plans[k]
        if (!v || typeof v !== 'object') continue
        const prev = (v.prevCycle && typeof v.prevCycle === 'object')
          ? {
            start: Number(v.prevCycle.start) > 0 ? Number(v.prevCycle.start) : 0,
            end: Number(v.prevCycle.end) > 0 ? Number(v.prevCycle.end) : 0,
            fee: Number(v.prevCycle.fee) > 0 ? Number(v.prevCycle.fee) : 0,
          }
          : null
        const periodDays = Number(v.periodDays)
        out[k] = {
          enabled: v.enabled === true,
          fee: Number(v.fee) > 0 ? Number(v.fee) : 0,
          credits: Number(v.credits) > 0 ? Number(v.credits) : 0,
          startAt: Number(v.startAt) > 0 ? Number(v.startAt) : 0,
          periodDays: Number.isFinite(periodDays) && periodDays > 0 ? Math.min(3650, Math.round(periodDays)) : 31,
          resetMode: v.resetMode === 'monthly' ? 'monthly' : 'days',
          cycleStart: Number(v.cycleStart) > 0 ? Number(v.cycleStart) : 0,
          cycleEnd: Number(v.cycleEnd) > 0 ? Number(v.cycleEnd) : 0,
          prevCycle: prev,
        }
        // 0.3.4:周期 TID / 归档历史窗口 / 待确认 / 撤回快照原样保留(内部身份不向用户显示)
        if (typeof v.tid === 'string' && v.tid !== '') out[k].tid = v.tid
        // 0.3.14:连续订阅 / 下次续费生效的订阅信息 / 合并进来的来源 Key
        out[k].autoRenew = v.autoRenew === true
        if (v.nextPlan && typeof v.nextPlan === 'object') {
          const npDays = Number(v.nextPlan.periodDays)
          out[k].nextPlan = {
            fee: Number(v.nextPlan.fee) > 0 ? Number(v.nextPlan.fee) : 0,
            credits: Number(v.nextPlan.credits) > 0 ? Number(v.nextPlan.credits) : 0,
            periodDays: Number.isFinite(npDays) && npDays > 0 ? Math.min(3650, Math.round(npDays)) : 31,
            resetMode: v.nextPlan.resetMode === 'monthly' ? 'monthly' : 'days',
          }
        } else {
          out[k].nextPlan = null
        }
        out[k].mergedKeys = Array.isArray(v.mergedKeys)
          ? v.mergedKeys.filter((s) => typeof s === 'string' && s !== '' && s !== k)
          : []
        if (v.cycles && typeof v.cycles === 'object' && !Array.isArray(v.cycles)) {
          const cycles = {}
          for (const tid of Object.keys(v.cycles)) {
            const c = v.cycles[tid]
            if (!c || typeof c !== 'object') continue
            cycles[tid] = {
              start: Number(c.start) > 0 ? Number(c.start) : 0,
              end: Number(c.end) > 0 ? Number(c.end) : 0,
              fee: Number(c.fee) > 0 ? Number(c.fee) : 0,
            }
          }
          if (Object.keys(cycles).length > 0) out[k].cycles = cycles
        }
        if (v.pending && typeof v.pending === 'object' && Number(v.pending.at) > 0) out[k].pending = { at: Number(v.pending.at) }
        if (v._undo && typeof v._undo === 'object') {
          const undo = {
            cycleStart: Number(v._undo.cycleStart) > 0 ? Number(v._undo.cycleStart) : 0,
            cycleEnd: Number(v._undo.cycleEnd) > 0 ? Number(v._undo.cycleEnd) : 0,
            prevCycle: null,
          }
          if (v._undo.prevCycle && typeof v._undo.prevCycle === 'object') {
            undo.prevCycle = {
              start: Number(v._undo.prevCycle.start) > 0 ? Number(v._undo.prevCycle.start) : 0,
              end: Number(v._undo.prevCycle.end) > 0 ? Number(v._undo.prevCycle.end) : 0,
              fee: Number(v._undo.prevCycle.fee) > 0 ? Number(v._undo.prevCycle.fee) : 0,
            }
          }
          if (typeof v._undo.tid === 'string' && v._undo.tid !== '') undo.tid = v._undo.tid
          out[k]._undo = undo
        }
      }
      return out
    }

    /** 深度拷贝 plans / providers 的纯净对象 */
    function deepClone(v) {
      try { return JSON.parse(JSON.stringify(v === undefined ? null : v)) } catch { return (v === undefined ? null : v) }
    }

    /**
     * 订阅合并(0.3.14):把 dropKey 的订阅/历史并入 keepKey。
     * 订阅数据(订阅费 / Credit / 有效期 / 当前周期)以**最先设置为 Token Plan 的
     * Key**(startAt 更早者)为准;两份 Key 的全部周期窗口并集进 cycles,累计订阅费
     * 才不会漏。返回新的 plans 对象(不修改入参)。
     */
    function mergePlanForKeep(plans, keepKey, dropKey) {
      const next = sanitizePlansWire(plans)
      const keepPlan = next[keepKey]
      const dropPlan = next[dropKey]
      if (!keepPlan || !dropPlan) return next
      const startOf = (p) => Number(p.startAt) || Number(p.cycleStart) || 0
      const a = startOf(keepPlan)
      const b = startOf(dropPlan)
      const base = (b > 0 && (a === 0 || b < a)) ? dropPlan : keepPlan
      const cycles = { ...(base.cycles && typeof base.cycles === 'object' ? base.cycles : {}) }
      for (const p of [keepPlan, dropPlan]) {
        const cyc = p.cycles !== null && typeof p.cycles === 'object' ? p.cycles : {}
        for (const tid of Object.keys(cyc)) if (cycles[tid] === undefined) cycles[tid] = cyc[tid]
        // 非基底 Key 的当前周期也归档进历史窗口,累计订阅费才不会漏
        if (p !== base && typeof p.tid === 'string' && p.tid !== '' && !cycles[p.tid] && Number(p.cycleStart) > 0 && Number(p.cycleEnd) > 0) {
          cycles[p.tid] = { start: Number(p.cycleStart), end: Number(p.cycleEnd), fee: Number(p.fee) > 0 ? Number(p.fee) : 0 }
        }
      }
      const merged = new Set(Array.isArray(base.mergedKeys) ? base.mergedKeys : [])
      for (const s of Array.isArray(keepPlan.mergedKeys) ? keepPlan.mergedKeys : []) merged.add(s)
      for (const s of Array.isArray(dropPlan.mergedKeys) ? dropPlan.mergedKeys : []) merged.add(s)
      merged.add(dropKey)
      merged.delete(keepKey)
      next[keepKey] = { ...base, cycles, mergedKeys: [...merged] }
      delete next[dropKey]
      return next
    }

    // Token Plan Key 管理(0.3.2):管理所有 Key(Provider)的 Token Plan 设置,
    // 删除该 Key 原有的 Token plan 属性;取代原「价格编辑-Token订阅」。
