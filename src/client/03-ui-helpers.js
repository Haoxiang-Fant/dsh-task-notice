    function navGlyph(id) {
      const shapes = NAV_ICON_SHAPES[id] || []
      return React.createElement('span', { className: 'tn-nav-icon', 'aria-hidden': 'true' },
        React.createElement('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
          shapes.map((shape, i) => React.createElement(shape[0], { key: id + '-' + i, ...shape[1] }))))
    }
    /** 说明：默认在触发项上方悬浮显示 tooltip，空间不足时才翻到下方。 */
    function HelpTip(props) {
      const [tip, setTip] = React.useState(null)
      const anchorRef = React.useRef(null)
      const bubbleRef = React.useRef(null)
      const show = () => {
        const anchor = anchorRef.current
        if (!anchor || typeof anchor.getBoundingClientRect !== 'function') return
        const rect = anchor.getBoundingClientRect()
        const viewportW = window.innerWidth || 1280
        const half = Math.min(360, Math.max(0, viewportW - 24)) / 2
        const center = rect.left + rect.width / 2
        setTip({
          left: Math.max(12 + half, Math.min(viewportW - 12 - half, center)),
          top: rect.top - 8,
          bottom: rect.bottom + 8,
          placement: 'above',
        })
      }
      const hide = () => { setTip(null) }
      React.useLayoutEffect(() => {
        if (!tip || tip.placement !== 'above' || !bubbleRef.current) return
        const box = bubbleRef.current.getBoundingClientRect()
        if (box.top < 8) setTip({ ...tip, placement: 'below' })
      }, [tip])
      return React.createElement('span', {
        className: 'tn-help',
        tabIndex: 0,
        onMouseEnter: show,
        onMouseLeave: hide,
        onFocus: show,
        onBlur: hide,
      },
        React.createElement('span', { className: 'tn-help-trigger', ref: anchorRef }, t('helpLabel')),
        tip ? React.createElement('span', {
          className: 'tn-tip tn-tip-help',
          ref: bubbleRef,
          role: 'tooltip',
          style: {
            left: tip.left + 'px',
            top: (tip.placement === 'above' ? tip.top : tip.bottom) + 'px',
            transform: tip.placement === 'above' ? 'translate(-50%,-100%)' : 'translate(-50%,0)',
          },
        }, props.text) : null)
    }
    const helpEl = (text) => React.createElement(HelpTip, { text })

    /** 说明、图表、数据悬停共用同一套外观:墨底、米白字、方角、黄色硬阴影(.tn-tip)。 */
    /** 计算图表 tooltip 的视口坐标：优先在指针右上方，放不下时向左/下翻转并夹在视口内。 */
    function chartTipPosition(x, y, boxWidth, boxHeight, viewportWidth, viewportHeight) {
      const pad = 8
      const gap = 14
      let left = x + gap
      if (left + boxWidth > viewportWidth - pad) left = x - gap - boxWidth
      left = Math.max(pad, Math.min(left, viewportWidth - pad - boxWidth))
      let top = y - gap - boxHeight
      if (top < pad) top = y + gap
      top = Math.max(pad, Math.min(top, viewportHeight - pad - boxHeight))
      return { left, top }
    }

    /** 饼图 tooltip：跟随鼠标但始终留在视口内，并优先浮在指针上方。 */
    function ChartTip(props) {
      const [placed, setPlaced] = React.useState(null)
      const bubbleRef = React.useRef(null)
      React.useLayoutEffect(() => {
        const box = bubbleRef.current
        if (!box || typeof box.getBoundingClientRect !== 'function') return
        const vw = window.innerWidth || 1280
        const vh = window.innerHeight || 800
        const r = box.getBoundingClientRect()
        const { left, top } = chartTipPosition(props.x, props.y, r.width, r.height, vw, vh)
        setPlaced((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }))
      })
      const style = placed
        ? { left: placed.left + 'px', top: placed.top + 'px' }
        : { left: props.x + 'px', top: props.y + 'px', visibility: 'hidden' }
      return React.createElement('div', {
        className: 'tn-tip tn-tip-chart',
        ref: bubbleRef,
        role: 'tooltip',
        style,
      }, props.children)
    }

    /**
     * 数据型 tooltip 的统一落点:居中悬浮在被悬停元素上方,上方放不下时翻到下方
     * 并夹在视口内。与 HelpTip / ChartTip 共用 .tn-tip 外观。
     */
    function tipPlacement(anchor, boxWidth, boxHeight, viewportWidth, viewportHeight) {
      const pad = 8
      const gap = 8
      const spaceAbove = anchor.top - gap - pad
      const spaceBelow = viewportHeight - pad - anchor.bottom - gap
      let placement = 'above'
      let top
      if (spaceAbove >= boxHeight) {
        top = anchor.top - gap - boxHeight
      } else if (spaceBelow >= boxHeight) {
        placement = 'below'
        top = anchor.bottom + gap
      } else if (spaceAbove >= spaceBelow) {
        top = pad
      } else {
        placement = 'below'
        top = viewportHeight - pad - boxHeight
      }
      top = Math.max(pad, Math.min(top, viewportHeight - pad - boxHeight))
      let left = anchor.left + anchor.width / 2 - boxWidth / 2
      left = Math.max(pad, Math.min(left, viewportWidth - pad - boxWidth))
      return { left, top, placement }
    }

    /**
     * [data-tn-tip] 的悬停说明由 body 上的单例浮层统一显示:替换浏览器原生 title
     * (原生提示无法换肤、延迟不可控,与说明/图表 tooltip 外观不一致)。
     * 鼠标悬停延迟 280ms;键盘聚焦立即显示;滚动/缩放/Esc/点击都会收起。
     */
    function createDataTipLayer() {
      if (typeof document === 'undefined' || !document.body) return null
      const TIP_ID = 'dsh-task-notice-tooltip'
      const DELAY = 280
      const box = document.createElement('div')
      box.className = 'tn-tip tn-tip-data'
      box.id = TIP_ID
      box.setAttribute('role', 'tooltip')
      box.setAttribute('aria-hidden', 'true')
      box.style.display = 'none'
      box.style.left = '0px'
      box.style.top = '0px'
      document.body.appendChild(box)
      let target = null
      let shown = false
      let timer = null

      const tipTextOf = (node) => {
        if (!node || typeof node.getAttribute !== 'function') return ''
        const v = node.getAttribute('data-tn-tip')
        return (v === null || v === undefined) ? '' : String(v)
      }
      const targetOf = (node) => {
        if (!node || typeof node.closest !== 'function') return null
        const hit = node.closest('[data-tn-tip]')
        return (hit && tipTextOf(hit) !== '') ? hit : null
      }
      const clearTimer = () => { if (timer !== null) { clearTimeout(timer); timer = null } }
      const hide = () => {
        clearTimer()
        if (target !== null) {
          try { target.removeAttribute('aria-describedby') } catch { /* ignore */ }
        }
        target = null
        shown = false
        box.style.display = 'none'
        box.textContent = ''
        box.setAttribute('aria-hidden', 'true')
      }
      const place = () => {
        if (!shown || target === null) return
        const text = tipTextOf(target)
        if (text === '') { hide(); return }
        if (box.textContent !== text) box.textContent = text
        box.style.left = '0px'
        box.style.top = '0px'
        const r = box.getBoundingClientRect()
        const a = target.getBoundingClientRect()
        const vw = window.innerWidth || 1280
        const vh = window.innerHeight || 800
        const pos = tipPlacement(a, r.width, r.height, vw, vh)
        box.style.left = Math.round(pos.left) + 'px'
        box.style.top = Math.round(pos.top) + 'px'
      }
      const show = (node) => {
        if (node === null || tipTextOf(node) === '') return
        if (target !== null && target !== node) {
          try { target.removeAttribute('aria-describedby') } catch { /* ignore */ }
        }
        target = node
        shown = true
        box.textContent = tipTextOf(node)
        box.style.display = 'block'
        box.setAttribute('aria-hidden', 'false')
        try { node.setAttribute('aria-describedby', TIP_ID) } catch { /* ignore */ }
        place()
      }
      const schedule = (node, delay) => {
        if (node === null) return
        if (target === node && (shown || timer !== null)) return
        hide()
        target = node
        if (delay <= 0) show(node)
        else timer = setTimeout(() => { timer = null; if (target === node) show(node) }, delay)
      }
      const onOver = (e) => {
        const node = targetOf(e && e.target)
        if (node === null) return
        if (node === target && (shown || timer !== null)) return
        schedule(node, DELAY)
      }
      const onOut = (e) => {
        if (target === null) return
        const from = targetOf(e && e.target)
        if (from !== target) return
        if (targetOf(e && e.relatedTarget) === target) return
        hide()
      }
      const onFocusIn = (e) => {
        const node = targetOf(e && e.target)
        if (node !== null) schedule(node, 0)
      }
      const onFocusOut = (e) => {
        if (target !== null && targetOf(e && e.target) === target) hide()
      }
      const onKeyDown = (e) => { if (e && e.key === 'Escape') hide() }
      const onScroll = () => { if (shown || timer !== null) hide() }
      const onResize = () => { if (shown) place() }
      const onPointerDown = () => { if (shown || timer !== null) hide() }

      document.addEventListener('pointerover', onOver, true)
      document.addEventListener('pointerout', onOut, true)
      document.addEventListener('focusin', onFocusIn, true)
      document.addEventListener('focusout', onFocusOut, true)
      document.addEventListener('keydown', onKeyDown, true)
      document.addEventListener('pointerdown', onPointerDown, true)
      document.addEventListener('scroll', onScroll, true)
      window.addEventListener('resize', onResize)
      window.addEventListener('blur', hide)

      return () => {
        clearTimer()
        document.removeEventListener('pointerover', onOver, true)
        document.removeEventListener('pointerout', onOut, true)
        document.removeEventListener('focusin', onFocusIn, true)
        document.removeEventListener('focusout', onFocusOut, true)
        document.removeEventListener('keydown', onKeyDown, true)
        document.removeEventListener('pointerdown', onPointerDown, true)
        document.removeEventListener('scroll', onScroll, true)
        window.removeEventListener('resize', onResize)
        window.removeEventListener('blur', hide)
        if (box.parentNode) box.parentNode.removeChild(box)
      }
    }

    // ── 未保存更改的离开确认浮层 ─────────────────────────────────────────────
    // 2026-12-18:只有左下角「保存更改」才能保存。带着草稿真正退出 / 关闭时，
    // 必须明确选择「保留更改」(回到编辑,不改动草稿) 或「放弃更改」；
    // 不再提供任何隐式保存入口。
    let activeDiscardClose = null
    /** 组件 / 插件被宿主卸载时清掉可能残留的确认遮罩,避免永久挡住后续交互。 */
    function closeDiscardUnsaved() {
      const close = activeDiscardClose
      activeDiscardClose = null
      if (typeof close === 'function') { try { close() } catch { /* ignore */ } }
    }
    function confirmDiscardUnsaved(onDiscard) {
      closeDiscardUnsaved()
      try {
        const stale = document.querySelector('.tn-exit-veil')
        if (stale && typeof stale.remove === 'function') stale.remove()
      } catch { /* ignore */ }
      let done = false
      const veil = document.createElement('div')
      veil.className = 'tn-exit-veil'
      const card = document.createElement('div')
      card.className = 'tn-exit-card'
      card.setAttribute('role', 'dialog')
      card.setAttribute('aria-modal', 'true')
      card.setAttribute('aria-label', t('exitPromptTitle'))
      const title = document.createElement('div')
      title.className = 'tn-exit-title'
      title.textContent = t('exitPromptTitle')
      const text = document.createElement('div')
      text.className = 'tn-exit-hint'
      text.textContent = t('exitPromptText')
      const actions = document.createElement('div')
      actions.className = 'tn-exit-actions'
      const close = () => {
        if (done) return
        done = true
        if (activeDiscardClose === close) activeDiscardClose = null
        try { veil.remove() } catch { /* ignore */ }
      }
      const keep = document.createElement('button')
      keep.type = 'button'
      keep.className = 'tn-btn tn-exit-primary'
      keep.textContent = t('exitPromptKeep')
      keep.onclick = close
      const discard = document.createElement('button')
      discard.type = 'button'
      discard.className = 'tn-danger-btn'
      discard.textContent = t('exitPromptDiscard')
      discard.onclick = () => { close(); try { onDiscard() } catch { /* ignore */ } }
      actions.appendChild(discard)
      actions.appendChild(keep)
      card.appendChild(title)
      card.appendChild(text)
      card.appendChild(actions)
      veil.appendChild(card)
      document.body.appendChild(veil)
      activeDiscardClose = close
      try { keep.focus() } catch { /* ignore */ }
    }

    /**
     * 数据进制规则(0.3.2):0-99,999 无单位;≥100,000 用 4 位数字 + K/M/B/T
     * 单位(千/百万/十亿/千亿),超出部分四舍五入,优先小单位(9999K → 10.00M)。
     * 千位分隔符同时作用于无单位整数与带单位整数的整数部分(6138K → 6,138K)。
     * 仅显示层使用;后台计算仍是精确数据。
     */
    // Intl.NumberFormat 构造很贵(每次毫秒级);表格 / 悬停会高频调用 fmt*,复用同三个 formatter。
    const NUMBER_FORMATS = (() => {
      try {
        return {
          group: new Intl.NumberFormat('en-US'),
          sig4: new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 }),
          exact: new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }),
        }
      } catch {
        return null
      }
    })()
    function fmt(n) {
      const v = typeof n === 'number' && Number.isFinite(n) ? n : 0
      if (Math.abs(v) < 1e5) return NUMBER_FORMATS ? NUMBER_FORMATS.group.format(v) : v.toLocaleString('en-US')
      const units = [['K', 1e3], ['M', 1e6], ['B', 1e9], ['T', 1e11]]
      let u = 0
      const a = Math.abs(v)
      while (u < units.length - 1 && a / units[u][1] >= 1e4) u++
      let r = sig4(a / units[u][1])
      if (r >= 1e4 && u < units.length - 1) { u++; r = sig4(a / units[u][1]) }
      const rounded = Math.round(r)
      const text = r >= 1000 ? (NUMBER_FORMATS ? NUMBER_FORMATS.group.format(rounded) : rounded.toLocaleString('en-US')) : r >= 100 ? r.toFixed(1) : r >= 10 ? r.toFixed(2) : r.toFixed(3)
      return (v < 0 ? '-' : '') + text + units[u][0]
    }

    /** 4 位有效数字舍入(整数级运算,规避浮点噪声,如 120.05 → 120.1)。 */
    function sig4(x) {
      if (!(x > 0)) return 0
      const f = Math.pow(10, 3 - Math.floor(Math.log10(x)))
      return Math.round(x * f) / f
    }

    /** 精确值(悬停 title 用)。 */
    function fmtExact(n) {
      const v = typeof n === 'number' && Number.isFinite(n) ? n : 0
      return NUMBER_FORMATS ? NUMBER_FORMATS.exact.format(v) : v.toLocaleString('en-US', { maximumFractionDigits: 6 })
    }

    /** 金额显示:币种 + (≥10 万按 K/M/B/T 规则,<10 万按 4 位有效数字)。 */
    function fmtMoney(value, currency) {
      const cur = currency === '$' ? '$' : '¥'
      const n = typeof value === 'number' && Number.isFinite(value) ? value : 0
      if (Math.abs(n) >= 1e5) return cur + fmt(n)
      try {
        return cur + (NUMBER_FORMATS ? NUMBER_FORMATS.sig4.format(n) : new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 }).format(n))
      } catch {
        return cur + n.toFixed(4)
      }
    }

    /** 数字展示元素:悬停 title 显示精确值。 */
    function num(n) {
      const v = typeof n === 'number' && Number.isFinite(n) ? n : 0
      return React.createElement('span', { 'data-tn-tip': fmtExact(v) }, fmt(v))
    }

    /** 金额展示元素:悬停 title 显示精确值。 */
    function money(v, currency) {
      const cur = currency === '$' ? '$' : '¥'
      const n = typeof v === 'number' && Number.isFinite(v) ? v : 0
      return React.createElement('span', { 'data-tn-tip': cur + fmtExact(n) }, fmtMoney(n, cur))
    }

    /**
     * Key 行显示(0.3.2):身份 = Provider ID(路由);显示名 = Provider 显示名;
     * 环境变量名(keyEnv)只作辅助展示。返回 { title, sub }(sub 可为空)。
     */
    function providerRowLabel(row, providerList) {
      const key = (row && typeof row.key === 'string') ? row.key : ''
      const id = (row && typeof row.provider === 'string' && row.provider !== '') ? row.provider : ''
      const name = (row && typeof row.providerName === 'string' && row.providerName !== '') ? row.providerName : ''
      const env = (row && typeof row.keyEnv === 'string' && row.keyEnv !== '') ? row.keyEnv : ''
      // 无 providerName 时按目录兜底
      let resolved = name
      if (resolved === '' && Array.isArray(providerList)) {
        const hit = providerList.find((p) => p && (p.id === key || (id !== '' && p.id === id)))
        if (hit && typeof hit.displayName === 'string' && hit.displayName !== '') resolved = hit.displayName
      }
      const main = resolved || key || id || 'unknown'
      const bits = []
      if (resolved !== '' && key !== '' && key !== resolved && key !== id) bits.push(key)
      if (env !== '' && env !== key && env !== resolved && bits.indexOf(env) === -1) bits.push(env)
      return { main, sub: bits.join(' · ') }
    }
