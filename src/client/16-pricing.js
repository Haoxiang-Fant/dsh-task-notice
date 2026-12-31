    // ── 价格编辑视图(2026-12-16 重构)──────────────────────────────────────────
    // 页面只负责两件事:
    //   1) 列出当前 DSH 可用的模型(全局模型设置目录 ∪ 账本出现过的模型),每张
    //      模型卡片展开后只列出「包含该模型的 Provider ID」;每个 Provider ID 行有
    //      折叠的「基准价格」搜索框,选中后写 config.priceBaselines 并立即参与计价。
    //   2) 下方按 Key(Provider ID)独立选择计价币种,保存到 config.providerCurrencies,
    //      只保存选择,不参与金额计算(金额一律人民币)。
    function PricingSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [expanded, setExpanded] = React.useState([])
      // 0.4.0-preview.3:收起时先保留 240ms 播放折叠过渡,结束后再卸载展开区
      const [closing, setClosing] = React.useState([])
      const closeTimersRef = React.useRef({})
      React.useEffect(() => () => {
        const timers = closeTimersRef.current
        for (const k of Object.keys(timers)) clearTimeout(timers[k])
      }, [])
      // 全量账目只用来枚举「账本里出现过的模型 / Provider」,从 0 到当前
      const [enumData, setEnumData] = React.useState(null)
      const [dir, setDir] = React.useState(null)
      const [baseOpen, setBaseOpen] = React.useState(null)
      const [baseQuery, setBaseQuery] = React.useState('')
      const [saveErr, setSaveErr] = React.useState(null)
      // 2026-12-18:价格编辑的全部改动先进入本地草稿,只有左下角「保存更改」才写回配置。
      // draft = { baselines, customs, multipliers, currencies };null = 尚无未保存改动。
      // multipliers / customs 的叶子值用字符串保存,以保留 "0." 等输入中间态。
      const [draft, setDraft] = useClientDraft('pricing:draft', null)
      const [bulkDraft, setBulkDraft] = useClientDraft('pricing:bulk', () => ({}))
      const catalog = snap.catalog

      React.useEffect(() => {
        let alive = true
        api.getUsageStats(0, Date.now()).then((res) => {
          if (!alive) return
          if (res && typeof res === 'object' && res.ok === true && res.value) setEnumData(res.value)
        }).catch(() => { /* 账目不可用时仅展示目录模型 */ })
        if (typeof api.hasProviderDirectory === 'function' && api.hasProviderDirectory()) {
          api.getProviderDirectory().then((value) => {
            if (!alive) return
            if (value && Array.isArray(value.list)) setDir(value.list)
          }).catch(() => { /* 目录不可用时回退 config.providers */ })
        }
        // 2026-12-17:目录尚未就绪(重连后 / 首次加载失败)时主动补拉一次;失败仍可再次打开菜单重试。
        if (!snap.catalog && typeof api.loadCatalog === 'function') void api.loadCatalog()
        return () => { alive = false }
        // 清除账本后(设置页)重新枚举模型(消耗记录已清空)
      }, [api, props.clearVersion || 0])

      const dirProviders = dir || ((snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
      const dirNames = React.useMemo(() => modelNameIndexOf(dirProviders), [dirProviders])

      // 模型枚举:当前 DSH Provider 目录 ∪ 账本出现过的模型
      const enumKeys = (enumData && Array.isArray(enumData.keys)) ? enumData.keys : []
      const modelNames = React.useMemo(() => {
        const providerOfModel = new Map()
        const modelSet = new Set()
        const canonicalByLower = new Map()
        const addModel = (model, provider) => {
          if (typeof model !== 'string' || model === '') return
          const lower = model.toLowerCase()
          let canonical = canonicalByLower.get(lower)
          if (canonical === undefined) {
            canonical = model
            canonicalByLower.set(lower, canonical)
            modelSet.add(canonical)
          }
          if (provider === undefined || provider === null || provider === '') return
          if (!providerOfModel.has(canonical)) providerOfModel.set(canonical, new Set())
          providerOfModel.get(canonical).add(provider)
        }
        for (const row of enumKeys) {
          for (const m of (Array.isArray(row.models) ? row.models : [])) {
            if (!m || typeof m.model !== 'string' || m.model === '') continue
            addModel(m.model, m.provider || row.key)
          }
        }
        // 目录条目 models = [{ id, name }](兼容旧字符串数组)
        for (const p of dirProviders) {
          if (!p || !Array.isArray(p.models)) continue
          for (const item of p.models) {
            const id = typeof item === 'string' ? item : (item !== null && typeof item === 'object' && typeof item.id === 'string' ? item.id : '')
            addModel(id, p.id || '')
          }
        }
        const displayOfModel = (model, provs) => modelDisplayName(model, catalog, dirNames, provs.length === 1 ? provs[0] : '')
        const providersFor = (model) => {
          const set = providerOfModel.get(model)
          return set ? [...set].filter((p) => p !== '' && p !== 'unknown').sort((a, b) => a.localeCompare(b)) : []
        }
        // 排序与旧页面一致:按模型 ID(localeCompare),同 ID 再按显示名
        return [...modelSet]
          .map((model) => ({ model, provs: providersFor(model) }))
          .sort((a, b) => a.model.localeCompare(b.model) || displayOfModel(a.model, a.provs).localeCompare(displayOfModel(b.model, b.provs)))
      }, [enumData, dirProviders, catalog, dirNames])
      const displayOfModel = (model, provs) => modelDisplayName(model, catalog, dirNames, provs.length === 1 ? provs[0] : '')
      // 展开立即加回;收起先记入 closing 让 grid 行高过渡到 0 再移除
      const toggleExpand = (model) => {
        const wasOpen = expanded.includes(model)
        setExpanded((prev) => (prev.includes(model) ? prev.filter((m) => m !== model) : prev.concat(model)))
        const timers = closeTimersRef.current
        if (wasOpen) {
          setClosing((prev) => (prev.includes(model) ? prev : prev.concat(model)))
          if (timers[model]) clearTimeout(timers[model])
          timers[model] = setTimeout(() => {
            delete timers[model]
            setClosing((prev) => prev.filter((m) => m !== model))
          }, 240)
        } else {
          if (timers[model]) { clearTimeout(timers[model]); delete timers[model] }
          setClosing((prev) => (prev.includes(model) ? prev.filter((m) => m !== model) : prev))
        }
      }

      // 2026-12-18:配置 → 可编辑文本草稿的基线快照(所有字段都不改动时 draft 保持 null)
      const savedBaselines = (snap.config && snap.config.priceBaselines && typeof snap.config.priceBaselines === 'object' && !Array.isArray(snap.config.priceBaselines))
        ? snap.config.priceBaselines
        : {}
      const savedCustoms = (snap.config && snap.config.priceCustoms && typeof snap.config.priceCustoms === 'object' && !Array.isArray(snap.config.priceCustoms))
        ? snap.config.priceCustoms
        : {}
      const savedMultipliers = (snap.config && snap.config.priceMultipliers && typeof snap.config.priceMultipliers === 'object' && !Array.isArray(snap.config.priceMultipliers))
        ? snap.config.priceMultipliers
        : {}
      const curMap = (snap.config && snap.config.providerCurrencies && typeof snap.config.providerCurrencies === 'object' && !Array.isArray(snap.config.providerCurrencies))
        ? snap.config.providerCurrencies
        : {}
      const textifyCustoms = (raw) => {
        const out = {}
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out
        for (const pid of Object.keys(raw)) {
          const byModel = raw[pid]
          if (byModel === null || typeof byModel !== 'object' || Array.isArray(byModel)) continue
          const row = {}
          for (const model of Object.keys(byModel)) {
            const entry = byModel[model]
            if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) continue
            const texts = {}
            for (const [k] of BASE_PRICE_KEYS) texts[k] = entry[k] === undefined || entry[k] === null ? '' : String(entry[k])
            row[model] = texts
          }
          if (Object.keys(row).length > 0) out[pid] = row
        }
        return out
      }
      const textifyNumbers = (raw) => {
        const out = {}
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return out
        for (const pid of Object.keys(raw)) {
          const byModel = raw[pid]
          if (byModel === null || typeof byModel !== 'object' || Array.isArray(byModel)) continue
          const row = {}
          for (const model of Object.keys(byModel)) row[model] = String(byModel[model])
          if (Object.keys(row).length > 0) out[pid] = row
        }
        return out
      }
      const baseDraft = React.useMemo(() => ({
        baselines: savedBaselines,
        customs: textifyCustoms(savedCustoms),
        multipliers: textifyNumbers(savedMultipliers),
        currencies: curMap,
      }), [savedBaselines, savedCustoms, savedMultipliers, curMap])
      const curDraft = draft || baseDraft
      const curBaselines = curDraft.baselines || {}
      const curCustoms = curDraft.customs || {}
      const curMultipliers = curDraft.multipliers || {}
      const curCurrencies = curDraft.currencies || {}

      /** 以 (Provider ID, 模型) 取配置值,模型名大小写不敏感。 */
      const modelValueOf = (all, pid, model) => {
        const row = all && typeof all === 'object' ? all[pid] : null
        if (!row || typeof row !== 'object' || Array.isArray(row)) return undefined
        if (Object.prototype.hasOwnProperty.call(row, model)) return row[model]
        const lower = String(model).toLowerCase()
        for (const k of Object.keys(row)) if (k.toLowerCase() === lower) return row[k]
        return undefined
      }
      /** 写入 (Provider ID, 模型) 的值,并清掉同一模型的大小写旧键;value=undefined 表示删除。 */
      const setModelValue = (all, pid, model, value) => {
        const row = all[pid] && typeof all[pid] === 'object' && !Array.isArray(all[pid]) ? { ...all[pid] } : {}
        const lower = String(model).toLowerCase()
        for (const k of Object.keys(row)) if (k.toLowerCase() === lower) delete row[k]
        if (value !== undefined) row[model] = value
        if (Object.keys(row).length === 0) delete all[pid]
        else all[pid] = row
      }
      /** 修改草稿:自动复制,回到已保存状态时清空 draft(左下角保存变回禁用)。 */
      const editDraft = (mutate) => {
        setDraft((prev) => {
          const next = deepClone(prev || baseDraft)
          mutate(next)
          return JSON.stringify(next) === JSON.stringify(baseDraft) ? null : next
        })
      }
      /** 倍率:空 = 默认 1;0 合法(免费);范围 [0,1000]。 */
      const parseMult = (text) => {
        const raw = String(text ?? '').trim()
        if (raw === '') return 1
        const n = Number(raw)
        if (!Number.isFinite(n) || n < 0 || n > 1000) return null
        return Math.round(n * 1e6) / 1e6
      }
      const parsePriceText = (text) => {
        const raw = String(text ?? '').trim()
        if (raw === '') return 0
        const n = Number(raw)
        return Number.isFinite(n) && n >= 0 ? n : null
      }
      const baselineOf = (pid, model) => {
        const v = modelValueOf(curBaselines, pid, model)
        return typeof v === 'string' ? v : ''
      }
      const multTextOf = (pid, model) => {
        const v = modelValueOf(curMultipliers, pid, model)
        return v === undefined || v === null ? '1' : String(v)
      }
      /** 预览用数值;非法中间态按默认 1 展示(保存时仍会拦截)。 */
      const multOf = (pid, model) => {
        const n = parseMult(multTextOf(pid, model))
        return n === null ? 1 : n
      }
      const sameMult = (pid) => {
        const vals = []
        for (const item of modelNames) if (item.provs.includes(pid)) vals.push(multOf(pid, item.model))
        if (vals.length === 0) return null
        return vals.every((v) => Math.abs(v - vals[0]) < 1e-9) ? vals[0] : null
      }
      const bulkTextOf = (pid) => {
        if (Object.prototype.hasOwnProperty.call(bulkDraft, pid)) return bulkDraft[pid]
        const v = sameMult(pid)
        return v === null ? '' : String(v)
      }
      const customEntryOf = (state, pid, model) => {
        const entry = modelValueOf(state.customs || {}, pid, model)
        return entry && typeof entry === 'object' && !Array.isArray(entry) ? entry : null
      }
      /** 某 (Provider ID, 模型) 当前生效的基准价(自定义 / 所选目录 / 自动匹配目录)。 */
      const basePricesOf = (state, pid, model) => {
        const id = typeof modelValueOf(state.baselines || {}, pid, model) === 'string' ? modelValueOf(state.baselines || {}, pid, model) : ''
        if (id === CUSTOM_BASELINE_ID) {
          const entry = customEntryOf(state, pid, model)
          const out = {}
          for (const [k] of BASE_PRICE_KEYS) {
            const n = entry === null ? 0 : parsePriceText(entry[k])
            out[k] = n === null ? 0 : n
          }
          return out
        }
        if (id !== '') return baselinePrices(catalog, id)
        const auto = baselineAutoId(catalog, model)
        if (auto === '') return { cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0 }
        return baselinePrices(catalog, auto)
      }
      const setBaseline = (pid, model, id) => {
        setSaveErr(null)
        editDraft((next) => {
          // 首次选「自定义价格」时用当前生效的基准价预填,避免保存后突然全变成 0。
          if (id === CUSTOM_BASELINE_ID && customEntryOf(next, pid, model) === null) {
            const prefilled = basePricesOf(next, pid, model)
            const texts = {}
            for (const [k] of BASE_PRICE_KEYS) texts[k] = String(prefilled[k])
            setModelValue(next.customs, pid, model, texts)
          }
          setModelValue(next.baselines, pid, model, id === '' ? undefined : id)
        })
      }
      const setCustomPrice = (pid, model, priceKey, text) => {
        setSaveErr(null)
        editDraft((next) => {
          const old = customEntryOf(next, pid, model)
          const entry = old === null ? {} : { ...old }
          for (const [k] of BASE_PRICE_KEYS) if (entry[k] === undefined || entry[k] === null) entry[k] = '0'
          entry[priceKey] = text
          setModelValue(next.customs, pid, model, entry)
        })
      }
      const setModelMultiplier = (pid, model, text) => {
        setSaveErr(null)
        setBulkDraft((prev) => {
          if (!Object.prototype.hasOwnProperty.call(prev, pid)) return prev
          const next = { ...prev }
          delete next[pid]
          return next
        })
        editDraft((next) => setModelValue(next.multipliers, pid, model, text))
      }
      const setBulkMultiplier = (pid, text) => {
        setSaveErr(null)
        setBulkDraft((prev) => ({ ...prev, [pid]: text }))
        editDraft((next) => {
          for (const item of modelNames) if (item.provs.includes(pid)) setModelValue(next.multipliers, pid, item.model, text)
        })
      }
      const setProviderCurrency = (pid, value) => {
        setSaveErr(null)
        editDraft((next) => { next.currencies = { ...(next.currencies || {}), [pid]: value === 'USD' ? 'USD' : 'CNY' } })
      }
      /** 保存返回的配置里是否带某字段?缺字段说明宿主进程还在跑旧版插件(需重启 DSH Desktop)。 */
      const hostSupportsField = (cfg, field) => !!(cfg && typeof cfg === 'object' && Object.prototype.hasOwnProperty.call(cfg, field))
      /**
       * 统一保存入口(左下角「保存更改」→ StatsSection.saveAllDrafts → 这里)。
       * 校验草稿后一次写入 priceBaselines / priceMultipliers / priceCustoms / providerCurrencies;
       * 保存成功才清空草稿,失败则把错误留在价格页并保持未保存状态。
       */
      const savePricingDraft = async () => {
        if (draft === null) return
        const snapshot = draft
        const snapshotBulk = bulkDraft
        setSaveErr(null)
        const nextBaselines = {}
        let hasCustomBaseline = false
        for (const pid of Object.keys(draft.baselines || {})) {
          const row = draft.baselines[pid]
          if (!row || typeof row !== 'object' || Array.isArray(row)) continue
          const clean = {}
          for (const model of Object.keys(row)) {
            const id = row[model]
            if (typeof id === 'string' && id !== '') {
              clean[model] = id
              if (id === CUSTOM_BASELINE_ID) hasCustomBaseline = true
            }
          }
          if (Object.keys(clean).length > 0) nextBaselines[pid] = clean
        }
        const nextMultipliers = {}
        for (const pid of Object.keys(draft.multipliers || {})) {
          const row = draft.multipliers[pid]
          if (!row || typeof row !== 'object' || Array.isArray(row)) continue
          const clean = {}
          for (const model of Object.keys(row)) {
            const parsed = parseMult(row[model])
            if (parsed === null) { setSaveErr(t('priceMultiplierInvalid')); return }
            if (parsed !== 1) clean[model] = parsed
          }
          if (Object.keys(clean).length > 0) nextMultipliers[pid] = clean
        }
        const nextCustoms = {}
        for (const pid of Object.keys(nextBaselines)) {
          for (const model of Object.keys(nextBaselines[pid])) {
            if (nextBaselines[pid][model] !== CUSTOM_BASELINE_ID) continue
            const entry = customEntryOf(draft, pid, model)
            const clean = {}
            for (const [k] of BASE_PRICE_KEYS) {
              const parsed = entry === null ? 0 : parsePriceText(entry[k])
              if (parsed === null) { setSaveErr(t('priceCustomInvalid')); return }
              clean[k] = parsed
            }
            if (!nextCustoms[pid]) nextCustoms[pid] = {}
            nextCustoms[pid][model] = clean
          }
        }
        const nextCurrencies = {}
        for (const pid of Object.keys(draft.currencies || {})) nextCurrencies[pid] = draft.currencies[pid] === 'USD' ? 'USD' : 'CNY'
        try {
          const cfg = await api.updateConfig({
            priceBaselines: nextBaselines,
            priceMultipliers: nextMultipliers,
            priceCustoms: nextCustoms,
            providerCurrencies: nextCurrencies,
          })
          // 旧宿主进程可能还不认识 priceCustoms:只要没有选自定义基准价,保存倍率 / 币种仍应正常成功。
          if (!hostSupportsField(cfg, 'priceBaselines') || !hostSupportsField(cfg, 'priceMultipliers')
            || !hostSupportsField(cfg, 'providerCurrencies') || (hasCustomBaseline && !hostSupportsField(cfg, 'priceCustoms'))) {
            setSaveErr(t('priceHostOutdated'))
            return
          }
          // 旧版宿主 normalizeMultipliers 会丢弃 0,回读后 UI 就变回默认 1。发现 0 没有真正落盘时
          // 保留草稿(输入框仍是 0)并明确提示重启,不要静默把 0 改回 1。
          let zeroLost = false
          for (const pid of Object.keys(nextMultipliers)) {
            for (const model of Object.keys(nextMultipliers[pid])) {
              if (nextMultipliers[pid][model] !== 0) continue
              const saved = modelValueOf(cfg.priceMultipliers, pid, model)
              if (saved === undefined || Number(saved) !== 0) { zeroLost = true; break }
            }
            if (zeroLost) break
          }
          if (zeroLost) {
            setSaveErr(t('priceZeroMultiplierHostOutdated'))
            return
          }
          setDraft((prev) => (prev === snapshot ? null : prev))
          setBulkDraft((prev) => (prev === snapshotBulk ? {} : prev))
        } catch (err) {
          setSaveErr(String(err && err.message ? err.message : err))
        }
      }
      // 草稿登记到 StatsSection:左下角「保存更改」据此启用 / 禁用、点击时调用 savePricingDraft。
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('pricing', draft !== null, savePricingDraft)
      })

      // 点击基准价字段以外的任何地方关闭候选(滚轮 / 拖动滚动条不会触发此事件,候选仍可滚动)。
      React.useEffect(() => {
        if (baseOpen === null) return undefined
        const onDown = (e) => {
          const target = e && e.target
          if (target && typeof target.closest === 'function' && target.closest('.tn-combo')) return
          setBaseOpen(null)
          setBaseQuery('')
        }
        document.addEventListener('pointerdown', onDown, true)
        return () => document.removeEventListener('pointerdown', onDown, true)
      }, [baseOpen])

      // 下方「各 Key 的币种」:全部可用 Provider = Provider 目录 ∪ 账本里出现过的 Key
      const providerSet = new Set()
      for (const p of dirProviders) if (p && typeof p.id === 'string' && p.id !== '' && p.id !== 'unknown') providerSet.add(p.id)
      for (const row of enumKeys) if (row && typeof row.key === 'string' && row.key !== '' && row.key !== 'unknown') providerSet.add(row.key)
      const currencyKeys = [...providerSet].sort((a, b) => a.localeCompare(b))
      const currencyOf = (pid) => (curCurrencies[pid] === 'USD' ? 'USD' : 'CNY')

      const baseKeyOf = (pid, model) => model + '\u0000' + pid
      /** 一个价格块的表格:表头(5 个 token 类型)+ 时段行(谷时/峰时,或无峰谷的「基础」)。 */
      const priceTableEl = (prices, peaks, tableKey) => {
        const th = (labelKey, extra) => el('span', { className: 'tn-price-th' + (extra ? ' ' + extra : ''), key: labelKey }, t(labelKey))
        const tierRow = (key, tierLabel, values, isPeak) => el('div', { className: 'tn-price-tr', key }, [
          el('span', { className: 'tn-price-tier' + (isPeak ? ' tn-price-tier-peak' : ''), key: 'tier' }, tierLabel),
          ...BASE_PRICE_KEYS.map(([k, labelKey]) => el('span', {
            className: 'tn-price-td' + (Number(values[k]) === 0 ? ' zero' : ''),
            key: k,
            'data-tn-tip': t(labelKey) + ' ' + fmtPriceUnit(values[k]) + ' / 1M',
          }, fmtPriceUnit(values[k]))),
        ])
        return el('div', { className: 'tn-price-table', key: tableKey }, [
          el('div', { className: 'tn-price-tr tn-price-tr-head', key: 'head' }, [
            el('span', { className: 'tn-price-th tn-price-th-tier', key: 'tier' }, t('priceTierHeader')),
            ...BASE_PRICE_KEYS.map(([k, labelKey]) => th(labelKey)),
          ]),
          peaks
            ? tierRow('off', t('priceOffPeakShort'), peaks.offPeak || prices, false)
            : tierRow('base', t('priceBaseShort'), prices, false),
          peaks ? tierRow('peak', t('pricePeakShort'), peaks.peak || prices, true) : null,
        ])
      }
      /** 一个价格块:标题条(标题 + 倍率徽标 + 单位)+ 价格表。 */
      const pricePanelEl = (key, title, badge, prices, peaks, extraClass) => el('div', { className: 'tn-price-panel' + (extraClass ? ' ' + extraClass : ''), key }, [
        el('div', { className: 'tn-price-panel-head', key: 'head' }, [
          el('span', { className: 'tn-price-panel-title', key: 'title' }, title),
          badge ? el('span', { className: 'tn-price-panel-badge', key: 'badge' }, badge) : null,
          el('span', { className: 'tn-price-unit', key: 'unit' }, t('pricePerMillion')),
        ]),
        priceTableEl(prices, peaks, 'table'),
      ])
      /** 显示价格框:倍率为 1 只有基准价格;倍率不为 1 时基准价灰掉,实际价格高亮。0 倍率时实际价全为 0。 */
      const displayPricesEl = (pid, model) => {
        const chosenId = baselineOf(pid, model)
        const chosenCustom = chosenId === CUSTOM_BASELINE_ID
        let base
        let peaks
        if (chosenCustom) {
          base = basePricesOf(curDraft, pid, model)
          peaks = null
        } else {
          const entryId = chosenId !== '' ? chosenId : baselineAutoId(catalog, model)
          if (entryId === '' || !catalog || !catalog[entryId]) {
            return el('div', { className: 'tn-price-box' }, el('p', { className: 'tn-empty' }, t('priceNoCatalogMatch')))
          }
          base = baselinePrices(catalog, entryId)
          peaks = baselinePeaks(catalog, entryId)
        }
        const mult = multOf(pid, model)
        const customBadge = chosenCustom ? t('priceBaselineCustom') : null
        const panels = mult === 1
          ? [pricePanelEl('base', t('priceBaseTitle'), customBadge, base, peaks, '')]
          : [
            pricePanelEl('base', t('priceBaselineColumn'), customBadge || '×1', base, peaks, 'muted'),
            pricePanelEl('actual', t('priceActualTitle'), '×' + String(mult), scalePriceBy(base, mult),
              peaks ? { offPeak: scalePriceBy(peaks.offPeak || base, mult), peak: scalePriceBy(peaks.peak || peaks.offPeak || base, mult) } : null,
              'actual'),
          ]
        return el('div', { className: 'tn-price-box', 'aria-label': t('priceDisplayLabel') }, panels)
      }

      return el('div', { className: 'tn-price-page' },
        el('div', { className: 'tn-block-head' },
          el('h3', { className: 'tn-block-title' }, t('priceModelRows'))),
        saveErr !== null ? el('div', { className: 'tn-err', role: 'alert' }, t('priceSaveError', { error: saveErr })) : null,
        modelNames.length === 0
          ? el('p', { className: 'tn-empty' }, t('priceModelsEmpty'))
          : el('div', { className: 'tn-model-cards' },
            modelNames.map(({ model, provs }) => {
              const isExp = expanded.includes(model)
              const isClosingModel = !isExp && closing.includes(model)
              return el('div', { className: 'tn-card2' + (isExp ? ' open' : ''), key: model },
                el('div', {
                  className: 'tn-card-head', role: 'button', tabIndex: 0, 'aria-expanded': isExp,
                  onClick: () => toggleExpand(model),
                  onKeyDown: (e) => {
                    if (e && (e.key === 'Enter' || e.key === ' ')) {
                      if (typeof e.preventDefault === 'function') e.preventDefault()
                      toggleExpand(model)
                    }
                  },
                },
                  // 显示层用模型显示名,悬停显示原始模型 ID
                  el('span', { className: 'tn-expand-mark', 'aria-hidden': 'true' }, '▸'),
                  el('span', { className: 'tn-model-name', 'data-tn-tip': model }, displayOfModel(model, provs)),
                  provs.length > 0 ? el('span', { className: 'tn-model-meta' }, t('providerSubLabel') + ' × ' + String(provs.length)) : null),
                (isExp || isClosingModel)
                  ? el('div', { className: 'tn-collapse' + (isExp ? ' is-open' : '') },
                    el('div', { className: 'tn-collapse-inner' },
                      el('div', { className: 'tn-prov-list' },
                    provs.length === 0 ? el('p', { className: 'tn-empty' }, t('noProvidersHint')) : null,
                    provs.map((pid) => {
                      const bKey = baseKeyOf(pid, model)
                      const isBaseOpen = baseOpen === bKey
                      const selectedId = baselineOf(pid, model)
                      const isCustom = selectedId === CUSTOM_BASELINE_ID
                      const selectedName = isCustom ? t('priceBaselineCustom') : (selectedId !== '' ? baselineDisplayName(catalog, selectedId) : '')
                      const options = isBaseOpen ? baselineCandidates(catalog, model, baseQuery) : []
                      const optionEls = options.map((opt) => {
                        const entry = catalog[opt.id]
                        const out = entry && entry.cny ? entry.cny.output : null
                        return el('button', {
                          type: 'button',
                          key: opt.id,
                          role: 'option',
                          'aria-selected': !isCustom && selectedId === opt.id,
                          className: 'tn-base-option' + (!isCustom && selectedId === opt.id ? ' selected' : ''),
                          onMouseDown: (e) => { if (typeof e.preventDefault === 'function') e.preventDefault() },
                          onClick: () => {
                            setBaseOpen(null)
                            setBaseQuery('')
                            setBaseline(pid, model, opt.id)
                          },
                        },
                          el('span', { className: 'tn-base-option-name' }, opt.name),
                          el('span', { className: 'tn-base-option-id' }, opt.id),
                          typeof out === 'number'
                            ? el('span', { className: 'tn-base-option-price' }, t('priceBaselineOutput', { output: String(out) }))
                            : null)
                      })
                      // 候选第一项始终是「自定义价格」,其余内置目录项在其后可滚动查看。
                      const customOptionEl = el('button', {
                        type: 'button',
                        key: CUSTOM_BASELINE_ID,
                        role: 'option',
                        'aria-selected': isCustom,
                        className: 'tn-base-option tn-base-option-custom' + (isCustom ? ' selected' : ''),
                        onMouseDown: (e) => { if (typeof e.preventDefault === 'function') e.preventDefault() },
                        onClick: () => {
                          setBaseOpen(null)
                          setBaseQuery('')
                          setBaseline(pid, model, CUSTOM_BASELINE_ID)
                        },
                      },
                        el('span', { className: 'tn-base-option-name' }, t('priceBaselineCustom')),
                        el('span', { className: 'tn-base-option-id' }, t('priceBaselineCustomHint')))
                      const optionListEl = el('div', { className: 'tn-base-options', role: 'listbox', 'aria-label': t('priceBaselineTitle') }, [customOptionEl].concat(optionEls))
                      const menuEl = isBaseOpen
                        ? el('div', { className: 'tn-base-menu' },
                          optionListEl,
                          !catalog
                            ? el('div', { className: 'tn-base-menu-empty tn-base-menu-retry' },
                              el('span', { key: 'msg' }, t('priceBaselineLoading')),
                              typeof api.loadCatalog === 'function'
                                ? el('button', {
                                  type: 'button', key: 'retry', className: 'tn-btn tn-base-retry',
                                  onMouseDown: (e) => { if (typeof e.preventDefault === 'function') e.preventDefault() },
                                  onClick: () => { void api.loadCatalog() },
                                }, t('retry'))
                                : null)
                            : optionEls.length === 0
                              ? el('p', { className: 'tn-base-menu-empty' }, t('priceBaselineEmpty'))
                              : null,
                          selectedId !== ''
                            ? el('button', {
                              type: 'button', className: 'tn-btn tn-base-clear',
                              onMouseDown: (e) => { if (typeof e.preventDefault === 'function') e.preventDefault() },
                              onClick: () => { setBaseOpen(null); setBaseQuery(''); setBaseline(pid, model, '') },
                            }, t('priceBaselineClear'))
                            : null)
                        : null
                      const baselineField = el('div', {
                        className: 'tn-field tn-field-base',
                        onBlur: (e) => {
                          const next = e && e.relatedTarget
                          const cur = e && e.currentTarget
                          if (next && cur && typeof cur.contains === 'function' && cur.contains(next)) return
                          // next 为空也可能是按住候选滚动条(不抢焦点):交给 document pointerdown 判断,
                          // 这里只处理键盘 Tab 离开的情况。
                          if (!next) return
                          setBaseOpen(null)
                          setBaseQuery('')
                        },
                      },
                        el('span', { className: 'tn-field-label' }, t('priceBaselineTitle')),
                        el('div', { className: 'tn-combo' },
                          el('input', {
                            className: 'tn-input tn-combo-input',
                            type: 'text',
                            role: 'combobox',
                            autoComplete: 'off',
                            'aria-expanded': isBaseOpen,
                            'aria-controls': isBaseOpen ? 'tn-base-menu-' + bKey.replace(/\u0000/g, '-') : undefined,
                            'aria-label': t('priceBaselineTitle') + ': ' + model + ' / ' + pid,
                            'data-tn-tip': t('priceBaselineTip'),
                            placeholder: isBaseOpen ? t('priceBaselineSearch') : t('priceBaselineAuto'),
                            value: isBaseOpen ? baseQuery : (selectedId !== '' ? (isCustom ? t('priceBaselineCustom') : selectedName + (selectedId !== selectedName ? ' · ' + selectedId : '')) : ''),
                            readOnly: !isBaseOpen,
                            // pointerdown 也直接展开:即使焦点被宿主面板/遮罩抢走,菜单仍能打开。
                            onMouseDown: () => { if (!isBaseOpen) { setBaseQuery(''); setBaseOpen(bKey); if (!catalog && typeof api.loadCatalog === 'function') void api.loadCatalog() } },
                            onFocus: () => { if (!isBaseOpen) { setBaseQuery(''); setBaseOpen(bKey); if (!catalog && typeof api.loadCatalog === 'function') void api.loadCatalog() } },
                            onClick: () => { if (!isBaseOpen) { setBaseQuery(''); setBaseOpen(bKey); if (!catalog && typeof api.loadCatalog === 'function') void api.loadCatalog() } },
                            onChange: (e) => { if (!isBaseOpen) setBaseOpen(bKey); setBaseQuery(e.target.value) },
                            onKeyDown: (e) => {
                              if (e && e.key === 'Escape') {
                                if (typeof e.preventDefault === 'function') e.preventDefault()
                                if (typeof e.stopPropagation === 'function') e.stopPropagation()
                                setBaseOpen(null); setBaseQuery('')
                              }
                            },
                          }),
                            el('span', { className: 'tn-base-chevron', 'aria-hidden': 'true' }, '▸'),
                          isBaseOpen ? el('div', { id: 'tn-base-menu-' + bKey.replace(/\u0000/g, '-') }, menuEl) : null),
                        isCustom
                          ? el('div', { className: 'tn-custom-price-fields' },
                            BASE_PRICE_KEYS.map(([k, labelKey]) => el('label', { className: 'tn-custom-price-field', key: k },
                              el('span', { className: 'tn-custom-price-label' }, t(labelKey)),
                              el('input', {
                                className: 'tn-input tn-num-input tn-custom-price-input',
                                type: 'number', min: 0, step: 'any',
                                value: customEntryOf(curDraft, pid, model) === null ? '0' : (customEntryOf(curDraft, pid, model)[k] ?? '0'),
                                'aria-label': t(labelKey) + ': ' + model + ' / ' + pid,
                                onChange: (e) => setCustomPrice(pid, model, k, e.target.value),
                              }))),
                          )
                          : null,
                      )
                      return el('div', { className: 'tn-prov-card' + (isBaseOpen ? ' open' : ''), key: pid },
                        el('div', { className: 'tn-prov-head' }, el('span', { className: 'tn-prov-id' }, pid)),
                        el('div', { className: 'tn-prov-fields' },
                          baselineField,
                          el('label', { className: 'tn-field tn-field-mult' },
                            el('span', { className: 'tn-field-label' }, t('priceMultiplierLabel')),
                            el('input', {
                              className: 'tn-input tn-num-input tn-mult-input',
                              type: 'number', min: 0, max: 1000, step: 'any',
                              value: multTextOf(pid, model),
                              'aria-label': t('priceMultiplierLabel') + ': ' + model + ' / ' + pid,
                              'data-tn-tip': t('priceMultiplierTip'),
                              onChange: (e) => setModelMultiplier(pid, model, e.target.value),
                              onKeyDown: (e) => {
                                if (e && e.key === 'Enter' && typeof e.currentTarget?.blur === 'function') e.currentTarget.blur()
                              },
                            }))),
                        isCustom ? el('p', { className: 'tn-custom-price-hint' }, t('priceCustomHint')) : null,
                        displayPricesEl(pid, model))
                      }))))
                  : null)
            })),

        // 各 Key 的币种:随左下角「保存更改」统一保存,金额一律按人民币基准价计算
        el('section', { className: 'tn-block' },
          el('div', { className: 'tn-block-head' },
            el('h3', { className: 'tn-block-title' }, t('providerCurrencyTitle'))),
          el('p', { className: 'tn-price-note' }, t('providerCurrencyHint')),
          el('p', { className: 'tn-price-note' }, t('priceBulkMultiplierHint')),
          currencyKeys.length === 0
            ? el('p', { className: 'tn-empty' }, t('providerCurrencyEmpty'))
            : el('div', { className: 'tn-currency-list' },
              currencyKeys.map((pid) => {
                const bulkKey = pid
                const bulkVal = bulkTextOf(pid)
                return el('div', { className: 'tn-currency-row', key: pid },
                  el('span', { className: 'tn-model-name' }, pid),
                  el('label', { className: 'tn-currency-pick' },
                    el('span', { className: 'tn-field-label' }, t('providerCurrencyShort')),
                    el('select', {
                      className: 'tn-input tn-currency-select',
                      'aria-label': t('providerCurrencyTitle') + ': ' + pid,
                      value: currencyOf(pid),
                      onChange: (e) => setProviderCurrency(pid, e.target.value),
                    },
                      el('option', { value: 'CNY' }, '¥ CNY'),
                      el('option', { value: 'USD' }, '$ USD'))),
                  el('label', { className: 'tn-currency-pick tn-currency-mult' },
                    el('span', { className: 'tn-field-label' }, t('priceBulkTitle')),
                    el('input', {
                      className: 'tn-input tn-num-input tn-mult-input tn-bulk-mult',
                      type: 'number', min: 0, max: 1000, step: 'any',
                      placeholder: bulkVal === '' ? t('priceBulkPlaceholder') : '',
                      value: bulkVal,
                      'aria-label': t('priceBulkMultiplier') + ': ' + pid,
                      'data-tn-tip': t('priceMultiplierTip'),
                      onChange: (e) => setBulkMultiplier(pid, e.target.value),
                    })))
              }))))
    }
