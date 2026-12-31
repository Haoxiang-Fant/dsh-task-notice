    // ── 使用分析视图(0.3.1)─────────────────────────────────────────────────
    // 顶部导航「使用分析」,四个部分:
    //  1) 消耗金额展示:模型金额占比饼图(悬停查看该模型具体使用情况)+ 各 Key 消耗额度表;
    //  2) Token Plan 回本提示:每个 Token Plan Key 一张子卡片(key 名称 / 名下各模型
    //     消耗金额 / 是否回本 / 每 Credit 对应 tokens / 重置当前周期按钮);
    //  3) 性价比计算:1 元能兑换多少 tokens(模型 tokens ÷ 金额),同品牌模型分组比较;
    //     Token Plan 的 Key 优先用上一轮计费周期(tokens ÷ 上一轮订阅费),无上一轮数据
    //     则用当前消耗 ÷ 金额并标注「正在统计」;
    //  4) 每日费用消耗表:微型日历(代表一天的正方形填充颜色深度 = 当天用量)+ 每个日期
    //     的各模型消耗金额(Token Plan 模型按加权平均摊薄),数据默认堆叠,一次显示 6 天,
    //     其余滚轮滚动查看。

    const ANALYSIS_COLORS = ['#4f8cff', '#3ba272', '#d9a13b', '#e05b5b', '#9b6bff', '#2fb6c9', '#e06bb3', '#8a9b3f', '#b36b5b', '#5b8ab3', '#7a7aff', '#c98a3f', '#6bb38a', '#b36b9b']

    // 0.3.12 图表配色:一条图例 = 一个 (Key · 模型),同图内颜色**互不相同**。
    // 调色板用尽后按黄金角生成 HSL 色相(旧版 i % 长度取模会在第 15 项起重复)。
    const colorAt = (i) => (i < ANALYSIS_COLORS.length
      ? ANALYSIS_COLORS[i]
      : 'hsl(' + ((i * 137.508) % 360).toFixed(1) + ',68%,58%)')
    /** 图例身份:Key · 模型(Key = 账本/provider 身份,缺省回退 provider)。 */
    const chartIdOf = (m) => String((m && m.key !== undefined && m.key !== null) ? m.key : ((m && m.provider) || '')) + '\u0000' + String((m && m.model) || 'unknown')
    /**
     * 建立「(Key · 模型) → 颜色」映射函数:按出现顺序取色,同一身份在同一张图里
     * 恒定同色;颜色按条目序号分配,保证任意条数下都不重复(不再取模)。
     */
    function colorMapOf(entries) {
      const map = new Map()
      const of = (m) => {
        const id = chartIdOf(m)
        if (!map.has(id)) map.set(id, colorAt(map.size))
        return map.get(id)
      }
      for (const m of (Array.isArray(entries) ? entries : [])) of(m)
      return of
    }

    function pieArc(cx, cy, rOuter, rInner, startDeg, endDeg) {
      const a0 = startDeg * Math.PI / 180
      const a1 = endDeg * Math.PI / 180
      const x0 = cx + rOuter * Math.cos(a0)
      const y0 = cy + rOuter * Math.sin(a0)
      const x1 = cx + rOuter * Math.cos(a1)
      const y1 = cy + rOuter * Math.sin(a1)
      const xi0 = cx + rInner * Math.cos(a1)
      const yi0 = cy + rInner * Math.sin(a1)
      const xi1 = cx + rInner * Math.cos(a0)
      const yi1 = cy + rInner * Math.sin(a0)
      const large = (endDeg - startDeg) > 180 ? 1 : 0
      return 'M' + x0 + ',' + y0 +
        ' A' + rOuter + ',' + rOuter + ' 0 ' + large + ' 1 ' + x1 + ',' + y1 +
        ' L' + xi0 + ',' + yi0 +
        ' A' + rInner + ',' + rInner + ' 0 ' + large + ' 0 ' + xi1 + ',' + yi1 +
        ' Z'
    }

    /**
     * 饼图分块(0.3.3):SVG 弧线在起点=终点时整段不渲染,单个模型占满 360°
     * 的圆环会变成空白;这里把整圆切成两个 180° 半环(颜色/悬停信息不变)。
     * 多个模型时输出与旧逻辑一致。
     * 0.3.12:颜色由调用方传入的 colorOf(m)(按 (Key · 模型) 分配,互不相同)。
     */
    function buildSlices(pieModels, totalCost, colorOf) {
      let acc = 0
      const out = []
      pieModels.forEach((m, i) => {
        const value = m.cost ?? m.v ?? 0
        const start = -90 + (acc / totalCost) * 360
        acc += value
        const end = -90 + (acc / totalCost) * 360
        const color = colorOf(m, i)
        if (end - start >= 360) {
          // 整圆分成两段只为绕过 SVG 弧线起点=终点不渲染；seam 标记让两段不描径向边，避免出现接缝。
          out.push({ m, i, start, end: start + 180, color, seam: true })
          out.push({ m, i, start: start + 180, end, color, seam: true })
        } else {
          out.push({ m, i, start, end, color })
        }
      })
      return out
    }

    function fmtDateLocal(ts) {
      const d = new Date(ts)
      const pad = (n) => String(n).padStart(2, '0')
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    }

    function fmtDateTime(ts) {
      const d = new Date(ts)
      const pad = (n) => String(n).padStart(2, '0')
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
    }

    /** 0.3.9:会话窗口显示名——剥掉 session- 前缀,超长取首尾;完整 ID 放悬停 title。 */
    function sessionLabelOf(sid) {
      const raw = String(sid ?? '')
      if (raw === '' || raw === 'unknown') return t('sessionNoId')
      const bare = raw.startsWith('session-') ? raw.slice('session-'.length) : raw
      return bare.length > 16 ? bare.slice(0, 8) + '…' + bare.slice(-4) : bare
    }

    /**
     * 0.3.9:单个会话窗口的模型消耗占比饼图(按窗口消耗展开的二级内容)。
     * 把该窗口的调用记录按 (Key · 模型) 聚合金额(0.3.12:不同 Key 的同名模型分开),
     * 复用 pieArc / buildSlices;无金额数据时返回 null(只保留三级调用记录)。
     */
    function SessionPie(props) {
      const { records, currency, catalog, names } = props
      const el = React.createElement
      const [hover, setHover] = React.useState(null)
      const aggMap = new Map()
      for (const m of (Array.isArray(records) ? records : [])) {
        if (m === null || typeof m !== 'object') continue
        const key = (typeof m.key === 'string' && m.key !== '') ? m.key : ''
        const gk = key + '\u0000' + (m.model || 'unknown')
        let agg = aggMap.get(gk)
        if (agg === undefined) {
          agg = { key, model: m.model || 'unknown', provider: m.provider || '', cost: 0 }
          aggMap.set(gk, agg)
        }
        agg.provider = agg.provider || (m.provider || '')
        agg.cost += m.cost || 0
      }
      const rows = [...aggMap.values()].sort((a, b) => b.cost - a.cost)
      const total = rows.reduce((a, m) => a + m.cost, 0)
      if (!(total > 0) || rows.length === 0) return null
      const pieModels = rows.filter((m) => m.cost > 0)
      const colorOf = colorMapOf(rows)
      const slices = buildSlices(pieModels, total, colorOf)
      const hovered = (hover !== null && slices[hover.idx] !== undefined) ? slices[hover.idx] : null
      return el('div', { className: 'tn-pie-wrap' },
        el('div', { className: 'tn-pie-box', onMouseLeave: () => setHover(null) },
          el('svg', { width: 150, height: 150, viewBox: '0 0 150 150' },
            slices.map((s, si) => el('path', {
              key: chartIdOf(s.m) + ':' + si,
              d: pieArc(75, 75, 62, 38, s.start, s.end),
              fill: s.color,
              stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
              strokeWidth: s.seam ? 0 : 1.5,
              style: { cursor: 'pointer', opacity: hovered !== null && hovered.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
              onMouseMove: (e) => {
                try {
                  setHover({ idx: si, x: e.clientX, y: e.clientY })
                } catch { /* ignore */ }
              },
              onMouseLeave: () => setHover(null),
            })),
            el('text', { x: 75, y: 75, textAnchor: 'middle', fontSize: 12, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))', 'aria-label': fmtExact(total) }, fmtMoney(total, currency)),
            el('text', { x: 75, y: 90, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('money'))),
          hovered !== null
            ? el(ChartTip, { x: hover.x, y: hover.y },
              el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hovered.m.model }, modelDisplayName(hovered.m.model, catalog, names, hovered.m.provider)),
              el('div', null, t('money') + ' ' + fmtMoney(hovered.m.cost, currency) + ' · ' + ((hovered.m.cost / total) * 100).toFixed(1) + '%'))
            : null),
        el('div', { className: 'tn-legend' },
          pieModels.map((m) => el('div', { className: 'tn-legend-item', key: chartIdOf(m) },
            el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
            el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, names, m.provider) + (m.key && m.key !== m.provider ? ' · ' + m.key : '')),
            el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currency) + ' · ' + ((m.cost / total) * 100).toFixed(1) + '%')))))
    }

