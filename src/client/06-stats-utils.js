    // ── 消耗统计设置页 ─────────────────────────────────────────────────────

    const RANGES = [
      { id: '24h', key: 'range24h', ms: 24 * 60 * 60 * 1000 },
      { id: '7d', key: 'range7d', ms: 7 * 24 * 60 * 60 * 1000 },
      { id: '15d', key: 'range15d', ms: 15 * 24 * 60 * 60 * 1000 },
      { id: '1m', key: 'range1m', ms: 30 * 24 * 60 * 60 * 1000 },
      { id: '3m', key: 'range3m', ms: 90 * 24 * 60 * 60 * 1000 },
      { id: '6m', key: 'range6m', ms: 180 * 24 * 60 * 60 * 1000 },
      { id: '1y', key: 'range1y', ms: 365 * 24 * 60 * 60 * 1000 },
      { id: 'all', key: 'rangeAll', ms: 0 },
      { id: 'custom', key: 'rangeCustom', ms: 0 },
    ]

    function localInputValue(date) {
      const pad = (n) => String(n).padStart(2, '0')
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes())
    }
    /** 周期编辑输入只显示到分钟:未改时间时保留原秒 / 毫秒,避免改订阅费时连带截断周期边界。 */
    function cycleEditBoundaryMs(value, originalMs) {
      return value === localInputValue(new Date(originalMs)) ? originalMs : new Date(value).getTime()
    }

    /** 时间范围换算为毫秒边界；“全部”固定从 0 开始，自定义无效时沿用原来的回退规则。 */
    function rangeBounds(id, customFrom, customTo, end) {
      if (id === 'all') return { fromMs: 0, toMs: end }
      if (id === 'custom') {
        const from = new Date(customFrom).getTime()
        const to = new Date(customTo).getTime()
        const fromMs = Number.isFinite(from) ? from : end - 30 * 24 * 60 * 60 * 1000
        return { fromMs, toMs: Number.isFinite(to) ? Math.max(to, fromMs) : end }
      }
      const range = RANGES.find((r) => r.id === id)
      return { fromMs: end - (range ? range.ms : 30 * 24 * 60 * 60 * 1000), toMs: end }
    }

    /** 找最近的滚动容器(设置页内容区);找不到回退到窗口滚动元素。 */
    function findScroller(el) {
      let node = el && el.parentElement
      while (node && node !== document.body && node !== document.documentElement) {
        try {
          const oy = getComputedStyle(node).overflowY
          if (/(auto|scroll|overlay)/.test(oy) && node.scrollHeight > node.clientHeight + 40) return node
        } catch { /* ignore */ }
        node = node.parentElement
      }
      return document.scrollingElement || document.documentElement
    }

    function nearestScrollHost(el) {
      let node = el && el.parentElement
      while (node && node !== document.body && node !== document.documentElement) {
        try {
          if (/(auto|scroll|overlay)/.test(getComputedStyle(node).overflowY)) return node
        } catch { /* ignore */ }
        node = node.parentElement
      }
      return document.scrollingElement || document.documentElement
    }

    // ── 基准价 / 供应商倍率显示辅助(2026-12-16)──────────────────────────────
    const BASE_PRICE_KEYS = [['cacheIn', 'cacheIn'], ['cacheOut', 'cacheOut'], ['output', 'output'], ['cacheWrite', 'cacheWrite'], ['reasoning', 'reasoning']]
    /** 基准价格来源:手动填写的自定义 5 项单价(与 pricing.js 的 CUSTOM_BASELINE_ID 一致)。 */
    const CUSTOM_BASELINE_ID = '__custom__'
    /** 单价显示:人民币,最多 4 位有效数字。 */
    const fmtPriceUnit = (v) => '¥' + (typeof v === 'number' && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : '0')
    /** 某目录条目在人民币下的基础价(缺失字段按 0)。 */
    function baselinePrices(catalog, id) {
      const entry = catalog && typeof catalog === 'object' ? catalog[id] : null
      const cny = entry && entry.cny && typeof entry.cny === 'object' ? entry.cny : {}
      const out = {}
      for (const [k] of BASE_PRICE_KEYS) out[k] = typeof cny[k] === 'number' && Number.isFinite(cny[k]) ? cny[k] : 0
      return out
    }
    /** 按倍率缩放 5 键价(保留 6 位小数)。 */
    const scalePriceBy = (price, mult) => {
      const m = typeof mult === 'number' && Number.isFinite(mult) && mult >= 0 ? mult : 1
      const out = {}
      for (const [k] of BASE_PRICE_KEYS) out[k] = Math.round((Number(price && price[k]) || 0) * m * 1e6) / 1e6
      return out
    }
    /** 目录条目的人民币峰谷子档 { offPeak?, peak? };无峰谷返回 null。 */
    function baselinePeaks(catalog, id) {
      const entry = catalog && typeof catalog === 'object' ? catalog[id] : null
      if (!entry || !entry.peak || typeof entry.peak !== 'object') return null
      const out = {}
      if (entry.peak.offPeak && entry.peak.offPeak.cny) out.offPeak = baselinePrices({ [id]: { cny: entry.peak.offPeak.cny } }, id)
      if (entry.peak.peak && entry.peak.peak.cny) out.peak = baselinePrices({ [id]: { cny: entry.peak.peak.cny } }, id)
      return out.offPeak || out.peak ? out : null
    }

    /** 模型名自动匹配到的内置目录条目 id;未匹配返回 ''。 */
    const CLIENT_AUTO_ID_CACHE = new WeakMap()
    function baselineAutoId(catalog, model) {
      if (!catalog || typeof catalog !== 'object') return ''
      let cache = CLIENT_AUTO_ID_CACHE.get(catalog)
      if (cache === undefined) {
        cache = new Map()
        CLIENT_AUTO_ID_CACHE.set(catalog, cache)
      }
      const key = String(model || '')
      if (cache.has(key)) return cache.get(key)
      const entry = lookupClientModel(key, catalog)
      let id = ''
      if (entry) {
        for (const candidate of Object.keys(catalog)) {
          if (catalog[candidate] === entry) { id = candidate; break }
        }
      }
      cache.set(key, id)
      return id
    }

    // ── 模型显示名工具(消耗统计 / 使用分析 / 价格编辑共用)───────────────────
    /** 官方价目录查询:与宿主 canonicalModelName 保持一致。 */
    function canonicalClientModel(model) {
      if (typeof model !== 'string') return ''
      return model.trim().toUpperCase()
        .replace(/[\s_/:]+/g, '-')
        .replace(/-V(?=\d)/g, '-')
        .replace(/(\d+)\.0+(?=-|$)/g, '$1')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '')
    }
    const CLIENT_LOOKUP_CACHE = new WeakMap()
    function lookupClientModel(model, cat) {
      if (!model || typeof model !== 'string' || !cat) return null
      let cache = CLIENT_LOOKUP_CACHE.get(cat)
      if (cache === undefined) {
        cache = new Map()
        CLIENT_LOOKUP_CACHE.set(cat, cache)
      }
      if (cache.has(model)) return cache.get(model)
      const target = canonicalClientModel(model)
      for (const id of Object.keys(cat)) {
        const e = cat[id]
        if (canonicalClientModel(id) === target) { cache.set(model, e); return e }
        if (Array.isArray(e.match) && e.match.some((a) => canonicalClientModel(a) === target)) { cache.set(model, e); return e }
      }
      if (target.length >= 5) {
        const cands = Object.keys(cat).map((id) => [canonicalClientModel(id), cat[id]])
          .filter(([id]) => id.length >= 5 && target.includes(id))
          .sort((a, b) => b[0].length - a[0].length)
        if (cands.length > 0) { cache.set(model, cands[0][1]); return cands[0][1] }
      }
      cache.set(model, null)
      return null
    }

    // ── 基准价搜索(2026-12-16):对内置价格表按模型 / 目录名做名称相关性排序 ──
    const baselineNorm = (v) => String(v ?? '').normalize('NFKC').toLowerCase()
    const baselineTokens = (v) => baselineNorm(v).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean)
    const baselineCompactOf = (v) => baselineTokens(v).join('')
    function baselineDice(a, b) {
      if (a === b) return 1
      if (a.length < 2 || b.length < 2) return 0
      const grams = new Map()
      for (let i = 0; i < a.length - 1; i += 1) {
        const g = a.slice(i, i + 2)
        grams.set(g, (grams.get(g) || 0) + 1)
      }
      let inter = 0
      for (let i = 0; i < b.length - 1; i += 1) {
        const g = b.slice(i, i + 2)
        const left = grams.get(g) || 0
        if (left > 0) { inter += 1; grams.set(g, left - 1) }
      }
      return (2 * inter) / (a.length - 1 + b.length - 1)
    }
    function baselineTextSim(queryTokens, queryCompact, text) {
      const c = baselineCompactOf(text)
      if (c === '') return 0
      if (queryCompact !== '' && c === queryCompact) return 1
      const dice = baselineDice(queryCompact, c)
      let contain = 0
      if (queryCompact !== '' && c.includes(queryCompact)) contain = 0.88 + 0.10 * (queryCompact.length / c.length)
      else if (queryCompact !== '' && queryCompact.includes(c)) contain = 0.82 + 0.12 * (c.length / queryCompact.length)
      const ct = new Set(baselineTokens(text))
      const qt = new Set(queryTokens)
      let hit = 0
      for (const x of qt) if (ct.has(x)) hit += 1
      const tok = hit / Math.max(1, qt.size + ct.size - hit)
      return Math.max(dice, contain, tok * 0.95)
    }
    /** 只读目录索引:每条目的可搜索字段与分词只预处理一次(目录对象级 WeakMap,不阻止 GC)。 */
    const BASELINE_CATALOG_CACHE = new WeakMap()
    const BASELINE_RESULT_CACHE = new WeakMap()
    function baselineCatalogIndex(catalog) {
      let list = BASELINE_CATALOG_CACHE.get(catalog)
      if (list !== undefined) return list
      list = []
      for (const id of Object.keys(catalog)) {
        const entry = catalog[id]
        if (!entry || typeof entry !== 'object') continue
        const name = (typeof entry.name === 'string' && entry.name.trim() !== '') ? entry.name.trim() : id
        const fields = [name, id].concat(Array.isArray(entry.match) ? entry.match : [])
        const prepared = fields.map((field) => {
          const tokens = baselineTokens(field)
          return { compact: tokens.join(''), tokenSet: new Set(tokens) }
        })
        list.push({ id, name, entry, prepared })
      }
      BASELINE_CATALOG_CACHE.set(catalog, list)
      return list
    }
    function baselineTextSimPrepared(queryTokens, queryCompact, field) {
      const c = field.compact
      if (c === '') return 0
      if (queryCompact !== '' && c === queryCompact) return 1
      const dice = baselineDice(queryCompact, c)
      let contain = 0
      if (queryCompact !== '' && c.includes(queryCompact)) contain = 0.88 + 0.10 * (queryCompact.length / c.length)
      else if (queryCompact !== '' && queryCompact.includes(c)) contain = 0.82 + 0.12 * (c.length / queryCompact.length)
      const ct = field.tokenSet
      let hit = 0
      for (const x of queryTokens) if (ct.has(x)) hit += 1
      const tok = hit / Math.max(1, queryTokens.size + ct.size - hit)
      return Math.max(dice, contain, tok * 0.95)
    }
    /** 无输入 → 与该模型名最接近的前 5 个内置价格表模型;有输入 → 按输入搜索匹配项。 */
    function baselineCandidates(catalog, model, query) {
      if (!catalog || typeof catalog !== 'object') return []
      const q = baselineNorm(query).trim()
      const mTokens = baselineTokens(model)
      const mCompact = mTokens.join('')
      // 无输入时用模型名本身做相关性排序(与输入搜索同一套打分)
      const qTokens = q === '' ? mTokens : baselineTokens(q)
      const qCompact = qTokens.join('')
      let resultCache = BASELINE_RESULT_CACHE.get(catalog)
      if (resultCache === undefined) {
        resultCache = new Map()
        BASELINE_RESULT_CACHE.set(catalog, resultCache)
      }
      const cacheKey = String(model || '') + '\u0000' + q
      const cached = resultCache.get(cacheKey)
      if (cached !== undefined) return cached
      const queryTokenSet = new Set(qTokens)
      const hit = q === '' ? lookupClientModel(model || '', catalog) : null
      const out = []
      for (const item of baselineCatalogIndex(catalog)) {
        const { id, name, entry, prepared } = item
        let score = 0
        for (const field of prepared) score = Math.max(score, baselineTextSimPrepared(queryTokenSet, qCompact, field))
        if (q === '') {
          if (hit !== null && hit === entry) score = Math.min(1, score + 0.2)
          out.push({ id, name, score })
        } else {
          const matched = prepared.some((field) => qCompact !== '' && field.compact.includes(qCompact))
          if (!matched && score < 0.42) continue
          out.push({ id, name, score })
        }
      }
      out.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
      const result = q === '' ? out.slice(0, 5) : out.slice(0, 20)
      if (resultCache.size >= 80) resultCache.clear()
      resultCache.set(cacheKey, result)
      return result
    }
    function baselineDisplayName(catalog, id) {
      const entry = catalog && typeof catalog === 'object' ? catalog[id] : null
      return (entry && typeof entry.name === 'string' && entry.name.trim() !== '') ? entry.name.trim() : String(id || '')
    }

    /**
     * 模型显示名索引(0.3.7 修复):来自全局模型设置的 Provider → 模型显示名,
     * 即目录条目 models[{ id, name }] 里的 name(用户在全局模型设置里给该模型
     * 配的显示名)。byProvider 精确到 (Provider ID, 模型 ID),byModel 为跨 Provider 兜底。
     */
    function modelNameIndexOf(providers) {
      const byProvider = new Map()
      const byModel = new Map()
      const list = Array.isArray(providers) ? providers : []
      for (const p of list) {
        if (p === null || typeof p !== 'object' || typeof p.id !== 'string' || p.id === '') continue
        const models = Array.isArray(p.models) ? p.models : []
        for (const m of models) {
          const id = typeof m === 'string' ? m : (m !== null && typeof m === 'object' && typeof m.id === 'string' ? m.id : '')
          const name = (m !== null && typeof m === 'object' && typeof m.name === 'string') ? m.name.trim() : ''
          if (id === '' || name === '') continue
          const key = p.id + '\u0000' + id
          if (!byProvider.has(key)) byProvider.set(key, name)
          if (!byModel.has(id)) byModel.set(id, name)
        }
      }
      return { byProvider, byModel }
    }

    /**
     * 模型显示名(0.3.7):全局模型设置里该 (Provider ID, 模型 ID) 的自定义显示名 →
     * 同一模型在别的 Provider 下的显示名 → 官方价格目录显示名 → 模型 ID 本身。
     */
    function modelDisplayName(model, catalog, names, providerId) {
      const id = typeof model === 'string' && model !== '' ? model : ''
      if (id !== '' && names !== null && names !== undefined) {
        const scoped = (typeof providerId === 'string' && providerId !== '')
          ? names.byProvider.get(providerId + '\u0000' + id)
          : undefined
        const hit = (typeof scoped === 'string' && scoped !== '') ? scoped : names.byModel.get(id)
        if (typeof hit === 'string' && hit !== '') return hit
      }
      const entry = (id !== '' && catalog) ? lookupClientModel(id, catalog) : null
      return (entry !== null && entry !== undefined && typeof entry.name === 'string' && entry.name !== '') ? entry.name : (id || 'unknown')
    }

    // 0.5.0_preview.1:切选项卡只切换视图,可保存草稿留在内存里继续挂着。
    // 页面卸载后再次打开时由 useClientDraft 恢复;只有真正退出窗口才清理。
    const CLIENT_DRAFT_CACHE = new Map()
    const CLIENT_DRAFT_PAGES = {
      pricing: 'pricing:draft',
      tools: 'tools:draft',
      notifycfg: 'notifications:draft',
      plans: 'plans:draft',
      cfg: 'cfg:draft',
    }
    /** 带模块级后备存储的 useState:组件卸载 / 重挂载后草稿仍在。 */
    function useClientDraft(key, initial) {
      const initialRef = React.useRef(undefined)
      if (initialRef.current === undefined) {
        initialRef.current = typeof initial === 'function' ? initial() : initial
      }
      const [value, setValueState] = React.useState(() => (
        CLIENT_DRAFT_CACHE.has(key) ? CLIENT_DRAFT_CACHE.get(key) : initialRef.current
      ))
      const setValue = (next) => {
        const prev = CLIENT_DRAFT_CACHE.has(key) ? CLIENT_DRAFT_CACHE.get(key) : initialRef.current
        const resolved = typeof next === 'function' ? next(prev) : next
        if (resolved === null || resolved === undefined) CLIENT_DRAFT_CACHE.delete(key)
        else CLIENT_DRAFT_CACHE.set(key, resolved)
        setValueState(resolved)
      }
      return [value, setValue]
    }
    function clientDraftPageDirty(id) {
      const key = CLIENT_DRAFT_PAGES[id]
      return key !== undefined && CLIENT_DRAFT_CACHE.has(key)
    }
    function clearClientDrafts() {
      CLIENT_DRAFT_CACHE.clear()
    }

    // 弹窗模式下由 StatsSection 安装:Esc 键先询问未保存草稿,而不是直接关闭窗口。
    let modalCloseGuard = null
