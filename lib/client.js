/**
 * dsh-task-notice 浏览器端 bundle(单文件,经 __ModuleLoader__ 加载)。
 *
 * 通知只走系统通道,不在页面里渲染通知:
 *  - 浏览器环境使用 Web Notifications API;
 *  - DSH Desktop 环境使用 Electron 原生 Notification API(无需浏览器授权)。
 *  两者最终都由 Windows 展示横幅并写入操作中心。
 *  - 侧栏入口「任务通知与消耗」:按 1年/6个月/3个月/1个月/
 *    15天/1周/24小时/自定义 时间范围,按 API Key 汇总 Token 消耗
 *    (缓存输入 / 缓外输入 / 输出 + 调用次数)与金额。
 *  - 「任务通知与消耗」工作台顶部导航栏(0.3.1):在原来
 *    的页面内通过顶部导航切换「消耗统计 / 价格编辑 / 使用分析」;价格编辑视图里
 *    模型价格跨 Key 合并,同一模型只有一行价格;未激活自定义的模型默认按官方价
 *    计费,激活后解锁编辑(含峰谷子档);支持「添加模型」;保存后立即生效并重算
 *    金额。使用分析视图按时间范围展示:模型消耗金额占比饼图(悬停看明细)+ 各
 *    Key 消耗额度表;Token Plan 回本提示卡片(含计费周期、每 Credit 对应 tokens
 *    与「重置当前周期」按钮);性价比计算(1 元能换多少 tokens,同品牌模型分组,
 *    Token Plan 的 Key 优先用上一轮计费周期);每日费用消耗表(微型日历颜色深度
 *    + 按日期堆叠的各模型消耗,一次显示 6 天,滚轮查看更多)。
 *
 * 数据通道:
 *  - remote.taskNotice.*(Typert RPC)→ 健康状态 / 配置 / 消耗统计 / 通知流。
 * 样式全部使用 --dsw-* / --dsh-* 主题变量,跟随全局亮暗主题。
 */

window.__ModuleLoader__.load({
  id: 'dsh-task-notice',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')

    // ── 样式 ────────────────────────────────────────────────────────────────

    // ── 字体 ──────────────────────────────────────────────────────────────
    // 中文:OPPOSans 官方原版 TTF 以完整原始字节放在插件 assets/ 中分发(不子集化、
    // 不改字形或元数据),由 DSH 的 /plugins/<package>/assets/* 静态路由按需读取并
    // 长期缓存;字体不再进入 JS bundle,启动时无需下载 / 解析 29MB base64。
    // 文件名的 12 位内容哈希用于让同包升级后的浏览器缓存自动失效。
    // 字重整体加重一档(用户确认:自然字重太轻,再加重一档):
    // 400 用 Medium(M),500/600 用 Bold(B),700–900 用 Heavy(H)。
    // 西文与数字:系统 Bahnschrift(仅 local() 引用,不打包、不内嵌字体文件)。
    const OPPOSANS_ASSET_BASE = 'plugins/dsh-task-notice/assets/'
    const OPPOSANS_FACES = [
      ['400', 'OPPOSans-M-44c41d8adcee.ttf'],
      ['500 600', 'OPPOSans-B-b18bfbabca7a.ttf'],
      ['700 900', 'OPPOSans-H-cdfdaf7dbada.ttf'],
    ]
    /** 资源引用优先交给 DSH 的 require.asset(统一处理部署子路径);测试桩 / 旧宿主回退文档相对地址。 */
    function clientAssetUrl(name) {
      const reference = OPPOSANS_ASSET_BASE + name
      try {
        if (typeof require.asset === 'function') {
          const resolved = require.asset(reference)
          if (typeof resolved === 'string' && resolved !== '') return resolved
        }
      } catch { /* 资源解析不可用时走回退地址 */ }
      try {
        const base = typeof window !== 'undefined' && typeof window.__DSH_TASK_NOTICE_ASSET_BASE__ === 'string' ? window.__DSH_TASK_NOTICE_ASSET_BASE__ : ''
        if (base !== '') return base.replace(/\/?$/, '/') + name
      } catch { /* ignore */ }
      return reference
    }
    const opposansFaceCss = OPPOSANS_FACES.map(([weight, file]) => '@font-face{font-family:"OPPOSans";font-style:normal;font-weight:' + weight + ';font-display:swap;src:url("' + clientAssetUrl(file) + '") format("truetype")}').join('\n')

    // unicode-range 覆盖 ASCII 全部可打印字符(字母、数字与英文标点符号)、Latin-1 符号
    // (× · ÷ ¥ ° ± © ® « » 等)及常用西文标点(– — “ ” ‘ ’ … • ‰ € ™)。这些字符走 Bahnschrift;
    // 其余(中文、箭头 → ← ▸ ▾ ✓ ①②③ ≥ ∪ 等 Bahnschrift 不含的字形)落到 OPPOSans / 系统回退。
    // Bahnschrift 实际字重轴为 300–700,因此插件内 800 一律归一为 700(不再依赖合成加粗)。
    const bahnschriftLatinFaceCss = '@font-face{font-family:"Bahnschrift Latin";font-style:normal;font-weight:300 700;font-display:swap;src:local("Bahnschrift");unicode-range:U+0020-007E,U+00A0-00FF,U+2013-2015,U+2018-201A,U+201C-201E,U+2020-2022,U+2026,U+2030,U+2039-203A,U+20AC,U+2122}'
    const FONT_FACE_RULES = opposansFaceCss
    const css = bahnschriftLatinFaceCss + '\n' + FONT_FACE_RULES + '\n' + [
      '/* dsh-task-notice: 系统通知与消耗统计设置页 */',
      // 设置页
      '.tn-section{display:flex;flex-direction:column;gap:16px;padding:4px 2px 24px;font-size:13px;font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-health{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:10px;border:1px solid var(--dsw-alias-state-error-primary,#e05b5b);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e05b5b) 10%,transparent)}',
      '.tn-health-title{font-size:13px;font-weight:600;color:var(--dsw-alias-state-error-primary,#e05b5b)}',
      '.tn-health-reason{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb))}',
      '.tn-health-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));font-variant-numeric:tabular-nums}',
      '.tn-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px}',
      '.tn-card{border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:12px;padding:12px 14px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))}',
      '.tn-card-label{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));margin:0 0 6px}',
      '.tn-card-value{font-size:18px;line-height:24px;font-weight:600;font-variant-numeric:tabular-nums}',
      '.tn-card-sub{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));margin-top:2px}',
      '.tn-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px}',
      '.tn-chip{font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));background:transparent;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:999px;padding:4px 12px;cursor:pointer;white-space:nowrap}',
      '.tn-chip:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsh-alias-interactive-bg-hover,rgba(127,127,127,.14)))}',
      '.tn-chip.active{background:var(--dsw-alias-state-business-primary,#4f8cff);border-color:transparent;color:var(--dsw-alias-label-primary-inverted,var(--dsh-alias-label-primary-inverted,#fff));font-weight:600}',
      '.tn-custom{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-input{font:inherit;font-size:12px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));background:var(--dsw-alias-bg-base,var(--dsh-alias-bg-base,#141414));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:8px;padding:4px 8px;outline:none}',
      '.tn-btn{font:inherit;font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;font-size:12px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));background:var(--dsw-alias-button-elevated-fill,var(--dsh-alias-button-elevated-fill,#2a2a2a));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:8px;padding:4px 12px;cursor:pointer}',
      '.tn-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsh-alias-interactive-bg-hover,rgba(127,127,127,.14)))}',
      '.tn-table-wrap{overflow:auto;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:10px}',
      '.tn-table{width:100%;border-collapse:collapse;font-size:12px}',
      '.tn-table th,.tn-table td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));white-space:nowrap}',
      '.tn-table th{color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));font-weight:500}',
      '.tn-table tr:last-child td{border-bottom:none}',
      '.tn-table td.num,.tn-table th.num{text-align:right;font-variant-numeric:tabular-nums}',
      '.tn-table .tn-row-total td{font-weight:600;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))}',
      // 0.3.11:Provider 目录「所含模型」列——每个模型单独一行,仍限制在单元格内
      '.tn-model-lines{white-space:normal}',
      '.tn-model-lines div{white-space:normal;word-break:break-all;line-height:1.7}',
      '.tn-empty{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));padding:14px 2px}',
      '.tn-note{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6}',
      '.tn-subhead{margin:2px 0 6px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-retry{font:inherit;font-size:12px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));background:var(--dsw-alias-button-elevated-fill,var(--dsh-alias-button-elevated-fill,#2a2a2a));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:8px;padding:3px 10px;margin-top:6px;cursor:pointer}',
      '.tn-hint{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))}',
      '.tn-err{font-size:12px;color:var(--dsw-alias-state-error-primary,#e05b5b)}',
      '.tn-check{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));cursor:pointer}',
      '.tn-check>span{flex:1 1 auto;min-width:0;line-height:1.55}',
      '.tn-card .tn-check + .tn-check{margin-top:8px}',
      '.tn-range-row{display:flex;align-items:center;gap:10px}',
      '.tn-range{flex:1;min-width:0;accent-color:var(--dsw-alias-state-business-primary,#4f8cff)}',
      '.tn-range-value{flex:none;min-width:44px;font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));text-align:right;font-variant-numeric:tabular-nums}',
      '.tn-details summary{cursor:pointer;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb))}',
      '.tn-model-row{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))}',
      // 价格与套餐(0.3)
      '.tn-price-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px 8px}',
      '.tn-price-field{display:flex;flex-direction:column;gap:2px;font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))}',
      '.tn-num-input{width:100%;box-sizing:border-box;font-variant-numeric:tabular-nums}',
      '.tn-plan-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-cycle-editor-host{display:flex;flex-direction:column;min-width:0}',
      `.tn-cycle-editor{display:flex;flex-direction:column;align-items:stretch;gap:14px;min-height:320px;--tl-ink:var(--tn-ink,var(--dsw-alias-label-primary,#161513));--tl-paper2:var(--tn-paper2,var(--dsw-alias-bg-layer-1,#fbf6eb));--tl-paper3:var(--tn-paper3,var(--dsw-alias-bg-layer-2,#e8deca));--tl-yellow:var(--tn-yellow,#f2c43c);--tl-blue:var(--tn-blue,#2451d8);--tl-red:var(--tn-red,#d6382a);color:var(--tl-ink)}
.tn-tl-header{display:flex;align-items:stretch;justify-content:space-between;gap:16px 28px;flex-wrap:wrap;padding-bottom:30.04px;border-bottom:2px solid var(--tl-ink);position:relative}
.tn-tl-heading{display:flex;align-items:center;gap:18px;flex-wrap:wrap;min-width:0}
.tn-tl-back{flex:none}
.tn-window .tn-btn.tn-tl-back{flex:none;min-height:34px;padding:7px 15px;border:1.5px solid var(--tl-ink);background:var(--tl-paper2);color:var(--tl-ink);font-size:12px;font-weight:700;letter-spacing:.025em;box-shadow:2px 2px 0 var(--tl-ink);transition:background-color .16s ease,color .16s ease,transform .14s ease,box-shadow .14s ease}
.tn-window .tn-btn.tn-tl-back:hover{background:var(--tl-yellow);color:var(--tl-ink);transform:translate(-1px,-1px);box-shadow:3px 3px 0 var(--tl-ink)}
.tn-window .tn-btn.tn-tl-back:active{transform:translate(1px,1px);box-shadow:1px 1px 0 var(--tl-ink)}
.tn-window .tn-btn.tn-tl-back:focus-visible{outline:2px solid var(--tl-blue);outline-offset:3px}
.tn-tl-titleblock{min-width:0}
.tn-tl-kicker{display:flex;align-items:center;gap:8px;margin:0 0 4px;font:700 10px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--tl-ink);white-space:nowrap}
.tn-tl-kicker::before{content:"";display:block;flex:none;width:16px;height:3px;background:var(--tl-red)}
.tn-tl-title{margin:0;font:700 27px/1.08 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.015em;color:var(--tl-ink)}
.tn-tl-headmeta{display:flex;flex-direction:column;align-items:flex-end;justify-content:space-between;gap:7px;min-width:0}
.tn-tl-count{font:700 11.5px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;color:var(--tl-ink);white-space:nowrap;font-variant-numeric:tabular-nums}
.tn-tl-legend{display:flex;align-items:center;gap:14px;font-size:11px;line-height:1.35;color:#403c35;white-space:nowrap}
.tn-tl-legend>span{display:inline-flex;align-items:center;gap:6px}
.tn-tl-swatch{display:inline-block;width:11px;height:11px;flex:none;border:1.5px solid var(--tl-ink)}
.tn-tl-swatch.current{background:var(--tl-yellow);box-shadow:1.5px 1.5px 0 rgba(22,21,19,.2)}
.tn-tl-swatch.archived{background:#eff4ff;border-color:var(--tl-blue);box-shadow:inset 0 -2px 0 var(--tl-blue)}
.tn-tl-desc{margin:0;padding-left:12px;border-left:3px solid var(--tl-red);font-size:12.5px;line-height:1.65;color:#403c35}
.tn-tl-scroll{width:100%;overflow-x:auto;padding:0 10px 10px 0;scrollbar-width:thin;scrollbar-color:var(--tl-ink) transparent}
.tn-tl-scroll::-webkit-scrollbar{height:8px}
.tn-tl-scroll::-webkit-scrollbar-thumb{background:var(--tl-ink);border:2px solid var(--tl-paper)}
.tn-tl-scroll.is-pannable{cursor:grab}
.tn-tl-scroll.is-dragging{cursor:grabbing;user-select:none}
.tn-tl-scroll.is-dragging *{cursor:grabbing!important;user-select:none!important}
.tn-timeline{display:grid;grid-template-columns:176px minmax(0,1fr);min-width:760px;border:2px solid var(--tl-ink);background:var(--tl-paper2);color:var(--tl-ink);box-shadow:6px 6px 0 var(--tl-yellow);font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;line-height:1.3;text-align:left}
.tn-tl-corner{position:sticky;left:0;z-index:6;display:flex;flex-direction:column;justify-content:space-between;gap:4px;min-height:66px;padding:12px 15px 10px;background:var(--tl-ink);color:var(--tl-paper2);border-right:2px solid var(--tl-ink);border-bottom:2px solid var(--tl-ink)}
.tn-tl-corner-key{display:block;font-size:15px;font-weight:700;line-height:1.1;letter-spacing:.16em;color:var(--tl-yellow)}
.tn-tl-corner-time{margin-top:auto;align-self:flex-end;font-size:10px;font-weight:700;letter-spacing:.06em;line-height:1.2;color:var(--tl-paper2)}
.tn-tl-axis{position:relative;height:66px;border-bottom:2px solid var(--tl-ink);background:var(--tl-paper3);overflow:hidden}
.tn-tl-tick{position:absolute;top:0;bottom:0;width:0;pointer-events:none}
.tn-tl-tick-mark{position:absolute;left:0;bottom:0;height:12px;border-left:1.5px solid currentColor;opacity:.38}
.tn-tl-tick-label{position:absolute;top:15px;left:0;display:block;font:600 11px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.025em;white-space:nowrap;font-variant-numeric:tabular-nums;color:var(--tl-ink)}
.tn-tl-now-label{position:absolute;top:34px;left:0;z-index:2;padding:2px 7px;border:1.5px solid var(--tl-red);background:var(--tl-red);color:#fffdf6;font:700 10px/14px "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.08em;white-space:nowrap;box-shadow:2px 2px 0 rgba(22,21,19,.18)}
.tn-tl-now-label::after{content:"";position:absolute;left:50%;top:100%;width:7px;height:7px;margin:-3.5px 0 0 -3.5px;background:var(--tl-red);transform:rotate(45deg)}
.tn-tl-key{position:sticky;left:0;z-index:4;display:flex;flex-direction:column;justify-content:center;gap:4px;min-width:0;min-height:108px;padding:16px 16px 15px;border-right:2px solid var(--tl-ink);border-bottom:1px solid rgba(22,21,19,.16);background:var(--tl-paper2);transition:background-color .18s ease}
.tn-tl-key-name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13.5px;font-weight:700;line-height:1.3;letter-spacing:-.005em;color:var(--tl-ink)}
.tn-tl-key-id{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;font-weight:500;line-height:1.35;letter-spacing:.035em;color:#756c5e}
.tn-tl-row-status{align-self:flex-start;margin-top:4px!important;font-size:10.5px!important;line-height:17px!important;padding:0 7px!important;letter-spacing:.045em;background:rgba(255,253,246,.55)}
.tn-tl-lane{position:relative;min-width:0;min-height:108px;border-bottom:1px solid rgba(22,21,19,.16);background:var(--tl-paper2);overflow:hidden}
.tn-timeline>.tn-tl-key:nth-child(4n+1),.tn-timeline>.tn-tl-lane:nth-child(4n+2){background-color:#f7f0e3}
.tn-tl-lane::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:1px dashed rgba(22,21,19,.12);pointer-events:none}
.tn-tl-last{border-bottom:0}
.tn-tl-gridline{position:absolute;top:0;bottom:0;width:0;border-left:1px solid rgba(22,21,19,.1);pointer-events:none}
.tn-tl-now-line{position:absolute;top:0;bottom:0;width:0;z-index:2;border-left:1.5px dashed var(--tl-red);opacity:.9;pointer-events:none}
.tn-tl-card{--tl-card-bg:var(--tl-paper2);--tl-card-accent:var(--tl-ink);--tl-card-label:var(--tl-ink);--tl-card-shadow:var(--tl-ink);--tl-card-rule:rgba(22,21,19,.2);--tl-card-foot:rgba(22,21,19,.035);position:absolute;top:0;bottom:0;z-index:3;display:flex;flex-direction:column;justify-content:space-between;gap:6px;min-width:0;padding:14px 14px 0;border:2px solid var(--tl-card-accent);border-radius:0;background:var(--tl-card-bg);color:var(--tl-ink);overflow:hidden;box-shadow:4px 4px 0 var(--tl-card-shadow);appearance:none;font:inherit;font-size:inherit;text-align:left;cursor:pointer;transition:transform .16s ease,filter .16s ease,box-shadow .16s ease}
.tn-tl-card{container-type:inline-size}
.tn-tl-card:hover{filter:brightness(.97);box-shadow:5px 5px 0 var(--tl-card-shadow)}
.tn-tl-card:active{transform:translate(1px,1px);box-shadow:2px 2px 0 var(--tl-card-shadow)}
.tn-tl-card:focus-visible{outline:2px solid var(--tl-blue);outline-offset:-5px}
.tn-tl-card.current{--tl-card-bg:var(--tl-yellow);--tl-card-accent:var(--tl-ink);--tl-card-label:var(--tl-ink);--tl-card-shadow:var(--tl-ink);--tl-card-rule:rgba(22,21,19,.22);--tl-card-foot:rgba(255,253,246,.26)}
.tn-tl-card.archived{--tl-card-bg:#eff4ff;--tl-card-accent:var(--tl-blue);--tl-card-label:#1e43bb;--tl-card-shadow:var(--tl-blue);--tl-card-rule:rgba(36,81,216,.24);--tl-card-foot:rgba(36,81,216,.065)}
.tn-tl-card.expired{--tl-card-bg:#fbe8e3;--tl-card-accent:var(--tl-red);--tl-card-label:#a52a20;--tl-card-shadow:var(--tl-red);--tl-card-rule:rgba(214,56,42,.25);--tl-card-foot:rgba(214,56,42,.07)}
.tn-tl-card.inactive{--tl-card-bg:#f1ebdf;--tl-card-accent:#918775;--tl-card-label:#5f574b;--tl-card-shadow:#b7ab97;--tl-card-rule:rgba(98,91,80,.25);--tl-card-foot:rgba(98,91,80,.055);border-style:dashed;color:#5f574b}
.tn-tl-card-top{display:flex;align-items:baseline;justify-content:space-between;gap:8px;min-width:0;white-space:nowrap}
.tn-tl-card-status{overflow:hidden;text-overflow:ellipsis;font-size:11.5px;font-weight:700;letter-spacing:.045em;line-height:1.3;color:var(--tl-card-label)}
.tn-tl-card-status::before{content:"";display:inline-block;width:6px;height:6px;margin-right:6px;background:var(--tl-card-accent);vertical-align:1px}
.tn-tl-card-fee{flex:none;font-size:13.5px;font-weight:700;line-height:1.2;letter-spacing:-.01em;font-variant-numeric:tabular-nums;color:var(--tl-ink)}
.tn-tl-card-usage{display:flex;align-items:baseline;gap:5px;min-width:0;align-self:flex-start;white-space:nowrap;line-height:1.2;color:var(--tl-card-label)}
.tn-tl-card-usage-label{flex:none;font-size:10px;font-weight:600;letter-spacing:.05em;opacity:.68}
.tn-tl-card-usage-count{flex:none;font-size:19px;font-weight:700;line-height:1.15;letter-spacing:-.015em;font-variant-numeric:tabular-nums}
.tn-tl-card-usage-unit{flex:none;font-size:9.5px;font-weight:700;letter-spacing:.035em;opacity:.72}
@container (max-width:150px){.tn-tl-card-usage{gap:4px}.tn-tl-card-usage-label{font-size:9px;letter-spacing:.02em}.tn-tl-card-usage-count{font-size:16px}.tn-tl-card-usage-unit{font-size:8.5px;letter-spacing:.02em}}
@container (max-width:100px){.tn-tl-card-usage-label,.tn-tl-card-usage-unit{display:none}}
.tn-tl-card-date{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin:0 -14px;padding:7px 14px 8px;border-top:1px dashed var(--tl-card-rule);background:var(--tl-card-foot);font-size:10.5px;font-weight:600;line-height:1.25;letter-spacing:-.01em;opacity:1;color:inherit;font-variant-numeric:tabular-nums}
.tn-tl-lane-empty{position:absolute;left:18px;top:50%;transform:translateY(-50%);font-size:11px;font-weight:500;letter-spacing:.02em;color:#756c5e}
.tn-tl-empty{padding:24px 22px;border:1.5px dashed var(--tl-ink);background:var(--tl-paper2);font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary,#403c35)}
.tn-tl-heat{display:flex;flex-direction:column;gap:10px;padding:14px 18px 12px;border:1.5px solid var(--tl-ink);background:var(--tl-paper2);box-shadow:4px 4px 0 var(--tl-blue)}
.tn-tl-heat-ready{display:flex;flex-direction:column;gap:10px;min-width:0}
.tn-tl-heat-days-scroll{width:100%;overflow-x:auto;padding:2px;scrollbar-width:thin;scrollbar-color:var(--tl-ink) transparent}
.tn-tl-heat-days-scroll::-webkit-scrollbar{height:7px}
.tn-tl-heat-days-scroll::-webkit-scrollbar-thumb{background:var(--tl-ink);border:2px solid var(--tl-paper2)}
.tn-tl-heat-days{display:grid;align-items:stretch;width:100%;gap:3px}
.tn-tl-heat-legend{display:flex;align-items:center;gap:4px;flex:none;font-size:10px;line-height:1.3;color:var(--dsw-alias-label-tertiary,#625b50);white-space:nowrap}
.tn-tl-heat-step{display:inline-block;width:16px;height:16px;flex:none;border:1px solid var(--tl-ink);background:var(--tl-paper3)}
.tn-tl-heat-step.is-zero{background:var(--tl-paper3)}
.tn-tl-day{display:block;min-width:0;aspect-ratio:1/1;box-sizing:border-box;padding:0;border:1px solid rgba(22,21,19,.35);border-radius:0;background:var(--tl-paper3);appearance:none;font:inherit;text-align:initial;cursor:pointer;transition:outline-color .1s}
.tn-tl-day.has-usage{border-color:var(--tl-ink)}
.tn-tl-day:hover{position:relative;z-index:1;outline:2px solid var(--tl-ink);outline-offset:1px}
.tn-tl-day:focus-visible{position:relative;z-index:2;outline:2px solid var(--tl-blue);outline-offset:2px}
.tn-tl-day.is-selected{position:relative;z-index:2;outline:2px solid var(--tl-ink);outline-offset:1px;box-shadow:0 0 0 2px var(--tl-yellow)}
.tn-tl-heat-summary{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%}
.tn-tl-heat-stat{display:flex;flex-direction:column;justify-content:center;gap:5px;min-width:0;min-height:64px;padding:9px 12px;border:1px solid rgba(22,21,19,.35);background:var(--tl-paper2)}
.tn-tl-heat-stat span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;line-height:1.25;font-weight:600;color:var(--dsw-alias-label-tertiary,#625b50)}
.tn-tl-heat-stat strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:700 18px/1.1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums}
.tn-tl-heat-stat .tn-tl-heat-stat-sub{font-weight:500;opacity:.72}
.tn-tl-heat-loading{padding:10px 0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-tertiary,#625b50)}
.tn-tl-heat-foot{display:flex;align-items:center;justify-content:space-between;gap:8px 16px;flex-wrap:wrap}
.tn-tl-heat-foot .tn-tl-edit-hint{flex:1 1 360px}
.tn-tl-edit{display:flex;flex-direction:column;gap:12px;padding:16px 18px;border:2px solid var(--tl-ink);background:var(--tl-paper2);box-shadow:5px 5px 0 var(--tl-red)}
.tn-tl-edit-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}
.tn-tl-edit-copy{min-width:0}
.tn-tl-edit-title{margin:0;font:700 19px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.01em;color:var(--tl-ink)}
.tn-tl-edit-sub{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px;min-width:0}
.tn-tl-edit-key{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;font-weight:700}
.tn-tl-edit-amount{flex:none;font:700 20px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums}
.tn-tl-edit-hint{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,#403c35)}
.tn-tl-edit-fields{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.tn-tl-edit-field{min-width:0;color:var(--dsw-alias-label-secondary,#403c35)}
.tn-tl-edit-field .tn-input{width:100%;box-sizing:border-box;font-variant-numeric:tabular-nums}
.tn-tl-edit-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
@media (max-width:720px){.tn-tl-title{font-size:22px}.tn-tl-headmeta{align-items:flex-start}.tn-tl-legend{flex-wrap:wrap;white-space:normal}.tn-tl-key,.tn-tl-lane{min-height:100px}.tn-tl-edit-fields{grid-template-columns:1fr}.tn-tl-heat-summary{grid-template-columns:1fr}}`,
      '.tn-plan-badge{font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,#333);white-space:nowrap}',
      '.tn-plan-badge.ok{color:var(--dsw-alias-state-ok-primary,#3ba272);border-color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-plan-badge.warn{color:var(--dsw-alias-state-warn-primary,#d9a13b);border-color:var(--dsw-alias-state-warn-primary,#d9a13b)}',
      '.tn-plan-bar{flex:1;min-width:120px;height:6px;border-radius:3px;background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14));overflow:hidden}',
      '.tn-plan-fill{height:100%;border-radius:3px;background:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-plan-fill.over{background:var(--dsw-alias-state-error-primary,#e05b5b)}',
      '.tn-save-row{display:flex;align-items:center;gap:10px}',
      '.tn-saved{font-size:12px;color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-price-hint{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.5}',
      '.tn-tier-row{display:flex;flex-wrap:wrap;gap:10px;margin-top:6px}',
      '.tn-tier-cell{flex:1;min-width:230px}',
      '.tn-tier-badge{display:inline-block;margin-bottom:4px;font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,#333);white-space:nowrap}',
      '.tn-tier-badge.peak{color:#ff9800;border-color:#ff9800}',
      '.tn-tier-badge.off{color:var(--dsw-alias-state-info-primary,#3b82f6);border-color:var(--dsw-alias-state-info-primary,#3b82f6)}',
      '.tn-official-btn{font:inherit;font-size:11px;color:var(--dsw-alias-label-primary,#eee);background:var(--dsw-alias-button-elevated-fill,#2a2a2a);border:1px solid var(--dsw-alias-border-l1,#333);border-radius:8px;padding:2px 10px;cursor:pointer}',
      '.tn-official-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      // 价格编辑页(0.3.1)
      '.tn-price-page{display:flex;flex-direction:column;gap:16px;padding:4px 2px 24px;font-size:13px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-model-cards{display:flex;flex-direction:column;gap:10px}',
      '.tn-currency-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0;border:1.5px solid var(--tn-ink,var(--dsw-alias-border-l1,#161513));background:var(--tn-paper2,var(--dsw-alias-bg-layer-1,#fbf6eb))}',
      '.tn-currency-row{display:flex;align-items:flex-end;gap:10px;min-width:0;padding:9px 12px;border-bottom:1px solid rgba(22,21,19,.22)}',
      '.tn-currency-row>.tn-model-name{flex:1 1 auto;min-width:0;font-size:12px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-bottom:6px}',
      '.tn-currency-select{flex:none;width:96px;height:30px;box-sizing:border-box}',
      '.tn-price-note{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6}',
      // 价格编辑页重设(0.3.5):模型卡片 / Provider 子卡片 / 峰谷规则页
      '.tn-card2{display:flex;flex-direction:column;gap:6px;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))}',
      '.tn-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer;user-select:none}',
      '.tn-expand-mark{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));width:12px;flex:none}',
      '.tn-prov-list{display:flex;flex-direction:column;gap:8px;margin-top:4px}',
      '.tn-prov-card{display:flex;flex-direction:column;align-items:stretch;gap:8px;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:0;padding:8px 10px}',
      '.tn-prov-head{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.tn-prov-id{font-size:12px;font-weight:600;word-break:break-all}',
      '.tn-combo{position:relative;width:100%}',
      '.tn-combo-input{width:100%;box-sizing:border-box;min-height:32px;padding-right:24px!important;font:inherit;font-size:13px;font-weight:600;text-overflow:ellipsis;cursor:pointer}',
      '.tn-combo-input:focus{cursor:text}',
      '.tn-combo-input::placeholder{font-weight:700;opacity:.8}',
      '.tn-base-chevron{position:absolute;right:9px;top:50%;transform:translateY(calc(-50% - .5px));flex:none;font-family:"Segoe UI Symbol","Segoe UI",sans-serif;font-size:11px;line-height:1;pointer-events:none;color:inherit}',
      '.tn-base-menu{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:80;display:flex;flex-direction:column;gap:6px;box-sizing:border-box;max-height:320px;overflow-y:auto;overscroll-behavior:contain;padding:8px;border:1.5px solid var(--tn-ink,var(--dsw-alias-border-l1,#161513));background:var(--tn-paper2,var(--dsw-alias-bg-layer-1,#fbf6eb));box-shadow:4px 4px 0 var(--tn-ink,var(--dsw-alias-border-l1,#161513))}',
      '.tn-base-menu-empty{margin:0;padding:4px 2px;font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#5b554a))}',
      '.tn-base-options{display:flex;flex-direction:column;gap:6px}',
      '.tn-base-option{display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;text-align:left;font:inherit;font-size:12px;cursor:pointer;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));background:var(--tn-paper2,var(--dsw-alias-bg-layer-1,#fbf6eb));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#161513));border-radius:0;padding:6px 8px}',
      '.tn-base-option:hover,.tn-base-option:focus-visible{background:var(--tn-yellow,#f7e8b8);outline:none}',
      '.tn-base-option.selected{background:var(--tn-blue-soft,#dbe8ff);border-color:var(--tn-blue,#1f4fd8);box-shadow:2px 2px 0 var(--tn-ink,var(--dsw-alias-border-l1,#161513))}',
      '.tn-base-option-name{font-weight:700;min-width:0;word-break:break-word}',
      '.tn-base-option-id{font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#5b554a));word-break:break-all}',
      '.tn-base-option-price{margin-left:auto;font-size:11px;font-weight:600;white-space:nowrap;font-variant-numeric:tabular-nums}',
      '.tn-model-name{font-weight:600;font-size:13px;word-break:break-all;font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif}',
      '.tn-model-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-variant-numeric:tabular-nums}',
      '.tn-badge{display:inline-block;font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,#333);white-space:nowrap}',
      '.tn-badge.official{color:var(--dsw-alias-state-info-primary,#3b82f6);border-color:var(--dsw-alias-state-info-primary,#3b82f6)}',
      '.tn-badge.custom{color:var(--dsw-alias-state-ok-primary,#3ba272);border-color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-badge.legacy{color:var(--dsw-alias-state-warn-primary,#d9a13b);border-color:var(--dsw-alias-state-warn-primary,#d9a13b)}',
      '.tn-toggle{font:inherit;font-size:11px;color:var(--dsw-alias-label-primary,#eee);background:var(--dsw-alias-button-elevated-fill,#2a2a2a);border:1px solid var(--dsw-alias-border-l1,#333);border-radius:8px;padding:2px 10px;cursor:pointer;white-space:nowrap}',
      '.tn-toggle.on{color:#fff;background:var(--dsw-alias-state-ok-primary,#3ba272);border-color:transparent}',
      '.tn-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.tn-toggle.on:hover{background:#2f8f60}',
      // 顶部导航栏(0.3.1:消耗统计 ⇄ 价格编辑;0.3.3:sticky 常驻页面顶部)
      '.tn-tabs{display:flex;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));padding-bottom:8px;flex-wrap:wrap;position:sticky;top:0;z-index:20;background:var(--dsw-alias-bg-base,var(--dsh-alias-bg-base,#141414))}',
      // 回到顶部按钮(0.3.3:滚动超过阈值后出现在右侧)
      '.tn-top-btn{position:fixed;right:18px;bottom:26px;z-index:2147482000;width:38px;height:38px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));background:var(--dsw-alias-button-elevated-fill,var(--dsh-alias-button-elevated-fill,#2a2a2a));color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));box-shadow:0 6px 18px rgba(0,0,0,.3);transition:opacity .2s,transform .2s}',
      '.tn-top-btn:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsh-alias-interactive-bg-hover,rgba(127,127,127,.18)))}',
      '.tn-top-btn svg{width:18px;height:18px}',
      // 悬浮保存按钮(0.3.8:设置页有未保存更改时浮现,贴着设置页内容区左缘、随滚动跟随)
      '.tn-save-fab{position:fixed;z-index:2147482000;width:56px;height:56px;border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;border:1px solid transparent;background:var(--dsw-alias-state-business-primary,#4f8cff);color:var(--dsw-alias-label-primary-inverted,#fff);box-shadow:0 8px 22px rgba(0,0,0,.35);transition:filter .15s;animation:tn-fab-in .18s cubic-bezier(.2,.8,.2,1)}',
      '.tn-save-fab:hover{filter:brightness(1.12)}',
      '.tn-save-fab svg{width:26px;height:26px}',
      '@keyframes tn-fab-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}',
      // 退出设置页确认浮层(0.3.8:带着未保存更改退出 → 是否保留;超时默认保留)
      '.tn-exit-veil{position:fixed;inset:0;z-index:2147483000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center}',
      '.tn-exit-card{font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;background:var(--dsw-alias-bg-layer-2,var(--dsh-alias-bg-layer-2,#1f1f1f));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:12px;padding:16px 18px;max-width:340px;box-shadow:0 12px 32px rgba(0,0,0,.4);font-size:13px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));display:flex;flex-direction:column;gap:10px}',
      '.tn-exit-title{font-weight:600;font-size:14px}',
      '.tn-exit-hint{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6}',
      '.tn-exit-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}',
      '.tn-tab{font:inherit;font-size:13px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));background:transparent;border:1px solid transparent;border-radius:8px;padding:5px 14px;cursor:pointer;white-space:nowrap}',
      '.tn-tab:hover{background:var(--dsw-alias-interactive-bg-hover,var(--dsh-alias-interactive-bg-hover,rgba(127,127,127,.14)))}',
      '.tn-tab.active{color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));background:var(--dsw-alias-button-elevated-fill,var(--dsh-alias-button-elevated-fill,#2a2a2a));border-color:var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));font-weight:600}',
      '.tn-stats-body{display:flex;flex-direction:column;gap:16px}',
      // 使用分析页(0.3.1:模型金额占比 / Key 额度 / Token Plan 回本 / 性价比 / 每日消耗)
      '.tn-analysis{display:flex;flex-direction:column;gap:16px;padding:4px 2px 24px;font-size:13px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-block-title{margin:2px 0 6px;font-size:13px;font-weight:600;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-block-note{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6;margin-bottom:6px}',
      '.tn-pie-wrap{display:flex;gap:18px;flex-wrap:wrap;align-items:flex-start}',
      '.tn-pie-box{position:relative;flex:none}',
      // 唯一 tooltip 规范:墨底米白字、1.5px 墨线、方角、4px 黄色硬阴影、12px/1.65 字。
      // 说明、图表、数字精确值、模型 ID 等全部共用 .tn-tip,由 body 级浮层渲染,不受窗口裁切。
      '.tn-tip{position:fixed;z-index:2147483600;box-sizing:border-box;width:max-content;max-width:min(360px,calc(100vw - 24px));margin:0;padding:8px 11px;border:1.5px solid #161513;border-radius:0;background:#161513;box-shadow:4px 4px 0 #f2c43c;color:#fbf6eb;font:500 12px/1.65 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:0;text-align:left;white-space:normal;overflow-wrap:anywhere;pointer-events:none;font-variant-numeric:tabular-nums}',
      '.tn-legend{display:flex;flex-direction:column;gap:4px;flex:1 1 220px;min-width:220px;font-size:12px}',
      '.tn-legend-grid{display:grid;gap:4px 18px;font-size:12px;margin-top:8px}',
      '.tn-legend-item{display:flex;align-items:center;gap:7px;font-size:12px}',
      '.tn-legend-dot{width:9px;height:9px;border-radius:50%;flex:none}',
      '.tn-legend-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb))}',
      '.tn-legend-val{color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.tn-plan-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:10px}',
      '.tn-plan-card{border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:12px;padding:12px 14px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818));display:flex;flex-direction:column;gap:7px}',
      '.tn-plan-head{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.tn-plan-key{font-weight:600;font-size:13px;word-break:break-all}',
      '.tn-plan-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6}',
      '.tn-plan-model{font-size:11px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));display:flex;gap:6px 12px;flex-wrap:wrap;line-height:1.6;font-variant-numeric:tabular-nums}',
      '.tn-plan-model b{color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));font-variant-numeric:tabular-nums}',
      '.tn-plan-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.tn-brand-head{font-size:12px;font-weight:600;margin:10px 0 4px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-brand-head:first-child{margin-top:0}',
      '.tn-calendar{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;max-width:430px}',
      '.tn-cal-head{font-size:10px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));text-align:center;padding:2px 0}',
      '.tn-cal-cell{aspect-ratio:1;display:flex;align-items:center;justify-content:center;font-size:10px;border-radius:5px;border:1px solid transparent;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));cursor:default}',
      '.tn-cal-cell.out{opacity:.22}',
      '.tn-cal-cell.today{border-color:var(--dsw-alias-state-business-primary,#4f8cff);color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-daily-scroll{max-height:430px;overflow-y:auto;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:10px}',
      '.tn-daily-day{border-bottom:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333))}',
      '.tn-daily-day:last-child{border-bottom:none}',
      '.tn-daily-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))}',
      '.tn-daily-date{font-weight:600;font-size:12px}',
      '.tn-daily-total{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));font-variant-numeric:tabular-nums}',
      '.tn-daily-stack{display:flex;gap:2px;height:6px;border-radius:3px;overflow:hidden;margin:0 10px 6px}',
      '.tn-daily-seg{height:100%}',
      '.tn-daily-model{display:flex;align-items:center;gap:8px;padding:2px 10px 6px;font-size:11px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb))}',
      '.tn-daily-dot{flex:none;width:9px;height:9px;border-radius:3px}', // 0.3.3:每日模型图例色块(与堆叠色一致)
      '.tn-daily-model-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.tn-daily-model b{color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));font-variant-numeric:tabular-nums}',
      '.tn-badge.weighted{color:#ff9800;border-color:#ff9800}',
      '.tn-badge.collecting{color:var(--dsw-alias-state-info-primary,#3b82f6);border-color:var(--dsw-alias-state-info-primary,#3b82f6)}',
      '.tn-btn:disabled{opacity:.5;cursor:not-allowed}',
      // 设置页:清除记录数据(0.3.1)
      '.tn-settings-section{display:flex;flex-direction:column;gap:16px}',
      // 设置页每个选项(插件配置项 / Token Plan Key 卡片)独占一行,从上往下堆叠
      '.tn-settings-section .tn-cards{display:flex;flex-direction:column;align-items:stretch}',
      '.tn-clear-panel{border:1px solid var(--dsw-alias-state-error-primary,#e05b5b);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:10px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e05b5b) 6%,transparent)}',
      '.tn-clear-title{font-size:13px;font-weight:600;color:var(--dsw-alias-state-error-primary,#e05b5b)}',
      '.tn-clear-steps{font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));line-height:1.8;margin:0}',
      '.tn-clear-code{font-family:ui-monospace,Consolas,Menlo,monospace;font-size:20px;letter-spacing:5px;font-weight:700;color:var(--dsw-alias-label-primary,#eee);background:var(--dsw-alias-bg-base,#141414);border:1px dashed var(--dsw-alias-border-l1,#333);border-radius:8px;padding:6px 12px;user-select:all;display:inline-block}',
      '.tn-danger-btn{font:inherit;font-size:12px;color:#fff;background:var(--dsw-alias-state-error-primary,#e05b5b);border:1px solid transparent;border-radius:8px;padding:5px 14px;cursor:pointer}',
      '.tn-danger-btn:hover{filter:brightness(1.1)}',
      '.tn-danger-btn:disabled{opacity:.45;cursor:not-allowed}',
      '.tn-clear-ok{font-size:12px;color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-clear-err{font-size:12px;color:var(--dsw-alias-state-error-primary,#e05b5b)}',
      // 图形验证码拖动滑块(清除数据)
      '.tn-captcha{position:relative;height:40px;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:10px;background:var(--dsw-alias-bg-base,var(--dsh-alias-bg-base,#141414));overflow:hidden;cursor:pointer;user-select:none;touch-action:none;max-width:340px;min-width:200px;flex:1}',
      '.tn-captcha.disabled{opacity:.45;cursor:not-allowed}',
      '.tn-captcha-fill{position:absolute;left:0;top:0;bottom:0;width:0;background:color-mix(in srgb,var(--dsw-alias-state-info-primary,#3b82f6) 16%,transparent);pointer-events:none}',
      '.tn-captcha-hint{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));pointer-events:none;white-space:nowrap}',
      '.tn-captcha-knob{position:absolute;top:0;bottom:0;left:0;width:46px;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-button-elevated-fill,var(--dsh-alias-button-elevated-fill,#2a2a2a));border-left:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));font-size:16px;cursor:grab;touch-action:none}',
      '.tn-captcha-knob:active{cursor:grabbing}',
      '.tn-captcha.done{border-color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-captcha.done .tn-captcha-fill{background:color-mix(in srgb,var(--dsw-alias-state-ok-primary,#3ba272) 22%,transparent);width:100% !important}',
      '.tn-captcha.done .tn-captcha-knob{background:var(--dsw-alias-state-ok-primary,#3ba272);border-left-color:transparent;color:#fff;cursor:default}',
      '.tn-captcha.done .tn-captcha-hint{color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-captcha-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      // 设置页管理块(0.3.2)
      '.tn-settings-block{border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:12px;padding:12px 14px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818));display:flex;flex-direction:column;gap:10px}',
      // 0.3.4:Token Plan 待确认提示 / 历史周期列表
      '.tn-pending{border:1px solid var(--dsw-alias-state-warn-primary,#d9a13b);border-radius:10px;padding:8px 10px;font-size:12px;line-height:1.6;color:var(--dsw-alias-state-warn-primary,#d9a13b);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#d9a13b) 8%,transparent);display:flex;flex-direction:column;gap:8px}',
      '.tn-pending-flow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-hist-toggle{cursor:pointer;color:var(--dsw-alias-state-info-primary,#3b82f6)}',
      '.tn-hist-list{display:flex;flex-direction:column;gap:6px;margin-top:2px}',
      '.tn-hist-row{font-size:11px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));line-height:1.6}',
      '.tn-hist-row b{color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));font-variant-numeric:tabular-nums}',
      '.tn-badge.pending{color:var(--dsw-alias-state-warn-primary,#d9a13b);border-color:var(--dsw-alias-state-warn-primary,#d9a13b)}',
      // 重置/撤回/续费流程(0.3.3 卡片)
      '.tn-reset-flow{display:flex;flex-direction:column;gap:6px}',
      '.tn-reset-flow-hint{font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));line-height:1.6}',
      '.tn-reset-flow-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-reset-code{font-family:ui-monospace,Consolas,Menlo,monospace;font-size:14px;letter-spacing:2px;font-weight:700;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-reset-cancel{margin-left:auto}',
      // 工具箱(0.3.9):小工具卡片 + 按窗口消耗展开里的三级调用记录
      '.tn-widget-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px 20px;align-items:stretch;min-width:0}',
      '.tn-widget-card{display:flex;flex-direction:column;gap:6px;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:12px;padding:12px 14px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818));cursor:pointer;transition:border-color .15s}',
      '.tn-widget-card:hover{border-color:var(--dsw-alias-state-business-primary,#4f8cff)}',
      '.tn-widget-head{display:flex;align-items:center;gap:10px}',
      '.tn-widget-icon{flex:none;font-size:18px;line-height:1}',
      '.tn-widget-name{flex:1;min-width:0;font-weight:600;font-size:13px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-widget-desc{font-size:12px;color:var(--dsw-alias-label-secondary,var(--dsw-alias-label-secondary,#bbb));line-height:1.6}',
      '.tn-records-l3{margin-top:6px}',
      // ── DSH-native sidebar entry + shared workbench tokens ───────────────────
      '.tn-foot-row{flex:none;display:flex;align-items:center;min-width:0;padding:0}',
      '.tn-foot-row.wide{flex:1 1 100%;width:100%;padding:2px 0 4px}',
      '.tn-foot-row.compact{width:auto;justify-content:center;padding:2px 0}',
      '.tn-foot-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:flex-start;gap:7px;width:100%;min-width:0;height:32px;padding:5px 9px;border:0;border-radius:var(--dsw-radius-md,8px);background:transparent;color:var(--dsw-alias-label-primary,currentColor);font:inherit;font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;font-size:14px;line-height:22px;font-weight:400;text-align:left;cursor:pointer;box-shadow:none;transition:background-color .12s}',
      '.tn-foot-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.18))}',
      '.tn-foot-btn:active{background:var(--dsw-alias-button-floating-hover,var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.18)))}',
      '.tn-foot-btn:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4f8cff));outline-offset:-2px}',
      '.tn-foot-row.compact .tn-foot-btn{width:36px;height:36px;padding:0;flex:none;justify-content:center;gap:0}',
      '.tn-foot-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;color:currentColor}',
      '.tn-foot-icon svg{display:block;width:16px;height:16px}',
      '.tn-foot-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      // Paper / ink / red-yellow-blue tokens shared by the window and leave-confirm card.
      '.tn-window,.tn-exit-card{--tn-ink:#161513;--tn-paper:#f3eddf;--tn-paper2:#fbf6eb;--tn-paper3:#e8deca;--tn-red:#d6382a;--tn-blue:#2451d8;--tn-yellow:#f2c43c;--dsw-alias-label-primary:#161513;--dsw-alias-label-secondary:#403c35;--dsw-alias-label-tertiary:#625b50;--dsw-alias-label-primary-inverted:#fffdf6;--dsw-alias-bg-base:#f3eddf;--dsw-alias-bg-layer-0:#f8f2e6;--dsw-alias-bg-layer-1:#fbf6eb;--dsw-alias-bg-layer-2:#fffaf0;--dsw-alias-bg-layer-3:#e8deca;--dsw-alias-border-l1:#161513;--dsw-alias-button-elevated-fill:#e8deca;--dsw-alias-interactive-bg-hover:#e0d4ba;--dsw-alias-state-business-primary:#2451d8;--dsw-alias-state-info-primary:#2451d8;--dsw-alias-state-ok-primary:#1d6a53;--dsw-alias-state-warn-primary:#895900;--dsw-alias-state-error-primary:#c72e22;--dsw-alias-state-error-secondary:#8d1c14}',

      // ── Layout v2 · editorial rail workbench ──────────────────────────────
      // 不用 Logo、不用厚重描边堆叠：左侧固定导航，右侧纸面内容区；
      // 包豪斯感来自文字层级、红黄蓝色块、方角、细墨线与 Bahnschrift 数字。
      `.tn-page-overlay{position:fixed;inset:0;z-index:2147480000;display:flex;align-items:center;justify-content:center;padding:calc(var(--dsh-windows-titlebar-height,0px) + 16px) 22px 22px;background:rgba(12,11,9,.76);overflow:hidden}
.tn-window{position:relative;width:min(1280px,100%);height:min(880px,calc(100dvh - var(--dsh-windows-titlebar-height,0px) - 40px));min-height:360px;display:flex;flex-direction:column;box-sizing:border-box;color:var(--tn-ink);background:var(--tn-paper);border:2px solid var(--tn-ink);border-radius:0;box-shadow:8px 8px 0 var(--tn-red);overflow:hidden;color-scheme:light;font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif}
.tn-window *,.tn-exit-card *{box-sizing:border-box}
.tn-workbench{flex:1;min-width:0;min-height:0;display:flex}
.tn-rail{width:228px;flex:none;min-height:0;display:flex;flex-direction:column;gap:18px;padding:40px 16px 18px;background:var(--tn-paper2);border-right:2px solid var(--tn-ink)}
.tn-rail-brand{display:flex;flex-direction:column;gap:6px;height:var(--tn-head-height,77.2px);padding:0 8px 16px;border-bottom:2px solid var(--tn-ink)}
.tn-rail-kicker{display:block;margin:0;font:600 10px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.16em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.tn-rail-title{display:block;margin:0;font:700 20px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.025em;color:var(--tn-ink)}
.tn-nav{display:flex;flex-direction:column;gap:3px;min-height:0}
.tn-nav-label{display:block;margin:12px 8px 4px;font:600 10px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#625b50}
.tn-nav-label:first-child{margin-top:0}
.tn-nav-item{display:flex;align-items:center;gap:11px;width:100%;min-height:38px;padding:7px 10px;border:1.5px solid transparent;border-radius:0;background:transparent;color:var(--tn-ink);font:600 13px/1.25 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;text-align:left;cursor:pointer;transition:background-color .12s,color .12s,transform .12s}
.tn-nav-icon{display:inline-flex;flex:none;align-items:center;justify-content:center;width:20px;height:20px;color:#625b50}
.tn-nav-icon svg{display:block;width:18px;height:18px}
.tn-nav-item-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tn-nav-item:hover{background:var(--tn-yellow);border-color:var(--tn-ink)}
.tn-nav-item.active{background:var(--tn-blue);border-color:var(--tn-ink);color:#fffdf6}
.tn-nav-item.active .tn-nav-icon{color:var(--tn-yellow)}
.tn-nav-item:active{transform:translate(1px,1px)}
.tn-nav-item:focus-visible{outline:2px solid var(--tn-ink);outline-offset:2px}
.tn-rail-foot{margin-top:auto;display:flex;flex-direction:column;gap:12px;padding:14px 4px 0;border-top:1.5px solid var(--tn-ink)}
.tn-rail-status{display:flex;align-items:center;gap:8px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.tn-rail-status-mark{flex:none;width:8px;height:8px;border:1px solid var(--tn-ink);background:#1d6a53}
.tn-rail-status-mark.off{background:var(--tn-red)}
.tn-rail-version{margin-left:auto;font:600 10px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.03em;color:#625b50;white-space:nowrap}
.tn-save-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:38px;padding:7px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-yellow);color:var(--tn-ink);font:600 12px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;cursor:pointer;box-shadow:3px 3px 0 var(--tn-ink);transition:background-color .12s,transform .12s,box-shadow .12s}
.tn-save-btn:hover{background:var(--tn-paper2)}
.tn-save-btn:active{transform:translate(3px,3px);box-shadow:none}
.tn-save-btn:disabled,.tn-save-btn:disabled:hover{background:var(--tn-paper3);border-color:#8d8577;color:#8d8577;box-shadow:none;cursor:not-allowed;transform:none}
.tn-save-btn:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-save-btn svg{width:15px;height:15px;flex:none}
.tn-exit-btn{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:40px;padding:7px 9px 7px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-red);color:#fffdf6;font:600 12px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.03em;cursor:pointer;box-shadow:3px 3px 0 var(--tn-ink);transition:background-color .12s,color .12s,transform .12s,box-shadow .12s}
.tn-exit-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tn-exit-btn:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-exit-btn:active{transform:translate(3px,3px);box-shadow:none}
.tn-exit-btn:focus-visible{outline:2px solid var(--tn-yellow);outline-offset:2px}
.tn-exit-key{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:20px;padding:3px 5px 0 7px;border:1px solid currentColor;font:600 10px/1.1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.06em}
.tn-main{position:relative;flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--tn-paper)}
.tn-window-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;background:var(--tn-paper);scrollbar-color:var(--tn-ink) var(--tn-paper3);scrollbar-width:thin}
.tn-window-body.tn-window-body-analysis{overflow-anchor:none}
.tn-window-body::-webkit-scrollbar{width:9px}
.tn-window-body::-webkit-scrollbar-track{background:var(--tn-paper3)}
.tn-window-body::-webkit-scrollbar-thumb{background:var(--tn-ink);border:2px solid var(--tn-paper3)}
.tn-content{width:100%;max-width:1060px;margin:0 auto;padding:40px 28px 50px;display:flex;flex-direction:column;gap:20px;--tn-today-sticky-gap:20px;--tn-today-sticky-top:40px}
.tn-page-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:0 0 15px;border-bottom:2px solid var(--tn-ink)}
.tn-window .tn-page-head.tn-today-sticky-head{position:sticky;top:var(--tn-today-sticky-top);z-index:8;background:var(--tn-paper)}
.tn-window .tn-page-head.tn-today-sticky-head::before{content:'';position:absolute;left:0;right:0;bottom:100%;height:var(--tn-today-sticky-top);background:var(--tn-paper);pointer-events:none}
.tn-window .tn-page-head.tn-today-sticky-head::after{content:'';position:absolute;left:0;right:0;top:calc(100% + var(--tn-head-border-bottom,2px));height:var(--tn-today-sticky-gap);background:var(--tn-paper);pointer-events:none}
.tn-view-top{display:flex;flex-direction:column;gap:18px;min-width:0}
.tn-window .tn-sticky-view-top,.tn-window .tn-today-sticky-metrics{position:sticky;top:calc(var(--tn-head-height,77.2px) + var(--tn-today-sticky-top) + var(--tn-today-sticky-gap));z-index:7;min-width:0;padding-bottom:calc(var(--tn-today-sticky-gap) - 2px);margin-bottom:calc(2px - var(--tn-today-sticky-gap));background:var(--tn-paper)}
.tn-page-heading{flex:1 1 auto;min-width:0}
.tn-page-title{margin:0;font:700 30px/1.08 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.025em;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-page-desc{margin:8px 0 0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.tn-page-count{flex:none;display:flex;align-items:baseline;gap:5px;padding-top:3px;font:600 11px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.03em;color:#625b50;white-space:nowrap;font-variant-numeric:tabular-nums}
.tn-page-count b{font-size:26px;line-height:1;color:var(--tn-ink);letter-spacing:-.03em}
.tn-window .tn-section{padding:0;gap:0}
.tn-window .tn-stats-body,.tn-window .tn-analysis,.tn-window .tn-price-page,.tn-window .tn-settings-section{display:flex;flex-direction:column;gap:18px;padding:0;font-size:13px;color:var(--tn-ink)}
.tn-analysis-body{display:flex;flex-direction:column;gap:18px;min-width:0}
.tn-stats-body>.tn-block:first-of-type{padding-top:0;border-top:0}
.tn-analysis-body>.tn-block:first-child{padding-top:20px;border-top:1px solid rgba(22,21,19,.24)}
.tn-block{display:flex;flex-direction:column;gap:10px;min-width:0;padding-top:20px;border-top:1px solid rgba(22,21,19,.24)}
.tn-block:first-child{padding-top:0;border-top:0}
.tn-spotlight{display:flex;flex-direction:column;gap:12px;min-width:0;padding:18px 20px;border:1.5px solid var(--tn-ink);background:var(--tn-paper2)}
.tn-window .tn-spotlight .tn-pie-box>svg{width:180px;height:180px}
.tn-window .tn-spotlight .tn-pie-box.tn-other-pie>svg{width:150px;height:150px}
/* 使用分析下滑后:原圆环保留为展开态,切到「横向直线统计图」而不是缩小文字/图表;两套视图叠在同一格做高度 + 淡入过渡。 */
.tn-share-stack{display:flex;flex-direction:column;min-width:0}
.tn-share-pane{min-width:0;min-height:0;overflow:hidden;transition:max-height var(--tn-mo-3) var(--tn-ease)}
.tn-share-pane-inner{min-width:0;transition:opacity var(--tn-mo-2) ease,transform var(--tn-mo-2) var(--tn-ease)}
.tn-share-pane-donut .tn-share-pane-inner{opacity:1;transform:none;transition-delay:60ms}
.tn-share-pane-bars .tn-share-pane-inner{opacity:0;transform:translateY(5px)}
.tn-share-pane-donut .tn-pie-box{transform-origin:50% 42%;transition:transform var(--tn-mo-3) var(--tn-ease),opacity var(--tn-mo-2) ease;transition-delay:60ms}
.tn-share-stack.is-bars .tn-share-pane-donut .tn-share-pane-inner{opacity:0;transform:translateY(-3px);transition-delay:0s}
.tn-share-stack.is-bars .tn-share-pane-donut .tn-pie-box{opacity:.35;transform:scale(.82,.58) rotate(-8deg);transition-delay:0s}
.tn-share-stack.is-bars .tn-share-pane-bars .tn-share-pane-inner{opacity:1;transform:none;transition-delay:70ms}
.tn-share-bar-panel{display:flex;flex-direction:column;gap:14px;min-width:0;padding-bottom:6px}
.tn-share-segments{display:flex;height:18px;background:var(--tn-paper3);overflow:hidden;transform-origin:left center;opacity:0;transform:scaleX(.25);transition:transform var(--tn-mo-3) var(--tn-ease),opacity var(--tn-mo-2) ease}
.tn-share-stack.is-bars .tn-share-segments{opacity:1;transform:scaleX(1);transition-delay:90ms,60ms}
.tn-share-segment{display:block;height:100%;min-width:1px;flex-basis:0;flex-shrink:1}
.tn-share-segment+.tn-share-segment{box-shadow:inset 1px 0 0 var(--tn-paper2)}
.tn-window .tn-spotlight .tn-share-legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:6px 24px;min-width:0;opacity:0;transform:translateY(7px);transition:opacity var(--tn-mo-2) ease,transform var(--tn-mo-2) var(--tn-ease)}
.tn-share-stack.is-bars .tn-share-legend{opacity:1;transform:none;transition-delay:110ms}
.tn-window .tn-spotlight .tn-share-legend .tn-legend-item{min-width:0}
.tn-window .tn-spotlight .tn-share-legend .tn-legend-item.is-sub{padding-left:22px}
.tn-share-total{font-size:12px;line-height:1.5;font-weight:600;color:#403c35;font-variant-numeric:tabular-nums;white-space:nowrap;animation:tn-fade-in var(--tn-mo-2) ease-out backwards}
@media (max-width:720px){.tn-window .tn-spotlight .tn-share-legend{grid-template-columns:1fr}.tn-share-segments{height:16px}}
.tn-block-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px 18px;flex-wrap:wrap}
.tn-block-heading{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;min-width:0}
.tn-block-heading>.tn-help{margin:0}
.tn-block-head>.tn-block-title{margin:0}
.tn-block-head>.tn-help{margin-top:1px}
.tn-window .tn-view-stage.tn-dock-sections .tn-block>.tn-block-head,.tn-window .tn-view-stage.tn-dock-sections .tn-price-page>.tn-block-head,.tn-window .tn-view-stage.tn-dock-sections .tn-today-body>.tn-spotlight>.tn-block-head{position:sticky;top:var(--tn-section-dock-top,0px);z-index:6;padding:6px 0 8px;background:var(--tn-paper)}
.tn-window .tn-view-stage.tn-dock-sections .tn-block-head.is-docked::before{content:'';position:absolute;left:0;right:0;bottom:100%;height:var(--tn-section-dock-top,0px);background:var(--tn-paper);pointer-events:none}
.tn-window .tn-block-title,.tn-window .tn-subhead,.tn-window .tn-brand-head{margin:0;padding-left:10px;border-left:4px solid var(--tn-red);border-radius:0;font-weight:700;letter-spacing:-.01em;line-height:1.4;color:var(--tn-ink)}
.tn-window .tn-block-title{font-size:16px}
.tn-window .tn-subhead{font-size:16px}
.tn-window .tn-brand-head{font-size:12px;border-left-width:3px;padding-left:8px}
.tn-window .tn-block-note,.tn-window .tn-price-note,.tn-window .tn-price-hint,.tn-window .tn-note,.tn-window .tn-hint,.tn-window .tn-plan-meta{color:#5b554a}
.tn-window .tn-block-note{max-width:86ch;margin:0;font-size:12px;line-height:1.65}
.tn-window .tn-note{max-width:90ch;margin:0;font-size:11px;line-height:1.65}
.tn-window .tn-hint{font-size:11px;line-height:1.55}
.tn-help{display:inline-flex;align-items:center;width:max-content;max-width:100%;font-size:12px;color:#5b554a}
.tn-help-trigger{display:inline-flex;align-items:center;gap:6px;cursor:help;font-size:11px;font-weight:600;letter-spacing:.01em;color:var(--tn-blue);user-select:none}
.tn-help-trigger::before{content:"+";display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex:none;border:1px solid currentColor;font:600 10px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif}
.tn-help:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-card,.tn-window .tn-card2,.tn-window .tn-plan-card,.tn-window .tn-settings-block,.tn-window .tn-widget-card,.tn-window .tn-clear-panel,.tn-window .tn-health,.tn-exit-card{border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);box-shadow:none}
.tn-window .tn-card{padding:14px 16px}
.tn-window .tn-plan-card{padding:16px 18px;gap:8px}
.tn-window .tn-settings-block{padding:18px 20px;gap:12px}
.tn-window .tn-card2{padding:0;gap:0;overflow:visible}
.tn-window .tn-widget-card{display:flex;flex-direction:column;gap:8px;padding:18px 20px;cursor:pointer;transition:background-color .12s,transform .12s}
.tn-window .tn-widget-card:hover{background:#f7e8b8;border-color:var(--tn-ink)}
.tn-window .tn-widget-card:active{transform:translate(1px,1px)}
.tn-window .tn-pending{border-color:#a26a00;background:#fbf1d8;color:var(--tn-ink);padding:10px 12px;gap:8px}
.tn-window .tn-health{border-color:var(--tn-red);background:#fbe4df;padding:14px 16px}
.tn-window .tn-clear-panel{border:1.5px dashed var(--tn-red);background:#fbf3e8;padding:16px 18px}
.tn-window .tn-card-label{margin:0 0 8px;font:600 11px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;color:var(--tn-ink)}
.tn-metrics{display:grid;min-width:0;border:2px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);overflow:hidden}
.tn-metrics-6{grid-template-columns:repeat(6,minmax(0,1fr))}
.tn-metrics-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.tn-metrics .tn-card{min-width:0;padding:15px 14px 16px 16px;border:0;border-right:1px solid var(--tn-ink);border-radius:0;background:transparent;box-shadow:none}
.tn-metrics .tn-card:last-child{border-right:0;background:var(--tn-blue);color:#fffdf6}
.tn-metrics .tn-card:first-child{background:var(--tn-yellow);color:var(--tn-ink)}
.tn-metrics .tn-card-label{display:flex;align-items:baseline;flex-wrap:wrap;gap:0 5px;margin:0 0 10px;font:600 11.5px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.015em;text-transform:none;color:inherit;opacity:.88}
.tn-metrics .tn-card-label-text{white-space:nowrap}
.tn-metrics .tn-card-unit{font:600 9px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.045em;opacity:.68;white-space:nowrap}
.tn-metrics .tn-card:last-child .tn-card-label{opacity:1;color:#fffdf6}
.tn-metrics .tn-card-value{font:700 clamp(20px,1.8vw,28px)/1.08 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.02em;white-space:nowrap}
.tn-metrics .tn-card:first-child .tn-card-value{font-size:clamp(22px,2vw,31px)}
.tn-metrics .tn-card-sub{display:block;margin-top:4px;font:600 11.5px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.01em;font-variant-numeric:tabular-nums;color:inherit;opacity:.86;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tn-metrics .tn-card:last-child .tn-card-sub{opacity:.94}
.tn-window .tn-toolbar{gap:6px}
.tn-window .tn-filterbar{align-items:center;padding:10px 12px;border:1px solid rgba(22,21,19,.35);background:var(--tn-paper2)}
.tn-window .tn-filterbar>.tn-chip{display:inline-flex;align-items:center;justify-content:center;flex:0 0 64px;width:64px;height:32px;min-height:32px;padding:0 4px;line-height:1.2}
.tn-seg{display:inline-flex;flex-wrap:wrap}
.tn-seg .tn-chip{border-right-width:0}
.tn-seg .tn-chip:last-child{border-right-width:1.5px}
.tn-window .tn-chip{padding:5px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);color:var(--tn-ink);font-size:12px;font-weight:600;line-height:1.3}
.tn-window .tn-chip:hover{background:var(--tn-yellow)}
.tn-window .tn-chip.active{background:var(--tn-blue);border-color:var(--tn-ink);color:#fffdf6;font-weight:700}
.tn-window .tn-btn,.tn-window .tn-official-btn,.tn-window .tn-retry,.tn-window .tn-toggle,.tn-exit-card .tn-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);color:var(--tn-ink);font:600 12px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;min-height:28px;padding:5px 12px;cursor:pointer;box-shadow:none;transition:background-color .12s,color .12s,transform .12s}
.tn-window .tn-toggle{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;width:46px;height:26px;min-height:26px;padding:0;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper);color:transparent;font-size:0;line-height:0;letter-spacing:0;box-shadow:none;transition:background-color var(--tn-mo-1) ease,box-shadow var(--tn-mo-1) ease}
.tn-window .tn-toggle::after{content:"";position:absolute;top:2px;left:2px;width:19px;height:19px;background:var(--tn-ink);transition:transform var(--tn-mo-2) var(--tn-ease),background-color var(--tn-mo-1) ease}
.tn-window .tn-toggle:hover{background:var(--tn-paper);box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-toggle.on{background:var(--tn-blue);border-color:var(--tn-ink);color:transparent}
.tn-window .tn-toggle.on::after{transform:translateX(20px);background:var(--tn-yellow)}
.tn-window .tn-toggle.on:hover{background:var(--tn-blue);box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-btn:hover,.tn-window .tn-official-btn:hover,.tn-window .tn-retry:hover,.tn-exit-card .tn-btn:hover{background:var(--tn-ink);color:var(--tn-paper2)}
.tn-window .tn-danger-btn,.tn-exit-card .tn-danger-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-red);color:#fffdf6;font:600 12px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;padding:5px 12px;cursor:pointer}
.tn-window .tn-danger-btn:hover,.tn-exit-card .tn-danger-btn:hover{filter:none;background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-btn:active,.tn-window .tn-toggle:active,.tn-window .tn-danger-btn:active,.tn-window .tn-official-btn:active,.tn-exit-card .tn-btn:active{transform:translate(1px,1px)}
.tn-window .tn-btn:focus-visible,.tn-window .tn-chip:focus-visible,.tn-window .tn-toggle:focus-visible,.tn-window .tn-danger-btn:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-filterbar>.tn-query-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 64px;width:64px;height:32px;min-height:32px;margin-left:auto;align-self:center;padding:0 4px;background:var(--tn-yellow);color:var(--tn-ink);font-weight:700;line-height:1.2}
.tn-window .tn-filterbar>.tn-query-btn:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-input,.tn-window select,.tn-window textarea{font:inherit;font-size:12px;color:var(--tn-ink);background:var(--tn-paper2);border:1.5px solid var(--tn-ink);border-radius:0;padding:5px 8px;outline:none}
.tn-window .tn-input:focus,.tn-window select:focus,.tn-window textarea:focus{outline:2px solid var(--tn-blue);outline-offset:1px}
.tn-window input[type=checkbox],.tn-window .tn-range{accent-color:var(--tn-blue)}
.tn-window input[type=checkbox]{flex:none}
.tn-window .tn-check{display:flex;align-items:flex-start;gap:10px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;cursor:pointer}
.tn-window .tn-check input[type=checkbox]{appearance:none;-webkit-appearance:none;position:relative;flex:none;width:18px;height:18px;margin:1px 0 0;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper);cursor:pointer;transition:background-color var(--tn-mo-1) ease,box-shadow var(--tn-mo-1) ease}
.tn-window .tn-check input[type=checkbox]:checked{background:var(--tn-blue)}
.tn-window .tn-check input[type=checkbox]:checked::after{content:"";position:absolute;left:4px;top:1px;width:6px;height:10px;border:solid var(--tn-yellow);border-width:0 2px 2px 0;transform:rotate(40deg)}
.tn-window .tn-check input[type=checkbox]:hover{box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-check input[type=checkbox]:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-range{appearance:none;-webkit-appearance:none;width:100%;height:24px;margin:0;background:transparent;cursor:pointer}
.tn-window .tn-range::-webkit-slider-runnable-track{box-sizing:border-box;height:8px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper3)}
.tn-window .tn-range::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;margin-top:-5px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-blue);box-shadow:none;transition:box-shadow var(--tn-mo-1) ease}
.tn-window .tn-range:hover::-webkit-slider-thumb{box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-range:focus-visible{outline:none}
.tn-window .tn-range:focus-visible::-webkit-slider-thumb{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-range::-moz-range-track{height:8px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper3)}
.tn-window .tn-range::-moz-range-thumb{width:18px;height:18px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-blue)}
.tn-window .tn-table-wrap,.tn-window .tn-daily-scroll{border:1px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);overflow:auto}
.tn-window .tn-table th{padding:8px 12px;background:var(--tn-paper3);color:var(--tn-ink);font-weight:600;font-size:11px;letter-spacing:.01em;border-bottom:2px solid var(--tn-ink)}
.tn-window .tn-table td{padding:8px 12px;border-bottom-color:rgba(22,21,19,.22);vertical-align:top}
.tn-window .tn-table tbody tr:hover td{background:#f6ecd4}
.tn-window .tn-table td.num,.tn-window .tn-table th.num{font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;font-variant-numeric:tabular-nums}
.tn-window .tn-table .tn-row-total td{background:var(--tn-paper3);font-weight:700;border-top:1.5px solid var(--tn-ink)}
.tn-window .tn-table summary{cursor:pointer;margin-top:3px;font-size:11px;color:var(--tn-blue);font-weight:400}
.tn-table .tn-table-sub{margin-top:2px;font:500 10.5px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.01em;font-variant-numeric:tabular-nums;color:#625b50;white-space:nowrap}
.tn-window .tn-model-row{color:#625b50;font-size:11px}
.tn-window .tn-badge,.tn-window .tn-plan-badge,.tn-window .tn-tier-badge{border-radius:0;border-width:1.2px;font-weight:600;line-height:18px;padding:0 6px}
.tn-window .tn-badge.peakv,.tn-window .tn-tier-badge.peak,.tn-window .tn-badge.weighted{color:#7a4c00;border-color:#7a4c00}
.tn-window .tn-official-btn{padding:3px 10px;font-size:11px}
.tn-window .tn-plan-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px}
.tn-window .tn-plan-key{font-size:14px;font-weight:700}
.tn-window .tn-plan-head{gap:8px 12px}
.tn-window .tn-plan-meta{font-size:11px;line-height:1.65}
.tn-window .tn-plan-bar{height:8px;border:1px solid var(--tn-ink);border-radius:0;background:var(--tn-paper3)}
.tn-window .tn-plan-fill{border-radius:0;background:var(--tn-blue)}
.tn-window .tn-plan-fill.over{background:var(--tn-red)}
.tn-window .tn-legend-dot{border-radius:0}
.tn-window .tn-link-btn{display:inline;min-width:0;padding:0;border:0;border-radius:0;background:transparent;font:inherit;color:var(--tn-blue);text-align:left;text-decoration:underline;text-underline-offset:2px;cursor:pointer}
.tn-window .tn-link-btn:hover{text-decoration-thickness:2px}
.tn-window .tn-link-btn:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-pie-wrap{gap:22px;align-items:center}
.tn-window .tn-legend{gap:6px}
.tn-window .tn-legend-grid{margin-top:2px;gap:6px 18px}
.tn-window .tn-daily-head{padding:8px 12px;background:var(--tn-paper3);border-bottom:1px solid rgba(22,21,19,.28)}
.tn-window .tn-daily-day{border-bottom-color:rgba(22,21,19,.22)}
.tn-window .tn-daily-stack{height:7px;border-radius:0;margin:0 12px 7px}
.tn-window .tn-daily-model{padding:4px 12px 7px}
.tn-window .tn-cal-cell{border:1px solid rgba(22,21,19,.25);border-radius:0;color:var(--tn-ink)}
.tn-window .tn-cal-cell.today{border:2px solid var(--tn-ink);font-weight:600}
.tn-window .tn-cal-head{color:#625b50}
.tn-daily-layout{display:grid;grid-template-columns:minmax(230px,290px) minmax(0,1fr);gap:20px;align-items:start}
.tn-daily-side{display:flex;flex-direction:column;gap:8px;min-width:0}
.tn-daily-side .tn-calendar{width:100%;max-width:none}
.tn-window .tn-save-fab{width:52px;height:52px;border:2px solid var(--tn-ink);border-radius:0;background:var(--tn-yellow);color:var(--tn-ink);box-shadow:4px 4px 0 var(--tn-ink);animation:none}
.tn-window .tn-save-fab:hover{filter:none;background:var(--tn-paper2)}
.tn-window .tn-top-btn{position:absolute;right:18px;bottom:18px;z-index:30;width:36px;height:36px;border:2px solid var(--tn-ink);border-radius:0;background:var(--tn-yellow);color:var(--tn-ink);box-shadow:3px 3px 0 var(--tn-ink)}
.tn-window .tn-top-btn:hover{background:var(--tn-paper2)}
.tn-window .tn-widget-head{gap:12px}
.tn-window .tn-widget-open{display:inline-flex;align-items:center;gap:12px;flex:1;min-width:0;padding:0;border:0;border-radius:0;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.tn-window .tn-widget-open:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-widget-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding-top:4px;border:1.5px solid var(--tn-ink);background:var(--tn-yellow);color:var(--tn-ink);font:600 12px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:0}
.tn-window .tn-widget-name{font-size:15px;font-weight:700}
.tn-window .tn-settings-section>.tn-toolbar .tn-widget-name{padding-left:10px;border-left:4px solid var(--tn-red);font-size:16px;line-height:1.4;letter-spacing:-.01em}
.tn-window .tn-widget-desc{max-width:88ch;color:#4a443a;font-size:12px;line-height:1.65}
.tn-window .tn-widget-card .tn-toggle{margin-left:auto;flex:none}
.tn-settings-grid{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);gap:20px;align-items:stretch}
.tn-settings-grid>.tn-card{padding:15px 16px;min-width:0}
.tn-notify-section{display:flex;flex-direction:column;gap:18px;min-width:0}
.tn-notify-channel{display:grid;grid-template-columns:236px minmax(0,1fr);min-width:0;border:2px solid var(--tn-ink);background:var(--tn-paper2);box-shadow:4px 4px 0 var(--tn-ink)}
.tn-notify-channel-mark{display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px;background:var(--tn-yellow);border-right:2px solid var(--tn-ink);min-width:0;transition:background-color var(--tn-mo-1) ease}
.tn-notify-channel.is-off .tn-notify-channel-mark{background:var(--tn-paper3)}
.tn-notify-kicker{font:700 10px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--tn-ink)}
.tn-notify-channel-icon{display:inline-flex;align-items:center;justify-content:center;width:46px;height:46px;border:2px solid var(--tn-ink);background:var(--tn-paper2);color:var(--tn-ink)}
.tn-notify-channel-icon svg{display:block;width:24px;height:24px}
.tn-notify-status{display:inline-flex;align-items:center;gap:7px;padding:4px 9px;border:1.5px solid var(--tn-ink);background:var(--tn-ink);color:var(--tn-paper2);font:600 11px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.01em}
.tn-notify-status::before{content:"";width:6px;height:6px;background:currentColor}
.tn-notify-status-off{background:var(--tn-paper2);color:var(--tn-ink)}
.tn-notify-status-pending{color:var(--tn-yellow)}
.tn-notify-status-denied,.tn-notify-status-unsupported{background:var(--tn-red);color:#fffdf6}
.tn-notify-channel-body{display:flex;flex-direction:column;gap:10px;padding:18px 22px;min-width:0}
.tn-notify-channel-head{display:flex;align-items:center;justify-content:space-between;gap:12px 18px;flex-wrap:wrap}
.tn-notify-channel-title{margin:0;font:700 21px/1.25 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.02em;color:var(--tn-ink)}
.tn-notify-channel-toggle{display:inline-flex;align-items:center;gap:10px;flex:none;cursor:pointer;font:600 11px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:#403c35}
.tn-notify-channel-desc{margin:0;max-width:76ch;font-size:12px;line-height:1.7;color:#403c35}
.tn-notify-perm{margin:0}
.tn-notify-auth{display:flex;align-items:center;gap:10px 14px;flex-wrap:wrap;padding-top:10px;border-top:1px dashed rgba(22,21,19,.35)}
.tn-notify-auth .tn-hint{flex:1 1 240px;min-width:0}
.tn-notify-switch{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:46px;height:26px;margin:0;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper);cursor:pointer;transition:background-color var(--tn-mo-1) ease,box-shadow var(--tn-mo-1) ease}
.tn-notify-switch::after{content:"";position:absolute;top:2px;left:2px;width:19px;height:19px;background:var(--tn-ink);transition:transform var(--tn-mo-2) var(--tn-ease),background-color var(--tn-mo-1) ease}
.tn-notify-switch:hover{box-shadow:2px 2px 0 var(--tn-ink)}
.tn-notify-row:hover .tn-notify-switch:not(:disabled),.tn-notify-content-row:hover .tn-notify-switch:not(:disabled){box-shadow:2px 2px 0 var(--tn-ink)}
.tn-notify-switch:checked{background:var(--tn-blue)}
.tn-notify-switch:checked::after{transform:translateX(20px);background:var(--tn-yellow)}
.tn-notify-switch:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-notify-switch:disabled{opacity:.45;cursor:not-allowed;box-shadow:none}
.tn-notify-events{display:flex;flex-direction:column;gap:10px;min-width:0}
.tn-notify-events-head{display:flex;align-items:flex-end;justify-content:space-between;gap:10px 18px;flex-wrap:wrap}
.tn-notify-events-heading{min-width:0}
.tn-notify-events-title{margin:0;padding-left:10px;border-left:4px solid var(--tn-red);font:700 16px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.01em;color:var(--tn-ink)}
.tn-notify-events-hint{margin:4px 0 0;font-size:11px;line-height:1.55;color:#625b50}
.tn-notify-tally{flex:none;display:inline-flex;align-items:center;padding:4px 10px;border:1.5px solid var(--tn-ink);background:var(--tn-paper2);font:600 11px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--tn-ink);font-variant-numeric:tabular-nums}
.tn-notify-list{display:flex;flex-direction:column;min-width:0;border:1.5px solid var(--tn-ink);background:var(--tn-paper2)}
.tn-notify-row{display:grid;grid-template-columns:32px minmax(0,1fr) 46px;align-items:center;gap:14px;padding:15px 18px;min-width:0;cursor:pointer;color:var(--tn-ink);transition:background-color var(--tn-mo-1) ease}
.tn-notify-list>*+*{border-top:1px solid rgba(22,21,19,.26)}
.tn-notify-row:hover{background:#f7e8b8}
.tn-notify-row:active{background:var(--tn-paper3)}
.tn-notify-row-index{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1.5px solid var(--tn-ink);background:var(--tn-paper3);color:#5b554a;font:700 11px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.03em;font-variant-numeric:tabular-nums;transition:background-color var(--tn-mo-1) ease,color var(--tn-mo-1) ease}
.tn-notify-row.is-on .tn-notify-row-index{background:var(--tn-blue);color:#fffdf6}
.tn-notify-row-copy{display:flex;flex-direction:column;gap:3px;min-width:0}
.tn-notify-row-title{font:700 14px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.01em;color:var(--tn-ink)}
.tn-notify-row-desc{font-size:12px;line-height:1.55;color:#403c35}
.tn-notify-custom{padding:18px 18px 18px 64px;background:var(--tn-paper);min-width:0}
.tn-notify-custom-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px 18px;flex-wrap:wrap;min-width:0;padding-bottom:10px;border-bottom:1.5px solid var(--tn-ink)}
.tn-notify-custom-heading{display:flex;flex-direction:column;gap:2px;min-width:0}
.tn-notify-custom-title{margin:0;font:700 16px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.01em;color:var(--tn-ink)}
.tn-notify-custom-hint{margin:3px 0 0;font-size:11px;line-height:1.55;color:#625b50}
.tn-notify-custom-counter{display:flex;align-items:baseline;gap:7px;flex:none;padding-top:2px;color:#625b50}
.tn-notify-custom-counter-label{font:600 10px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.05em}
.tn-notify-custom-counter b{font:600 11.5px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;color:var(--tn-ink);font-variant-numeric:tabular-nums}
.tn-notify-custom-body{display:grid;grid-template-columns:minmax(0,1fr) minmax(280px,300px);gap:16px 20px;align-items:start;margin-top:14px}
.tn-notify-content-groups{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px 24px;align-items:start;min-width:0}
.tn-notify-content-group{display:flex;flex-direction:column;gap:8px;min-width:0}
.tn-notify-content-group-head{display:flex;align-items:center;gap:8px;min-width:0}
.tn-notify-content-group-label{font:600 11px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.04em;color:#625b50}
.tn-notify-content-group-head::after{content:"";flex:1 1 auto;height:1px;background:rgba(22,21,19,.24)}
.tn-notify-content-list{display:flex;flex-direction:column;min-width:0}
.tn-notify-content-row{position:relative;display:grid;grid-template-columns:16px minmax(0,1fr) 46px;align-items:center;gap:9px;min-height:40px;padding:5px 2px;cursor:pointer;color:#625b50;transition:color var(--tn-mo-1) ease}
.tn-notify-content-row:hover .tn-notify-content-label{color:var(--tn-ink);text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.tn-notify-content-row.is-on{color:var(--tn-ink)}
.tn-notify-content-row.is-on .tn-notify-content-label{font-weight:700}
.tn-notify-content-symbol{display:inline-flex;align-items:center;justify-content:center;flex:none;width:16px;height:16px}
.tn-notify-content-symbol svg{display:block;width:14px;height:14px}
.tn-notify-content-row.tone-yellow .tn-notify-content-symbol{color:#a57a09}
.tn-notify-content-row.tone-red .tn-notify-content-symbol{color:var(--tn-red)}
.tn-notify-content-row.tone-blue .tn-notify-content-symbol{color:var(--tn-blue)}
.tn-notify-content-label{min-width:0;font:600 12px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:0;overflow-wrap:anywhere}
.tn-notify-content-row .tn-notify-switch{justify-self:end}
.tn-notify-preview{display:flex;flex-direction:column;gap:10px;min-width:0;width:100%;max-width:300px}
.tn-notify-preview-label{font:600 10px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.05em;color:#625b50}
.tn-notify-preview-group{display:flex;flex-direction:column;gap:6px;min-width:0}
.tn-notify-preview-inapp{display:flex;min-width:0}
.tn-notify-preview-inapp .tn-toast{width:100%;max-width:100%;pointer-events:none;animation:none}
.tn-notify-preview-toast{display:flex;flex-direction:column;gap:3px;min-width:0;padding:10px 12px 12px;border:1px solid #3c3c3c;border-radius:9px;background:#202020;color:#f3f3f3;box-shadow:0 5px 16px rgba(0,0,0,.26);font-family:"Segoe UI Variable","Segoe UI","Microsoft YaHei UI",sans-serif}
.tn-notify-preview-appbar{display:flex;align-items:center;gap:6px;min-width:0;margin-bottom:3px}
.tn-notify-preview-appicon{display:block;flex:none;width:18px;height:18px;border-radius:4px;background:#f5f5f5;object-fit:cover}
.tn-notify-preview-appname{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:500 10.5px/1.4 "Segoe UI",sans-serif;color:#ededed}
.tn-notify-preview-dots{flex:none;margin-left:auto;color:#c8c8c8;font:600 12px/1 "Segoe UI",sans-serif;letter-spacing:.06em}
.tn-notify-preview-x{flex:none;color:#d2d2d2;font:400 15px/1 "Segoe UI",sans-serif}
.tn-notify-preview-title{margin-top:1px;font:600 13px/1.45 "Segoe UI","Microsoft YaHei UI",sans-serif;color:#ffffff;overflow-wrap:anywhere}
.tn-notify-preview-body{display:flex;flex-direction:column;gap:1px}
.tn-notify-preview-line{font:400 11px/1.55 "Segoe UI","Microsoft YaHei UI",sans-serif;color:#e5e5e5;overflow-wrap:anywhere}
.tn-notify-preview-empty{margin-top:2px;font:400 10.5px/1.5 "Segoe UI","Microsoft YaHei UI",sans-serif;color:#adadad}
.tn-notify-preview-action{margin-top:9px;padding:5px 8px;border:1px solid #4a4a4a;border-radius:4px;background:#2d2d2d;text-align:center;font:500 10.5px/1.4 "Segoe UI","Microsoft YaHei UI",sans-serif;color:#f7f7f7}
.tn-notify-preview-toast.is-win10{padding:8px 10px 10px;border-radius:3px;background:#242424;box-shadow:0 3px 10px rgba(0,0,0,.3)}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-appbar{gap:5px;margin-bottom:2px}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-appicon{width:16px;height:16px;border-radius:2px}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-appname{color:#e6e6e6}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-title,.tn-notify-preview-toast.is-win10 .tn-notify-preview-line,.tn-notify-preview-toast.is-win10 .tn-notify-preview-action{font-family:"Segoe UI","Microsoft YaHei UI",sans-serif}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-title{margin-top:2px}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-line{color:#d2d2d2}
.tn-notify-preview-toast.is-win10 .tn-notify-preview-action{margin-top:8px;border-radius:2px;border-color:#555;background:#2b2b2b;color:#f5f5f5}
/* 0.4.1:DSH 在前台时在对话区右下角(与环境面板同宽、输入卡底边对齐)弹出应用内通知;
   沿用全站纸面 / 墨线 / 直角 / 硬阴影的设计语言:大字号、清晰排版,操作是轻量文字链接。 */
.tn-toast-layer{position:fixed;right:14px;bottom:27px;z-index:2147483000;display:flex;flex-direction:column;align-items:stretch;gap:8px;width:300px;max-width:calc(100vw - 24px);pointer-events:none !important}
.tn-toast{--tn-t-ink:var(--bh-ink,#161513);--tn-t-ink2:var(--bh-ink-2,#403c35);--tn-t-ink3:var(--bh-ink-3,#625b50);--tn-t-paper:var(--bh-paper-2,#fbf6eb);--tn-t-blue:var(--bh-blue,#2451d8);position:relative;box-sizing:border-box;min-width:0;max-width:100%;pointer-events:auto;border:2px solid var(--tn-t-ink);border-radius:0;background:var(--tn-t-paper);box-shadow:4px 4px 0 var(--tn-t-ink);color:var(--tn-t-ink);font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;text-align:left;animation:tn-toast-in 300ms cubic-bezier(.22,1,.36,1) both}
.tn-toast *{box-sizing:border-box}
.tn-toast.is-leaving{animation:tn-toast-out 180ms ease-in both}
.tn-toast-main{display:block;width:100%;margin:0;padding:11px 15px 9px;border:0;border-radius:0;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer;appearance:none}
.tn-toast-main:focus-visible{outline:2px solid var(--tn-t-blue);outline-offset:-4px}
.tn-toast-title{display:block;padding-right:20px;font:700 17px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--tn-t-ink);overflow-wrap:anywhere}
.tn-toast-body{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;margin-top:3px;font:400 12.5px/1.55 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--tn-t-ink2);overflow-wrap:anywhere;white-space:pre-line;font-variant-numeric:tabular-nums}
.tn-toast-action{display:block;width:max-content;margin-top:6px;margin-left:auto;font:700 13px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--tn-t-blue)}
.tn-toast-main:hover .tn-toast-action{text-decoration:underline;text-underline-offset:3px}
.tn-toast-close{position:absolute;top:9px;right:9px;z-index:1;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:1px solid transparent;border-radius:0;background:transparent;color:var(--tn-t-ink3);font:400 17px/1 "Segoe UI",sans-serif;cursor:pointer}
.tn-toast-close:hover{background:var(--tn-t-ink);color:var(--tn-t-paper)}
.tn-toast-close:focus-visible{outline:2px solid var(--tn-t-blue);outline-offset:1px}
@keyframes tn-toast-in{from{opacity:0;transform:translate3d(0,26px,0) scale(.985)}to{opacity:1;transform:translate3d(0,0,0) scale(1)}}
@keyframes tn-toast-out{from{opacity:1;transform:translate3d(0,0,0) scale(1)}to{opacity:0;transform:translate3d(0,12px,0) scale(.985)}}
@media (max-width:640px){.tn-toast-layer{max-width:calc(100vw - 16px)}}
@media (max-width:900px){.tn-notify-custom-body{grid-template-columns:1fr}}
@media (max-width:720px){
  .tn-notify-channel{grid-template-columns:1fr;box-shadow:3px 3px 0 var(--tn-ink)}
  .tn-notify-channel-mark{flex-direction:row;align-items:center;gap:10px;padding:11px 14px;border-right:0;border-bottom:2px solid var(--tn-ink)}
  .tn-notify-channel-icon{width:32px;height:32px}
  .tn-notify-channel-icon svg{width:18px;height:18px}
  .tn-notify-status{margin-left:auto}
  .tn-notify-channel-body{padding:14px 16px}
  .tn-notify-channel-title{font-size:18px}
  .tn-notify-row{grid-template-columns:30px minmax(0,1fr) 46px;gap:10px;padding:13px 12px}
  .tn-notify-row-index{width:30px;height:30px}
  .tn-notify-custom{padding:14px 12px 16px}
  .tn-notify-custom-title{font-size:15px}
  .tn-notify-content-row{gap:8px}
}
@media (max-width:600px){.tn-notify-content-groups{grid-template-columns:1fr}}
.tn-window .tn-settings-block{padding:20px 0 0;gap:12px;border:0;border-top:1px solid rgba(22,21,19,.24);background:transparent;box-shadow:none}
.tn-window .tn-settings-block .tn-table .tn-danger-btn{background:transparent;color:#9a271c;border-color:#9a271c;padding:3px 8px;font-size:11px;line-height:1.4}
.tn-window .tn-settings-block .tn-table .tn-danger-btn:hover{background:var(--tn-red);color:#fffdf6;border-color:var(--tn-ink)}
.tn-window .tn-settings-section>.tn-subhead{margin-top:2px}
.tn-window .tn-card2 .tn-card-head{padding:12px 14px;gap:8px;cursor:pointer}
.tn-window .tn-card2 .tn-prov-list{padding:10px 14px 14px;gap:6px;background:var(--tn-paper)}
.tn-window .tn-prov-id{color:var(--tn-ink)}
.tn-window .tn-prov-card{padding:10px 12px;background:var(--tn-paper2);gap:8px}
.tn-window .tn-prov-card.open{border-color:var(--tn-ink);box-shadow:3px 3px 0 var(--tn-ink)}
.tn-window .tn-mult-input{min-height:32px}
.tn-window .tn-field-label{color:#5b554a}
.tn-window .tn-mult-input{width:100%;box-sizing:border-box;text-align:right;font-variant-numeric:tabular-nums}
.tn-window .tn-price-box{background:var(--tn-paper2);border:1.5px solid var(--tn-ink)}
.tn-window .tn-price-panel-head{background:var(--tn-paper3);color:var(--tn-ink)}
.tn-window .tn-price-tr-head{background:var(--tn-paper3)}
.tn-window .tn-price-th,.tn-window .tn-price-unit{color:#5b554a}
.tn-window .tn-price-td{color:var(--tn-ink)}
.tn-window .tn-price-td.zero{color:#686155}
.tn-window .tn-price-tier{color:#403c35}
.tn-window .tn-price-tier-peak{color:var(--tn-blue)}
.tn-window .tn-price-panel.muted .tn-price-panel-title,.tn-window .tn-price-panel.muted .tn-price-panel-badge,.tn-window .tn-price-panel.muted .tn-price-unit,.tn-window .tn-price-panel.muted .tn-price-td{color:#8a8478}
.tn-window .tn-price-panel.actual .tn-price-panel-head{background:var(--tn-blue);color:var(--tn-paper2)}
.tn-window .tn-price-panel.actual .tn-price-unit{color:var(--tn-paper2)}
.tn-window .tn-price-panel.actual .tn-price-td{color:var(--tn-ink)}
.tn-window .tn-currency-pick .tn-field-label{color:#5b554a}
.tn-window .tn-bulk-mult{height:30px}
.tn-window .tn-base-option{box-shadow:none}
.tn-window .tn-combo-input{background:var(--tn-paper);border:1.5px solid var(--tn-ink);color:var(--tn-ink);cursor:pointer}
.tn-window .tn-combo-input:focus{background:var(--tn-paper2);cursor:text;outline:2px solid var(--tn-blue);outline-offset:1px}
.tn-window .tn-combo-input::placeholder{color:#5b554a;opacity:1}
.tn-window .tn-base-menu{background:var(--tn-paper2);border:1.5px solid var(--tn-ink);box-shadow:4px 4px 0 var(--tn-ink)}
.tn-window .tn-base-option.selected{box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-base-option-id{color:#5b554a}
.tn-window .tn-base-option:hover{background:var(--tn-yellow)}
.tn-window .tn-card2 .tn-card-head:focus-visible{outline:2px solid var(--tn-blue);outline-offset:-2px}
.tn-window .tn-card2.open .tn-card-head{border-bottom:1px solid rgba(22,21,19,.22)}
.tn-window .tn-card2:not(.open) .tn-card-head:hover{background:#f7e8b8}
.tn-window .tn-expand-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;padding-bottom:1px;border:1px solid var(--tn-ink);color:var(--tn-ink);font-family:"Segoe UI Symbol","Segoe UI",sans-serif;font-size:11px;line-height:1}
.tn-window .tn-model-name{font-size:14px;font-weight:700;font-family:"Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif}
.tn-window .tn-exit-hint{color:var(--dsw-alias-label-secondary)}
.tn-exit-veil{background:rgba(12,11,9,.76)}
.tn-exit-card{border:2px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);color:var(--tn-ink);box-shadow:8px 8px 0 var(--tn-red);padding:18px 20px;max-width:380px}
.tn-exit-card .tn-exit-title{font:700 16px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif}

/* ── 价格编辑 · 字段与显示价表(v0.4.0-preview.2 修复) ─────────────────── */
.tn-prov-fields{display:flex;align-items:flex-end;gap:12px;min-width:0;flex-wrap:nowrap}
.tn-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.tn-field-base{flex:1 1 0;min-width:0}
.tn-field-mult{flex:0 0 132px;width:132px}
.tn-field-label{font-size:11px;font-weight:600;line-height:1.4;letter-spacing:.02em;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#625b50))}
.tn-price-box{display:flex;flex-direction:column;min-width:0;border:1.5px solid var(--tn-ink,var(--dsw-alias-border-l1,#161513));background:var(--tn-paper2,var(--dsw-alias-bg-layer-1,#fbf6eb));color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));overflow:hidden}
.tn-price-box>.tn-empty{margin:0;padding:12px 14px}
.tn-price-panel{display:flex;flex-direction:column;min-width:0}
.tn-price-panel+.tn-price-panel{border-top:1.5px solid var(--tn-ink,var(--dsw-alias-border-l1,#161513))}
.tn-price-panel-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:32px;padding:5px 12px;border-bottom:1px solid rgba(22,21,19,.22);background:var(--tn-paper3,var(--dsw-alias-bg-layer-3,#e8deca))}
.tn-price-panel-title{font-size:12px;font-weight:600;letter-spacing:.01em;white-space:nowrap}
.tn-price-panel-badge{flex:none;font-size:10px;font-weight:600;line-height:16px;padding:0 6px;border:1px solid currentColor;background:transparent;white-space:nowrap;font-variant-numeric:tabular-nums}
.tn-price-unit{margin-left:auto;font-size:10px;font-weight:400;letter-spacing:.02em;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#625b50));white-space:nowrap}
.tn-price-table{display:flex;flex-direction:column;min-width:0;overflow-x:auto}
.tn-price-tr{display:grid;grid-template-columns:56px repeat(5,minmax(64px,1fr));align-items:center;min-width:430px}
.tn-price-tr+.tn-price-tr{border-top:1px dashed rgba(22,21,19,.2)}
.tn-price-tr-head+.tn-price-tr{border-top:0}
.tn-price-tr-head{background:var(--tn-paper3,var(--dsw-alias-bg-layer-3,rgba(127,127,127,.1)));border-bottom:1px solid rgba(22,21,19,.22)}
.tn-price-tr-peak{background:rgba(36,81,216,.055)}
.tn-price-th{padding:5px 8px;text-align:right;font-size:10px;font-weight:600;letter-spacing:.01em;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#625b50));white-space:nowrap}
.tn-price-th-tier{text-align:left;padding-left:12px}
.tn-price-td{padding:6px 8px;text-align:right;font-size:13px;font-weight:700;line-height:1.3;font-variant-numeric:tabular-nums;white-space:nowrap}
.tn-price-td.zero{font-weight:500;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#8a8478))}
.tn-price-tier{padding:6px 6px 6px 12px;font-size:11px;font-weight:600;line-height:1.3;white-space:nowrap;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#403c35));border-left:3px solid transparent}
.tn-price-tr:not(.tn-price-tr-head) .tn-price-tier{border-left-color:var(--tn-ink,var(--dsw-alias-border-l1,#161513))}
.tn-price-tier-peak{color:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8))!important;border-left-color:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8))!important}
.tn-price-panel.muted .tn-price-panel-head{background:transparent}
.tn-price-panel.muted .tn-price-panel-title,.tn-price-panel.muted .tn-price-panel-badge,.tn-price-panel.muted .tn-price-unit{color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#8a8478))}
.tn-price-panel.muted .tn-price-td{font-weight:400;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#403c35))}
.tn-price-panel.muted .tn-price-tier{color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#625b50))}
.tn-price-panel.actual .tn-price-panel-head{background:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8));color:#fffdf6;border-bottom-color:var(--tn-ink,var(--dsw-alias-border-l1,#161513))}
.tn-price-panel.actual .tn-price-panel-badge{background:var(--tn-yellow,var(--dsw-alias-state-warn-primary,#f2c43c));color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));border-color:var(--tn-ink,var(--dsw-alias-border-l1,#161513))}
.tn-price-panel.actual .tn-price-unit{color:#fffdf6;opacity:.86}
.tn-price-panel.actual .tn-price-td{font-size:14px}
.tn-price-panel.actual .tn-price-tr-head{background:var(--tn-paper3,var(--dsw-alias-bg-layer-3,#e8deca))}
.tn-currency-pick{display:flex;flex-direction:column;gap:3px;flex:none;min-width:0}
.tn-currency-pick .tn-field-label{font-size:10px}
.tn-currency-mult{width:92px}
.tn-bulk-mult{width:100%;box-sizing:border-box;height:30px}
.tn-currency-row:last-child{border-bottom:0}
.tn-base-clear{align-self:flex-start}
.tn-base-menu-retry{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:2px 2px 2px 2px}
.tn-window .tn-btn.tn-base-retry{flex:none;min-height:26px;padding:2px 10px;font-size:11px;border-radius:0;border:1.5px solid var(--tn-ink,var(--dsw-alias-border-l1,#161513));background:var(--tn-yellow,var(--dsw-alias-state-warn-primary,#f2c43c));color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));cursor:pointer;font-weight:600}
.tn-prov-id{display:inline-flex;align-items:center;padding:1px 7px;border:1px solid rgba(22,21,19,.35);background:var(--tn-paper3,var(--dsw-alias-bg-layer-3,#e8deca));font:600 11px/1.6 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;border-radius:0;word-break:break-all}
.tn-window .tn-combo-input,.tn-window .tn-mult-input{font-size:13px}
.tn-prov-card.open .tn-combo{position:relative;z-index:90}
.tn-custom-price-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(88px,1fr));gap:6px;min-width:0;margin-top:6px}
.tn-custom-price-field{display:flex;flex-direction:column;gap:3px;min-width:0}
.tn-custom-price-label{font-size:10px;font-weight:600;line-height:1.3;white-space:nowrap;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#625b50))}
.tn-window .tn-custom-price-input{box-sizing:border-box;width:100%;min-width:0;height:30px;padding:4px 6px;font-size:12px;font-variant-numeric:tabular-nums}
.tn-window .tn-custom-price-hint{margin:0;font-size:10px;line-height:1.45;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#625b50))}
.tn-window .tn-currency-list{grid-template-columns:1fr}
.tn-window .tn-currency-row{align-items:center;padding:8px 12px;gap:12px}
.tn-window .tn-currency-row>.tn-model-name{padding-bottom:0}
.tn-window .tn-currency-select{height:30px}
.tn-window .tn-currency-pick .tn-field-label{font-size:10px}
.tn-window .tn-price-panel.actual .tn-price-panel-badge{background:var(--tn-yellow);color:var(--tn-ink);border-color:var(--tn-ink)}
.tn-window .tn-price-box{box-shadow:0 1px 0 rgba(22,21,19,.12)}
@media (max-width:720px){.tn-prov-fields{flex-wrap:wrap}.tn-field-base{flex:1 1 220px}.tn-field-mult{flex:0 0 120px;width:120px}}

@media (max-width:1120px){.tn-metrics-6{grid-template-columns:repeat(3,minmax(0,1fr))}.tn-metrics-6 .tn-card:nth-child(3){border-right:0}.tn-metrics-6 .tn-card:nth-child(-n+3){border-bottom:1px solid var(--tn-ink)}}
@media (max-width:980px){.tn-workbench{flex-direction:column}.tn-rail{width:100%;flex-direction:row;align-items:center;flex-wrap:wrap;gap:10px 16px;padding:12px 16px;border-right:0;border-bottom:2px solid var(--tn-ink)}.tn-rail-brand{height:auto;padding:0 14px 0 0;border-bottom:0;border-right:1px solid rgba(22,21,19,.3)}.tn-rail-kicker{display:none}.tn-rail-title{font-size:16px}.tn-nav{flex:1;flex-direction:row;gap:2px;overflow-x:auto;scrollbar-width:none}.tn-nav-label{display:none}.tn-nav-item{width:auto;min-height:34px;padding:6px 10px;gap:6px;white-space:nowrap}.tn-rail-foot{margin-top:0;padding:0;border-top:0;flex-direction:row;align-items:center;gap:8px}.tn-rail-status,.tn-rail-version{display:none}.tn-exit-btn{width:auto;min-height:34px}.tn-save-btn{width:auto}.tn-content{padding:20px 20px 44px;--tn-today-sticky-top:20px}.tn-daily-layout{grid-template-columns:1fr}.tn-currency-list{grid-template-columns:1fr}.tn-tl-header{padding-bottom:14px}}
@media (max-width:720px){.tn-page-overlay{padding:calc(var(--dsh-windows-titlebar-height,0px) + 8px) 8px 8px}.tn-window{width:100%;height:calc(100dvh - var(--dsh-windows-titlebar-height,0px) - 16px);box-shadow:4px 4px 0 var(--tn-red)}.tn-content{padding:16px 14px 38px;gap:16px;--tn-today-sticky-gap:16px;--tn-today-sticky-top:16px}.tn-page-title{font-size:24px}.tn-page-desc{font-size:11px}.tn-metrics-6,.tn-metrics-3{grid-template-columns:repeat(2,minmax(0,1fr))}.tn-metrics .tn-card{border-right:0;border-bottom:1px solid var(--tn-ink)}.tn-metrics .tn-card:nth-child(odd){border-right:1px solid var(--tn-ink)}.tn-metrics .tn-card:last-child{border-bottom:0}.tn-metrics .tn-card:nth-last-child(2):nth-child(odd){border-bottom:0}.tn-settings-grid{grid-template-columns:1fr}.tn-window .tn-plan-cards{grid-template-columns:1fr}.tn-window .tn-top-btn{right:10px;bottom:10px}.tn-rail-brand{display:none}.tn-window .tn-card-head{gap:6px}.tn-window .tn-table th,.tn-window .tn-table td{padding:7px 9px}}
/* 0.4.0-preview.3 · Token Plan Key 管理:分组卡片、订阅表单与回本概览 */
.tn-window,.tn-page-overlay{overflow:clip}
.tn-window .tn-pm{padding:22px 0 0;gap:16px}
.tn-window .tn-pm *{box-sizing:border-box}
.tn-pm-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px 20px;flex-wrap:wrap}
.tn-pm-head-copy{display:flex;flex-direction:column;gap:7px;min-width:min(100%,300px);flex:1 1 340px}
.tn-pm-title{font-size:16px}
.tn-pm-lead{margin:0;max-width:64em;font-size:12px;line-height:1.65;color:#5b554a}
.tn-pm-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-height:34px}
.tn-pm-summary{padding-right:4px;font-size:12px;line-height:1.4;color:#625b50;font-variant-numeric:tabular-nums;white-space:nowrap}
.tn-window .tn-pm .tn-btn{min-height:34px;padding:7px 13px;line-height:1.25}
.tn-window .tn-pm .tn-pm-tool-primary{background:var(--tn-blue);color:#fffdf6;border-color:var(--tn-ink)}
.tn-window .tn-pm .tn-pm-tool-primary:hover{background:var(--tn-ink);color:#fffdf6}
.tn-window .tn-pm .tn-pm-tool-btn[aria-expanded="true"]{background:var(--tn-paper3)}
.tn-pm-merge-panel{display:flex;flex-direction:column;gap:11px;padding:14px 16px;border:1px solid rgba(22,21,19,.42);background:var(--tn-paper2)}
.tn-pm-merge-hint{margin:0;max-width:94ch;font-size:12px;line-height:1.65;color:#5b554a}
.tn-pm-merge-row{display:flex;align-items:flex-end;gap:10px 12px;flex-wrap:wrap}
.tn-pm-merge-field{display:flex;flex-direction:column;gap:6px;flex:1 1 210px;min-width:0;font-size:12px;line-height:1.4;font-weight:600;color:#403c35}
.tn-pm-merge-field .tn-pm-input{width:100%}
.tn-pm-notice{margin:0;padding:9px 12px;border-left:3px solid var(--tn-blue);background:rgba(36,81,216,.08);font-size:12px;line-height:1.55;color:#403c35}
.tn-pm-list{display:flex;flex-direction:column;gap:14px}
.tn-pm-card{min-width:0;border:1px solid rgba(22,21,19,.58);background:var(--tn-paper2)}
.tn-pm-card-head{display:flex;align-items:center;justify-content:space-between;gap:12px 20px;min-width:0;padding:15px 20px 14px;border-bottom:1px solid rgba(22,21,19,.16)}
.tn-pm-ident{display:flex;flex-direction:column;gap:4px;min-width:0}
.tn-pm-name-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.tn-pm-name{font-size:17px;line-height:1.25;font-weight:700;letter-spacing:-.015em;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-pm-meta{display:block;min-width:0;font:600 11px/1.5 ui-monospace,"Cascadia Code",Consolas,monospace;color:#625b50;overflow-wrap:anywhere}
.tn-pm-switch{position:relative;display:inline-flex;align-items:center;gap:8px;flex:none;cursor:pointer;user-select:none;color:#403c35}
.tn-pm-switch input{position:absolute;inset:0;z-index:1;width:100%;height:100%;overflow:hidden;white-space:nowrap;border:0;padding:0;margin:0;opacity:0;cursor:pointer}
.tn-pm-switch-track{position:relative;display:inline-block;width:46px;height:26px;flex:none;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper);transition:background-color var(--tn-mo-1) ease,box-shadow var(--tn-mo-1) ease}
.tn-pm-switch-thumb{position:absolute;top:2px;left:2px;width:19px;height:19px;background:var(--tn-ink);transition:transform var(--tn-mo-2) var(--tn-ease),background-color var(--tn-mo-1) ease}
.tn-pm-switch input:checked+.tn-pm-switch-track{background:var(--tn-blue)}
.tn-pm-switch input:checked+.tn-pm-switch-track .tn-pm-switch-thumb{transform:translateX(20px);background:var(--tn-yellow)}
.tn-pm-switch:hover .tn-pm-switch-track,.tn-pm-renew:hover .tn-pm-switch-track{box-shadow:2px 2px 0 var(--tn-ink)}
.tn-pm-switch input:focus-visible+.tn-pm-switch-track{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-pm-switch input:disabled+.tn-pm-switch-track{opacity:.45;box-shadow:none;cursor:not-allowed}
.tn-pm-switch-label{font-size:12px;font-weight:600;line-height:1.4;white-space:nowrap}
.tn-pm-badge{display:inline-flex;align-items:center;min-height:22px;padding:2px 7px;border:1px solid currentColor;font-size:11px;line-height:1.3;font-weight:600;letter-spacing:.01em;white-space:nowrap}
.tn-pm-badge.ok{color:#fffdf6;background:var(--tn-blue);border-color:var(--tn-ink)}
.tn-pm-badge.warn{color:#5a3b00;background:#f8e7ae;border-color:#a26a00}
.tn-pm-badge.muted{color:#5b554a;background:transparent;border-color:rgba(22,21,19,.36)}
.tn-pm-alert{display:flex;align-items:center;justify-content:space-between;gap:12px 16px;flex-wrap:wrap;padding:11px 20px;border-bottom:1px solid rgba(22,21,19,.14);background:#fbf1d8}
.tn-pm-alert-copy{display:flex;flex-direction:column;gap:2px;flex:1 1 340px;min-width:0}
.tn-pm-alert-copy strong{font-size:12px;line-height:1.5;font-weight:700;color:#5a3b00}
.tn-pm-alert-copy p{margin:0;font-size:12px;line-height:1.55;color:#403c35}
.tn-pm-alert .tn-btn{flex:none}
.tn-pm-paused{display:flex;align-items:center;justify-content:space-between;gap:12px 20px;flex-wrap:wrap;padding:16px 20px}
.tn-pm-paused-copy{display:flex;flex-direction:column;gap:3px;flex:1 1 380px;min-width:0;max-width:76ch}
.tn-pm-paused-copy strong{font-size:12px;line-height:1.5;font-weight:700;color:#403c35}
.tn-pm-paused-copy p{margin:0;font-size:12px;line-height:1.65;color:#5b554a}
.tn-pm-body{display:grid;grid-template-columns:minmax(0,7fr) minmax(290px,5fr);min-width:0}
.tn-pm-config{display:flex;flex-direction:column;gap:13px;min-width:0;padding:18px 20px}
.tn-pm-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px 14px}
.tn-pm-field{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px;line-height:1.35;font-weight:600;letter-spacing:.01em;color:#403c35}
.tn-pm-field-wide{grid-column:1/-1}
.tn-pm-input-wrap{position:relative;display:flex;align-items:center;min-width:0}
.tn-pm-affix{position:absolute;left:10px;z-index:1;font-size:12px;font-weight:600;line-height:1;color:#625b50;pointer-events:none}
.tn-window .tn-pm-input{width:100%;min-width:0;height:38px;margin:0;padding:8px 10px;border:1px solid rgba(22,21,19,.58);border-radius:0;background:#fffdf7;color:var(--tn-ink);font-family:inherit;font-size:13px;font-weight:500;line-height:1.25;font-variant-numeric:tabular-nums;outline:none}
.tn-window .tn-pm-input:hover{border-color:var(--tn-ink)}
.tn-window .tn-pm-input:focus{outline:2px solid var(--tn-blue);outline-offset:1px;border-color:var(--tn-ink);background:#fffefb}
.tn-window .tn-pm-input:disabled{background:var(--tn-paper3);color:#777064;opacity:1;cursor:not-allowed}
.tn-window .tn-pm-input::placeholder{color:#776f62;opacity:1}
.tn-pm-input-wrap .tn-pm-input{padding-left:27px}
.tn-window .tn-pm-select{appearance:auto;cursor:pointer;padding-right:26px}
.tn-pm-renew{display:flex;align-items:center;justify-content:space-between;gap:16px;min-width:0;padding-top:12px;border-top:1px solid rgba(22,21,19,.14);cursor:pointer;user-select:none}
.tn-pm-renew-copy{display:flex;flex-direction:column;gap:2px;min-width:0}
.tn-pm-renew-copy strong{font-size:12px;line-height:1.5;font-weight:700;color:#403c35}
.tn-pm-renew-copy small{font-size:12px;line-height:1.55;color:#5b554a}
.tn-pm-next{padding:8px 10px;border-left:3px solid var(--tn-blue);background:rgba(36,81,216,.07);font-size:12px;line-height:1.55;color:#403c35}
.tn-pm-actions{display:flex;align-items:center;justify-content:flex-start;gap:10px 14px;flex-wrap:wrap}
.tn-window .tn-pm .tn-pm-delete-btn{min-height:32px;padding:6px 11px;border-color:#9a271c;background:var(--tn-paper2);color:#9a271c}
.tn-window .tn-pm .tn-pm-delete-btn:hover{border-color:#9a271c;background:#9a271c;color:#fffdf6}
.tn-window .tn-pm .tn-pm-btn-primary{background:var(--tn-ink);color:#fffdf6}
.tn-window .tn-pm .tn-pm-btn-primary:hover{background:var(--tn-blue);color:#fffdf6}
.tn-pm-payback{display:flex;flex-direction:column;gap:11px;min-width:0;padding:18px 20px;border-left:1px solid rgba(22,21,19,.16);background:rgba(243,237,223,.55)}
.tn-pm-payhead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.tn-pm-pay-title{font-size:13px;line-height:1.4;font-weight:700;letter-spacing:-.005em;color:var(--tn-ink)}
.tn-pm-metrics{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);gap:14px;align-items:end}
.tn-pm-metric{display:flex;flex-direction:column;gap:3px;min-width:0}
.tn-pm-metric+.tn-pm-metric{padding-left:14px;border-left:1px solid rgba(22,21,19,.2)}
.tn-pm-metric span{font-size:11.5px;line-height:1.45;font-weight:500;color:#625b50}
.tn-pm-metric strong{font-size:26px;line-height:1.1;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--tn-ink);white-space:nowrap}
.tn-pm-metric:last-child strong{font-size:22px}
.tn-pm-bar{height:8px;flex:none;border:1px solid rgba(22,21,19,.32);background:rgba(22,21,19,.09);overflow:hidden}
.tn-pm-bar-fill{display:block;height:100%;background:var(--tn-blue);transition:width .2s ease}
.tn-pm-paynote{margin:0;font-size:12px;line-height:1.55;font-weight:600;color:#403c35}
.tn-pm-basis{margin:0;font-size:11.5px;line-height:1.6;color:#625b50}
.tn-pm-convert{display:flex;flex-direction:column;gap:3px;min-width:0;padding-top:13px;border-top:1px solid rgba(22,21,19,.16)}
.tn-pm-rate-label{font-size:11.5px;line-height:1.45;font-weight:500;color:#625b50}
.tn-pm-rate-value{display:block;font-size:22px;line-height:1.15;font-weight:700;letter-spacing:-.02em;color:var(--tn-ink);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.tn-pm-rate-value.is-empty{color:#625b50}
.tn-pm-rate-formula{margin:4px 0 0;font-size:11.5px;line-height:1.6;color:#625b50;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.tn-pm-idle{display:flex;flex-direction:column;gap:0;min-width:0}
.tn-pm-idle-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:9px}
.tn-pm-idle-title{font-size:13px;line-height:1.4;font-weight:700;color:var(--tn-ink)}
.tn-pm-count{display:inline-flex;align-items:center;justify-content:center;min-width:22px;padding:1px 6px;border:1px solid rgba(22,21,19,.4);background:var(--tn-paper2);font-size:10.5px;line-height:1.5;font-weight:600;color:#403c35;font-variant-numeric:tabular-nums}
.tn-pm-idle-desc{font-size:12px;line-height:1.5;color:#625b50}
.tn-pm-idle-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-top:1px solid rgba(22,21,19,.42);border-left:1px solid rgba(22,21,19,.42)}
.tn-pm-idle-item{display:flex;align-items:center;justify-content:space-between;gap:10px 14px;flex-wrap:wrap;min-width:0;padding:11px 14px;border-right:1px solid rgba(22,21,19,.42);border-bottom:1px solid rgba(22,21,19,.42);background:var(--tn-paper2)}
.tn-pm-idle-ident{flex:1 1 160px}
.tn-pm-idle-name{font-size:13px;line-height:1.4;font-weight:700;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-pm-idle-actions{display:flex;align-items:center;gap:11px;flex:none;margin-left:auto}
.tn-pm-savebar{position:sticky;bottom:10px;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:12px 16px;flex-wrap:wrap;padding:11px 14px;border:1.5px solid var(--tn-ink);background:var(--tn-yellow);box-shadow:3px 3px 0 var(--tn-ink)}
.tn-pm-savecopy{display:flex;flex-direction:column;gap:1px;min-width:0}
.tn-pm-savecopy strong{font-size:12px;line-height:1.5;font-weight:700;color:var(--tn-ink)}
.tn-pm-savecopy span{font-size:11.5px;line-height:1.45;color:#403c35}
.tn-window .tn-pm .tn-pm-save-btn{flex:none;background:var(--tn-ink);color:#fffdf6}
.tn-window .tn-pm .tn-pm-save-btn:hover{background:#fffdf6;color:var(--tn-ink)}
/* 删除 Token Plan 属性确认弹窗:沿用纸面 / 墨线 / 红色危险操作的插件语言 */
.tn-pm-confirm-veil{position:fixed;inset:0;z-index:120;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(12,11,9,.72);animation:tn-pm-veil-in .16s ease-out}
.tn-pm-confirm{width:min(480px,100%);max-height:calc(100vh - 32px);overflow:auto;display:flex;flex-direction:column;gap:14px;padding:22px 24px 20px;border:1.5px solid var(--tn-ink);background:var(--tn-paper2);color:var(--tn-ink);box-shadow:8px 8px 0 var(--tn-red);animation:tn-pm-confirm-in .18s cubic-bezier(.2,.8,.2,1)}
.tn-pm-confirm-head{display:flex;flex-direction:column;gap:5px;padding-left:12px;border-left:4px solid var(--tn-red)}
.tn-pm-confirm-kicker{font-size:10px;line-height:1.2;font-weight:600;letter-spacing:.14em;color:#625b50}
.tn-pm-confirm-title{margin:0;font-size:20px;line-height:1.3;font-weight:700;letter-spacing:-.015em;color:var(--tn-ink);text-wrap:balance}
.tn-pm-confirm-key{display:flex;align-items:center;gap:10px;min-width:0;padding:11px 12px;border:1px solid rgba(22,21,19,.28);background:var(--tn-paper)}
.tn-pm-confirm-keymark{flex:none;width:8px;height:8px;background:var(--tn-red)}
.tn-pm-confirm-keycopy{display:flex;flex-direction:column;gap:2px;min-width:0}
.tn-pm-confirm-keycopy strong{font-size:14px;line-height:1.4;font-weight:700;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-pm-confirm-keycopy code{font:600 11px/1.45 ui-monospace,"Cascadia Code",Consolas,monospace;color:#625b50;overflow-wrap:anywhere}
.tn-pm-confirm-body{display:flex;flex-direction:column;gap:7px}
.tn-pm-confirm-body p{margin:0;font-size:12.5px;line-height:1.68;color:#403c35}
.tn-pm-confirm-body .tn-pm-confirm-keep{font-size:12px;line-height:1.6;color:#5b554a}
.tn-pm-confirm-warning{display:flex;align-items:flex-start;gap:8px;padding:9px 11px;border-left:3px solid var(--tn-red);background:#f8ead8;font-size:12px;line-height:1.55;font-weight:600;color:#6a2219}
.tn-pm-confirm-warning-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-top:1px;background:var(--tn-red);color:#fffdf6;font-size:11px;line-height:1;font-weight:700}
.tn-pm-confirm-err{margin:0;padding:9px 11px;border:1px solid #c72e22;background:#fbe4df;color:#7a1e15;font-size:12px;line-height:1.55}
.tn-pm-confirm-actions{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap;padding-top:2px}
.tn-window .tn-pm-confirm .tn-btn,.tn-window .tn-pm-confirm .tn-danger-btn{min-height:36px;padding:8px 16px;font-size:12.5px}
.tn-window .tn-pm-confirm .tn-pm-confirm-cancel{background:var(--tn-paper2);color:var(--tn-ink)}
.tn-window .tn-pm-confirm .tn-pm-confirm-delete{background:var(--tn-red);color:#fffdf6;border-color:var(--tn-ink);box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-pm-confirm .tn-pm-confirm-delete:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-pm-confirm .tn-pm-confirm-delete:active{transform:translate(1px,1px);box-shadow:none}
.tn-window .tn-pm-confirm .tn-btn:disabled,.tn-window .tn-pm-confirm .tn-danger-btn:disabled{opacity:.55;cursor:not-allowed}
@keyframes tn-pm-veil-in{from{opacity:0}to{opacity:1}}
@keyframes tn-pm-confirm-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@media (max-width:520px){.tn-pm-confirm-veil{padding:14px}.tn-pm-confirm{padding:19px 18px 16px;box-shadow:5px 5px 0 var(--tn-red)}.tn-pm-confirm-title{font-size:18px}.tn-pm-confirm-actions .tn-btn,.tn-pm-confirm-actions .tn-danger-btn{flex:1 1 140px}}
@media (max-width:960px){.tn-pm-body{grid-template-columns:1fr}.tn-pm-payback{border-left:0;border-top:1px solid rgba(22,21,19,.16)}.tn-pm-convert{margin-top:0}.tn-pm-idle-grid{grid-template-columns:1fr}}
@media (max-width:720px){.tn-pm-tools{width:100%}.tn-pm-summary{flex:1 1 100%;padding-bottom:2px}.tn-pm-card-head{align-items:flex-start;flex-wrap:wrap;padding:14px 14px 12px}.tn-pm-alert{padding:10px 14px}.tn-pm-paused{padding:14px}.tn-pm-config,.tn-pm-payback{padding:14px}.tn-pm-fields{grid-template-columns:1fr}.tn-pm-field-wide{grid-column:auto}.tn-pm-idle-item{padding:10px 12px}.tn-pm-savebar{bottom:6px}}
@media (prefers-reduced-motion:reduce){.tn-pm-switch-track,.tn-pm-switch-thumb,.tn-pm-bar-fill{transition:none}.tn-pm-confirm-veil,.tn-pm-confirm{animation:none}}
/* 0.4.0-preview.3 · 使用分析 Token Plan 回本提示:单列账单式卡片,让金额、回本状态与周期信息一眼可读 */
.tn-window .tn-plan-cards.tn-plan-subscriptions{display:flex;flex-direction:column;gap:14px}
.tn-window .tn-plan-card.tn-plan-subscription{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-areas:"head head" "alert alert" "pay facts" "foot facts" "pending pending";gap:0;min-width:0;padding:0;border:1px solid rgba(22,21,19,.58);background:var(--tn-paper2,var(--dsw-alias-bg-layer-1,#fbf6eb))}
.tn-plan-subscription .tn-plan-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px 20px;flex-wrap:wrap;padding:15px 20px 14px;border-bottom:1px solid rgba(22,21,19,.16)}
.tn-plan-ident{display:flex;flex-direction:column;gap:4px;min-width:0}
.tn-plan-name-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}
.tn-plan-subscription .tn-plan-key{margin:0;font-size:17px;line-height:1.25;font-weight:700;letter-spacing:-.015em;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));overflow-wrap:anywhere}
.tn-window .tn-plan-subscription .tn-plan-key{font-size:17px;line-height:1.25;font-weight:700;letter-spacing:-.015em}
.tn-plan-subscription .tn-plan-meta{min-width:0;font:600 11px/1.5 ui-monospace,"Cascadia Code",Consolas,monospace;color:#625b50;overflow-wrap:anywhere}
.tn-plan-head-tags{display:flex;align-items:center;justify-content:flex-end;gap:6px 10px;flex-wrap:wrap;margin-left:auto}
.tn-plan-validity{font-size:13px;line-height:1.5;font-weight:700;letter-spacing:-.005em;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));font-variant-numeric:tabular-nums;white-space:nowrap}
.tn-plan-validity.is-expired{color:#7a4c00}
.tn-window .tn-plan-subscription .tn-plan-badge{display:inline-flex;align-items:center;min-height:22px;padding:2px 8px;border:1px solid currentColor;border-radius:0;font-size:11px;line-height:1.3;font-weight:600;letter-spacing:.01em;white-space:nowrap}
.tn-window .tn-plan-subscription .tn-plan-badge.ok{color:#fffdf6;background:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8));border-color:var(--tn-ink,var(--dsw-alias-label-primary,#161513))}
.tn-window .tn-plan-subscription .tn-plan-badge.neutral{color:#403c35;background:transparent;border-color:rgba(22,21,19,.38)}
.tn-window .tn-plan-subscription .tn-plan-badge.warn{color:#5a3b00;background:#f8e7ae;border-color:#a26a00}
.tn-plan-tag{display:inline-flex;align-items:center;min-height:22px;padding:2px 7px;border:1px solid rgba(22,21,19,.28);font-size:10.5px;line-height:1.3;font-weight:600;color:#5b554a;white-space:nowrap}
.tn-plan-alert{display:flex;align-items:baseline;gap:8px 12px;flex-wrap:wrap;padding:10px 20px;border-bottom:1px solid rgba(22,21,19,.14);background:#fbf1d8}
.tn-plan-alert strong{flex:none;font-size:11.5px;line-height:1.5;font-weight:700;color:#5a3b00}
.tn-plan-alert span{font-size:12px;line-height:1.55;color:#403c35}
.tn-plan-subscription>.tn-plan-head{grid-area:head}
.tn-plan-subscription>.tn-plan-alert{grid-area:alert}
.tn-plan-subscription .tn-plan-body{display:contents;min-width:0}
.tn-plan-subscription .tn-plan-pay{grid-area:pay}
.tn-plan-subscription .tn-plan-facts-col{grid-area:facts}
.tn-plan-subscription>.tn-plan-foot{grid-area:foot}
.tn-plan-subscription>.tn-pending{grid-area:pending}
.tn-plan-pay{display:flex;flex-direction:column;gap:11px;min-width:0;padding:18px 20px}
.tn-plan-payhead{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.tn-plan-pay-title{font-size:13px;line-height:1.4;font-weight:700;letter-spacing:-.005em;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513))}
.tn-plan-metrics{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:end}
.tn-plan-metric{display:flex;flex-direction:column;gap:3px;min-width:0}
.tn-plan-metric+.tn-plan-metric{padding-left:14px;border-left:1px solid rgba(22,21,19,.2)}
.tn-plan-metric span{font-size:11.5px;line-height:1.45;font-weight:500;color:#625b50}
.tn-plan-metric strong{font-size:26px;line-height:1.1;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));white-space:nowrap}
.tn-plan-metric:last-child strong{font-size:22px}
.tn-window .tn-plan-subscription .tn-plan-bar{flex:none;min-width:0;height:8px;border:1px solid rgba(22,21,19,.32);border-radius:0;background:rgba(22,21,19,.09);overflow:hidden}
.tn-window .tn-plan-subscription .tn-plan-fill{display:block;height:100%;border-radius:0;background:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8))}
.tn-window .tn-plan-subscription .tn-plan-fill.over{background:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8))}
.tn-plan-paynote{margin:0;font-size:12.5px;line-height:1.55;font-weight:600;color:#403c35}
.tn-plan-basis{margin:0;font-size:11.5px;line-height:1.6;color:#625b50}
.tn-plan-facts-col{display:flex;flex-direction:column;gap:13px;min-width:0;padding:18px 20px;border-left:1px solid rgba(22,21,19,.16)}
.tn-plan-facts{display:grid;grid-template-columns:1fr;gap:11px;margin:0;align-content:start}
.tn-plan-fact{display:flex;flex-direction:column;gap:3px;min-width:0}
.tn-plan-fact dt{margin:0;font-size:11.5px;line-height:1.45;font-weight:500;color:#625b50}
.tn-plan-fact dd{margin:0;font-size:12px;line-height:1.55;font-weight:600;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.tn-plan-next{padding:2px 0 2px 10px;border-left:3px solid var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8));font-size:12px;line-height:1.55;font-weight:600;color:#403c35}
.tn-plan-models{display:flex;flex-direction:column;gap:8px;min-width:0;margin-top:auto;padding-top:14px;border-top:1px solid rgba(22,21,19,.16)}
.tn-plan-models-title{font-size:11.5px;line-height:1.45;font-weight:600;color:#625b50}
.tn-plan-model-list{display:flex;flex-direction:column;min-width:0}
.tn-plan-model-row{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(112px,auto);align-items:baseline;gap:4px 18px;padding:7px 0;min-width:0}
.tn-plan-model-row+.tn-plan-model-row{border-top:1px solid rgba(22,21,19,.12)}
.tn-plan-model-name{min-width:0;font-size:12.5px;line-height:1.5;font-weight:600;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));overflow-wrap:anywhere}
.tn-plan-model-cost{font-size:12.5px;line-height:1.5;font-weight:700;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513));font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.tn-plan-model-tokens{font-size:11.5px;line-height:1.5;color:#625b50;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}
.tn-plan-models-empty{font-size:12px;line-height:1.55;color:#625b50}
.tn-plan-subscription>.tn-pending{margin:0 20px 15px;padding:10px 12px;border-color:#a26a00;background:#fbf1d8;color:var(--tn-ink,var(--dsw-alias-label-primary,#161513))}
.tn-plan-pending-line{font-size:11.5px;line-height:1.6;color:#5b554a;font-variant-numeric:tabular-nums}
.tn-plan-subscription .tn-plan-foot{display:flex;align-items:flex-start;justify-content:space-between;gap:10px 20px;flex-wrap:wrap;min-width:0;padding:13px 20px 15px;border-top:1px solid rgba(22,21,19,.16)}
.tn-plan-subscription .tn-plan-foot:empty{display:none}
.tn-plan-hist{flex:1 1 320px;min-width:0}
.tn-plan-hist summary{display:inline-flex;align-items:center;gap:6px;cursor:pointer;list-style:none;font-size:12px;line-height:1.5;font-weight:600;color:var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8));user-select:none}
.tn-plan-hist summary::-webkit-details-marker{display:none}
.tn-plan-hist summary::before{content:'▸';display:inline-block;font-size:10px;line-height:1;color:currentColor;transition:transform var(--tn-mo-2,220ms) var(--tn-ease,cubic-bezier(.22,1,.36,1))}
.tn-plan-hist[open] summary::before{transform:rotate(90deg)}
.tn-plan-hist summary:focus-visible{outline:2px solid var(--tn-blue,var(--dsw-alias-state-business-primary,#2451d8));outline-offset:2px}
.tn-plan-hist .tn-hist-list{max-width:760px;margin-top:6px;gap:5px}
.tn-plan-hist .tn-hist-row{font-size:11.5px}
.tn-plan-subscription .tn-plan-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-left:auto;min-width:0}
.tn-plan-subscription .tn-plan-actions .tn-btn{min-height:32px;padding:6px 12px}
@media (max-width:900px){.tn-plan-subscription,.tn-window .tn-plan-card.tn-plan-subscription{grid-template-columns:1fr;grid-template-areas:"head" "alert" "pay" "facts" "foot" "pending"}.tn-plan-facts-col{padding-top:15px;border-left:0;border-top:1px solid rgba(22,21,19,.16)}.tn-plan-pay{padding-bottom:15px}.tn-plan-models{margin-top:0}}
@media (max-width:720px){.tn-plan-subscription .tn-plan-head{padding:14px}.tn-plan-alert{padding:10px 14px}.tn-plan-pay,.tn-plan-facts-col{padding:14px}.tn-plan-models{padding-top:12px}.tn-plan-subscription .tn-plan-foot{padding:12px 14px 14px}.tn-plan-subscription>.tn-pending{margin:0 14px 14px}.tn-plan-model-row{gap:4px 12px}.tn-plan-metric strong{font-size:24px}.tn-plan-metric:last-child strong{font-size:21px}}
@media (max-width:520px){.tn-plan-model-row{grid-template-columns:minmax(0,1fr) auto}.tn-plan-model-tokens{grid-column:1/-1;text-align:left}.tn-plan-metric strong{font-size:23px}.tn-plan-metric:last-child strong{font-size:20px}}
/* ── 0.4.0-preview.3 操作反馈动效:状态切换的现代、短促过渡 ────────────────── */
.tn-window,.tn-embed,.tn-exit-veil,.tn-exit-card,.tn-page-overlay{--tn-mo-1:140ms;--tn-mo-2:220ms;--tn-mo-3:300ms;--tn-ease:cubic-bezier(.22,1,.36,1)}
@keyframes tn-fade-in{from{opacity:0}to{opacity:1}}
@keyframes tn-rise-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:translateY(0)}}
@keyframes tn-rise-sm{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}
@keyframes tn-view-next{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:translateX(0)}}
@keyframes tn-view-prev{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:translateX(0)}}
@keyframes tn-pop-in{from{opacity:0;transform:translateY(-5px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes tn-window-in{from{opacity:0;transform:translateY(12px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}
@keyframes tn-savebar-in{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
@keyframes tn-tip-in{from{opacity:0}to{opacity:1}}
/* 页面切换:内容按导航方向滑入;页头单独轻抬。动画用 backwards,结束后不残留 transform,避免劫持 fixed 浮层 */
.tn-view-stage{display:flex;flex-direction:column;min-width:0}
.tn-view-stage.is-next{animation:tn-view-next var(--tn-mo-3) var(--tn-ease) backwards}
.tn-view-stage.is-prev{animation:tn-view-prev var(--tn-mo-3) var(--tn-ease) backwards}
.tn-page-head.tn-head-enter{animation:tn-rise-in var(--tn-mo-2) var(--tn-ease) backwards}
/* 吸顶页头带着纸色下沿一起下移会短暂盖住下方固定区的上边框；吸顶态只淡入。 */
.tn-page-head.tn-head-enter.tn-today-sticky-head{animation-name:tn-fade-in}
/* 可折叠区:grid 行高 0fr↔1fr + 淡入淡出,展开与收起都平滑 */
.tn-collapse{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows var(--tn-mo-2) var(--tn-ease),opacity 160ms ease}
.tn-collapse.is-open{grid-template-rows:1fr;opacity:1}
.tn-collapse>.tn-collapse-inner{min-height:0;min-width:0;overflow:hidden}
.tn-collapse.is-open>.tn-collapse-inner{overflow:visible}
.tn-collapse:not(.is-open){pointer-events:none}
@starting-style{.tn-collapse.is-open{grid-template-rows:0fr;opacity:0}}
/* 展开箭头:统一用 ▸ 的旋转表达状态,不再切换字符 */
.tn-expand-mark{transition:transform var(--tn-mo-2) var(--tn-ease);transform-origin:50% 50%}
.tn-card2.open .tn-expand-mark{transform:rotate(90deg)}
.tn-base-chevron{transition:transform var(--tn-mo-2) var(--tn-ease)}
.tn-prov-card.open .tn-base-chevron{transform:translateY(calc(-50% - .5px)) rotate(90deg)}
/* 基准价下拉 */
.tn-base-menu{transform-origin:top center;animation:tn-pop-in var(--tn-mo-2) var(--tn-ease) backwards}
/* 视图进入 / 数据刷新 */
.tn-stats-body,.tn-analysis-body{animation:tn-rise-sm var(--tn-mo-3) var(--tn-ease) backwards}
.tn-price-page{animation:tn-rise-sm var(--tn-mo-3) var(--tn-ease) backwards}
.tn-settings-section.tn-swap{animation:tn-rise-sm var(--tn-mo-2) var(--tn-ease) backwards}
.tn-cycle-editor-host>.tn-settings-section{animation:tn-rise-in var(--tn-mo-2) var(--tn-ease) backwards}
.tn-cycle-editor{animation:tn-rise-in var(--tn-mo-3) var(--tn-ease) backwards}
.tn-top-btn{animation:tn-fade-in 160ms ease-out backwards}
.tn-chip{transition:background-color var(--tn-mo-1) ease,color var(--tn-mo-1) ease,border-color var(--tn-mo-1) ease}
/* 周期编辑器:热力图 / 编辑面板进入,选中日期切换,编辑中卡片高亮 */
.tn-tl-heat{animation:tn-rise-in var(--tn-mo-2) var(--tn-ease) backwards}
.tn-tl-heat-summary{animation:tn-rise-sm var(--tn-mo-2) var(--tn-ease) backwards}
.tn-tl-edit{animation:tn-rise-in var(--tn-mo-2) var(--tn-ease) backwards}
.tn-tl-card{transition:transform .16s ease,filter .16s ease,box-shadow .16s ease}
.tn-tl-card.is-editing{box-shadow:4px 4px 0 var(--tl-card-shadow,var(--tl-ink)),0 0 0 2px var(--tl-blue)}
.tn-tl-day{transition:outline-color .1s,box-shadow var(--tn-mo-2) var(--tn-ease),transform var(--tn-mo-1) var(--tn-ease)}
.tn-tl-day.is-selected{transform:translateY(-1px)}
/* 使用分析 / 今日消耗 */
.tn-other-pie{animation:tn-pop-in var(--tn-mo-2) var(--tn-ease) backwards}
.tn-reset-flow{animation:tn-rise-in var(--tn-mo-2) var(--tn-ease) backwards}
.tn-plan-fill{transition:width var(--tn-mo-3) var(--tn-ease)}
.tn-table-wrap.tn-swap{animation:tn-rise-sm var(--tn-mo-2) var(--tn-ease) backwards}
/* Token Plan 操作反馈 */
.tn-pm-card{animation:tn-rise-in var(--tn-mo-3) var(--tn-ease) backwards}
.tn-pm-idle-item{animation:tn-rise-sm var(--tn-mo-2) var(--tn-ease) backwards}
.tn-pm-alert{animation:tn-rise-sm var(--tn-mo-2) var(--tn-ease) backwards}
.tn-pm-savebar{animation:tn-savebar-in var(--tn-mo-2) var(--tn-ease) backwards}
.tn-saved{animation:tn-fade-in var(--tn-mo-2) ease-out backwards}
.tn-pm-rate-value{animation:tn-fade-in var(--tn-mo-2) ease-out backwards}
/* 浮层 / 确认框 / 工具提示 */
.tn-page-overlay{animation:tn-fade-in var(--tn-mo-2) ease-out backwards}
.tn-window{animation:tn-window-in var(--tn-mo-3) var(--tn-ease) backwards}
.tn-exit-veil{animation:tn-fade-in 160ms ease-out backwards}
.tn-exit-card{animation:tn-window-in 240ms var(--tn-ease) backwards}
.tn-tip{animation:tn-tip-in 120ms ease-out backwards}
@media (max-width:720px){.tn-window .tn-widget-list{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){
  .tn-window *,.tn-window *::before,.tn-window *::after,
  .tn-embed *,.tn-embed *::before,.tn-embed *::after,
  .tn-exit-veil *,.tn-exit-veil *::before,.tn-exit-veil *::after,
  .tn-exit-card *,.tn-exit-card *::before,.tn-exit-card *::after,
  .tn-page-overlay *,.tn-tip{
    animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important
  }
}
`,
    ].join('\n')

    const CSS_ID = 'dsh-task-notice/client.css'
    // CSS_ID contains only [a-z0-9./-] — embed it directly. JSON.stringify would wrap it in
    // literal quotes and produce an invalid selector like style[data-plugin-css=""…""], which
    // makes querySelector throw and fails the whole client module.
    if (typeof document !== 'undefined') {
      const found = document.querySelector('style[data-plugin-css="' + CSS_ID + '"]')
      const style = found !== null ? found : document.createElement('style')
      if (found === null) {
        style.dataset.plugin = 'dsh-task-notice'
        style.dataset.pluginCss = CSS_ID
        document.head.appendChild(style)
      }
      // 插件热重载 / 桌面渲染进程重载时 style 节点可能还留着旧内容：始终覆盖为最新 CSS。
      style.textContent = css
    }

    // ── 多语言 ────────────────────────────────────────────────────────────────

    const MESSAGES = {
      zh: {
        sectionLabel: '任务通知与消耗',
        windowKicker: 'DSH / TASK NOTICE',
        exitButton: '退出',
        exitTitle: '关闭插件窗口 (Esc)',
        navExplore: '查看',
        navManage: '管理',
        statusOk: '运行正常',
        statusError: '连接异常',
        helpLabel: '说明',
        popupTitle: '任务完成',
        failTitle: '任务失败',
        goalTitle: '目标完成',
        turnSummary: '第 {turn} 轮任务已完成,本次消耗 {total} tokens',
        goalSummary: '目标「{objective}」已完成,共消耗 {total} tokens',
        cacheIn: '缓存输入',
        cacheOut: '缓外输入',
        output: '输出',
        cacheWrite: '缓存写入',
        reasoning: '推理',
        total: '合计',
        calls: '调用次数',
        key: 'Key',
        provider: '提供商',
        model: '模型',
        range24h: '24小时',
        range7d: '1周',
        range15d: '15天',
        range1m: '1个月',
        range3m: '3个月',
        range6m: '6个月',
        range1y: '1年',
        rangeAll: '全部',
        rangeCustom: '自定义',
        customFrom: '开始',
        customTo: '结束',
        query: '查询',
        statsPageHint: '按 Key 汇总所选范围的数据，可继续按模型或按窗口展开。',
        byKeyTitle: '按 Key 消耗',
        statsOverviewTitle: '消耗总览',
        loading: '加载中…',
        empty: '该时间范围内暂无消耗记录。',
        error: '查询失败:{error}',
        statCalls: '调用次数',
        statTokens: '总消耗',
        statCacheIn: '缓存输入',
        statCacheOut: '缓外输入',
        statOutput: '输出',
        disabledTitle: '插件已停用',
        disabledReasons: '安全启动检测到以下问题,插件已取消运行(DSH 正常工作):',
        healthOk: '安全启动检查通过,插件运行正常。',
        versionInfo: 'DSH {dsh} · 插件 {plugin} · Node {node}',
        modelsTitle: '按模型明细',
        note: '「缓存输入」= 命中缓存输入(cacheRead);「缓外输入」= 未命中缓存输入;「输出」= 生成输出。消耗按每次模型调用实际 usage 记账,并按请求使用的 API Key 归集。',
        notifyTurn: '任务完成提醒',
        notifyTurnDesc: '每完成一轮任务时提醒，可自定义通知内容。',
        notifyGoal: '目标达成提醒',
        notifyGoalDesc: '目标完成时，提醒你查看目标的累计结果与花费。',
        notifyApproval: '权限请求提醒',
        notifyApprovalDesc: '代理请求批准或拒绝受限操作时提醒。',
        notifyQuestion: '提问提醒',
        notifyQuestionDesc: '代理提出问题、等待你的回答时提醒。',
        notifyEventsTitle: '提醒事件',
        notifyEventsHint: '选择在哪些时刻提醒你。',
        notifyContentTitle: '通知内容',
        notifyContentHint: '选择要显示在任务完成通知里的信息。',
        notifyContentSelected: '已选',
        notifyContentBase: '基础信息',
        notifyContentBreakdown: '用量明细',
        notifyContentSummary: '轮次摘要',
        notifyContentCost: '费用',
        notifyContentTotal: '总 tokens',
        notifyContentPreview: '示例预览',
        notifyPreviewInApp: '应用内通知（前台）',
        notifyPreviewWindows: 'Windows 通知（后台）',
        notifyPreviewWindows10: 'Windows 10 通知（后台）',
        notifyPreviewWindows11: 'Windows 11 通知（后台）',
        notifyContentTitleOnly: '仅显示通知标题',
        notifyPreviewSummary: '第 5 轮任务已完成',
        notifyEnabledCount: '已开启 {count} / {total}',
        notifyChannelKicker: '通知通道',
        notifyStatusOn: '已开启',
        notifyStatusOff: '已关闭',
        notifyStatusPending: '待授权',
        notifyStatusDenied: '已拒绝',
        notifyStatusUnsupported: '不可用',
        approvalTitle: '需要授权',
        approvalSummary: '工具「{toolName}」请求执行,请批准或拒绝。',
        approvalGenericSummary: '代理请求执行受限操作,请批准或拒绝。',
        questionTitle: '需要你回答',
        questionMore: '共 {count} 个问题',
        storeDays: '账本保留天数',
        pluginEnabled: '插件总开关',
        pluginEnabledDesc: '关闭后停止通知与记账',
        unifiedVisuals: '统一视觉效果',
        unifiedVisualsDesc: '让整个 DSH 使用与任务通知页一致的包豪斯工作台外观:奶油纸底、粗墨线、红黄蓝几何与硬阴影。关闭后恢复宿主原主题。',
        visualsToolboxHint: '默认开启。关闭后立即恢复宿主原有主题;可随时在本页重新开启。',
        close: '关闭',
        configHint: '更改先记入草稿；只有点击左下角「保存更改」才会保存生效。',
        goal: '目标',
        turn: '任务',
        webNotify: '桌面通知',
        webNotifyDesc: 'DSH 在前台时在对话区右下角显示应用内通知；处于后台时通过 Web Notifications 发送 Windows 通知。点击通知会立即切换到对应对话。',
        webNotifyDescDesktop: 'DSH 在前台时在对话区右下角显示应用内通知；处于后台时通过 Electron 原生通知发送 Windows 通知，无需额外授权。点击通知会立即切换到对应对话。',
        webNotifyHint: '授权后，DSH 在后台时通过 Windows 通知提醒。',
        inAppToastOpen: '查看对话',
        inAppToastRegion: '应用内通知',
        permGranted: '已授权',
        permDefault: '尚未授权。点击「授权并开启」，并在浏览器弹窗中允许通知。',
        permDenied: '浏览器已拒绝通知权限,请在地址栏站点权限中允许后重试。',
        permUnsupported: '当前环境不支持 Web Notifications(需要 HTTPS 或 localhost 安全上下文)。',
        permUnsupportedDesktop: '当前 DSH Desktop 运行时不支持系统通知 API。',
        grantAction: '授权并开启',
        modelUsageTitle: '按模型消耗',
        modelOverviewNote: '同一模型跨 Key / 提供商合并为一行(按模型名归纳);不同版本(不同模型名)各占一行,价格互不影响。',
        // 0.3.9:按窗口(会话)消耗 + 窗口切换提醒
        sessionUsageTitle: '按窗口消耗',
        sessionColumn: '会话窗口',
        sessionRecords: '调用记录',
        sessionNoId: '未知窗口',
        sessionSearchPlaceholder: '搜索窗口 ID / 模型 / 提供商',
        switchTitle: '建议切换新对话',
        switchNotifyDesc: '单轮任务缓存输入超过阈值时,任务完成后提醒切换新对话',
        switchCacheInTokens: '缓存输入提醒阈值(tokens/轮)',
        switchMinTurns: '最少完成任务轮数',
        switchMinTurnsHint: '窗口内至少完成这么多轮任务后才可能提醒(避免第一个简单任务一完成就提醒)。',
        toolboxTab: '工具箱',
        toolboxHint: '插件内置的小工具。开关立即生效;点击卡片进入该工具的设置页。',
        switchWidgetName: '窗口切换提醒',
        switchWidgetDesc: '窗口内完成的任务达到一定轮数且单轮缓存输入超过阈值时,任务完成后发送 Windows 系统通知,提醒切换新对话。',
        backToWidgets: '返回工具箱',
        sessionPieTitle: '模型消耗占比',
        planNotifyHint: '请打开「任务通知与消耗」查看并处理 Token Plan。',
        modelColumn: '模型',
        retry: '重试',
        connError: '无法连接插件服务:{error}',
        money: '金额',
        costChip: '花费',
        priceUnitNote: '单价按「每 1M tokens」计;金额 = 各类 tokens × 单价 ÷ 1M。未填的字段继承全局默认价;未激活自定义的模型默认按官方价计费。',
        priceGlobal: '全局默认价格',

        currencyLabel: '币种',
        savedOk: '已保存',
        saveFab: '保存更改',
        exitPromptTitle: '有未保存的更改',
        exitPromptText: '当前更改仍在草稿中，尚未生效。请点击左下角「保存更改」后再离开，或放弃更改直接离开。',
        exitPromptKeep: '继续编辑',
        exitPromptDiscard: '放弃更改',
        planToggle: 'Token Plan 订阅',
        planToggleDesc: '此 Key 使用订阅套餐计费,按消耗金额与订阅费对比判断是否回本',
        planFee: '订阅费',
        planCredits: '套餐包含 Credit',
        breakevenTitle: '回本判断',
        brokenEven: '已回本',
        notBrokenEven: '未回本',
        planProgress: '已用 {used} / 订阅费 {fee}',
        convertResult: '1 Credit ≈ {tokens} tokens',
        convertHint: '当前范围共用 {tokens} tokens ÷ {credits} Credits',
        convertLoading: '正在读取用量，换算结果会自动更新。',
        convertEmpty: '当前范围暂无可用 tokens，暂不能换算。',
        inheritPlaceholder: '继承',
        peakTitle: '峰谷计价',
        peakTitleDesc: '按时段计价的模型(如 DeepSeek)按每次调用的时刻取「峰时 / 谷时」价;没有峰谷档的模型始终用基础价。',
        peakEnabled: '启用峰谷计价',
        peakEnabledDesc: '关闭后一律按基础价计费',
        peakWindows: '峰时段(UTC 小时)',
        peakWindowsPlaceholder: '如:1-4,6-10',
        peakWeekdaysOnly: '仅工作日(周一至周五,北京时间)计峰',
        peakNote: '默认窗口即 DeepSeek 官方规则:北京时间周一至周五 9:00-12:00、14:00-18:00(对应 UTC 01-04、06-10),其余时间为谷时;2026-08-16 16:00 UTC 之前的调用按基础价。',

        tierBase: '基础价',
        tierOffPeak: '谷时(空闲时段)',
        tierPeak: '峰时(高峰时段)',
        // 价格编辑页(0.3.1)
        usageStatsTab: '消耗统计',
        pricePageTitle: '价格编辑',
        priceModelRows: '模型列表',
        priceModelsEmpty: '当前 DSH 与历史账本中都没有可用模型。',
        providerCurrencyTitle: '各 Key 的币种',
        providerCurrencyHint: '按 Provider ID 单独选择计价币种，随左下角「保存更改」一起保存。当前所有金额仍统一按人民币（CNY）显示与计算。',
        providerCurrencyEmpty: '当前 DSH 没有可用的 Provider ID。',
        pricePageHint: '为每个 Key 下的模型选择基准价格：可搜索内置价格表，或选「自定义价格」手动填写；改动会先记入草稿，只有点击左下角「保存更改」后才生效并重算金额。',
        priceBaselineTitle: '基准价格',
        priceBaselineAuto: '按名称自动匹配',
        priceBaselineHint: '为这个 Key 的模型选一个内置价格表模型作为基准价（人民币）；不选则按模型名称自动匹配内置价格表。',
        priceBaselineSearch: '搜索内置价格表模型…',
        priceBaselineCustom: '自定义价格',
        priceBaselineCustomHint: '手动填写 5 项单价（每 1M tokens，人民币）',
        priceCustomHint: '自定义基准价（每 1M tokens，人民币）；实际价格 = 自定义基准价 × 供应商倍率。',
        priceCustomInvalid: '自定义价格必须是不小于 0 的数字；请检查输入。',
        priceBaselineEmpty: '没有匹配的内置价格表模型。',
        priceBaselineLoading: '内置价格表尚未加载，请稍后再试。',
        priceBaselineOutput: '输出 ¥{output}/M',
        priceBaselineSaved: '基准价已保存，金额已按新价格重算。',
        priceMultiplierSaved: '倍率已保存，金额已按新价格重算。',
        priceSaveError: '保存失败:{error}',
        priceBulkNoModels: '该 Key 当前没有可设置倍率的模型。',
        priceBaselineClear: '恢复自动匹配',
        priceBaselineTip: '这个框本身就是搜索框：点一下展开候选，第一项是「自定义价格」，直接输入文字可搜索内置价格表；候选区可滚动查看剩余选项。',
        priceMultiplierLabel: '供应商倍率',
        priceMultiplierHint: '默认 1；可填 0（免费）；实际价格 = 基准价格 × 倍率（含峰谷档）。',
        priceMultiplierTip: '填写供应商倍率，默认 1（可填小数，如 0.8 表示八折；填 0 表示免费）。改动在点击左下角「保存更改」后生效。',
        priceBaselineColumn: '基准价格',
        priceActualColumn: '实际价格',
        priceActualTag: '实际',
        priceBaseTitle: '基准价格',
        priceSavedOk: '已保存，金额已按新价格重算。',
        priceBulkMultiplier: '该 Key 全部模型的供应商倍率',
        priceBulkMultiplierHint: '改这里会用这个倍率覆盖该 Key 下所有模型（包括单独设置过的），默认 1。',
        priceBulkPlaceholder: '默认 1',
        priceBulkTitle: '统一倍率',
        pricePerMillion: '每 1M tokens，人民币',
        priceNoCatalogMatch: '未在内置价格表中匹配到该模型，无价格可显示。',
        pricePeakShort: '峰时',
        priceOffPeakShort: '谷时',
        priceBaseShort: '基础',
        priceActualTitle: '实际价格',
        priceTierHeader: '时段',
        priceDisplayLabel: '显示价格',
        priceMultiplierInvalid: '供应商倍率必须是 0 到 1000 之间的数字；请检查输入。',
        priceHostOutdated: '未保存：当前 DSH 宿主仍在使用旧版插件代码。请重启 DSH Desktop 后再保存一次。',
        priceZeroMultiplierHostOutdated: '0 倍率未保存：DSH 后台仍在运行旧版代码，会把 0 重置为 1。请完整退出并重新打开 DSH Desktop，再点一次「保存更改」。',
        providerCurrencyShort: '币种',
        activeBadge: '已激活',
        officialBadge: '官方价',
        addModel: '添加模型',
        addModelPlaceholder: '输入模型名称后添加',
        // 价格编辑页重设(0.3.5):模型卡片 + Provider ID 子卡片 + 主体峰谷规则页
        providerSubLabel: 'Provider ID',
        noProvidersHint: '该模型暂无 Provider ID(来自 Provider 目录与消耗记录)。',
        deleteRule: '删除',
        // 0.3.7:峰谷规则 v2(生效日 / 时区 / 峰时价格方式)+ 自定义倍率 + 显示名
        // 使用分析页(0.3.1)
        analysisTab: '使用分析',
        // 0.3.14:其它合并 / 实际金额外圈 / 按次付费
        otherLabel: '其它',
        otherPieTitle: '「其它」内的模型占比',
        otherPieHint: '占比不足 10% 的小额模型合并为「其它」(合计不超过 25%,超出部分仍独立显示,只合并占比最小的几个);点击「其它」扇形查看其内部占比。',
        otherClose: '关闭',
        actualMoneyLabel: '实际金额',
        realSpendLabel: '真实消费金额',
        actualShortLabel: '实际',
        actualSpendHint: '真实消费金额 = 普通按量的实际执行价 + 按次计费 + Token Plan 周期按 tokens 加权折算的金额（与「使用分析」里的实际金额一致）。',
        actualMoneyHint: '原价 = 选中范围内按各模型基准价计算的官方按量金额(含官方峰谷档,不含供应商倍率)。实际金额 = 普通按量的实际执行价金额 + 按次计费金额 + 选中范围内全部 Token Plan 周期按 tokens 加权后的每日等效金额之和。外圈以原价为 100%:蓝色为实际金额,绿色为节省,超出部分标红。',
        ringSaved: '节省',
        ringExcess: '超出部分',
        savedHint: '省下 {amount} ({pct}%)',
        lossHint: '亏本 {amount} ({pct}%)',
        billingLabel: '计价方式',
        billingToken: '按量付费',
        billingPerCall: '按次付费',
        callPriceLabel: '按次单价',
        callPriceHint: '按次付费:每次调用记一次费用;仍会按按量价格计算金额,用于判断两种计价哪种更划算。',
        perCallBadge: '按次',
        perCallBreakTitle: '按次调用回本提示',
        perCallBreakHint: '标记为按次付费的模型同时给出按量与按次两种计价方式的价格;按次价不高于按量价即为回本。韦恩图中内圈(价格低者)是外圈(价格高者)的子集。',
        noPerCall: '暂无标记为按次付费的模型。',
        perCallTokenPrice: '按量价',
        perCallCallPrice: '按次价',
        perCallCheaperCall: '按次更划算',
        perCallCheaperToken: '按量更划算',
        perCallDiff: '差价 {diff}',
        perCallCalls: '{n} 次调用',
        perCallVennLow: '价格低',
        perCallVennHigh: '价格高',
        otherShareOfOther: '占其它 {pct}%',
        notificationsTab: '通知',
        notificationsPageHint: '集中管理系统通知与提醒事件。',
        // 设置页(0.3.1):顶部导航「设置」,含插件配置 + 清除记录数据
        settingsTab: '设置',
        settingsSectionTitle: '插件配置',
        settingsPageHint: '显示偏好与账本数据。更改由左下角「保存更改」统一保存。',
        // 0.3.2:设置页新增 Token Plan Key 管理 + Provider ID 管理
        tokenPlanTab: 'Token Plan',
        tokenPlanPageHint: '管理 Token Plan Key 的订阅、周期与回本。更改由左下角「保存更改」统一保存。',
        tokenPlanKeyManageTitle: 'Token Plan Key 管理',
        tokenPlanKeyManageHint: 'Key 身份 = Provider ID(全局模型设置路由);环境变量名只作辅助展示。可管理所有 Key 的 Token Plan 设置,或删除该 Key 原有的 Token plan 属性。',
        tokenPlanKeyManageScope: '所有 Key(Provider 目录 + 消耗记录 + 已有计划)',
        noKeysHint: '暂无可管理的 Key:既没有已配置 Provider,也没有消耗记录。',
        planAttrDeleteAction: '删除 Token Plan 属性',
        planAttrDeleteConfirm: '确定删除「{key}」的 Token plan 属性?删除后该 Key 不再按订阅计费,但其消耗记录与金额保留。',
        planAttrDeleted: '已删除「{key}」的 Token plan 属性。',
        planAttrDeleteTitle: '删除 Token Plan 属性？',
        planAttrDeleteBody: '此 Key 将不再按 Token Plan 计费，当前订阅设置、回本进度与 Credit 换算会一并移除。',
        planAttrDeleteKeep: '已有用量记录、金额和 Provider 配置会保留。',
        planAttrDeleteIrreversible: '此操作会立即保存，且无法撤销。',
        planAttrDeleteConfirmAction: '确认删除',
        planAttrDeleting: '删除中…',
        providerIdManageTitle: 'Provider ID 管理',
        providerIdManageHint: 'Provider ID = 全局模型设置里的 Provider(路由),目录行含显示名与所含模型;可重置(重新抓取全局设置 + 账本观测),也可手动删除失效的 Provider ID(删除同时移除其 Token Plan)。',
        providerReset: '重置 Provider ID 管理',
        providerResetting: '重置中…',
        providerResetOk: '已重置 Provider 目录({count} 个)。',
        providerDelete: '删除 Provider',
        providerDeleteConfirm: '确定删除失效 Provider「{id}」?该 Provider 将从目录移除(重扫不再复活),其 Token Plan 一并删除;历史消耗账目保留。',
        providerDeleted: '已删除 Provider「{id}」。',
        providerEmpty: 'Provider 目录为空。首次启动 / 无数据时会在设置页抓取全局模型设置中已配置的 Provider(显示名 + 所含模型)。',
        providerIdLabel: 'Provider ID',
        providerNameColumn: '显示名',
        providerModelsColumn: '所含模型',
        providerKeyEnvColumn: '环境变量',
        providerSource: '来源',
        modelsNone: '未配置模型',
        providerFirstRun: '首次启动 / 无数据:自动抓取全局模型设置中的 Provider ID / 显示名 / 所含模型,保存后在此列出。',
        clearDataTitle: '清除记录数据',
        clearDataDesc: '删除全部 Token 消耗统计账本(usage.json)。此操作不可撤销:清除后「消耗统计」「使用分析」与完工通知金额全部归零,价格、套餐与峰谷配置不受影响。',
        clearStep1: '① 按住右侧滑块,拖动到最右端完成验证',
        clearStep2: '② 输入右侧随机验证码(8 位英文数字,区分大小写)',
        clearStep3: '③ 连续点击两次「确认清除」',
        clearCodeLabel: '验证码',
        clearCodeRefresh: '换一个',
        clearCodeHint: '请先完成上方滑块验证',
        clearCodePlaceholder: '输入上方 8 位验证码',
        clearCodeMismatch: '验证码不正确,请重新输入。',
        clearSlideFirst: '请先将滑条拖到最右端。',
        clearSlideHint: '按住滑块,向右拖动到最右端',
        clearSlideDone: '✓ 验证通过 — 请输入验证码',
        clearHostUnavailable: '宿主服务尚未加载「清除数据」功能(clearUsage),请重启 DSH 后重试。',
        clearConfirm1: '确认清除',
        clearConfirm2: '再次确认清除(不可撤销)',
        clearing: '清除中…',
        clearedOk: '已清除 {count} 条记录,统计已重置。',
        clearError: '清除失败:{error}',
        clearDoneHint: '清除完成后请回到「消耗统计 / 使用分析」查看(已自动刷新)。',
        analysisHint: '分析规定时间范围内各大模型的使用资金状况。',
        pieTitle: '模型消耗金额占比',
        pieHint: '鼠标悬停饼状图块可查看该模型的具体使用情况。',
        keyQuotaTitle: '各 Key 消耗额度',
        planBreakTitle: 'Token Plan 回本提示',
        planBreakHint: '使用分析按所选时间范围合计:回本 = 各计费周期按用量分摊的加权实际订阅费之和 ≤ 同期按官方按量价计算的消耗金额之和。每个周期按「订阅费 × 该周期范围内用量 ÷ 该周期全部 tokens」分摊后只统计范围内部分;按量付费按所选基准价 / 官方目录计算,不含供应商倍率。Token Plan 标签页仍按当前周期单独判断;性价比排名使用累计订阅费口径。',
        // 今日消耗(0.3.3)
        todayTab: '今日消耗',
        todayTitle: '今日消耗',
        todayHint: '今日({date})各模型的 Token 消耗与消费情况。',
        todayPieTitle: '今日模型消耗金额占比',
        todayModelTokensTitle: '今日各模型 tokens 消耗量',
        todayEntriesTitle: '今日消耗明细(每次调用)',
        todayEntriesHint: '每次模型调用产生消耗的单次记录,按时间倒序排列。',
        pagerPrev: '上一页',
        pagerNext: '下一页',
        pagerInfo: '第 {page} / {pages} 页 · 共 {n} 条',
        timeColumn: '时间',
        backToTop: '回到顶部',
        // Token Plan 重置保护(0.3.3)
        resetCycleHint: '重置将把当前计费周期归档为上一轮,并验证码确认后执行。',
        undoCycleHint: '撤回将恢复重置前的周期边界,重置期间产生的消耗并入当前周期。',
        undoCycle: '撤回重置',
        undoing: '撤回中…',
        resetCodeLabel: '验证码',
        resetCodePlaceholder: '输入 4 位数字验证码',
        resetConfirmA: '确认(1/2)',
        resetConfirmB: '再次确认执行(2/2)',
        undoConfirmB: '再次确认撤回(2/2)',
        resetCancel: '取消',
        undoHostUnavailable: '宿主服务尚未加载「撤回重置」功能(undoPlanCycle),请重启 DSH 后重试。',
        resetCycle: '重置当前周期',
        resetting: '重置中…',
        cycleRange: '当前周期',
        prevCycleLabel: '上一轮',
        resetModeDays: '每 {days} 天',
        resetModeMonthly: '每月 1 号(UTC+0)自动重置',
        planEffectiveAt: '套餐起效',
        planExpireAt: '周期结束',
        tokensPerCreditLabel: '每 Credit ≈',
        planModelCostTitle: '名下各模型消耗(累计)',
        noPlan: '暂无设置为 Token Plan 的 Key(可在「Token Plan」标签页配置)。',
        ratioTitle: '性价比计算',
        ratioHint: '1 元(CNY)能兑换多少 tokens = 该模型调用量 ÷ 加权后的使用金额;**一条 (Key · 模型) 一个条目**一起排名比较,不同 Key 的同名模型分开计算、同一 Key 的不同模型也分开计算。Token Plan 的模型改用**累计口径**:累计消耗 tokens ÷ 累计订阅费(当前周期 + 上一轮 + 全部历史周期的订阅费之和),不再只统计本周期,也不再标注「本周期 / 上一轮」;累计金额按各模型累计金额占比摊到模型上。例:9.9/月的订阅用了两个月共 800M tokens → 800M ÷ 19.8;第二个月换成 49.9 档 → 再按累计金额(9.9 + 49.8=59.8)计算。金额按当前价格实时计算,改价后立即变化。',
        rankColumn: '排名',
        keyModelColumn: 'Key · 模型',
        ratioScopeColumn: '统计口径',
        collecting: '正在统计',
        collectingHint: '尚无上一轮计费周期数据,暂按当前周期消耗 ÷ 金额计算;自动轮换或手动重置后将改用上一轮订阅费。',
        dailyTitle: '每日费用消耗表',
        dailyHint: '微型日历中代表一天的正方形的填充颜色深度表示当天用量的多少;下方列出每个日期的各 (Key · 模型) 消耗金额(不同 Key 的同名模型分开计算,颜色各不相同;Token Plan 的模型按加权平均计算:订阅费 ÷ 周期总 tokens × 当天 tokens),每个日期的数据默认堆叠。',
        dailyScrollHint: '表格一次显示最近 6 天记录,其余需滚动查看。',
        dailyTotalLabel: '合计',
        weightedBadge: '加权',
        tokensUnit: 'tokens',
        modelColumn: '模型',
        tokensPerCny: 'tokens/元',
        spend: '金额',
        dayOfWeekHeaders: ['一', '二', '三', '四', '五', '六', '日'],
        planStartAtLabel: '套餐起效时间',
        planValidityLabel: '有效期(天)',
        planResetModeLabel: '自动重置',
        planResetModeDays: '按天数(默认 31 天)',
        planResetModeMonthly: '每月 1 号(UTC+0)',
        // 0.3.4:Token Plan 提示重置(402/429)+ TID 历史
        planResetTitle: 'Token Plan 需要重置?',
        planResetSummary: '该 Provider 的模型调用返回 402/429(Token Plan 错误码),可能需要重置 Token Plan。',
        planRenewTitle: 'Token Plan 续费确认',
        planRenewSummary: '检测到该 Provider 的 Token Plan 可能已耗尽,是否已续费?',
        planRenewYes: '是,已续费',
        planRenewNo: '否,没续费',
        planRenewConfirm: '确认重置周期(2/2)',
        planNoRenewConfirm: '确定不重置(2/2)',
        planChangedTitle: '是否更改了本次套餐?',
        planChangedSummary: '已确认续费并重置周期。若本次套餐(订阅费 / Credit / 有效期 / 自动重置)有变化,请直接修改该 Key 的订阅信息。',
        planChangedYes: '是,更改了套餐',
        planChangedNo: '否,没更改',
        planEditHint: '请在「Token Plan」标签页中修改套餐(已为你切换到此页)。',
        planResetNow: '重置 Token Plan',
        planLater: '稍后',
        planPendingBanner: '检测到 402/429(Token Plan 错误码),等待确认是否续费。临时账本(之后产生的消耗,回应后并入原周期):',
        planRenew: '已续费',
        planNotRenew: '没续费',
        planInactiveBadge: '未生效(没续费)',
        planInactiveHint: '该 Key 已按量计价;订阅信息与历史周期保留,恢复生效后继续按订阅口径统计。',
        planInactiveResume: '恢复生效',
        planHistory: '历史周期',
        planHistoryTitle: '历史周期(已归档窗口,金额按当前价格实时计算)',
        planHistEmpty: '暂无历史周期。',
        planHistRow: '{start} ~ {end} · 订阅费 {fee} · {tokens} tokens · {cost}',
        pendingBadge: '待确认',
        cyclePeriodLabel: '周期',
        // 0.3.14:连续订阅 / 周期编辑器 / 订阅合并 / 累计口径
        planAutoRenew: '连续订阅',
        planAutoRenewDesc: '到期后自动按当前订阅信息开启下一轮计费周期',
        planExpiredBadge: '已过期',
        planExpiredHint: '已过期:未开启新的计费周期。点击「续费」,或过期后继续使用该 Key 产生有效调用时会自动开启新周期。',
        planRenewNow: '续费',
        planRenewNowConfirm: '确认已续费并立即开启新的计费周期?',
        planRenewDone: '已为「{key}」续费并开启新的计费周期。',
        planRenewUnavailable: '宿主服务尚未加载「续费」功能(renewPlanCycle),请重启 DSH 后重试。',
        planNextPlan: '下次续费生效:订阅费 {fee} / {days} 天',
        planCumulative: '累计',
        planCumulativeLine: '累计: {tokens} tokens / 订阅费 {fee}',
        planMerge: '合并订阅',
        planMergeHint: '同一个 Token Plan 换了 Key(Provider ID)时,把另一个 Key 的订阅与历史合并过来;订阅数据以「保留的 Key」为准,后续可直接修改订阅信息。',
        planMergeKeep: '保留的 Key',
        planMergeDrop: '合并掉的 Key',
        planMergeBtn: '合并',
        planMergeConfirm: '把「{drop}」的订阅与历史合并到「{keep}」?\n合并后「{drop}」的 Token Plan 属性会被删除,历史消耗计入「{keep}」的累计口径。',
        planMergeNeedBoth: '请选择两个都启用了 Token Plan 的 Key。',
        planMergeNeedPlan: '两个 Key 都需要启用 Token Plan 才能合并。',
        planMergeDone: '已合并订阅。',
        planManageLead: '管理每个 Key 的订阅计费与回本进度。Key 以 Provider ID 区分，环境变量名仅作辅助定位。',
        planSummary: '{enabled} 个订阅中 · {total} 个 Key',
        planStateEnabled: '已启用',
        planStatePaused: '已停用',
        planStateIdle: '按量计费',
        planEnable: '启用',
        planEnableForKey: '为 {key} 启用 Token Plan',
        planIdleTitle: '其他 Key',
        planIdleHint: '当前按量计费，开启后可配置 Token Plan',
        planOfficialUsed: '当前周期官方按量金额',
        planRangeWeighted: '加权实际订阅费',
        planRangePayg: '按量付费价格',
        planRangeNoUsage: '所选时间范围内暂无订阅周期内的用量。',
        planRangeNoUsageBadge: '暂无用量',
        planRangeExceeded: '按量付费价格比加权实际订阅费多 {amount}。',
        planRangeNeedMore: '还差 {amount} 才能回本。',
        planRangeBasis: '所选时间范围内，各周期按用量分摊后的实际订阅费之和；按量付费按官方按量价计算，不含供应商倍率。',
        planConvertTitle: 'Credit 换算',
        planFreeBadge: '免订阅费',
        planFreeHint: '订阅费为 0，无需判断回本。',
        planPaybackUnavailableBadge: '等待用量数据',
        planPaybackUnavailable: '当前周期暂无用量数据，暂不能判断回本。',
        planPaybackBasis: '按当前周期官方按量价计算，不含供应商倍率。',
        planExceededFee: '已超出订阅费 {amount}。',
        planNeedMore: '还差 {amount} 可回本。',
        planExpiredHintShort: '可手动续费，或继续调用该 Key 后自动开启新周期。',
        planExpiredAnalysisHint: '当前周期已结束。可在「Token Plan」标签页续费，或继续调用该 Key 后自动开启新周期。',
        planDaysLeft: '剩余 {days} 天',
        planDaysExpired: '已过期 {days} 天',
        planExpiredJustNow: '刚刚过期',
        planUnsaved: '有未保存的订阅更改',
        planUnsavedHint: '保存后同步应用到回本进度与使用分析',
        planSaveDraft: '保存订阅更改',
        planMergeKeepSelect: '选择保留的 Key',
        planMergeDropSelect: '选择合并掉的 Key',
        cycleEditor: '周期编辑器',
        cycleEditorHint: '调整每个周期的有效期(开始 / 结束时间)与订阅费；修改后点击左下角「保存更改」才会写入并生效，回本、累计金额与性价比随即按新数据实时计算(金额不落盘)。',
        cycleEditorBack: '返回',
        cycleDeleteConfirm: '确定删除这个周期?该周期的消耗不再计入累计 tokens 与累计订阅费;若删除的是当前周期,将从现在起重开一个新周期(旧窗口不归档)。',
        cycleEditorCurrent: '当前周期',
        cycleEditorArchived: '已归档周期',
        cycleEditorEmpty: '暂无 Token Plan 周期。',
        cycleStartLabel: '开始时间',
        cycleEndLabel: '结束时间',
        cycleFeeLabel: '订阅费',
        cycleTimelineTitle: 'Token Plan 生效时间轴',
        cycleTimelineHint: '横向是时间，纵向是已设置 Token Plan 的 Key。每个生效周期是一张卡片，位置对应它与时间的交叉区间。',
        cycleTimelineSummary: '{keys} 个 Key · {cycles} 个生效周期',
        cycleTimelineKeyAxis: 'KEY',
        cycleTimelineTimeAxis: '时间',
        cycleTimelineNow: '今天',
        cycleTimelineTokensUsed: '已用',
        cycleTimelineTokensTip: '本周期已用 {tokens} tokens',
        cycleTimelineCurrent: '当前周期',
        cycleTimelineArchived: '已归档',
        cycleTimelineActive: '已启用',
        cycleTimelineExpired: '已过期',
        cycleTimelineInactive: '未生效',
        cycleTimelineNoWindow: '暂无生效周期',
        cycleTimelineEmpty: '还没有设置 Token Plan 的 Key。开启 Token Plan 后，生效周期会显示在这里。',
        cycleTimelineEditTitle: '编辑生效周期',
        cycleTimelineEditKicker: 'CYCLE DETAILS',
        cycleTimelineEditHint: '修改该周期的开始时间、结束时间或订阅费；点「确定」加入草稿，再点击左下角「保存更改」后生效。',
        cycleTimelineEditSave: '确定',
        cycleTimelineEditBusy: '保存中…',
        cycleTimelineEditRangeInvalid: '结束时间必须晚于开始时间，且时间有效。',
        cycleTimelineEditFeeInvalid: '订阅费必须是不小于 0 的数字。',
        cycleTimelineEditMissing: '这个周期已不存在，请返回时间轴重新选择。',
        cycleTimelineHeatTitle: '每日用量热力图',
        cycleTimelineHeatKicker: 'DAILY USAGE',
        cycleTimelineHeatHint: '每格代表一天，颜色越深表示当天 tokens 用量越大；悬停可查看当天 tokens 与按周期订阅费加权平均折算的等效金额。点击方格查看当天用量，再次点击恢复周期汇总。',
        cycleTimelineHeatTip: '{date} · {tokens} tokens · 加权平均等效金额 {cost}',
        cycleTimelineHeatLoading: '正在加载每日用量…',
        cycleTimelineHeatEmpty: '这个 plan 的周期范围内还没有可用日期。',
        cycleTimelineHeatTotalTokens: '周期内 tokens',
        cycleTimelineHeatTotalCost: '加权等效金额',
        cycleTimelineHeatActiveDays: '有用量的天数',
        cycleTimelineHeatDayTokens: '当天 tokens',
        cycleTimelineHeatDayCost: '当天加权等效金额',
        cycleTimelineHeatDayShare: '当天用量占比',
        cycleTimelineHeatPeriodTotal: '周期总计',
        cycleTimelineHeatDaysWithUsage: '周期内 {days} 天有用量',
        cycleTimelineHeatLow: '少',
        cycleTimelineHeatHigh: '多',
        cancel: '取消',
      },
      en: {
        sectionLabel: 'Task & Usage',
        windowKicker: 'DSH / TASK NOTICE',
        exitButton: 'Exit',
        exitTitle: 'Close plugin window (Esc)',
        navExplore: 'Explore',
        navManage: 'Manage',
        statusOk: 'Running',
        statusError: 'Connection error',
        helpLabel: 'Details',
        popupTitle: 'Task complete',
        failTitle: 'Task failed',
        goalTitle: 'Goal complete',
        turnSummary: 'Turn {turn} completed · {total} tokens used',
        goalSummary: 'Goal "{objective}" completed · {total} tokens used',
        cacheIn: 'Cached input',
        cacheOut: 'Uncached input',
        output: 'Output',
        cacheWrite: 'Cache write',
        reasoning: 'Reasoning',
        total: 'Total',
        calls: 'Calls',
        key: 'Key',
        provider: 'Provider',
        model: 'Model',
        range24h: '24h',
        range7d: '7 days',
        range15d: '15 days',
        range1m: '1 month',
        range3m: '3 months',
        range6m: '6 months',
        range1y: '1 year',
        rangeAll: 'All',
        rangeCustom: 'Custom',
        customFrom: 'From',
        customTo: 'To',
        query: 'Query',
        statsPageHint: 'Usage by API key for the selected range, with per-model and per-session breakdowns.',
        byKeyTitle: 'Usage by API key',
        statsOverviewTitle: 'Usage overview',
        loading: 'Loading…',
        empty: 'No usage records in this range.',
        error: 'Query failed: {error}',
        statCalls: 'Calls',
        statTokens: 'Total',
        statCacheIn: 'Cached input',
        statCacheOut: 'Uncached input',
        statOutput: 'Output',
        disabledTitle: 'Plugin disabled',
        disabledReasons: 'Safe-start detected the following issues and cancelled the plugin (DSH keeps running):',
        healthOk: 'Safe-start passed, plugin running normally.',
        versionInfo: 'DSH {dsh} · plugin {plugin} · Node {node}',
        modelsTitle: 'Per-model breakdown',
        note: '"Cached input" = cache-hit input (cacheRead); "Uncached input" = cache-miss input; "Output" = generated output. Usage is captured per model call and attributed to the API key used by the request.',
        notifyTurn: 'Turn completion alerts',
        notifyTurnDesc: 'Get a reminder after each turn, with customizable notification content.',
        notifyGoal: 'Goal completion alerts',
        notifyGoalDesc: 'When a goal is reached, get a reminder to review its total result and cost.',
        notifyApproval: 'Permission request alerts',
        notifyApprovalDesc: 'Get a reminder when the agent asks you to approve or deny a restricted action.',
        notifyQuestion: 'Question alerts',
        notifyQuestionDesc: 'Get a reminder when the agent asks a question and waits for your answer.',
        notifyEventsTitle: 'Alert events',
        notifyEventsHint: 'Choose which moments should get your attention.',
        notifyContentTitle: 'Notification content',
        notifyContentHint: 'Choose what to include in the completion notification.',
        notifyContentSelected: 'Selected',
        notifyContentBase: 'Basics',
        notifyContentBreakdown: 'Usage breakdown',
        notifyContentSummary: 'Round summary',
        notifyContentCost: 'Cost',
        notifyContentTotal: 'Total tokens',
        notifyContentPreview: 'Sample preview',
        notifyPreviewInApp: 'In-app (foreground)',
        notifyPreviewWindows: 'Windows (background)',
        notifyPreviewWindows10: 'Windows 10 (background)',
        notifyPreviewWindows11: 'Windows 11 (background)',
        notifyContentTitleOnly: 'Title only',
        notifyPreviewSummary: 'Turn 5 completed',
        notifyEnabledCount: '{count} of {total} enabled',
        notifyChannelKicker: 'Notification channel',
        notifyStatusOn: 'On',
        notifyStatusOff: 'Off',
        notifyStatusPending: 'Permission needed',
        notifyStatusDenied: 'Blocked',
        notifyStatusUnsupported: 'Unavailable',
        approvalTitle: 'Permission required',
        approvalSummary: 'Tool "{toolName}" requests permission — approve or deny.',
        approvalGenericSummary: 'The agent requests permission for a restricted operation. Please approve or deny.',
        questionTitle: 'Answer needed',
        questionMore: '{count} questions in total',
        storeDays: 'Retention days',
        pluginEnabled: 'Plugin enabled',
        pluginEnabledDesc: 'Disable stops notifications and accounting',
        unifiedVisuals: 'Unified visuals',
        unifiedVisualsDesc: 'Apply the Bauhaus workbench look from the task notice page across DSH: cream paper, ink borders, red/yellow/blue geometry and hard shadows. Turn off to restore the host theme.',
        visualsToolboxHint: 'On by default. Turning it off immediately restores the host theme; turn it back on here anytime.',
        close: 'Close',
        configHint: 'Changes stay in a draft. Only clicking Save changes at the lower left applies them.',
        goal: 'Goal',
        turn: 'Turn',
        webNotify: 'Desktop notifications',
        webNotifyDesc: 'Shows an in-app notification at the bottom-right of the conversation while DSH is in the foreground; uses Web Notifications for Windows alerts in the background. Click a notification to jump straight to its conversation.',
        webNotifyDescDesktop: 'Shows an in-app notification at the bottom-right of the conversation while DSH is in the foreground; uses Electron native notifications in the background, with no extra permission. Click a notification to jump straight to its conversation.',
        webNotifyHint: 'Once granted, Windows notifications are used while DSH is in the background.',
        inAppToastOpen: 'View conversation',
        inAppToastRegion: 'In-app notifications',
        permGranted: 'Granted',
        permDefault: 'Not granted yet. Click “Grant & enable” and allow notifications in the browser prompt.',
        permDenied: 'Notification permission was blocked. Allow it for this site in the address bar, then retry.',
        permUnsupported: 'Web Notifications is unavailable here (requires a secure context such as HTTPS or localhost).',
        permUnsupportedDesktop: 'This DSH Desktop runtime does not support the system notification API.',
        grantAction: 'Grant & enable',
        modelUsageTitle: 'Usage by model',
        modelOverviewNote: 'Rows are merged per model name across keys/providers (grouped by name); different model versions (different names) keep separate rows with independent prices.',
        // 0.3.9: per-session usage + session-switch reminder
        sessionUsageTitle: 'Usage by session',
        sessionColumn: 'Session',
        sessionRecords: 'Call records',
        sessionNoId: 'Unknown session',
        sessionSearchPlaceholder: 'Search session ID / model / provider',
        switchTitle: 'Consider a new conversation',
        switchNotifyDesc: 'After a turn finishes, remind to start a new conversation when its cached input exceeds the threshold',
        switchCacheInTokens: 'Cached-input reminder threshold (tokens/turn)',
        switchMinTurns: 'Minimum completed turns',
        switchMinTurnsHint: 'Remind only after this many completed turns in the window (avoids notifying right after the first simple task).',
        toolboxTab: 'Toolbox',
        toolboxHint: 'Small built-in tools. Toggles apply immediately; click a card to open its settings.',
        switchWidgetName: 'Session-switch reminder',
        switchWidgetDesc: 'When a window has completed enough turns and a turn\'s cached input exceeds the threshold, send a Windows system notification suggesting a new conversation.',
        backToWidgets: 'Back to toolbox',
        sessionPieTitle: 'Model cost share',
        planNotifyHint: 'Open Task & Usage to review and handle your Token Plan.',
        modelColumn: 'Model',
        retry: 'Retry',
        connError: 'Cannot reach the plugin service: {error}',
        money: 'Cost',
        costChip: 'Spent',
        priceUnitNote: 'Prices are per 1M tokens; cost = tokens × unit price ÷ 1M. Empty fields inherit the global default; models without a custom price bill at the official price.',
        priceGlobal: 'Global default price',

        currencyLabel: 'Currency',
        savedOk: 'Saved',
        saveFab: 'Save changes',
        exitPromptTitle: 'Unsaved changes',
        exitPromptText: 'Your edits are still a draft and have not taken effect. Click Save changes at the lower left before leaving, or discard the changes and leave now.',
        exitPromptKeep: 'Keep editing',
        exitPromptDiscard: 'Discard',
        planToggle: 'Token Plan subscription',
        planToggleDesc: 'This key uses a subscription plan; break-even is judged by comparing the consumed amount with the subscription fee',
        planFee: 'Subscription fee',
        planCredits: 'Credits in plan',
        breakevenTitle: 'Break-even',
        brokenEven: 'Broken even',
        notBrokenEven: 'Not yet',
        planProgress: 'Used {used} / fee {fee}',
        convertResult: '1 Credit ≈ {tokens} tokens',
        convertHint: 'Range total {tokens} tokens ÷ {credits} credits',
        convertLoading: 'Loading usage — the conversion will update automatically.',
        convertEmpty: 'No tokens in the current range yet — conversion unavailable.',
        inheritPlaceholder: 'inherit',
        peakTitle: 'Peak/off-peak pricing',
        peakTitleDesc: "Models billed by time of day (e.g. DeepSeek) use the peak/off-peak price matching each call's time; models without a peak tier always use the base price.",
        peakEnabled: 'Enable peak/off-peak',
        peakEnabledDesc: 'When off, everything bills at the base price',
        peakWindows: 'Peak hours (UTC)',
        peakWindowsPlaceholder: 'e.g. 1-4,6-10',
        peakWeekdaysOnly: 'Peak applies on weekdays only (Mon–Fri, Beijing time)',
        peakNote: 'The default windows follow DeepSeek official: Beijing Mon–Fri 09:00–12:00 & 14:00–18:00 (UTC 01–04, 06–10); everything else is off-peak. Calls before 2026-08-16 16:00 UTC bill at the base price.',

        tierBase: 'Base price',
        tierOffPeak: 'Off-peak',
        tierPeak: 'Peak',
        // Price editor page (0.3.1)
        usageStatsTab: 'Usage',
        pricePageTitle: 'Price editor',
        priceModelRows: 'Models',
        priceModelsEmpty: 'No models found in the current DSH or the usage ledger.',
        providerCurrencyTitle: 'Currency per key',
        providerCurrencyHint: 'Pick a billing currency for each Provider ID; it is saved with the lower-left Save changes button. All amounts are currently still shown and calculated in CNY.',
        providerCurrencyEmpty: 'This DSH has no available Provider ID.',
        pricePageHint: 'Pick a baseline price for the models under each key: search the built-in price list or choose Custom price and enter your own rates. Changes stay in a draft and only take effect after clicking Save changes at the lower left.',
        priceBaselineTitle: 'Baseline price',
        priceBaselineAuto: 'Auto-match by name',
        priceBaselineHint: 'Pick a built-in price-list model as the baseline (CNY) for this key and model. Leave it unset to auto-match by model name.',
        priceBaselineSearch: 'Search built-in price-list models…',
        priceBaselineCustom: 'Custom price',
        priceBaselineCustomHint: 'Enter 5 rates manually (per 1M tokens, CNY)',
        priceCustomHint: 'Custom baseline price (per 1M tokens, CNY); actual price = custom baseline × supplier multiplier.',
        priceCustomInvalid: 'Custom prices must be numbers no smaller than 0; please check the inputs.',
        priceBaselineEmpty: 'No matching built-in price-list model.',
        priceBaselineLoading: 'The built-in price list has not loaded yet. Try again shortly.',
        priceBaselineOutput: 'Output ¥{output}/M',
        priceBaselineSaved: 'Baseline saved — amounts have been recalculated.',
        priceMultiplierSaved: 'Multiplier saved — amounts have been recalculated.',
        priceSaveError: 'Save failed: {error}',
        priceBulkNoModels: 'This key currently has no models to apply a bulk multiplier to.',
        priceBaselineClear: 'Restore auto-match',
        priceBaselineTip: 'The box itself is a search box: click to open candidates. The first option is Custom price; type to search the built-in price list. The candidate list scrolls to show the remaining options.',
        priceMultiplierLabel: 'Supplier multiplier',
        priceMultiplierHint: 'Default 1; 0 is allowed (free); actual price = baseline price × multiplier (peak tiers included).',
        priceMultiplierTip: 'Supplier multiplier, default 1 (decimals allowed, e.g. 0.8 = 20% off; 0 = free). Applies after clicking Save changes at the lower left.',
        priceBaselineColumn: 'Baseline price',
        priceActualColumn: 'Actual price',
        priceActualTag: 'Actual',
        priceBaseTitle: 'Baseline price',
        priceSavedOk: 'Saved — amounts have been recalculated with the new price.',
        priceBulkMultiplier: 'Supplier multiplier for all models of this key',
        priceBulkMultiplierHint: 'Changing this overwrites the multiplier of every model under this key (including individually set ones). Default 1.',
        priceBulkPlaceholder: 'Default 1',
        priceBulkTitle: 'Bulk multiplier',
        pricePerMillion: 'Per 1M tokens, CNY',
        priceNoCatalogMatch: 'No built-in price-list match for this model, so there is no price to show.',
        pricePeakShort: 'Peak',
        priceOffPeakShort: 'Off-peak',
        priceBaseShort: 'Base',
        priceActualTitle: 'Actual price',
        priceTierHeader: 'Tier',
        priceDisplayLabel: 'Display price',
        priceMultiplierInvalid: 'Supplier multiplier must be a number between 0 and 1000; please check the input.',
        priceHostOutdated: 'Not saved: the running DSH host is still using older plugin code. Restart DSH Desktop, then save again.',
        priceZeroMultiplierHostOutdated: '0 multiplier was not saved: the DSH host is still running older plugin code and turns 0 back into 1. Fully quit and reopen DSH Desktop, then click Save changes again.',
        providerCurrencyShort: 'Currency',
        activeBadge: 'Custom',
        officialBadge: 'Official',
        addModel: 'Add model',
        addModelPlaceholder: 'Type a model name to add',
        // Price editor redesign (0.3.5): model cards + Provider ID sub-cards + subject peak rules page
        providerSubLabel: 'Provider ID',
        noProvidersHint: 'No Provider IDs for this model yet (from the provider directory and usage records).',
        deleteRule: 'Delete',
        // 0.3.7: peak rule v2 (active days / timezone / peak price mode) + multiplier modes + display names
        // Usage analysis page (0.3.1)
        analysisTab: 'Analysis',
        // 0.3.14: other-bucket merge / actual-amount outer ring / per-call billing
        otherLabel: 'Other',
        otherPieTitle: 'Share inside “Other”',
        otherPieHint: 'Models below a 10% share are merged into “Other” (capped at 25%; anything above stays separate, only the smallest ones are merged). Click the “Other” slice to see its internal shares.',
        otherClose: 'Close',
        actualMoneyLabel: 'Actual amount',
        realSpendLabel: 'Actual spend',
        actualShortLabel: 'Actual',
        actualSpendHint: 'Actual spend = pay-as-you-go charges at your real rate + per-call charges + Token Plan fees weighted by tokens in the range (same as Actual amount in Usage analysis).',
        actualMoneyHint: 'Original = official pay-as-you-go amount in the selected range at each model’s baseline price (official peak/off-peak tiers, excluding the supplier multiplier). Actual = pay-as-you-go at the effective price + per-call charges + the token-weighted daily amount of every Token Plan cycle in the selected range. The outer ring uses the original as 100%: blue is actual spend, green is savings, and any excess is red.',
        ringSaved: 'Saved',
        ringExcess: 'Above official price',
        savedHint: 'Saved {amount} ({pct}%)',
        lossHint: 'Loss {amount} ({pct}%)',
        billingLabel: 'Billing',
        billingToken: 'Per token',
        billingPerCall: 'Per call',
        callPriceLabel: 'Price per call',
        callPriceHint: 'Per-call billing charges once per call; the per-token price is still computed so you can tell which billing is cheaper.',
        perCallBadge: 'per call',
        perCallBreakTitle: 'Per-call break-even',
        perCallBreakHint: 'Models marked as per-call billing show both per-token and per-call prices; per-call not exceeding per-token is break-even. In the Venn diagram the inner circle (cheaper) is a subset of the outer circle (pricier).',
        noPerCall: 'No model is marked as per-call billing yet.',
        perCallTokenPrice: 'Per token',
        perCallCallPrice: 'Per call',
        perCallCheaperCall: 'Per call is cheaper',
        perCallCheaperToken: 'Per token is cheaper',
        perCallDiff: 'Difference {diff}',
        perCallCalls: '{n} calls',
        perCallVennLow: 'Cheaper',
        perCallVennHigh: 'Pricier',
        otherShareOfOther: '{pct}% of Other',
        notificationsTab: 'Notifications',
        notificationsPageHint: 'Manage the notification channel and alert events.',
        settingsTab: 'Settings',
        settingsSectionTitle: 'Plugin settings',
        settingsPageHint: 'Display preferences and ledger data. Changes are saved together by Save changes at the lower left.',
        tokenPlanTab: 'Token Plan',
        tokenPlanPageHint: 'Manage Token Plan Key subscriptions, cycles and break-even. Changes are saved together by Save changes at the lower left.',
        tokenPlanKeyManageTitle: 'Token Plan Key management',
        tokenPlanKeyManageHint: 'Key identity = Provider ID (route from global model settings); the env-var name is shown for reference only. Manage every Key\'s Token Plan here, or delete the original Token plan attribute of a Key.',
        tokenPlanKeyManageScope: 'All Keys (provider directory + usage records + existing plans)',
        noKeysHint: 'No manageable Keys yet: neither configured providers nor usage records.',
        planAttrDeleteAction: 'Remove Token Plan attribute',
        planAttrDeleteConfirm: 'Delete the Token plan attribute of “{key}”? The Key will no longer bill as a subscription, while its usage records and amounts stay.',
        planAttrDeleted: 'Deleted “{key}” Token plan attribute.',
        planAttrDeleteTitle: 'Remove Token Plan attribute?',
        planAttrDeleteBody: 'This key will stop using Token Plan billing. Its subscription settings, break-even progress and Credit conversion will be removed.',
        planAttrDeleteKeep: 'Existing usage records, amounts and provider settings are kept.',
        planAttrDeleteIrreversible: 'This takes effect immediately and cannot be undone.',
        planAttrDeleteConfirmAction: 'Remove attribute',
        planAttrDeleting: 'Removing…',
        providerIdManageTitle: 'Provider ID management',
        providerIdManageHint: 'Provider ID = provider (route) in global model settings; each directory row carries the display name and contained models. Reset re-fetches from the global model settings + ledger; you can also manually delete invalid Provider IDs (their Token Plan is removed too).',
        providerReset: 'Reset Provider ID management',
        providerResetting: 'Resetting…',
        providerResetOk: 'Provider directory reset ({count} rows).',
        providerDelete: 'Delete provider',
        providerDeleteConfirm: 'Delete invalid Provider “{id}”? It is removed from the directory (a later rescan will not resurrect it) and its Token Plan is deleted; historical usage stays.',
        providerDeleted: 'Deleted Provider “{id}”.',
        providerEmpty: 'The provider directory is empty. On first launch / with no data the plugin fetches configured providers from the global model settings (display names + contained models).',
        providerIdLabel: 'Provider ID',
        providerNameColumn: 'Display name',
        providerModelsColumn: 'Models',
        providerKeyEnvColumn: 'Env var',
        providerSource: 'Source',
        modelsNone: 'No models configured',
        providerFirstRun: 'First launch / no data: provider IDs, display names and contained models are fetched from the global model settings and listed here.',
        clearDataTitle: 'Clear usage records',
        clearDataDesc: 'Deletes the entire token-usage ledger (usage.json). This cannot be undone: after clearing, Usage, Analysis and completion-notification costs all reset to zero. Prices, plans and peak/off-peak config are kept.',
        clearStep1: '① Hold the slider and drag it all the way to the right',
        clearStep2: '② Type the random 8-character code (letters & digits, case-sensitive)',
        clearStep3: '③ Click “Confirm clear” twice',
        clearCodeLabel: 'Code',
        clearCodeRefresh: 'Regenerate',
        clearCodeHint: 'Complete the slider verification above first',
        clearCodePlaceholder: 'Enter the 8-character code above',
        clearCodeMismatch: 'Incorrect code — please re-enter.',
        clearSlideFirst: 'Drag the slider all the way to the right first.',
        clearSlideHint: 'Hold and drag the slider to the right end',
        clearSlideDone: '✓ Verified — enter the code',
        clearHostUnavailable: 'The host service does not expose clearUsage yet — restart DSH and retry.',
        clearConfirm1: 'Confirm clear',
        clearConfirm2: 'Confirm again (irreversible)',
        clearing: 'Clearing…',
        clearedOk: 'Cleared {count} records; statistics reset.',
        clearError: 'Clear failed: {error}',
        clearDoneHint: 'Head back to Usage / Analysis afterwards (already refreshed).',
        analysisHint: 'Money spent by each large model within the selected time range.',
        pieTitle: 'Cost share by model',
        pieHint: 'Hover a pie slice to see that model\'s usage details.',
        keyQuotaTitle: 'Per-key cost quota',
        planBreakTitle: 'Token Plan break-even',
        planBreakHint: 'Usage Analysis totals across the selected time range: break-even = the sum of weighted actual subscription fees allocated by usage ≤ the sum of official pay-as-you-go charges for the same range. Each cycle uses subscription fee × in-range usage ÷ all tokens in that cycle; pay-as-you-go uses the selected baseline price / official catalog, excluding provider multipliers. The Token Plan tab still judges the current cycle only; cost-performance rankings use the cumulative subscription-fee model.',
        resetCycle: 'Reset current cycle',
        undoing: 'Undoing…',
        undoCycle: 'Undo reset',
        undoCycleHint: 'Undo restores the pre-reset cycle boundary; usage recorded since the reset merges into the restored cycle.',
        resetCycleHint: 'Reset archives the current billing cycle as the previous one and starts a new cycle now.',
        resetCodeLabel: 'Code',
        resetCodePlaceholder: 'Enter the 4-digit code',
        resetConfirmA: 'Confirm (1/2)',
        resetConfirmB: 'Confirm & execute (2/2)',
        undoConfirmB: 'Confirm & undo (2/2)',
        resetCancel: 'Cancel',
        undoHostUnavailable: 'The host service does not expose undoPlanCycle yet — restart DSH and retry.',
        todayTab: 'Today',
        todayTitle: 'Today\'s usage',
        todayHint: 'Today ({date}): per-model token usage and spend.',
        todayPieTitle: 'Today\'s cost share by model',
        todayModelTokensTitle: 'Today\'s token usage by model',
        todayEntriesTitle: 'Today\'s usage detail (per call)',
        todayEntriesHint: 'Each model call that produced usage, newest first.',
        pagerPrev: 'Prev',
        pagerNext: 'Next',
        pagerInfo: 'Page {page} / {pages} · {n} records',
        timeColumn: 'Time',
        backToTop: 'Back to top',
        resetting: 'Resetting…',
        cycleRange: 'Current cycle',
        prevCycleLabel: 'Previous',
        resetModeDays: 'Every {days} days',
        resetModeMonthly: 'Auto-reset on the 1st (UTC+0)',
        planEffectiveAt: 'Plan start',
        planExpireAt: 'Cycle ends',
        tokensPerCreditLabel: '1 Credit ≈',
        planModelCostTitle: 'Per-model cost (cumulative)',
        noPlan: 'No key is set as Token Plan yet (configure it under the Token Plan tab).',
        ratioTitle: 'Cost-performance',
        ratioHint: 'Tokens per 1 CNY = the model\'s tokens ÷ its weighted spend; **one entry per (key · model)** ranked together — the same model under different keys and different models under the same key are never merged. Token Plan models now use the **cumulative model**: cumulative tokens ÷ cumulative subscription fees (current cycle + previous cycle + all archived cycles), no longer limited to the current cycle and no longer marked “current cycle / previous cycle”; the cumulative fee is allocated across models by their cumulative price-based spend share. Example: 9.9/month for two months with 800M tokens → 800M ÷ 19.8; switching to a 49.9 tier in month two uses the accumulated amounts (9.9 + 49.8 = 59.8). Amounts are computed at current prices on every read, so a price change applies immediately.',
        rankColumn: 'Rank',
        keyModelColumn: 'Key · Model',
        ratioScopeColumn: 'Scope',
        collecting: 'Collecting',
        collectingHint: 'No previous billing-cycle data yet; using current-cycle consumption ÷ amount. After auto-rotation or a manual reset, the previous subscription fee will be used.',
        dailyTitle: 'Daily cost table',
        dailyHint: 'The fill depth of each day\'s square in the mini calendar shows how much that day cost. Below: each date\'s per-(key · model) amounts, each with its own colour (the same model under different keys is not merged; Token Plan models use a weighted average: subscription fee ÷ cycle tokens × that day\'s tokens); each date\'s data is stacked by default.',
        dailyScrollHint: 'The table shows the latest 6 days at once; scroll for more.',
        dailyTotalLabel: 'Total',
        weightedBadge: 'weighted',
        tokensUnit: 'tokens',
        modelColumn: 'Model',
        tokensPerCny: 'tokens/CNY',
        spend: 'Spent',
        dayOfWeekHeaders: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
        planStartAtLabel: 'Plan start time',
        planValidityLabel: 'Validity (days)',
        planResetModeLabel: 'Auto reset',
        planResetModeDays: 'By days (default 31)',
        planResetModeMonthly: '1st of month (UTC+0)',
        planResetTitle: 'Reset Token Plan?',
        planResetSummary: 'This provider\'s model call returned 402/429 (Token Plan error code) — the Token Plan may need a reset.',
        planRenewTitle: 'Token Plan renewal',
        planRenewSummary: 'This provider\'s Token Plan may be exhausted — have you renewed it?',
        planRenewYes: 'Yes, renewed',
        planRenewNo: 'No, not yet',
        planRenewConfirm: 'Confirm cycle reset (2/2)',
        planNoRenewConfirm: 'Confirm no reset (2/2)',
        planChangedTitle: 'Did the plan change this time?',
        planChangedSummary: 'Renewal confirmed and the cycle was reset. If the plan (fee / credits / validity / auto-reset) changed, edit this Key\'s subscription fields directly.',
        planChangedYes: 'Yes, changed',
        planChangedNo: 'No, same plan',
        planEditHint: 'Edit the plan under the Token Plan tab (switched there for you).',
        planResetNow: 'Reset Token Plan',
        planLater: 'Later',
        planPendingBanner: 'A 402/429 (Token Plan error code) was detected; waiting for your renewal answer. Temporary ledger (usage since then, merged into the original cycle after your answer):',
        planRenew: 'Renewed',
        planNotRenew: 'Not renewed',
        planInactiveBadge: 'Inactive (not renewed)',
        planInactiveHint: 'Usage for this key is billed per token again; subscription info and past cycles are kept and resume counting once reactivated.',
        planInactiveResume: 'Resume',
        planHistory: 'History',
        planHistoryTitle: 'Past cycles (archived windows; amounts recomputed at current prices)',
        planHistEmpty: 'No past cycles yet.',
        planHistRow: '{start} ~ {end} · fee {fee} · {tokens} tokens · {cost}',
        pendingBadge: 'pending',
        cyclePeriodLabel: 'Cycle',
        // 0.3.14: continuous subscription / plan change / cycle editor / merge / cumulative
        planAutoRenew: 'Continuous subscription',
        planAutoRenewDesc: 'Automatically start the next billing cycle with the current subscription info on expiry',
        planExpiredBadge: 'Expired',
        planExpiredHint: 'Expired: no new billing cycle was started. Click "Renew", or a valid call on this key after expiry starts a new cycle automatically.',
        planRenewNow: 'Renew',
        planRenewNowConfirm: 'Confirm renewal and start a new billing cycle now?',
        planRenewDone: 'Renewed "{key}" and started a new billing cycle.',
        planRenewUnavailable: 'The host service has no renewPlanCycle method yet — restart DSH and retry.',
        planNextPlan: 'Next renewal: fee {fee} / {days} days',
        planCumulative: 'Cumulative',
        planCumulativeLine: 'Cumulative: {tokens} tokens / fee {fee}',
        planMerge: 'Merge subscription',
        planMergeHint: 'When the same Token Plan moved to a new Key (Provider ID), merge the other Key\'s subscription and history here; subscription data follows the kept key and can be edited later directly.',
        planMergeKeep: 'Keep key',
        planMergeDrop: 'Merge key',
        planMergeBtn: 'Merge',
        planMergeConfirm: 'Merge "{drop}" into "{keep}"?\nThe Token Plan attribute of "{drop}" will be deleted and its usage counts toward "{keep}" cumulative totals.',
        planMergeNeedBoth: 'Select two keys.',
        planMergeNeedPlan: 'Both keys must have a Token Plan enabled.',
        planMergeDone: 'Subscription merged.',
        planManageLead: 'Manage each key\'s subscription billing and break-even progress. Keys are identified by Provider ID; environment variable names only help locate them.',
        planSummary: '{enabled} active · {total} keys',
        planStateEnabled: 'Enabled',
        planStatePaused: 'Paused',
        planStateIdle: 'Pay-as-you-go',
        planEnable: 'Enable',
        planEnableForKey: 'Enable Token Plan for {key}',
        planIdleTitle: 'Other keys',
        planIdleHint: 'Currently billed per token; enable to configure a Token Plan',
        planOfficialUsed: 'Official usage amount this cycle',
        planRangeWeighted: 'Weighted subscription cost',
        planRangePayg: 'Pay-as-you-go price',
        planRangeNoUsage: 'No usage inside subscription cycles in the selected time range.',
        planRangeNoUsageBadge: 'No usage',
        planRangeExceeded: 'Pay-as-you-go costs {amount} more than weighted subscription cost.',
        planRangeNeedMore: '{amount} more to break even.',
        planRangeBasis: 'Weighted actual subscription fees for the selected range, plus official pay-as-you-go value; provider multipliers are excluded.',
        planConvertTitle: 'Credit conversion',
        planFreeBadge: 'No subscription fee',
        planFreeHint: 'The subscription fee is 0, so there is no break-even threshold.',
        planPaybackUnavailableBadge: 'Awaiting usage',
        planPaybackUnavailable: 'No usage data for this cycle yet; break-even cannot be calculated.',
        planPaybackBasis: 'Calculated at official pay-as-you-go prices for this cycle, excluding provider multipliers.',
        planExceededFee: '{amount} above the subscription fee.',
        planNeedMore: '{amount} more to break even.',
        planExpiredHintShort: 'Renew manually, or keep using this key to start a new cycle automatically.',
        planExpiredAnalysisHint: 'This cycle has ended. Renew under the Token Plan tab, or keep using the key to start a new cycle automatically.',
        planDaysLeft: '{days} days left',
        planDaysExpired: 'Expired for {days} days',
        planExpiredJustNow: 'Just expired',
        planUnsaved: 'Unsaved subscription changes',
        planUnsavedHint: 'Save to update break-even progress and usage analysis',
        planSaveDraft: 'Save subscription',
        planMergeKeepSelect: 'Select the key to keep',
        planMergeDropSelect: 'Select the key to merge',
        cycleEditor: 'Cycle editor',
        cycleEditorHint: 'Edit each cycle\'s validity window (start / end) and fee; changes only take effect after clicking Save changes at the lower left, then break-even, cumulative amounts and cost-performance recompute immediately (amounts are never persisted).',
        cycleEditorBack: 'Back',
        cycleDeleteConfirm: 'Delete this cycle? Its usage will no longer count toward cumulative tokens and cumulative fees; deleting the current cycle starts a new one from now (the old window is not archived).',
        cycleEditorCurrent: 'Current cycle',
        cycleEditorArchived: 'Archived cycles',
        cycleEditorEmpty: 'No Token Plan cycles yet.',
        cycleStartLabel: 'Start',
        cycleEndLabel: 'End',
        cycleFeeLabel: 'Fee',
        cycleTimelineTitle: 'Token Plan effective timeline',
        cycleTimelineHint: 'Time runs horizontally and Token Plan keys run vertically. Each card marks one effective cycle at its time range for that key.',
        cycleTimelineSummary: '{keys} keys · {cycles} cycles',
        cycleTimelineKeyAxis: 'KEY',
        cycleTimelineTimeAxis: 'Time',
        cycleTimelineNow: 'Today',
        cycleTimelineTokensUsed: 'Used',
        cycleTimelineTokensTip: '{tokens} tokens used in this cycle',
        cycleTimelineCurrent: 'Current cycle',
        cycleTimelineArchived: 'Archived',
        cycleTimelineActive: 'Enabled',
        cycleTimelineExpired: 'Expired',
        cycleTimelineInactive: 'Inactive',
        cycleTimelineNoWindow: 'No effective cycle',
        cycleTimelineEmpty: 'No keys have a Token Plan yet. Enable one and its effective cycles will appear here.',
        cycleTimelineEditTitle: 'Edit effective cycle',
        cycleTimelineEditKicker: 'CYCLE DETAILS',
        cycleTimelineEditHint: 'Change this cycle’s start time, end time, or subscription fee. Apply stages it in the draft; it takes effect after clicking Save changes at the lower left.',
        cycleTimelineEditSave: 'Apply',
        cycleTimelineEditBusy: 'Saving…',
        cycleTimelineEditRangeInvalid: 'End time must be later than start time, and both times must be valid.',
        cycleTimelineEditFeeInvalid: 'Subscription fee must be a number greater than or equal to 0.',
        cycleTimelineEditMissing: 'This cycle no longer exists. Go back to the timeline and choose again.',
        cycleTimelineHeatTitle: 'Daily usage heatmap',
        cycleTimelineHeatKicker: 'DAILY USAGE',
        cycleTimelineHeatHint: 'Each square is one day; darker means more tokens used that day. Hover to see that day’s tokens and the equivalent cost apportioned from the cycle subscription fee by weighted average. Click a square to inspect that day; click it again to return to the cycle summary.',
        cycleTimelineHeatTip: '{date} · {tokens} tokens · weighted-average equivalent cost {cost}',
        cycleTimelineHeatLoading: 'Loading daily usage…',
        cycleTimelineHeatEmpty: 'No elapsed days in this plan’s cycle range yet.',
        cycleTimelineHeatTotalTokens: 'Cycle tokens',
        cycleTimelineHeatTotalCost: 'Equivalent cost',
        cycleTimelineHeatActiveDays: 'Days with usage',
        cycleTimelineHeatDayTokens: 'Tokens on day',
        cycleTimelineHeatDayCost: 'Weighted equivalent cost on day',
        cycleTimelineHeatDayShare: 'Share of cycle tokens',
        cycleTimelineHeatPeriodTotal: 'Cycle total',
        cycleTimelineHeatDaysWithUsage: '{days} days with usage in cycle',
        cycleTimelineHeatLow: 'Low',
        cycleTimelineHeatHigh: 'High',
        cancel: 'Cancel',
      },
    }

    function detectLang() {
      try {
        const lang = (navigator.language || 'en').toLowerCase()
        return lang.startsWith('zh') ? 'zh' : 'en'
      } catch {
        return 'en'
      }
    }
    const LANG = detectLang()
    const t = (key, vars) => {
      let text = (MESSAGES[LANG] && MESSAGES[LANG][key]) ?? MESSAGES.en[key] ?? key
      if (vars) {
        for (const k of Object.keys(vars)) {
          text = text.split('{' + k + '}').join(String(vars[k]))
        }
      }
      return text
    }
    // 侧栏导航图标：统一 24 网格、1.8 线宽，几何线性风格与包豪斯工作台一致。
    const NAV_ICON_SHAPES = {
      today: [
        ['circle', { cx: 12, cy: 12, r: 3.8 }],
        ['path', { d: 'M12 2.5v2.8M12 18.7v2.8M2.5 12h2.8M18.7 12h2.8M5.3 5.3l2 2M16.7 16.7l2 2M18.7 5.3l-2 2M7.3 16.7l-2 2' }],
      ],
      stats: [
        ['path', { d: 'M3.5 20.5h17' }],
        ['path', { d: 'M7 20.5v-6M12 20.5V9M17 20.5V4.5' }],
      ],
      analysis: [
        ['path', { d: 'M21.21 15.89A10 10 0 1 1 8 2.83' }],
        ['path', { d: 'M22 12A10 10 0 0 0 12 2v10z' }],
      ],
      pricing: [
        ['path', { d: 'M3 3h8l10 10-8 8L3 11z' }],
        ['circle', { cx: 7.5, cy: 7.5, r: 1.25 }],
      ],
      tools: [
        ['path', { d: 'M3 8h18v12H3zM8 8V4.5h8V8' }],
        ['path', { d: 'M3 12.5h18M10 12.5h4v4h-4z' }],
      ],
      notifications: [
        ['path', { d: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' }],
        ['path', { d: 'M10 21h4' }],
      ],
      tokenplan: [
        ['circle', { cx: 7.5, cy: 12, r: 3.5 }],
        ['path', { d: 'M11 12h9M16 12v3M19.5 12v2.5' }],
      ],
      settings: [
        ['path', { d: 'M3 6h18M3 12h18M3 18h18' }],
        ['circle', { cx: 8, cy: 6, r: 2.2, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 16, cy: 12, r: 2.2, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 10, cy: 18, r: 2.2, fill: 'currentColor', stroke: 'none' }],
      ],
    }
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
    // 2026-12-18:只有左下角「保存更改」才能保存。带着草稿切页 / 关闭时，
    // 必须明确选择「继续编辑」或「放弃更改」；不再提供任何隐式保存入口。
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
      keep.className = 'tn-btn'
      keep.textContent = t('exitPromptKeep')
      keep.onclick = close
      const discard = document.createElement('button')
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

    // 弹窗模式下由 StatsSection 安装:Esc 键先询问未保存草稿,而不是直接关闭窗口。
    let modalCloseGuard = null

    function StatsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      // 弹窗态（侧栏入口打开）= 左导航工作台；无 onClose = 宿主设置页内嵌。
      const isModal = !!(props && typeof props.onClose === 'function')
      // 版本号等健康信息在每次打开工作台 / 回到窗口时向宿主重读,不沿用启动时的旧快照。
      React.useEffect(() => {
        if (typeof api.refreshHealth !== 'function') return undefined
        const refresh = () => { void api.refreshHealth() }
        const onVisible = () => {
          if (typeof document === 'undefined' || document.visibilityState === 'visible') refresh()
        }
        refresh()
        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', onVisible)
        return () => {
          window.removeEventListener('focus', refresh)
          document.removeEventListener('visibilitychange', onVisible)
        }
      }, [api])
      React.useEffect(() => () => { closeDiscardUnsaved() }, [])
      const [rangeId, setRangeId] = React.useState('1m')
      const now = new Date()
      const [customFrom, setCustomFrom] = React.useState(localInputValue(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)))
      const [customTo, setCustomTo] = React.useState(localInputValue(now))
      const [data, setData] = React.useState({ status: 'idle', stats: null, error: null, actualSpend: null, actualModels: null })
      // 0.3.9:消耗总览分组——'model' 按模型(原样)/ 'session' 按会话窗口;
      // 按窗口时另取单次明细(含 sessionId)在前端分组,搜索框过滤窗口。
      const [groupBy, setGroupBy] = React.useState('model')
      const [sessionQ, setSessionQ] = React.useState('')
      const [sessionQApplied, setSessionQApplied] = React.useState('')
      const [entriesData, setEntriesData] = React.useState({ status: 'idle', entries: [] })
      // 范围按钮立即查询；自定义日期只改输入不请求，点「查询」才用最新日期重新请求。
      const [queryNonce, setQueryNonce] = React.useState(0)
      // 0.3.1:顶部导航栏切换「消耗统计 / 价格编辑 / 使用分析 / 设置」
      const [view, setView] = React.useState('stats')
      // 0.4.0-preview.3:页面切换方向(is-next / is-prev),驱动内容按导航方向滑入
      const [navMotion, setNavMotion] = React.useState('')
      const viewRef = React.useRef(view)
      React.useEffect(() => { viewRef.current = view }, [view])
      // 0.4.0-preview.3:周期编辑器从设置页进入独立全屏视图(只保留返回按钮)
      const [cycleEditorOpen, setCycleEditorOpen] = React.useState(false)
      // 0.3.4:Token Plan 提示「进入重置页 / 修改套餐」→ 跨组件视图切换
      const [external, setExternal] = React.useState(null)
      // 0.3.8 保存机制:设置页草稿登记表(子视图经 onDirty(id, dirty, save) 注册)。
      // ① 有未保存更改 → 贴设置页内容区左缘浮现大号圆形保存按钮;② 切换选项卡自动保存;
      // ③ 带着更改直接退出设置页 → 询问是否保留,超时默认保留(自动保存)。
      const saveCtl = React.useRef(new Map())
      const [, bumpDirtyTick] = React.useReducer((v) => v + 1, 0)
      const onChildDirty = React.useCallback((id, dirty, save) => {
        const map = saveCtl.current
        const prev = map.get(id)
        if (prev) {
          prev.save = save
          if (prev.dirty === !!dirty) return
          prev.dirty = !!dirty
        } else {
          map.set(id, { dirty: !!dirty, save })
        }
        bumpDirtyTick()
      }, [])
      const hasDirtyDrafts = () => {
        for (const s of saveCtl.current.values()) if (s.dirty) return true
        return false
      }
      // 唯一保存入口:只有左下角「保存更改」会调用这里。按登记顺序逐个 await,
      // 避免多个 updateConfig 并发返回时用较旧的配置快照覆盖较新的快照。
      const saveBusyRef = React.useRef(false)
      const saveAllDrafts = async () => {
        if (saveBusyRef.current) return
        saveBusyRef.current = true
        const entries = [...saveCtl.current.values()].filter((s) => s.dirty && typeof s.save === 'function')
        try {
          for (const s of entries) {
            try {
              await s.save()
            } catch (err) {
              console.error('[dsh-task-notice] 保存失败: ' + String(err && err.message ? err.message : err))
            }
          }
        } finally {
          saveBusyRef.current = false
        }
      }
      /** 有未保存草稿时先问是否放弃:继续编辑 / 放弃更改后才执行 proceed。 */
      const leaveWithDiscard = (proceed) => {
        confirmDiscardUnsaved(() => {
          saveCtl.current.clear()
          bumpDirtyTick()
          proceed()
        })
      }
      const goView = (next) => {
        // 记录切换方向:目标页在导航中的位置更靠后 → 从右侧滑入,反之从左侧
        const prevView = viewRef.current
        if (prevView !== next) {
          const fromIdx = pageDefs.findIndex((p) => p.id === prevView)
          const toIdx = pageDefs.findIndex((p) => p.id === next)
          setNavMotion(toIdx >= fromIdx ? 'is-next' : 'is-prev')
          viewRef.current = next
        }
        setCycleEditorOpen(false)
        try {
          const scroller = findScroller(sectionRef.current)
          if (scroller && typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: 0, behavior: 'auto' })
        } catch { /* ignore */ }
        setView(next)
        if (next !== 'analysis') setExternal(null)
      }
      // 切换选项卡不自动保存:有未保存草稿先确认是否放弃;无草稿直接切换。
      const switchView = (next) => {
        if (next !== viewRef.current && hasDirtyDrafts()) {
          leaveWithDiscard(() => goView(next))
          return
        }
        if (next !== viewRef.current) {
          // 清掉旧视图已保存条目的闭包,避免卸载后残留
          saveCtl.current.clear()
          bumpDirtyTick()
        }
        goView(next)
      }
      const requestClose = () => {
        if (typeof props.onClose !== 'function') return
        if (!hasDirtyDrafts()) { props.onClose(); return }
        leaveWithDiscard(() => props.onClose())
      }
      React.useEffect(() => {
        if (!isModal) return undefined
        const guard = { hasDirty: hasDirtyDrafts, requestClose }
        modalCloseGuard = guard
        return () => { if (modalCloseGuard === guard) modalCloseGuard = null }
      })
      // 有未保存草稿时 Esc 也只弹确认层。捕获阶段先于 useEscClose 的关闭处理;
      // preventDefault 后 useEscClose 会直接 return,不会把窗口关掉。
      React.useEffect(() => {
        if (!isModal) return undefined
        const onKey = (e) => {
          if (!e || e.key !== 'Escape' || e.defaultPrevented) return
          if (!hasDirtyDrafts()) return
          if (typeof e.preventDefault === 'function') e.preventDefault()
          requestClose()
        }
        window.addEventListener('keydown', onKey, true)
        return () => window.removeEventListener('keydown', onKey, true)
      })
      React.useEffect(() => {
        const onOpen = (e) => {
          const detail = e && e.detail
          if (detail === null || typeof detail !== 'object' || typeof detail.view !== 'string') return
          switchView(detail.view)
          // 只有明确跳转到「使用分析」并携带 Key 时才打开重置流程;跳到设置页的
          // 续费后引导绝不能在下一次进入分析页时被误当成重置请求。
          if (detail.view === 'analysis' && typeof detail.key === 'string' && detail.key !== '') setExternal({ key: detail.key, nonce: Date.now() })
        }
        window.addEventListener('dsh-task-notice:open-view', onOpen)
        return () => window.removeEventListener('dsh-task-notice:open-view', onOpen)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      // 清除账本后 +1,驱动统计 / 分析 / 价格编辑视图自动刷新
      const [clearVersion, setClearVersion] = React.useState(0)
      // 0.3.3:顶部导航 sticky 常驻页面顶部;往下滚动超过阈值后右侧出现回到顶部按钮
      const sectionRef = React.useRef(null)
      const workbenchRef = React.useRef(null)
      const pageHeadRef = React.useRef(null)
      const sectionDockRef = React.useRef(0)
      const sectionDockSyncRef = React.useRef(null)
      const sectionSnapAnchorRef = React.useRef(null)
      const sectionSnapTimerRef = React.useRef(null)
      const sectionSnapPendingRef = React.useRef(false)
      const sectionSnapScrolledRef = React.useRef(false)
      const [showTop, setShowTop] = React.useState(false)
      React.useEffect(() => {
        const root = sectionRef.current
        if (root === null) return
        const scroller = nearestScrollHost(root)
        const onScroll = () => {
          let top = 0
          try { top = scroller.scrollTop } catch { top = 0 }
          setShowTop(typeof top === 'number' ? top > 240 : false)
        }
        onScroll()
        scroller.addEventListener('scroll', onScroll, { passive: true })
        window.addEventListener('scroll', onScroll, { passive: true })
        return () => {
          scroller.removeEventListener('scroll', onScroll)
          window.removeEventListener('scroll', onScroll)
        }
      }, [])
      // 左侧品牌分隔线跟随右侧页头底边(说明换行时高度也会变化)。
      React.useLayoutEffect(() => {
        if (!isModal) return undefined
        const workbench = workbenchRef.current
        const head = pageHeadRef.current
        if (!workbench || !head || typeof head.getBoundingClientRect !== 'function') return undefined
        const sync = () => {
          const height = head.getBoundingClientRect().height
          if (height > 0) workbench.style.setProperty('--tn-head-height', height + 'px')
          const borderBottom = getComputedStyle(head).borderBottomWidth
          if (borderBottom) workbench.style.setProperty('--tn-head-border-bottom', borderBottom)
        }
        sync()
        let observer = null
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(sync)
          observer.observe(head)
        }
        window.addEventListener('resize', sync)
        return () => {
          if (observer) observer.disconnect()
          window.removeEventListener('resize', sync)
          workbench.style.removeProperty('--tn-head-height')
          workbench.style.removeProperty('--tn-head-border-bottom')
        }
      }, [isModal, view, cycleEditorOpen])
      // 0.3.8:悬浮保存按钮位置——贴着设置页内容区(卡片范围)左缘,随滚动/窗口变化跟随
      const [fabPos, setFabPos] = React.useState(null)
      React.useEffect(() => {
        if (isModal) return undefined
        let raf = 0
        const measure = () => {
          const root = sectionRef.current
          if (root === null || typeof root.getBoundingClientRect !== 'function') return
          try {
            const r = root.getBoundingClientRect()
            const vh = (typeof window !== 'undefined' && Number.isFinite(window.innerHeight)) ? window.innerHeight : 800
            const left = Math.max(10, r.left - 66)
            const top = Math.max(64, Math.min(r.top + 96, vh - 84))
            // 滚动时位置常常不变:相同数值不制造新对象,避免整棵 StatsSection 每帧重渲染。
            setFabPos((prev) => (prev !== null && prev.left === left && prev.top === top ? prev : { left, top }))
          } catch { /* ignore */ }
        }
        const scheduleMeasure = () => {
          if (typeof requestAnimationFrame !== 'function') { measure(); return }
          if (raf !== 0) return
          raf = requestAnimationFrame(() => { raf = 0; measure() })
        }
        measure()
        let fabScroller = null
        try { fabScroller = findScroller(sectionRef.current) } catch { fabScroller = null }
        if (fabScroller) fabScroller.addEventListener('scroll', scheduleMeasure, { passive: true })
        window.addEventListener('scroll', scheduleMeasure, { passive: true })
        window.addEventListener('resize', measure)
        return () => {
          if (raf !== 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf)
          if (fabScroller) fabScroller.removeEventListener('scroll', scheduleMeasure)
          window.removeEventListener('scroll', scheduleMeasure)
          window.removeEventListener('resize', measure)
        }
      }, [isModal])
      const scrollToTop = () => {
        const root = sectionRef.current
        if (root === null) return
        try { findScroller(root).scrollTo({ top: 0, behavior: 'smooth' }) } catch { /* ignore */ }
      }


      const computeRange = (id) => {
        return rangeBounds(id, customFrom, customTo, Date.now())
      }

      const statsReq = React.useRef(0)
      const load = React.useCallback(async (id) => {
        const seq = ++statsReq.current
        const { fromMs, toMs } = computeRange(id)
        setData({ status: 'loading', stats: null, error: null, actualSpend: null, actualModels: null })
        const analysisPromise = Promise.resolve()
          .then(() => api.getUsageAnalysis(fromMs, toMs))
          .then((res) => (res !== null && typeof res === 'object' && res.ok === true) ? res.value : null)
          .catch(() => null)
        try {
          const result = await api.getUsageStats(fromMs, toMs)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          if (seq !== statsReq.current) return
          setData({ status: 'ready', stats: result.value, error: null, actualSpend: null, actualModels: null })
          void analysisPromise.then((analysisValue) => {
            if (analysisValue === null || seq !== statsReq.current) return
            const actualSpend = actualTotalOfAnalysis(analysisValue)
            const actualModels = (analysisValue !== null && typeof analysisValue === 'object' && Array.isArray(analysisValue.models)) ? analysisValue.models : []
            setData((prev) => (prev.status === 'ready' && prev.stats === result.value ? { ...prev, actualSpend, actualModels } : prev))
          })
        } catch (error) {
          if (seq !== statsReq.current) return
          setData({ status: 'error', stats: null, error: String(error && error.message ? error.message : error), actualSpend: null, actualModels: null })
        }
      }, [customFrom, customTo])

      React.useEffect(() => {
        void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rangeId, queryNonce])

      // 0.3.9:按窗口消耗——按当前时间范围拉取单次明细(含 sessionId),前端分组
      React.useEffect(() => {
        if (view !== 'stats' || groupBy !== 'session') return
        let cancelled = false
        setEntriesData({ status: 'loading', entries: [] })
        const { fromMs, toMs } = computeRange(rangeId)
        void (async () => {
          try {
            const er = await api.getUsageEntries(fromMs, toMs)
            if (cancelled) return
            const entries = (er !== null && typeof er === 'object' && er.ok === true && er.value && Array.isArray(er.value.entries)) ? er.value.entries : []
            setEntriesData({ status: 'ready', entries })
          } catch (error) {
            if (!cancelled) setEntriesData({ status: 'error', entries: [], error: String(error && error.message ? error.message : error) })
          }
        })()
        return () => { cancelled = true }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [view, groupBy, rangeId, queryNonce])

      // 清除记录数据后(设置页)自动重查统计
      React.useEffect(() => {
        if (clearVersion > 0) void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [clearVersion])

      // 价格/套餐/峰谷配置变化后(价格编辑页保存)立即按新价格重算金额
      // 0.3.14 性能:签名用 useMemo,避免每次输入/悬停重渲染都 JSON.stringify 配置
      const priceSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      React.useEffect(() => {
        if (data.status === 'ready' && priceSignature !== '') void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [priceSignature])

      const health = snap.health
      const stats = data.stats
      const actualMaps = React.useMemo(() => actualSpendMapsOf(data.actualModels), [data.actualModels])
      const rows = (stats && Array.isArray(stats.keys)) ? stats.keys : []
      const catalog = snap.catalog // 0.3.7:模型显示名来源(全局模型设置优先,官方目录兜底)
      const modelNames = React.useMemo(
        () => modelNameIndexOf(snap.config && snap.config.providers),
        [snap.config && snap.config.providers],
      )
      // 跨 Key 的按模型总览:把每个 Key 行内的 models 明细按「模型名」聚合为一行,
      // 与价格编辑页「同一模型只有一行价格」、使用分析饼图的口径保持一致:
      // 同一模型名无论出现在哪个 Key / 提供商下都合并展示,不同版本(不同模型名)
      // 各占一行(价格互不影响)。按 Key 表仍严格按 Key 归集该 Key 自己的模型明细。
      const modelRows = React.useMemo(() => {
        const modelMap = new Map()
        for (const row of rows) {
          const models = Array.isArray(row.models) ? row.models : []
          for (const m of models) {
            const name = (m && typeof m.model === 'string' && m.model !== '') ? m.model : 'unknown'
            let agg = modelMap.get(name)
            if (agg === undefined) {
              agg = { label: name, model: name, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, cost: 0 }
              modelMap.set(name, agg)
            }
            agg.calls += m.calls
            agg.cacheIn += m.cacheIn
            agg.cacheOut += m.cacheOut
            agg.output += m.output
            agg.cacheWrite += m.cacheWrite
            agg.reasoning += m.reasoning
            agg.cost += m.cost || 0
          }
        }
        return [...modelMap.values()].sort((a, b) =>
          (b.cacheIn + b.cacheOut + b.output + b.cacheWrite + b.reasoning) - (a.cacheIn + a.cacheOut + a.output + a.cacheWrite + a.reasoning))
      }, [rows])

      // 0.3.9:按会话窗口分组——主行 = 窗口汇总,展开的二级 = 模型消耗占比饼图,
      // 三级 = 该窗口的调用记录(0.3.9);搜索(窗口名称 / ID / 模型 / 提供商)。
      const sessionTotalOf = (r) => r.cacheIn + r.cacheOut + r.output + r.cacheWrite + r.reasoning
      // 0.3.9:窗口显示名 = 前端会话列表的标题(会话名称,无标题回退工作目录名);
      // 旧宿主或取不到时回退短 ID。渲染期读快照,不订阅(列表活动频繁,避免无谓重渲染)。
      const sessionNameOfSafe = (sid) => (typeof api.sessionNameOf === 'function' ? api.sessionNameOf(sid) : null)
      // 0.3.14 性能:明细分组只随明细数据变化;输入搜索词 / 悬停展开等交互重渲染时
      // 不重新遍历全量调用记录(大时间范围下可达数千条)。
      const sessionMap = React.useMemo(() => {
        const map = new Map()
        for (const e of entriesData.entries) {
          const sid = (e !== null && typeof e === 'object' && typeof e.sessionId === 'string' && e.sessionId !== '') ? e.sessionId : 'unknown'
          let row = map.get(sid)
          if (row === undefined) {
            row = { sid, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, cost: 0, first: 0, last: 0, records: [], sortedRecords: [] }
            map.set(sid, row)
          }
          const at = (typeof e.at === 'number') ? e.at : 0
          row.calls += 1
          row.cacheIn += e.cacheIn ?? 0
          row.cacheOut += e.cacheOut ?? 0
          row.output += e.output ?? 0
          row.cacheWrite += e.cacheWrite ?? 0
          row.reasoning += e.reasoning ?? 0
          row.cost += e.cost ?? 0
          row.first = row.first === 0 || (at > 0 && at < row.first) ? (at || row.first) : row.first
          row.last = Math.max(row.last, at)
          row.records.push(e)
        }
        for (const row of map.values()) {
          row.sortedRecords = row.records.length > 1
            ? row.records.slice().sort((a, b) => (a.at ?? 0) - (b.at ?? 0))
            : row.records
        }
        return map
      }, [entriesData.entries])
      const sortedSessionRows = React.useMemo(() => [...sessionMap.values()].sort((a, b) => sessionTotalOf(b) - sessionTotalOf(a)), [sessionMap])
      const sessionRows = React.useMemo(() => {
        const q = sessionQApplied.trim().toLowerCase()
        if (q === '') return sortedSessionRows
        return sortedSessionRows.filter((r) =>
            r.sid.toLowerCase().includes(q) ||
            String(sessionNameOfSafe(r.sid) || '').toLowerCase().includes(q) ||
            r.records.some((m) =>
              (typeof m.model === 'string' && m.model.toLowerCase().includes(q)) ||
              (typeof m.provider === 'string' && m.provider.toLowerCase().includes(q)) ||
              (typeof m.providerName === 'string' && m.providerName.toLowerCase().includes(q)) ||
              (typeof m.key === 'string' && m.key.toLowerCase().includes(q))))
      }, [sortedSessionRows, sessionQApplied, api])
      const modelTotals = React.useMemo(() => modelRows.reduce((a, m) => ({
        calls: a.calls + m.calls,
        cacheIn: a.cacheIn + m.cacheIn,
        cacheOut: a.cacheOut + m.cacheOut,
        output: a.output + m.output,
        total: a.total + m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning,
        cost: a.cost + (m.cost || 0),
      }), { calls: 0, cacheIn: 0, cacheOut: 0, output: 0, total: 0, cost: 0 }), [modelRows])
      const sessionTotals = React.useMemo(() => sessionRows.reduce((a, r) => ({
        calls: a.calls + r.calls,
        cacheIn: a.cacheIn + r.cacheIn,
        cacheOut: a.cacheOut + r.cacheOut,
        output: a.output + r.output,
        total: a.total + sessionTotalOf(r),
        cost: a.cost + (r.cost || 0),
      }), { calls: 0, cacheIn: 0, cacheOut: 0, output: 0, total: 0, cost: 0 }), [sessionRows])

      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'

      // 0.3.9:单个会话窗口行(主行 = 窗口汇总;展开的二级 = 模型消耗占比饼图,
      // 三级 = 该窗口涉及的调用记录;0.3.9)
      const sessionRecordEl = (m, i) => el('div', { className: 'tn-model-row', key: i },
        fmtDateTime(m.at) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider) +
        ' (' + (m.providerName || m.provider || m.key || '—') + ') · ' +
        t('cacheIn') + ' ' + fmt(m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(m.cacheOut) + ' · ' +
        t('output') + ' ' + fmt(m.output) + ' · ' + fmtMoney(m.cost, currency))
      const sessionRowEl = (row) => {
        const displayName = sessionNameOfSafe(row.sid) || sessionLabelOf(row.sid)
        const total = sessionTotalOf(row)
        const cells = [
          el('td', { key: 'main' },
            el('div', { 'data-tn-tip': row.sid }, displayName),
            row.first > 0
              ? el('div', { className: 'tn-model-row' }, fmtDateTime(row.first) + ' ~ ' + fmtDateTime(row.last))
              : null,
            el('details', null,
              el('summary', null, t('sessionPieTitle') + ' · ' + fmtMoney(row.cost, currency)),
              el(SessionPie, { records: row.records, currency, catalog, names: modelNames }),
              el('details', { className: 'tn-records-l3' },
                el('summary', null, t('sessionRecords') + ' (' + fmt(row.calls) + ')'),
                (row.sortedRecords || row.records).map(sessionRecordEl)))),
          el('td', { key: 'calls', className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
          el('td', { key: 'cacheIn', className: 'num', 'data-tn-tip': fmtExact(row.cacheIn) }, fmt(row.cacheIn)),
          el('td', { key: 'cacheOut', className: 'num', 'data-tn-tip': fmtExact(row.cacheOut) }, fmt(row.cacheOut)),
          el('td', { key: 'output', className: 'num', 'data-tn-tip': fmtExact(row.output) }, fmt(row.output)),
          el('td', { key: 'total', className: 'num', 'data-tn-tip': fmtExact(total) }, fmt(total)),
          el('td', { key: 'cost', className: 'num', 'data-tn-tip': fmtExact(row.cost) }, fmtMoney(row.cost, currency)),
        ]
        return el('tr', { key: row.sid }, cells)
      }

      const pageDefs = [
        { id: 'today', titleKey: 'todayTab', descKey: 'todayHint', descVars: { date: fmtDateLocal(Date.now()) } },
        { id: 'stats', titleKey: 'usageStatsTab', descKey: 'statsPageHint' },
        { id: 'analysis', titleKey: 'analysisTab', descKey: 'analysisHint' },
        { id: 'pricing', titleKey: 'pricePageTitle', descKey: 'pricePageHint' },
        { id: 'tools', titleKey: 'toolboxTab', descKey: 'toolboxHint' },
        { id: 'notifications', titleKey: 'notificationsTab', descKey: 'notificationsPageHint' },
        { id: 'tokenplan', titleKey: 'tokenPlanTab', descKey: 'tokenPlanPageHint' },
        { id: 'settings', titleKey: 'settingsTab', descKey: 'settingsPageHint' },
      ]
      const pageIdx = Math.max(0, pageDefs.findIndex((p) => p.id === view))
      const activePage = pageDefs[pageIdx]
      const cycleEditorActive = view === 'tokenplan' && cycleEditorOpen
      const dirtyNow = hasDirtyDrafts()
      const saveIcon = el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' },
        el('path', { d: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z' }),
        el('polyline', { points: '17 21 17 13 7 13 7 21' }),
        el('polyline', { points: '7 3 7 8 15 8' }))
      const modalSave = el('button', {
        type: 'button',
        className: 'tn-save-btn',
        'data-tn-tip': t('saveFab'),
        disabled: !dirtyNow,
        onClick: () => { if (dirtyNow) saveAllDrafts() },
      }, saveIcon, el('span', null, t('saveFab')))
      const embedFab = dirtyNow && fabPos
        ? el('button', { className: 'tn-save-fab', style: { left: fabPos.left + 'px', top: fabPos.top + 'px' }, 'data-tn-tip': t('saveFab'), 'aria-label': t('saveFab'), onClick: () => { saveAllDrafts() } }, saveIcon)
        : null
      const topButton = showTop && !cycleEditorActive
        ? el('button', { className: 'tn-top-btn', onClick: () => scrollToTop(), 'data-tn-tip': t('backToTop'), 'aria-label': t('backToTop') },
          el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.5, strokeLinecap: 'round', strokeLinejoin: 'round' },
            el('path', { d: 'M12 19V5' }),
            el('path', { d: 'M5 12l7-7 7 7' })))
        : null
      const healthAlert = (health && health.enabled === false)
        ? el('div', { className: 'tn-health' },
          el('div', { className: 'tn-health-title' }, t('disabledTitle')),
          el('div', { className: 'tn-health-reason' }, t('disabledReasons')),
          (Array.isArray(health.reasons) ? health.reasons : []).map((r, i) =>
            el('div', { className: 'tn-health-reason', key: i }, '· ' + (r.message || r.code))),
          el('div', { className: 'tn-health-meta' }, t('versionInfo', { dsh: health.dshVersion, plugin: health.pluginVersion, node: health.nodeVersion })))
        : (snap.status === 'error' && snap.error
          ? el('div', { className: 'tn-health' },
            el('div', { className: 'tn-health-title' }, t('connError', { error: String(snap.error) })),
            el('button', { className: 'tn-retry', onClick: () => { void api.reload() } }, t('retry')))
          : null)
      // key=view:每次切页重新挂载页头,触发进入动画(周期编辑器开关不影响 view,不会误触发)
      // 弹窗态且无告警时,页头在各页吸顶不动;告警出现时不启用滚动固定,避免高度变化造成漂移。
      const pinChrome = isModal && healthAlert === null
      const pageHead = cycleEditorActive ? null : el('header', { className: 'tn-page-head tn-head-enter' + (pinChrome ? ' tn-today-sticky-head' : ''), key: 'head:' + view, ref: pageHeadRef },
        el('div', { className: 'tn-page-heading' },
          el('h2', { className: 'tn-page-title' }, t(activePage.titleKey)),
          activePage.descKey ? el('p', { className: 'tn-page-desc' }, t(activePage.descKey, activePage.descVars)) : null),
        el('span', { className: 'tn-page-count', 'aria-hidden': 'true' },
          el('b', null, String(pageIdx + 1).padStart(2, '0')),
          el('span', null, '/ ' + String(pageDefs.length).padStart(2, '0'))))
      const navButton = (p, i) => el('button', {
        type: 'button',
        key: p.id,
        className: 'tn-nav-item' + (view === p.id ? ' active' : ''),
        'aria-current': view === p.id ? 'page' : undefined,
        onClick: () => switchView(p.id),
      },
        navGlyph(p.id),
        el('span', { className: 'tn-nav-item-label' }, t(p.titleKey)))
      const railOff = !!(health && health.enabled === false) || snap.status === 'error'
      const railStatus = snap.status === 'error' ? t('statusError') : ((health && health.enabled === false) ? t('disabledTitle') : t('statusOk'))
      const pluginVersion = (health && health.pluginVersion) ? 'v' + health.pluginVersion : ''

      const content = view === 'today'
        ? el(TodaySection, { hooks: props.hooks, api, clearVersion, stickyTop: pinChrome && view === 'today' })
        : view === 'pricing'
          ? el(PricingSection, { hooks: props.hooks, api, clearVersion, onDirty: onChildDirty })
          : view === 'analysis'
            ? el(AnalysisSection, { hooks: props.hooks, api, clearVersion, externalReset: external, stickyTop: pinChrome })
            : view === 'tools'
              ? el(ToolboxSection, { hooks: props.hooks, api, onDirty: onChildDirty })
              : view === 'notifications'
                ? el(NotificationsSection, { hooks: props.hooks, api, onDirty: onChildDirty, stickyTop: pinChrome })
                : view === 'tokenplan'
                  ? el(TokenPlanPage, { hooks: props.hooks, api, onDirty: onChildDirty, cycleEditorOpen, onCycleEditorChange: setCycleEditorOpen })
                : view === 'settings'
                ? el(SettingsSection, { hooks: props.hooks, api, onCleared: () => setClearVersion((v) => v + 1), onDirty: onChildDirty })
            : el('div', { className: 'tn-stats-body' },
              el('div', { className: 'tn-view-top' + (pinChrome ? ' tn-sticky-view-top' : '') },
                // 先选范围，再看结果：范围条放在数字之前。
                el('div', { className: 'tn-toolbar tn-filterbar' },
                RANGES.map((range) =>
                  el('button', {
                    className: 'tn-chip' + (rangeId === range.id ? ' active' : ''),
                    key: range.id,
                    onClick: () => setRangeId(range.id),
                  }, t(range.key))),
                el('button', { className: 'tn-btn tn-query-btn', onClick: () => setQueryNonce((n) => n + 1) }, t('query'))),
              rangeId === 'custom'
                ? el('div', { className: 'tn-custom' },
                  el('label', { className: 'tn-hint' }, t('customFrom')),
                  el('input', { className: 'tn-input', type: 'datetime-local', value: customFrom, onChange: (e) => setCustomFrom(e.target.value) }),
                  el('label', { className: 'tn-hint' }, t('customTo')),
                  el('input', { className: 'tn-input', type: 'datetime-local', value: customTo, onChange: (e) => setCustomTo(e.target.value) }))
                : null,
                // 汇总数字合为一条指标带：总消耗与花费用色块强调。
                el('div', { className: 'tn-metrics tn-metrics-6' },
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statTokens')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('statCalls')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.calls) : '—')),
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statCacheIn')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheIn) : '—')),
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statCacheOut')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheOut) : '—')),
                el('div', { className: 'tn-card' },
                  tokenMetricLabel(t('statOutput')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.output) : '—')),
                el('div', { className: 'tn-card' },
                    el('p', { className: 'tn-card-label' }, t('costChip')),
                    el('div', { className: 'tn-card-value' }, stats ? money(stats.totals.cost, currency) : '—'),
                    typeof data.actualSpend === 'number'
                      ? el('div', { className: 'tn-card-sub', 'data-tn-tip': t('actualSpendHint') }, t('realSpendLabel') + ' ', money(data.actualSpend, currency))
                      : null))),
              (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
              data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load(rangeId) } }, t('retry'))) : null,
              data.status === 'ready' && rows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
              data.status === 'ready' && rows.length > 0
                ? el('section', { className: 'tn-block' },
                  el('div', { className: 'tn-block-head' }, el('h3', { className: 'tn-block-title' }, t('byKeyTitle'))),
                  el('div', { className: 'tn-table-wrap' },
                    el('table', { className: 'tn-table' },
                      el('thead', null,
                        el('tr', null,
                          el('th', null, t('key')),
                          el('th', null, t('provider')),
                          el('th', { className: 'num' }, t('calls')),
                          el('th', { className: 'num' }, t('cacheIn')),
                          el('th', { className: 'num' }, t('cacheOut')),
                          el('th', { className: 'num' }, t('output')),
                          el('th', { className: 'num' }, t('total')),
                          el('th', { className: 'num' }, t('money')))),
                      el('tbody', null,
                        rows.map((row) => {
                          const total = row.cacheIn + row.cacheOut + row.output + row.cacheWrite + row.reasoning
                          const label = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                          return el('tr', { key: row.key },
                            el('td', null,
                              el('div', null, label.main),
                              label.sub ? el('div', { className: 'tn-model-row' }, label.sub) : null,
                              el('details', null,
                                el('summary', null, t('modelsTitle')),
                                (Array.isArray(row.models) ? row.models : []).map((m) =>
                                  el('div', { className: 'tn-model-row', key: m.model }, el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames, m.provider || row.key)), ': ' + fmt(m.calls) + ' ' + t('calls') + ' · ' + t('cacheIn') + ' ' + fmt(m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(m.cacheOut) + ' · ' + t('output') + ' ' + fmt(m.output))))),
                            el('td', null, row.keyEnv || row.provider || '—'),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cacheIn) }, fmt(row.cacheIn)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cacheOut) }, fmt(row.cacheOut)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.output) }, fmt(row.output)),
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(total) }, fmt(total)),
                            amountCell(row.cost, actualMaps.byKey.get(row.key), currency))
                        }),
                        el('tr', { className: 'tn-row-total' },
                          el('td', null, t('total')),
                          el('td', null, ''),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.calls) }, fmt(stats.calls)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheIn) }, fmt(stats.totals.cacheIn)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheOut) }, fmt(stats.totals.cacheOut)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.output) }, fmt(stats.totals.output)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning) }, fmt(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning)),
                          amountCell(stats.totals.cost, data.actualSpend, currency))))))
                : null,
              // 消耗总览(0.3.9):「按模型消耗」/「按窗口消耗」并排切换，表格不再包住标题。
              data.status === 'ready' && (groupBy === 'session' || modelRows.length > 0)
                ? el('section', { className: 'tn-block' },
                  el('div', { className: 'tn-block-head' },
                    el('div', { className: 'tn-block-heading' },
                      el('h3', { className: 'tn-block-title' }, t('statsOverviewTitle')),
                      helpEl(t('modelOverviewNote'))),
                    el('div', { className: 'tn-seg' },
                      el('button', { className: 'tn-chip' + (groupBy === 'model' ? ' active' : ''), onClick: () => setGroupBy('model') }, t('modelUsageTitle')),
                      el('button', { className: 'tn-chip' + (groupBy === 'session' ? ' active' : ''), onClick: () => setGroupBy('session') }, t('sessionUsageTitle')))),
                  groupBy === 'model'
                    ? [
                      el('div', { className: 'tn-table-wrap', key: 'overview-model' },
                        el('table', { className: 'tn-table' },
                          el('thead', null,
                            el('tr', null,
                              el('th', null, t('modelColumn')),
                              el('th', { className: 'num' }, t('calls')),
                              el('th', { className: 'num' }, t('cacheIn')),
                              el('th', { className: 'num' }, t('cacheOut')),
                              el('th', { className: 'num' }, t('output')),
                              el('th', { className: 'num' }, t('total')),
                              el('th', { className: 'num' }, t('money')))),
                          el('tbody', null,
                            modelRows.map((m) => el('tr', { key: m.label },
                              el('td', null, el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.calls) }, fmt(m.calls)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn) }, fmt(m.cacheIn)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheOut) }, fmt(m.cacheOut)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.output) }, fmt(m.output)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning) }, fmt(m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning)),
                              amountCell(m.cost, actualMaps.byModel.get(m.model), currency))),
                            el('tr', { className: 'tn-row-total' },
                              el('td', null, t('total')),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.calls) }, fmt(modelTotals.calls)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.cacheIn) }, fmt(modelTotals.cacheIn)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.cacheOut) }, fmt(modelTotals.cacheOut)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.output) }, fmt(modelTotals.output)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelTotals.total) }, fmt(modelTotals.total)),
                              amountCell(modelTotals.cost, data.actualSpend, currency)))))
                    ]
                    : [
                      // 按窗口消耗:搜索(窗口 ID / 模型 / 提供商)+ 主行=窗口汇总,次级=该窗口的调用记录
                      el('div', { key: 'overview-session', className: 'tn-toolbar', style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
                        el('input', {
                          className: 'tn-input', type: 'text', style: { maxWidth: '320px' },
                          placeholder: t('sessionSearchPlaceholder'), value: sessionQ,
                          onChange: (e) => setSessionQ(e.target.value),
                          onKeyDown: (e) => { if (e && e.key === 'Enter') setSessionQApplied(sessionQ) },
                        }),
                        el('button', { className: 'tn-btn', onClick: () => setSessionQApplied(sessionQ) }, t('query')),
                        sessionQApplied !== ''
                          ? el('button', { className: 'tn-btn', onClick: () => { setSessionQ(''); setSessionQApplied('') } }, '×')
                          : null),
                      entriesData.status === 'loading' ? el('div', { className: 'tn-empty' }, t('loading')) : null,
                      entriesData.status === 'error' ? el('div', { className: 'tn-err' }, t('error', { error: entriesData.error })) : null,
                      entriesData.status === 'ready' && sessionRows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
                      entriesData.status === 'ready' && sessionRows.length > 0
                        ? el('div', { className: 'tn-table-wrap' },
                          el('table', { className: 'tn-table' },
                            el('thead', null,
                              el('tr', null,
                                el('th', null, t('sessionColumn')),
                                el('th', { className: 'num' }, t('calls')),
                                el('th', { className: 'num' }, t('cacheIn')),
                                el('th', { className: 'num' }, t('cacheOut')),
                                el('th', { className: 'num' }, t('output')),
                                el('th', { className: 'num' }, t('total')),
                                el('th', { className: 'num' }, t('money')))),
                            el('tbody', null,
                              sessionRows.map((row) => sessionRowEl(row)),
                              el('tr', { className: 'tn-row-total' },
                                el('td', null, t('total')),
                                el('td', { className: 'num' }, fmt(sessionTotals.calls)),
                                el('td', { className: 'num' }, fmt(sessionTotals.cacheIn)),
                                el('td', { className: 'num' }, fmt(sessionTotals.cacheOut)),
                                el('td', { className: 'num' }, fmt(sessionTotals.output)),
                                el('td', { className: 'num' }, fmt(sessionTotals.total)),
                                el('td', { className: 'num' }, fmtMoney(sessionTotals.cost, currency))))))
                        : null,
                    ])
                : null,
              helpEl(t('note')))

      // 0.4.0-preview.3:页面内容随导航方向滑入;key=view 让切换后的新内容重新挂载再播放动画。
      // 注意不要把 cycleEditorOpen 放进 key:设置页子树必须保持挂载,草稿才不会丢。
      // 各页共用同一套“固定区下沿”：量出页头 / 筛选条 / 指标带的下沿，供分节标题吸顶、遮挡层与滚轮轻吸附使用。
      // 观察整块内容并合并到下一帧，只在数值变化时写 CSS 变量，避免滚动或布局量测抖动。
      React.useLayoutEffect(() => {
        if (!pinChrome) return undefined
        const root = sectionRef.current
        if (!root) return undefined
        const scroller = nearestScrollHost(root)
        if (!scroller) return undefined
        let raf = 0
        let lastTop = -1
        const measure = () => {
          raf = 0
          const scRect = scroller.getBoundingClientRect()
          let bottom = scRect.top
          for (const node of root.querySelectorAll('.tn-page-head.tn-today-sticky-head,.tn-sticky-view-top,.tn-today-sticky-metrics')) {
            const rect = node.getBoundingClientRect()
            if (rect.height <= 0) continue
            let nodeBottom = rect.bottom
            if (node.classList.contains('tn-today-sticky-head')) {
              const after = getComputedStyle(node, '::after')
              const afterTop = parseFloat(after.top)
              const afterHeight = parseFloat(after.height)
              if (Number.isFinite(afterTop) && Number.isFinite(afterHeight)) nodeBottom = Math.max(nodeBottom, rect.top + afterTop + afterHeight)
            }
            if (nodeBottom > bottom) bottom = nodeBottom
          }
          const dock = Math.max(0, Math.round((bottom - scRect.top) * 100) / 100)
          if (Math.abs(dock - lastTop) >= 0.25) {
            lastTop = dock
            sectionDockRef.current = dock
            scroller.style.setProperty('--tn-section-dock-top', dock + 'px')
            scroller.style.scrollPaddingTop = dock + 'px'
          }
          if (typeof sectionDockSyncRef.current === 'function') sectionDockSyncRef.current()
        }
        const schedule = () => {
          if (raf === 0) raf = requestAnimationFrame(measure)
        }
        measure()
        let observer = null
        if (typeof ResizeObserver === 'function') {
          observer = new ResizeObserver(schedule)
          observer.observe(root)
        }
        window.addEventListener('resize', schedule)
        return () => {
          if (raf !== 0) cancelAnimationFrame(raf)
          if (observer) observer.disconnect()
          window.removeEventListener('resize', schedule)
          sectionDockRef.current = 0
          scroller.style.removeProperty('--tn-section-dock-top')
          scroller.style.removeProperty('scroll-padding-top')
        }
      }, [isModal, pinChrome, view, cycleEditorOpen])

      // 所有带 .tn-block-head 的页面共用滚轮轻吸附。滚轮事件先让页面自己的逻辑（如分析页首次压缩）
      // 执行完，再在微任务里确认事件没有被禁用，才进入等待；滚动中持续顺延，停下后按 2:1 窗口吸附。
      React.useEffect(() => {
        if (!pinChrome) return undefined
        const root = sectionRef.current
        if (!root) return undefined
        const scroller = nearestScrollHost(root)
        if (!scroller) return undefined
        sectionSnapAnchorRef.current = 0
        sectionSnapPendingRef.current = false
        const settle = () => {
          sectionSnapPendingRef.current = false
          const current = Number(scroller.scrollTop) || 0
          if (current <= 1) { sectionSnapAnchorRef.current = 0; return }
          if (!sectionSnapScrolledRef.current) return
          const scRect = scroller.getBoundingClientRect()
          const edge = scRect.top + sectionDockRef.current
          const targets = [0]
          for (const wrap of root.querySelectorAll('.tn-block,.tn-price-page,.tn-today-body>.tn-spotlight')) {
            const box = wrap.getBoundingClientRect()
            if (box.height <= 0) continue
            let hasHead = false
            for (const child of wrap.children) if (child.classList && child.classList.contains('tn-block-head')) { hasHead = true; break }
            if (!hasHead) continue
            const style = getComputedStyle(wrap)
            const inset = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0)
            const target = current + box.top + inset - edge
            if (Number.isFinite(target)) targets.push(target)
          }
          targets.sort((a, b) => a - b)
          const candidate = wheelSnapTarget(current, targets, sectionSnapAnchorRef.current)
          if (candidate === null) return
          sectionSnapAnchorRef.current = candidate
          const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
          try {
            scroller.scrollTo({ top: Math.max(0, Math.ceil(candidate)), behavior: reduced ? 'auto' : 'smooth' })
          } catch { /* ignore */ }
        }
        const scheduleSnap = () => {
          if (sectionSnapTimerRef.current !== null) clearTimeout(sectionSnapTimerRef.current)
          sectionSnapTimerRef.current = setTimeout(() => {
            sectionSnapTimerRef.current = null
            settle()
          }, 120)
        }
        const onWheel = (e) => {
          if ((Number(e.deltaY) || 0) === 0 || e.ctrlKey || e.metaKey) return
          const arm = () => {
            if (e.defaultPrevented) return
            sectionSnapScrolledRef.current = false
            sectionSnapPendingRef.current = true
            scheduleSnap()
          }
          if (typeof queueMicrotask === 'function') queueMicrotask(arm)
          else setTimeout(arm, 0)
        }
        let dockRaf = 0
        const onScroll = () => {
          if ((Number(scroller.scrollTop) || 0) <= 0) sectionSnapAnchorRef.current = 0
          if (dockRaf === 0) dockRaf = requestAnimationFrame(syncDockedHeads)
          if (sectionSnapPendingRef.current) {
            sectionSnapScrolledRef.current = true
            scheduleSnap()
          }
        }
        const syncDockedHeads = () => {
          dockRaf = 0
          const scTop = scroller.getBoundingClientRect().top
          const edge = scTop + sectionDockRef.current
          const heads = [...root.querySelectorAll('.tn-block-head')]
          const states = heads.map((head) => {
            const rect = head.getBoundingClientRect()
            return rect.height > 0 && rect.top <= edge + 0.5 && rect.bottom > scTop + 1
          })
          for (let i = 0; i < heads.length; i += 1) {
            heads[i].classList.toggle('is-docked', states[i])
          }
        }
        const scheduleDockedHeads = () => {
          if (dockRaf === 0) dockRaf = requestAnimationFrame(syncDockedHeads)
        }
        sectionDockSyncRef.current = scheduleDockedHeads
        syncDockedHeads()
        scroller.addEventListener('wheel', onWheel, { passive: true })
        scroller.addEventListener('scroll', onScroll, { passive: true })
        return () => {
          if (sectionDockSyncRef.current === scheduleDockedHeads) sectionDockSyncRef.current = null
          if (dockRaf !== 0) cancelAnimationFrame(dockRaf)
          scroller.removeEventListener('wheel', onWheel)
          scroller.removeEventListener('scroll', onScroll)
          for (const head of root.querySelectorAll('.tn-block-head.is-docked')) head.classList.remove('is-docked')
          if (sectionSnapTimerRef.current !== null) {
            clearTimeout(sectionSnapTimerRef.current)
            sectionSnapTimerRef.current = null
          }
          sectionSnapAnchorRef.current = null
          sectionSnapPendingRef.current = false
        }
      }, [isModal, pinChrome, view])

      const viewStage = el('div', { className: 'tn-view-stage' + (navMotion !== '' ? ' ' + navMotion : '') + (pinChrome ? ' tn-dock-sections' : ''), key: view }, content)

      if (isModal) {
        return el('div', { className: 'tn-workbench', ref: workbenchRef },
          el('aside', { className: 'tn-rail' },
            el('div', { className: 'tn-rail-brand' },
              el('p', { className: 'tn-rail-kicker' }, t('windowKicker')),
              el('strong', { className: 'tn-rail-title' }, t('sectionLabel'))),
            el('nav', { className: 'tn-nav', 'aria-label': t('sectionLabel') },
              el('span', { className: 'tn-nav-label' }, t('navExplore')),
              pageDefs.slice(0, 3).map((p, i) => navButton(p, i)),
              el('span', { className: 'tn-nav-label' }, t('navManage')),
              pageDefs.slice(3).map((p, i) => navButton(p, i + 3))),
            el('div', { className: 'tn-rail-foot' },
              modalSave,
              el('div', { className: 'tn-rail-status' },
                el('span', { className: 'tn-rail-status-mark' + (railOff ? ' off' : ''), 'aria-hidden': 'true' }),
                el('span', null, railStatus),
                pluginVersion ? el('span', { className: 'tn-rail-version' }, pluginVersion) : null),
              el('button', {
                type: 'button', className: 'tn-exit-btn', 'data-tn-tip': t('exitTitle'), 'aria-label': t('exitTitle'), onClick: requestClose, autoFocus: true,
              },
                el('span', { className: 'tn-exit-label' }, t('exitButton')),
                el('kbd', { className: 'tn-exit-key', 'aria-hidden': 'true' }, 'ESC')))),
          el('main', { className: 'tn-main' },
            el('div', { className: 'tn-window-body' + (view === 'analysis' ? ' tn-window-body-analysis' : '') },
              el('div', { className: 'tn-content', ref: sectionRef },
                pageHead,
                cycleEditorActive ? null : healthAlert,
                viewStage)),
            topButton))
      }

      // 宿主设置页内嵌模式：保留原横向标签和悬浮保存，避免破坏宿主自己的导航。
      // 周期编辑器打开时仍保持同一组子节点(仅隐藏标签/提示/浮动按钮),SettingsSection 的位置不变,不会重挂载丢状态。
      return el('div', { className: 'tn-section tn-embed', ref: sectionRef },
        cycleEditorActive ? null : el('div', { className: 'tn-tabs' },
          pageDefs.map((p) => el('button', {
            className: 'tn-tab' + (view === p.id ? ' active' : ''),
            key: p.id,
            onClick: () => switchView(p.id),
          }, t(p.titleKey)))),
        cycleEditorActive ? null : healthAlert,
        (health && health.enabled !== false && !cycleEditorActive) ? el('div', { className: 'tn-hint' }, t('healthOk')) : null,
        cycleEditorActive ? null : embedFab,
        viewStage,
        cycleEditorActive ? null : topButton)
    }

    // ── 工具箱(0.3.9):插件小工具的统一入口 ────────────────────────────────
    // 一级页 = 小工具卡片列表(名称 + 简介 + 开关,开关先入草稿,由左下角统一保存);
    // 点击卡片进入二级页 = 该工具的设置。注册表就是这一行,新工具加一个条目 +
    // 一个分支即可。目前只有「窗口切换提醒」(复用 notifyOnSwitch / switchCacheInTokens /
    // switchMinTurns 配置;0.3.10 起其设置项只在此小工具内提供,设置页不再重复;
    // 0.3.11 起二级页数字项走草稿 + 统一悬浮保存按钮,内联保存按钮已删)。
    const TOOLBOX_WIDGETS = [
      { id: 'visuals', icon: '01', nameKey: 'unifiedVisuals', descKey: 'unifiedVisualsDesc' },
      { id: 'switch', icon: '02', nameKey: 'switchWidgetName', descKey: 'switchWidgetDesc' },
    ]

    function ToolboxSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [open, setOpen] = React.useState(null) // null = 一级页 | 工具 id = 二级页
      const [draft, setDraft] = React.useState(null) // 工具箱草稿(null = 未改动)
      const [err, setErr] = React.useState(null)
      const cfg = snap.config || {}
      const widget = (open !== null) ? TOOLBOX_WIDGETS.find((w) => w.id === open) : null
      // 2026-12-18:一级页开关也先记入草稿,只有左下角「保存更改」才写盘并生效。
      const d = draft || {
        notifyOnSwitch: cfg.notifyOnSwitch !== false,
        switchCacheInTokens: typeof cfg.switchCacheInTokens === 'number' ? cfg.switchCacheInTokens : 200000,
        switchMinTurns: typeof cfg.switchMinTurns === 'number' ? cfg.switchMinTurns : 3,
        unifiedVisuals: unifiedVisualsWanted(cfg.unifiedVisuals),
      }
      const switchOn = d.notifyOnSwitch !== false
      const visualsOn = d.unifiedVisuals !== false
      const save = async () => {
        setErr(null)
        const snapshot = draft
        try {
          const payload = {
            notifyOnSwitch: d.notifyOnSwitch !== false,
            switchCacheInTokens: Number(d.switchCacheInTokens) || 200000,
            switchMinTurns: Number(d.switchMinTurns) || 3,
            unifiedVisuals: d.unifiedVisuals !== false,
          }
          await api.updateConfig(payload)
          writeUnifiedVisualsPref(payload.unifiedVisuals)
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
          setDraft((prev) => (prev === snapshot ? null : prev))
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        }
      }
      // 0.3.11:工具草稿并入设置页统一保存机制(悬浮保存按钮 / 切换选项卡 / 退出确认)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('tools', draft !== null, save)
      })
      // 二级页:「窗口切换提醒」设置(草稿;保存交给统一机制,内联保存按钮已删)
      if (widget !== null && widget !== undefined) {
        if (widget.id === 'visuals') {
          return el('div', { className: 'tn-settings-section tn-swap', key: 'tools:visuals' },
            el('div', { className: 'tn-toolbar' },
              el('button', { className: 'tn-btn', onClick: () => { setOpen(null); setErr(null) } }, '← ' + t('backToWidgets')),
              el('span', { className: 'tn-widget-name' }, widget.icon + ' ' + t(widget.nameKey))),
            err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
            el('div', { className: 'tn-card' },
              el('label', { className: 'tn-check' },
                el('input', { type: 'checkbox', checked: visualsOn, onChange: (e) => setDraft({ ...d, unifiedVisuals: e.target.checked }) }),
                t('unifiedVisualsDesc'))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '6px' } }, t('visualsToolboxHint')))
        }
        return el('div', { className: 'tn-settings-section tn-swap', key: 'tools:' + widget.id },
          el('div', { className: 'tn-toolbar' },
            // 0.3.11:返回保留草稿,由悬浮保存按钮 / 切换选项卡统一保存
            el('button', { className: 'tn-btn', onClick: () => { setOpen(null); setErr(null) } }, '← ' + t('backToWidgets')),
            el('span', { className: 'tn-widget-name' }, widget.icon + ' ' + t(widget.nameKey))),
          err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
          el('div', { className: 'tn-card' },
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: d.notifyOnSwitch !== false, onChange: (e) => setDraft({ ...d, notifyOnSwitch: e.target.checked }) }),
              t('switchNotifyDesc')),
            el('div', { className: 'tn-custom', style: { marginTop: '8px' } },
              el('input', {
                className: 'tn-input tn-num-input', type: 'number', min: 1000, step: 1000, style: { maxWidth: '160px' },
                value: d.switchCacheInTokens, onChange: (e) => setDraft({ ...d, switchCacheInTokens: e.target.value }),
              }),
              el('span', { className: 'tn-hint' }, t('switchCacheInTokens'))),
            el('div', { className: 'tn-custom', style: { marginTop: '8px' } },
              el('input', {
                className: 'tn-input tn-num-input', type: 'number', min: 1, max: 50, step: 1, style: { maxWidth: '90px' },
                value: d.switchMinTurns, onChange: (e) => setDraft({ ...d, switchMinTurns: e.target.value }),
              }),
              el('span', { className: 'tn-hint' }, t('switchMinTurns'))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '6px' } }, t('switchMinTurnsHint'))))
      }
      // 一级页:小工具卡片(名称 + 简介 + 开关)
      return el('div', { className: 'tn-settings-section tn-swap', key: 'tools:root' },
        err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
        el('div', { className: 'tn-widget-list' },
          TOOLBOX_WIDGETS.map((w) => el('div', {
            className: 'tn-widget-card',
            key: w.id,
            onClick: () => { setOpen(w.id); setErr(null) },
          },
            el('div', { className: 'tn-widget-head' },
              el('button', {
                type: 'button',
                className: 'tn-widget-open',
                onClick: (e) => { if (e && e.stopPropagation) e.stopPropagation(); setOpen(w.id); setErr(null) },
              },
                el('span', { className: 'tn-widget-icon', 'aria-hidden': 'true' }, w.icon),
                el('span', { className: 'tn-widget-name' }, t(w.nameKey))),
              el('button', {
                type: 'button',
                'aria-pressed': !!(w.id === 'switch' ? switchOn : (w.id === 'visuals' ? visualsOn : false)),
                className: 'tn-toggle' + ((w.id === 'switch' ? switchOn : (w.id === 'visuals' ? visualsOn : false)) ? ' on' : ''),
                onClick: (e) => {
                  e.stopPropagation()
                  setErr(null)
                  if (w.id === 'switch') setDraft({ ...d, notifyOnSwitch: !switchOn })
                  else if (w.id === 'visuals') setDraft({ ...d, unifiedVisuals: !visualsOn })
                },
              }, (w.id === 'switch' ? switchOn : (w.id === 'visuals' ? visualsOn : false)) ? 'ON' : 'OFF')),
            el('div', { className: 'tn-widget-desc' }, t(w.descKey)))))
      )
    }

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
    function TokenPlanKeyManageSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [draft, setDraft] = React.useState(null) // { plans }
      const [enumData, setEnumData] = React.useState(null) // 全量消耗(进度/换算)
      const [paybackByKey, setPaybackByKey] = React.useState(() => new Map()) // Token Plan 回本:Key → 当前周期官方按量成本
      const [dir, setDir] = React.useState(null) // Provider 目录
      // 0.3.14:合并选择、提示
      const [mergeKeep, setMergeKeep] = React.useState('')
      const [mergeDrop, setMergeDrop] = React.useState('')
      const [mergeOpen, setMergeOpen] = React.useState(false)
      // 0.4.0-preview.3:合并面板收起时先保留一帧内容播完折叠过渡,结束后再卸载
      const [mergeClosing, setMergeClosing] = React.useState(false)
      const mergeTimerRef = React.useRef(null)
      React.useEffect(() => () => {
        if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current)
      }, [])
      const [notice, setNotice] = React.useState(null)
      const [saveErr, setSaveErr] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [deleteConfirm, setDeleteConfirm] = React.useState(null) // { key, label }
      const [deleteBusy, setDeleteBusy] = React.useState(false)
      const [deleteErr, setDeleteErr] = React.useState(null)
      const deleteTriggerRef = React.useRef(null)
      const deleteCancelRef = React.useRef(null)
      const deleteDialogRef = React.useRef(null)
      const externalRevisionRef = React.useRef(props.externalRevision || 0)
      React.useEffect(() => {
        const revision = props.externalRevision || 0
        if (revision !== externalRevisionRef.current) {
          externalRevisionRef.current = revision
          setDraft(null)
          setDeleteConfirm(null)
          setDeleteErr(null)
        }
      }, [props.externalRevision])

      // 套餐 / 价格保存后重算回本数据;与使用分析页采用同一套 priceSignature。
      const paybackSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      const load = React.useCallback(() => {
        let alive = true
        api.getUsageStats(0, Date.now()).then((res) => {
          if (!alive) return
          if (res && typeof res === 'object' && res.ok === true && res.value) setEnumData(res.value)
        }).catch(() => { /* 账目不可用仅影响进度显示 */ })
        // 回本唯一口径:直接复用使用分析的当前周期官方按量成本,不再累计该 Key 的全部历史金额。
        if (typeof api.getUsageAnalysis === 'function') {
          api.getUsageAnalysis(0, Date.now()).then((res) => {
            if (!alive) return
            if (res && typeof res === 'object' && res.ok === true && res.value) {
              const next = new Map()
              for (const row of (Array.isArray(res.value.keys) ? res.value.keys : [])) {
                if (row && row.plan && typeof row.key === 'string') next.set(row.key, Number(row.plan.cycleCost) || 0)
              }
              setPaybackByKey(next)
            }
          }).catch(() => { /* 分析不可用时保留上次回本数据 */ })
        }
        if (typeof api.hasProviderDirectory === 'function' && api.hasProviderDirectory()) {
          api.getProviderDirectory().then((value) => {
            if (!alive) return
            if (value && Array.isArray(value.list)) setDir(value.list)
          }).catch(() => { /* 目录不可用时回退 config.providers */ })
        }
        return () => { alive = false }
      }, [api, props.refreshKey || 0, paybackSignature])
      React.useEffect(load, [load])

      const cfgPlans = (snap.config && snap.config.plans) || {}
      const planDraft = draft ? draft.plans : cfgPlans
      const basePlans = snap.config && snap.config.plans
      // 周期编辑器需要看到草稿里的最新起止/费用,否则第一次「确定」后再编辑会回退。
      React.useEffect(() => {
        if (typeof props.onPlanDraftChange === 'function') props.onPlanDraftChange(draft ? draft.plans : null)
      }, [draft, props.onPlanDraftChange])
      const patchPlans = (mutate) => {
        setDraft((prev) => {
          const base = prev ? { plans: deepClone(prev.plans) } : { plans: deepClone(basePlans || {}) }
          mutate(base)
          return base
        })
      }
      // 2026-12-18:周期间编辑器里的「确定」经此桥只修改草稿;真正落盘只走左下角「保存更改」。
      React.useEffect(() => {
        const bridge = props.draftBridge
        if (!bridge || typeof bridge !== 'object') return undefined
        const patchTimeline = (p) => {
          if (!p || typeof p.key !== 'string') return
          patchPlans((b) => {
            const target = b.plans[p.key]
            if (!target || typeof target !== 'object') return
            if (p.kind === 'current') {
              target.cycleStart = p.start
              target.cycleEnd = p.end
              target.fee = p.fee
            } else if (p.tid === 'prev') {
              if (target.prevCycle && typeof target.prevCycle === 'object') {
                target.prevCycle = { ...target.prevCycle, start: p.start, end: p.end, fee: p.fee }
              }
            } else {
              const old = target.cycles && typeof target.cycles === 'object' ? target.cycles[p.tid] : null
              if (old && typeof old === 'object') {
                const oldStart = Number(old.start)
                const oldEnd = Number(old.end)
                target.cycles[p.tid] = { ...old, start: p.start, end: p.end, fee: p.fee }
                if (target.prevCycle && typeof target.prevCycle === 'object'
                  && Number(target.prevCycle.start) === oldStart && Number(target.prevCycle.end) === oldEnd) {
                  target.prevCycle = { ...target.prevCycle, start: p.start, end: p.end, fee: p.fee }
                }
              }
            }
          })
        }
        bridge.current = { patchTimeline }
        return () => { if (bridge.current && bridge.current.patchTimeline === patchTimeline) bridge.current = null }
      })

      // Key 行身份 = Provider ID(目录 ∪ 消耗记录 ∪ 已有计划键)
      const providersCfg = (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : []
      const dirList = dir || providersCfg
      const keySet = new Set()
      for (const p of dirList) if (p && typeof p.id === 'string' && p.id !== '') keySet.add(p.id)
      for (const row of (Array.isArray(enumData && enumData.keys) ? enumData.keys : [])) if (row && typeof row.key === 'string' && row.key !== '') keySet.add(row.key)
      for (const k of Object.keys(cfgPlans)) if (k !== '') keySet.add(k)
      const keys = [...keySet].sort((a, b) => {
        const na = providerDisplayOf(dirList, a)
        const nb = providerDisplayOf(dirList, b)
        return na.localeCompare(nb) || a.localeCompare(b)
      })
      const usageRowOf = new Map((Array.isArray(enumData && enumData.keys) ? enumData.keys : []).map((r) => [r.key, r]))
      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'

      const onSavePlans = async () => {
        if (draft === null) return
        const snapshot = draft
        setSaveErr(null)
        try {
          await api.updateConfig({ plans: sanitizePlansWire(snapshot.plans) })
          setDraft((prev) => (prev === snapshot ? null : prev))
        } catch (err) {
          const message = String(err && err.message ? err.message : err)
          setSaveErr(message)
          console.error('[dsh-task-notice] Token Plan 保存失败: ' + message)
        }
      }
      // 0.3.8:向设置页容器登记 Token Plan 草稿(悬浮保存按钮 / 切换选项卡 / 退出确认共用)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('plans', draft !== null, onSavePlans)
      })
      const openDeleteConfirm = (key, trigger) => {
        deleteTriggerRef.current = trigger !== undefined ? trigger : null
        setDeleteErr(null)
        setDeleteConfirm({ key, label: providerDisplayOf(dirList, key) || key })
      }
      const closeDeleteConfirm = () => {
        if (deleteBusy) return
        setDeleteConfirm(null)
        setDeleteErr(null)
        const trigger = deleteTriggerRef.current
        deleteTriggerRef.current = null
        if (trigger && typeof trigger.focus === 'function'
          && (typeof document === 'undefined' || typeof document.contains !== 'function' || document.contains(trigger))) {
          try { trigger.focus() } catch { /* ignore */ }
        }
      }
      const confirmDeletePlanAttr = async () => {
        const target = deleteConfirm
        if (target === null || deleteBusy) return
        setDeleteBusy(true)
        setDeleteErr(null)
        try {
          const baseForDelete = draft !== null ? planDraft : cfgPlans
          const next = { ...baseForDelete }
          delete next[target.key]
          await api.updateConfig({ plans: sanitizePlansWire(next) })
          setDraft((prev) => (prev === draft ? null : prev))
          setDeleteConfirm(null)
          deleteTriggerRef.current = null
          setNotice(t('planAttrDeleted', { key: target.label }))
        } catch (err) {
          setDeleteErr(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setDeleteBusy(false)
        }
      }
      // 删除确认:Esc 关闭、Tab 留在弹窗内;忙碌时不响应关闭,避免请求中状态丢失。
      const deleteConfirmKey = deleteConfirm !== null ? deleteConfirm.key : ''
      React.useEffect(() => {
        if (deleteConfirm === null) return undefined
        const onKeyDown = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            if (!deleteBusy) closeDeleteConfirm()
            return
          }
          if (e.key !== 'Tab') return
          const root = deleteDialogRef.current
          if (!root || typeof root.querySelectorAll !== 'function') return
          const items = Array.from(root.querySelectorAll('button:not([disabled])'))
          if (items.length === 0) return
          const first = items[0]
          const last = items[items.length - 1]
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault()
            last.focus()
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
        // closeDeleteConfirm 使用本轮渲染的值；deleteBusy 变化时重建监听即可。
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [deleteConfirm, deleteBusy])
      React.useEffect(() => {
        if (deleteConfirmKey === '') return undefined
        const timer = setTimeout(() => {
          const node = deleteCancelRef.current
          if (node && typeof node.focus === 'function') {
            try { node.focus() } catch { /* ignore */ }
          }
        }, 0)
        return () => clearTimeout(timer)
      }, [deleteConfirmKey])
      // ── 0.3.14:连续订阅 / 手动续费 / 订阅合并 / 周期编辑 ──────────
      const planKeys = keys.filter((k) => { const p = planDraft[k]; return p && p.enabled === true })
      const nowMs = Date.now()
      const isExpiredPlan = (p) => !!(p && p.enabled === true && p.autoRenew !== true && Number(p.cycleEnd) > 0 && nowMs > Number(p.cycleEnd))
      const switchPlan = (key, checked) => {
        patchPlans((b) => {
          if (!b.plans[key]) b.plans[key] = { enabled: false, fee: 0, credits: 0, startAt: 0, periodDays: 31, resetMode: 'days' }
          const target = b.plans[key]
          target.enabled = checked
          if (checked && !(target.startAt > 0)) target.startAt = Date.now()
          if (checked && !(target.periodDays > 0)) target.periodDays = 31
          if (checked && target.resetMode !== 'monthly') target.resetMode = 'days'
        })
      }
      const closeMerge = () => {
        setMergeOpen(false)
        setMergeClosing(true)
        if (mergeTimerRef.current) clearTimeout(mergeTimerRef.current)
        mergeTimerRef.current = setTimeout(() => {
          mergeTimerRef.current = null
          setMergeClosing(false)
        }, 240)
      }
      const toggleMerge = () => {
        if (mergeOpen) { closeMerge(); return }
        if (mergeTimerRef.current) { clearTimeout(mergeTimerRef.current); mergeTimerRef.current = null }
        setMergeClosing(false)
        setMergeOpen(true)
      }
      const onRenew = async (key) => {
        if (!(typeof api.hasRenewPlanCycle === 'function' && api.hasRenewPlanCycle())) { setNotice(t('planRenewUnavailable')); return }
        if (!window.confirm(t('planRenewNowConfirm'))) return
        setBusy(true)
        try {
          // 续费是即时动作:先把当前草稿保存掉再续费,避免续费回包后把用户输入静默清空。
          if (draft !== null) {
            const snapshot = draft
            await api.updateConfig({ plans: sanitizePlansWire(snapshot.plans) })
            setDraft((prev) => (prev === snapshot ? null : prev))
          }
          await api.renewPlanCycle(key, false, 0, Date.now())
          if (typeof api.reload === 'function') await api.reload()
          setDraft((prev) => (prev === draft ? null : prev))
          setNotice(t('planRenewDone', { key: providerDisplayOf(dirList, key) }))
        } catch (err) {
          setNotice(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setBusy(false)
        }
      }
      const onMerge = async () => {
        if (!mergeKeep || !mergeDrop || mergeKeep === mergeDrop) { setNotice(t('planMergeNeedBoth')); return }
        const keep = planDraft[mergeKeep]
        const drop = planDraft[mergeDrop]
        if (!keep || keep.enabled !== true || !drop || drop.enabled !== true) { setNotice(t('planMergeNeedPlan')); return }
        if (!window.confirm(t('planMergeConfirm', { keep: providerDisplayOf(dirList, mergeKeep), drop: providerDisplayOf(dirList, mergeDrop) }))) return
        setBusy(true)
        try {
          const next = mergePlanForKeep(planDraft, mergeKeep, mergeDrop)
          await api.updateConfig({ plans: next })
          if (typeof api.reload === 'function') await api.reload()
          setDraft((prev) => (prev === draft ? null : prev))
          setMergeDrop('')
          closeMerge()
          setNotice(t('planMergeDone'))
        } catch (err) {
          setNotice(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setBusy(false)
        }
      }
      const configuredKeys = keys.filter((k) => planDraft[k] !== null && planDraft[k] !== undefined)
      const idleKeys = keys.filter((k) => planDraft[k] === null || planDraft[k] === undefined)
      const metaOf = (key, label) => {
        const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
        const keyEnv = dirHit && typeof dirHit.keyEnv === 'string' ? dirHit.keyEnv : ''
        const bits = [key]
        if (keyEnv !== '' && keyEnv !== key && keyEnv !== label.main && bits.indexOf(keyEnv) === -1) bits.push(keyEnv)
        return bits.join(' · ')
      }
      const renderSwitch = (checked, ariaLabel, onChange, text) => el('label', { className: 'tn-pm-switch' },
        el('input', { type: 'checkbox', role: 'switch', checked: checked, 'aria-label': ariaLabel, onChange: (e) => onChange(e.target.checked) }),
        el('span', { className: 'tn-pm-switch-track', 'aria-hidden': true }, el('span', { className: 'tn-pm-switch-thumb' })),
        text ? el('span', { className: 'tn-pm-switch-label' }, text) : null)
      const renderConfigured = (key) => {
        const plan = planDraft[key]
        const enabled = plan.enabled === true
        const fee = Number(plan.fee) || 0
        const credits = Number(plan.credits) || 0
        const usage = usageRowOf.get(key)
        const hasPayback = paybackByKey.has(key)
        const paybackCost = hasPayback ? paybackByKey.get(key) : 0
        const brokenEven = !!(enabled && hasPayback && fee > 0 && paybackCost >= fee - 1e-9)
        const pct = (enabled && fee > 0) ? Math.min(100, Math.max(0, (paybackCost / fee) * 100)) : 0
        const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
        const label = providerRowLabel({ key, provider: key, providerName: providerDisplayOf(dirList, key), keyEnv: dirHit && dirHit.keyEnv ? dirHit.keyEnv : '' }, dirList)
        const meta = metaOf(key, label)
        const expired = enabled && isExpiredPlan(plan)
        const usageTokens = usage ? usage.cacheIn + usage.cacheOut + usage.output + usage.cacheWrite + usage.reasoning : 0
        const creditRate = credits > 0 && usageTokens > 0 ? Math.round(usageTokens / credits) : null
        const head = el('div', { className: 'tn-pm-card-head' },
          el('div', { className: 'tn-pm-ident' },
            el('div', { className: 'tn-pm-name-row' }, el('span', { className: 'tn-pm-name' }, label.main)),
            el('div', { className: 'tn-pm-meta' }, meta)),
          renderSwitch(enabled, t('planToggle') + ': ' + label.main, (checked) => switchPlan(key, checked), enabled ? t('planStateEnabled') : t('planStatePaused')))
        if (!enabled) {
          return el('article', { className: 'tn-pm-card is-paused', key },
            head,
            el('div', { className: 'tn-pm-paused' },
              el('div', { className: 'tn-pm-paused-copy' },
                el('strong', null, t('planInactiveBadge')),
                el('p', null, t('planInactiveHint'))),
              el('button', {
                className: 'tn-btn tn-pm-delete-btn', disabled: busy,
                onClick: (e) => openDeleteConfirm(key, e.currentTarget),
              }, t('planAttrDeleteAction'))))
        }
        let badgeClass = 'tn-pm-badge muted'
        let badgeText = t('planPaybackUnavailableBadge')
        if (!(fee > 0)) {
          badgeClass = 'tn-pm-badge muted'
          badgeText = t('planFreeBadge')
        } else if (hasPayback) {
          badgeClass = brokenEven ? 'tn-pm-badge ok' : 'tn-pm-badge warn'
          badgeText = brokenEven ? t('brokenEven') : t('notBrokenEven')
        }
        const paynote = fee <= 0
          ? t('planFreeHint')
          : (!hasPayback
              ? t('planPaybackUnavailable')
              : (brokenEven
                  ? t('planExceededFee', { amount: fmtMoney(paybackCost - fee, currency) })
                  : t('planNeedMore', { amount: fmtMoney(fee - paybackCost, currency) })))
        const inputProps = (value, onChange) => ({
          className: 'tn-pm-input tn-num-input',
          value: value !== undefined && value !== null && value !== '' ? String(value) : '',
          onChange,
        })
        const fields = el('div', { className: 'tn-pm-fields' },
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planFee')),
            el('span', { className: 'tn-pm-input-wrap' },
              el('span', { className: 'tn-pm-affix', 'aria-hidden': true }, currency),
              el('input', { ...inputProps(plan.fee, (e) => patchPlans((b) => { b.plans[key].fee = e.target.value })), type: 'number', min: 0, step: 'any', placeholder: '0' }))),
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planCredits')),
            el('input', { ...inputProps(plan.credits, (e) => patchPlans((b) => { b.plans[key].credits = e.target.value })), type: 'number', min: 0, step: 'any', placeholder: '0' })),
          el('label', { className: 'tn-pm-field tn-pm-field-wide' },
            el('span', { className: 'tn-pm-field-label' }, t('planStartAtLabel')),
            el('input', {
              ...inputProps(plan.startAt > 0 ? localInputValue(new Date(plan.startAt)) : localInputValue(new Date()), (e) => patchPlans((b) => {
                const v = new Date(e.target.value).getTime()
                b.plans[key].startAt = Number.isFinite(v) ? v : Date.now()
              })),
              type: 'datetime-local',
            })),
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planValidityLabel')),
            el('input', {
              ...inputProps(plan.periodDays !== undefined && plan.periodDays !== null && plan.periodDays !== '' ? plan.periodDays : 31, (e) => patchPlans((b) => { b.plans[key].periodDays = e.target.value })),
              type: 'number', min: 1, max: 3650, step: 1, disabled: plan.resetMode === 'monthly',
            })),
          el('label', { className: 'tn-pm-field' },
            el('span', { className: 'tn-pm-field-label' }, t('planResetModeLabel')),
            el('select', {
              className: 'tn-pm-input tn-pm-select',
              value: plan.resetMode === 'monthly' ? 'monthly' : 'days',
              onChange: (e) => patchPlans((b) => { b.plans[key].resetMode = e.target.value }),
            },
              el('option', { value: 'days' }, t('planResetModeDays')),
              el('option', { value: 'monthly' }, t('planResetModeMonthly')))))
        return el('article', { className: 'tn-pm-card', key },
          head,
          expired
            ? el('div', { className: 'tn-pm-alert' },
                el('div', { className: 'tn-pm-alert-copy' },
                  el('strong', null, t('planExpiredBadge')),
                  el('p', null, t('planExpiredHintShort'))),
                el('button', { className: 'tn-btn', disabled: busy, onClick: () => { void onRenew(key) } }, t('planRenewNow')))
            : null,
          el('div', { className: 'tn-pm-body' },
            el('div', { className: 'tn-pm-config' },
              fields,
              el('label', { className: 'tn-pm-renew' },
                el('span', { className: 'tn-pm-renew-copy' },
                  el('strong', null, t('planAutoRenew')),
                  el('small', null, t('planAutoRenewDesc'))),
                el('span', { className: 'tn-pm-switch' },
                  el('input', {
                    type: 'checkbox', role: 'switch', checked: plan.autoRenew === true, 'aria-label': t('planAutoRenew'),
                    onChange: (e) => patchPlans((b) => { b.plans[key].autoRenew = e.target.checked }),
                  }),
                  el('span', { className: 'tn-pm-switch-track', 'aria-hidden': true }, el('span', { className: 'tn-pm-switch-thumb' })))),
              plan.nextPlan
                ? el('div', { className: 'tn-pm-next' }, t('planNextPlan', {
                    fee: fmtMoney(Number(plan.nextPlan.fee) || 0, currency),
                    days: fmt(Number(plan.nextPlan.periodDays) || 31),
                  }))
                : null,
              el('div', { className: 'tn-pm-actions' },
                el('button', {
                  className: 'tn-btn tn-pm-delete-btn', disabled: busy,
                  onClick: (e) => openDeleteConfirm(key, e.currentTarget),
                }, t('planAttrDeleteAction')))),
            el('aside', { className: 'tn-pm-payback' },
              el('div', { className: 'tn-pm-payhead' },
                el('span', { className: 'tn-pm-pay-title' }, t('breakevenTitle')),
                el('span', { className: badgeClass }, badgeText)),
              el('div', { className: 'tn-pm-metrics' },
                el('div', { className: 'tn-pm-metric' },
                  el('span', null, t('planOfficialUsed')),
                  el('strong', null, hasPayback ? fmtMoney(paybackCost, currency) : '—')),
                el('div', { className: 'tn-pm-metric' },
                  el('span', null, t('planFee')),
                  el('strong', null, fmtMoney(fee, currency)))),
              fee > 0
                ? el('div', {
                    className: 'tn-pm-bar', role: 'progressbar', 'aria-label': t('breakevenTitle') + ': ' + label.main,
                    'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct),
                  }, el('span', { className: 'tn-pm-bar-fill', style: { width: pct + '%' } }))
                : null,
              el('p', { className: 'tn-pm-paynote' }, paynote),
              el('p', { className: 'tn-pm-basis' }, t('planPaybackBasis')),
              credits > 0
                ? el('div', { className: 'tn-pm-convert' },
                    el('span', { className: 'tn-pm-rate-label' }, t('planConvertTitle')),
                    el('strong', {
                      className: 'tn-pm-rate-value' + (creditRate === null ? ' is-empty' : ''),
                      key: 'credit-rate:' + (creditRate === null ? 'empty' : creditRate),
                    }, t('convertResult', { tokens: creditRate === null ? '—' : fmt(creditRate) })),
                    el('p', { className: 'tn-pm-rate-formula' },
                      creditRate === null
                        ? (enumData === null ? t('convertLoading') : t('convertEmpty'))
                        : t('convertHint', { tokens: fmt(usageTokens), credits: fmt(credits) })))
                : null)))
      }
      return el('section', { className: 'tn-settings-block tn-pm', 'aria-labelledby': 'tn-pm-title' },
        el('div', { className: 'tn-pm-head' },
          el('div', { className: 'tn-pm-head-copy' },
            el('div', { className: 'tn-subhead tn-pm-title', id: 'tn-pm-title' }, t('tokenPlanKeyManageTitle')),
            el('p', { className: 'tn-pm-lead' }, t('planManageLead'))),
          el('div', { className: 'tn-pm-tools' },
            el('span', { className: 'tn-pm-summary' }, t('planSummary', { enabled: planKeys.length, total: keys.length })),
            el('button', { className: 'tn-btn tn-pm-tool-primary', onClick: () => { if (typeof props.onOpenCycleEditor === 'function') props.onOpenCycleEditor() } }, t('cycleEditor') + ' →'),
            planKeys.length > 0
              ? el('button', {
                  className: 'tn-btn tn-pm-tool-btn', 'aria-expanded': mergeOpen, 'aria-controls': 'tn-pm-merge',
                  onClick: () => toggleMerge(),
                }, t('planMerge'))
              : null)),
        notice ? el('p', { className: 'tn-saved tn-pm-notice', role: 'status', key: 'notice:' + notice }, notice) : null,
        saveErr !== null ? el('p', { className: 'tn-err tn-pm-notice', role: 'alert', key: 'saveErr:' + saveErr }, t('error', { error: saveErr })) : null,
        (mergeOpen || mergeClosing) && planKeys.length > 0
          ? el('div', { className: 'tn-collapse' + (mergeOpen ? ' is-open' : '') },
            el('div', { className: 'tn-collapse-inner' },
              el('div', { className: 'tn-pm-merge-panel', id: 'tn-pm-merge' },
              el('p', { className: 'tn-pm-merge-hint' }, t('planMergeHint')),
              el('div', { className: 'tn-pm-merge-row' },
                el('label', { className: 'tn-pm-merge-field' },
                  el('span', null, t('planMergeKeep')),
                  el('select', { className: 'tn-pm-input tn-pm-select', value: mergeKeep, onChange: (e) => setMergeKeep(e.target.value) },
                    el('option', { value: '' }, t('planMergeKeepSelect')),
                    planKeys.map((k) => el('option', { value: k, key: k }, providerDisplayOf(dirList, k))))),
                el('label', { className: 'tn-pm-merge-field' },
                  el('span', null, t('planMergeDrop')),
                  el('select', { className: 'tn-pm-input tn-pm-select', value: mergeDrop, onChange: (e) => setMergeDrop(e.target.value) },
                    el('option', { value: '' }, t('planMergeDropSelect')),
                    planKeys.map((k) => el('option', { value: k, key: k }, providerDisplayOf(dirList, k))))),
                el('button', { className: 'tn-btn tn-pm-btn-primary tn-pm-merge-btn', disabled: busy, onClick: () => { void onMerge() } }, t('planMergeBtn'))))))
          : null,
        keys.length === 0
          ? el('p', { className: 'tn-empty' }, t('noKeysHint'))
          : el(React.Fragment, null,
              configuredKeys.length > 0
                ? el('div', { className: 'tn-pm-list' }, configuredKeys.map((key) => renderConfigured(key)))
                : null,
              idleKeys.length > 0
                ? el('div', { className: 'tn-pm-idle' },
                    el('div', { className: 'tn-pm-idle-head' },
                      el('span', { className: 'tn-pm-idle-title' }, t('planIdleTitle')),
                      el('span', { className: 'tn-pm-count' }, String(idleKeys.length)),
                      el('span', { className: 'tn-pm-idle-desc' }, t('planIdleHint'))),
                    el('div', { className: 'tn-pm-idle-grid' }, idleKeys.map((key) => {
                      const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
                      const label = providerRowLabel({ key, provider: key, providerName: providerDisplayOf(dirList, key), keyEnv: dirHit && dirHit.keyEnv ? dirHit.keyEnv : '' }, dirList)
                      const meta = metaOf(key, label)
                      return el('div', { className: 'tn-pm-idle-item', key },
                        el('div', { className: 'tn-pm-ident tn-pm-idle-ident' },
                          el('span', { className: 'tn-pm-idle-name' }, label.main),
                          el('span', { className: 'tn-pm-meta' }, meta)),
                        el('div', { className: 'tn-pm-idle-actions' },
                          renderSwitch(false, t('planEnableForKey', { key: label.main }), (checked) => switchPlan(key, checked), t('planEnable'))))
                    })))
                : null),
        deleteConfirm !== null
          ? el('div', {
              className: 'tn-pm-confirm-veil', role: 'presentation',
              onMouseDown: (e) => { if (e.target === e.currentTarget) closeDeleteConfirm() },
            },
            el('div', {
              className: 'tn-pm-confirm', ref: deleteDialogRef, role: 'alertdialog', 'aria-modal': 'true',
              'aria-labelledby': 'tn-pm-confirm-title', 'aria-describedby': 'tn-pm-confirm-body',
            },
              el('div', { className: 'tn-pm-confirm-head' },
                el('span', { className: 'tn-pm-confirm-kicker' }, 'TOKEN PLAN'),
                el('h3', { className: 'tn-pm-confirm-title', id: 'tn-pm-confirm-title' }, t('planAttrDeleteTitle'))),
              el('div', { className: 'tn-pm-confirm-key' },
                el('span', { className: 'tn-pm-confirm-keymark', 'aria-hidden': true }),
                el('div', { className: 'tn-pm-confirm-keycopy' },
                  el('strong', null, deleteConfirm.label),
                  deleteConfirm.key !== deleteConfirm.label ? el('code', null, deleteConfirm.key) : null)),
              el('div', { className: 'tn-pm-confirm-body', id: 'tn-pm-confirm-body' },
                el('p', null, t('planAttrDeleteBody')),
                el('p', { className: 'tn-pm-confirm-keep' }, t('planAttrDeleteKeep'))),
              el('div', { className: 'tn-pm-confirm-warning' },
                el('span', { className: 'tn-pm-confirm-warning-mark', 'aria-hidden': true }, '!'),
                el('span', null, t('planAttrDeleteIrreversible'))),
              deleteErr !== null ? el('p', { className: 'tn-pm-confirm-err', role: 'alert' }, deleteErr) : null,
              el('div', { className: 'tn-pm-confirm-actions' },
                el('button', {
                  type: 'button', className: 'tn-btn tn-pm-confirm-cancel', ref: deleteCancelRef,
                  disabled: deleteBusy, onClick: closeDeleteConfirm,
                }, t('cancel')),
                el('button', {
                  type: 'button', className: 'tn-danger-btn tn-pm-confirm-delete', disabled: deleteBusy,
                  onClick: () => { void confirmDeletePlanAttr() },
                }, deleteBusy ? t('planAttrDeleting') : t('planAttrDeleteConfirmAction')))))
          : null)
        // 0.3.8:草稿仍由悬浮保存按钮统一保存。
    }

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

    // ── Token Plan 生效时间轴(v0.4.0-preview.3)────────────────────────────────
    // 横轴=时间,纵轴=有 Token Plan 属性的 Key;每个生效周期按 [start,end] 在对应
    // Key 行画成一张卡片。只读展示当前已保存的 plans(卡片信息:状态 / 订阅费 / 起止日期)。
    const CYCLE_TIMELINE_DAY = 86400000

    // 时间轴横向拖动平移：只在时间轴确实溢出容器时启用；卡片仍是点击编辑入口，不参与拖动。
    const timelinePanDrags = new WeakMap()
    function timelinePanOverflow(scroller) {
      return scroller.scrollWidth > scroller.clientWidth + 1
    }
    function timelinePanEnter(e) {
      const scroller = e.currentTarget
      if (e.pointerType === 'touch') return
      scroller.classList.toggle('is-pannable', timelinePanOverflow(scroller))
    }
    function timelinePanStart(e) {
      const scroller = e.currentTarget
      if (e.pointerType === 'touch' || e.button !== 0) return
      const target = e.target
      if (target && typeof target.closest === 'function' && target.closest('.tn-tl-card')) return
      if (!timelinePanOverflow(scroller)) {
        scroller.classList.remove('is-pannable')
        return
      }
      timelinePanDrags.set(scroller, { pointerId: e.pointerId, startX: e.clientX, startLeft: scroller.scrollLeft })
      scroller.classList.add('is-pannable', 'is-dragging')
      if (e.cancelable) e.preventDefault()
      try { scroller.setPointerCapture(e.pointerId) } catch (_) { /* 指针可能已在其它目标上结束 */ }
    }
    function timelinePanMove(e) {
      const scroller = e.currentTarget
      const drag = timelinePanDrags.get(scroller)
      if (!drag) {
        if (e.pointerType !== 'touch') scroller.classList.toggle('is-pannable', timelinePanOverflow(scroller))
        return
      }
      if (drag.pointerId !== e.pointerId) return
      const dx = e.clientX - drag.startX
      if (dx !== 0) scroller.scrollLeft = drag.startLeft - dx
      if (e.cancelable) e.preventDefault()
    }
    function timelinePanEnd(e) {
      const scroller = e.currentTarget
      const drag = timelinePanDrags.get(scroller)
      if (!drag || drag.pointerId !== e.pointerId) return
      timelinePanDrags.delete(scroller)
      scroller.classList.remove('is-dragging')
      try {
        if (typeof scroller.hasPointerCapture === 'function' && scroller.hasPointerCapture(e.pointerId)) {
          scroller.releasePointerCapture(e.pointerId)
        }
      } catch (_) { /* 指针已释放 */ }
    }

    function cycleTimelineCycleEnd(start, resetMode, periodDays) {
      if (resetMode === 'monthly') {
        const d = new Date(start)
        return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)
      }
      const days = Number(periodDays) > 0 ? Number(periodDays) : 31
      return start + days * CYCLE_TIMELINE_DAY
    }

    // 时间轴左右各留两个自然月缓冲；按本地日历月移动并夹住月末日期，避免 1 月 31 日 +1 月跳到 3 月。
    function cycleTimelineShiftMonths(ms, months) {
      const d = new Date(ms)
      const day = d.getDate()
      d.setDate(1)
      d.setMonth(d.getMonth() + months)
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
      d.setDate(Math.min(day, lastDay))
      return d.getTime()
    }

    function cycleTimelineOf(plans, providers, now) {
      const src = plans !== null && typeof plans === 'object' ? plans : {}
      const providerList = Array.isArray(providers) ? providers : []
      const currentNow = typeof now === 'number' && Number.isFinite(now) ? now : Date.now()
      const rows = []

      for (const key of Object.keys(src)) {
        const plan = src[key]
        if (plan === null || typeof plan !== 'object' || Array.isArray(plan)) continue
        const windows = []
        const seen = new Set()
        const addWindow = (kind, tid, startRaw, endRaw, feeRaw) => {
          const start = Number(startRaw)
          if (!(start > 0)) return
          let end = Number(endRaw)
          if (!(end > start)) end = cycleTimelineCycleEnd(start, plan.resetMode, plan.periodDays)
          if (!(end > start)) return
          const rangeKey = start + '\u0000' + end
          if (seen.has(rangeKey)) return
          seen.add(rangeKey)
          windows.push({ id: kind + ':' + tid, kind, tid, start, end, fee: Math.max(0, Number(feeRaw) || 0) })
        }
        const cycleStart = Number(plan.cycleStart) > 0 ? Number(plan.cycleStart) : Number(plan.startAt)
        addWindow('current', 'current', cycleStart, plan.cycleEnd, plan.fee)
        if (plan.cycles !== null && typeof plan.cycles === 'object' && !Array.isArray(plan.cycles)) {
          for (const tid of Object.keys(plan.cycles)) {
            const c = plan.cycles[tid]
            if (c !== null && typeof c === 'object') addWindow('archived', tid, c.start, c.end, c.fee)
          }
        }
        if (plan.prevCycle !== null && typeof plan.prevCycle === 'object') {
          addWindow('archived', 'prev', plan.prevCycle.start, plan.prevCycle.end, plan.prevCycle.fee)
        }
        if (plan.enabled !== true && windows.length === 0) continue

        const currentWindow = windows.find((w) => w.kind === 'current')
        const expired = plan.enabled === true && plan.autoRenew !== true
          && currentWindow !== undefined && currentWindow.end <= currentNow
        for (const w of windows) {
          if (w.kind !== 'current') {
            w.variant = 'archived'
            w.badgeKey = 'cycleTimelineArchived'
          } else if (plan.enabled !== true) {
            w.variant = 'inactive'
            w.badgeKey = 'cycleTimelineInactive'
          } else if (expired) {
            w.variant = 'expired'
            w.badgeKey = 'cycleTimelineExpired'
          } else {
            w.variant = 'current'
            w.badgeKey = 'cycleTimelineCurrent'
          }
        }
        windows.sort((a, b) => a.start - b.start || a.end - b.end)

        const label = providerDisplayOf(providerList, key) || key
        const rowStatus = plan.enabled !== true ? 'inactive' : (expired ? 'expired' : 'active')
        rows.push({
          key,
          label,
          sub: label !== key ? key : '',
          status: rowStatus,
          statusKey: rowStatus === 'inactive' ? 'cycleTimelineInactive' : (rowStatus === 'expired' ? 'cycleTimelineExpired' : 'cycleTimelineActive'),
          windows,
        })
      }

      rows.sort((a, b) => a.label.localeCompare(b.label) || a.key.localeCompare(b.key))
      let dataMin = Infinity
      let dataMax = -Infinity
      let cycleCount = 0
      for (const row of rows) {
        for (const w of row.windows) {
          if (w.start < dataMin) dataMin = w.start
          if (w.end > dataMax) dataMax = w.end
          cycleCount += 1
        }
      }
      if (!(dataMax > dataMin)) {
        dataMin = currentNow - 14 * CYCLE_TIMELINE_DAY
        dataMax = currentNow + 14 * CYCLE_TIMELINE_DAY
      }
      // 时间轴范围 = 第一个 Token Plan 生效起点往前 2 个月 ~ 最后一个 Token Plan 失效终点往后 2 个月。
      // dataMin / dataMax 仍是旧版的默认可见区间：初次打开时将视口停在 dataMin ~ dataMax，
      // 左右两侧的缓冲月只有拖动时间轴后才进入视野。
      const min = cycleTimelineShiftMonths(dataMin, -2)
      const max = cycleTimelineShiftMonths(dataMax, 2)
      const span = max - min
      const dataSpan = dataMax - dataMin
      const dataFrac = span > 0 ? dataSpan / span : 1
      const leftFrac = span > 0 ? (dataMin - min) / span : 0
      const rightFrac = span > 0 ? (max - dataMax) / span : 0
      // 旧版的 5 个刻度仍严格落在 dataMin ~ dataMax，默认视口的日期 / 网格位置与之前完全一致；
      // 仅在左右缓冲月的两个新边界各补一个刻度（共 7 个），拖动到缓冲时才进入视野。
      const dataEndFrac = leftFrac + dataFrac
      const tickFracs = [0, leftFrac, leftFrac + dataFrac * 0.25, leftFrac + dataFrac * 0.5, leftFrac + dataFrac * 0.75, dataEndFrac, 1]
      const ticks = []
      for (const f of tickFracs) {
        if (ticks.some((tick) => Math.abs(tick.f - f) < 1e-9)) continue
        const at = min + span * f
        // 视口边界上的旧刻度仍沿用旧版的 start / end 对齐；缓冲月边界的标签也向内对齐。
        let align = 'center'
        if (Math.abs(f) < 1e-9 || Math.abs(f - leftFrac) < 1e-9) align = 'start'
        else if (Math.abs(f - 1) < 1e-9 || Math.abs(f - dataEndFrac) < 1e-9) align = 'end'
        ticks.push({
          f,
          pct: f * 100,
          align,
          label: span < 2 * CYCLE_TIMELINE_DAY ? fmtDateTime(at).slice(0, 16) : fmtDateLocal(at),
        })
      }
      const nowPct = currentNow >= min && currentNow <= max ? ((currentNow - min) / span) * 100 : null
      return { rows, cycleCount, min, max, span, ticks, nowPct, dataMin, dataMax, dataFrac, leftFrac, rightFrac }
    }

    // 给时间轴每张周期卡片派生“已用 tokens”：启用中的 plan 直接用 analysis.keys[].plan
    // 的周期口径（当前 period / prevCycle / cycles.tokens，和回本卡片完全一致）；
    // 已停用 plan 不在 analysis 的 plan 口径里，回退为同日期的 daily 原始 tokens 求和。
    function cycleTimelineTokenCountsOf(analysis, timeline) {
      const counts = new Map()
      if (analysis === null || typeof analysis !== 'object' || timeline === null || typeof timeline !== 'object') return counts
      const planByKey = new Map()
      const keyRows = Array.isArray(analysis.keys) ? analysis.keys : []
      for (const row of keyRows) {
        if (row !== null && typeof row === 'object' && typeof row.key === 'string' && row.plan !== null && row.plan !== undefined) {
          planByKey.set(row.key, row.plan)
        }
      }
      const daily = Array.isArray(analysis.daily) ? analysis.daily : []
      const rows = Array.isArray(timeline.rows) ? timeline.rows : []
      for (const row of rows) {
        if (row === null || typeof row !== 'object' || typeof row.key !== 'string' || !Array.isArray(row.windows)) continue
        const plan = planByKey.get(row.key)
        for (const w of row.windows) {
          if (w === null || typeof w !== 'object') continue
          let tokens = null
          if (plan !== undefined) {
            if (w.kind === 'current' && plan.cycleStart === w.start && plan.cycleEnd === w.end && Number.isFinite(Number(plan.cycleTokens))) {
              tokens = Number(plan.cycleTokens)
            }
            if (tokens === null && plan.prevCycle && plan.prevCycle.start === w.start && plan.prevCycle.end === w.end && Number.isFinite(Number(plan.prevCycle.tokens))) {
              tokens = Number(plan.prevCycle.tokens)
            }
            if (tokens === null && Array.isArray(plan.cycles)) {
              const hit = plan.cycles.find((cycle) => cycle !== null && cycle !== undefined
                && cycle.start === w.start && cycle.end === w.end && Number.isFinite(Number(cycle.tokens)))
              if (hit) tokens = Number(hit.tokens)
            }
          }
          if (tokens === null) {
            // 停用 / 已合并来源 / 草稿改了边界时按本地日桶回退。同一日期区间内只取
            // 该 Key 的 tokens：启用 plan 优先周期加权部分，未启用 plan 取全部实际用量。
            const startDate = fmtDateLocal(w.start)
            const endDate = fmtDateLocal(w.end)
            let sum = 0
            for (const day of daily) {
              if (!day || typeof day.date !== 'string' || day.date < startDate || day.date > endDate) continue
              for (const m of (Array.isArray(day.models) ? day.models : [])) {
                if (!m || m.key !== row.key) continue
                const value = plan !== undefined
                  ? (m.planWeighted === true ? Number(m.weightedTokens !== undefined ? m.weightedTokens : m.tokens) : 0)
                  : Number(m.tokens)
                if (Number.isFinite(value) && value > 0) sum += value
              }
            }
            tokens = sum
          }
          counts.set(row.key + '\u0000' + w.id, tokens)
        }
      }
      return counts
    }

    function renderCycleTimeline(timeline, currency, onBack, onEdit, scrollRef) {
      const el = React.createElement
      // 只放大画布宽度来容纳左右缓冲月：保持旧版可见区间在默认视口里的像素宽度不变，
      // 多出来的宽度全部落在 dataMin 之前 / dataMax 之后的缓冲区间，供拖动平移。
      const canvasStyle = timeline.dataFrac > 0 && timeline.dataFrac < 1
        ? { width: 'calc(180px + max(100% - 180px, 580px) / ' + timeline.dataFrac.toFixed(10) + ')' }
        : undefined
      const header = el('header', { className: 'tn-tl-header', key: 'header' },
        el('div', { className: 'tn-tl-heading' },
          el('button', { type: 'button', className: 'tn-btn tn-tl-back', autoFocus: true, onClick: onBack }, '← ' + t('cycleEditorBack')),
          el('div', { className: 'tn-tl-titleblock' },
            el('p', { className: 'tn-tl-kicker' }, 'TOKEN PLAN'),
            el('h2', { className: 'tn-tl-title' }, t('cycleTimelineTitle')))),
        el('div', { className: 'tn-tl-headmeta' },
          el('span', { className: 'tn-tl-count' }, t('cycleTimelineSummary', { keys: timeline.rows.length, cycles: timeline.cycleCount })),
          el('div', { className: 'tn-tl-legend' },
            el('span', null, el('i', { className: 'tn-tl-swatch current' }), t('cycleTimelineCurrent')),
            el('span', null, el('i', { className: 'tn-tl-swatch archived' }), t('cycleTimelineArchived')))))
      const hint = el('p', { className: 'tn-tl-desc', key: 'hint' }, t('cycleTimelineHint'))
      if (timeline.rows.length === 0) {
        return [header, hint, el('div', { className: 'tn-tl-empty', key: 'empty' }, t('cycleTimelineEmpty'))]
      }

      const axisChildren = []
      for (let i = 0; i < timeline.ticks.length; i += 1) {
        const tick = timeline.ticks[i]
        axisChildren.push(el('span', { className: 'tn-tl-tick', key: 'tick' + i, style: { left: tick.pct + '%' } },
          el('i', { className: 'tn-tl-tick-mark' }),
          el('span', {
            className: 'tn-tl-tick-label',
            style: { transform: tick.align === 'start' ? 'none' : (tick.align === 'end' ? 'translateX(-100%)' : 'translateX(-50%)') },
          }, tick.label)))
      }
      if (timeline.nowPct !== null) {
        axisChildren.push(el('span', {
          className: 'tn-tl-now-label',
          key: 'now-label',
          style: {
            left: timeline.nowPct + '%',
            transform: timeline.nowPct > 86 ? 'translateX(-100%)' : (timeline.nowPct < 14 ? 'none' : 'translateX(-50%)'),
          },
        }, t('cycleTimelineNow')))
      }

      const grid = [
        el('div', { className: 'tn-tl-corner', key: 'corner' },
          el('span', { className: 'tn-tl-corner-key' }, t('cycleTimelineKeyAxis')),
          el('span', { className: 'tn-tl-corner-time' }, t('cycleTimelineTimeAxis') + ' →')),
        el('div', { className: 'tn-tl-axis', key: 'axis' }, axisChildren),
      ]
      for (let r = 0; r < timeline.rows.length; r += 1) {
        const row = timeline.rows[r]
        const lastClass = r === timeline.rows.length - 1 ? ' tn-tl-last' : ''
        grid.push(el('div', { className: 'tn-tl-key' + lastClass, key: 'key:' + row.key },
          el('span', { className: 'tn-tl-key-name', 'data-tn-tip': row.sub !== '' ? row.label + ' · ' + row.key : row.key }, row.label),
          row.sub !== '' ? el('span', { className: 'tn-tl-key-id', 'data-tn-tip': row.key }, row.sub) : null,
          el('span', { className: 'tn-plan-badge ' + (row.status === 'active' ? 'ok' : 'warn') + ' tn-tl-row-status' }, t(row.statusKey))))

        const laneChildren = []
        for (let i = 0; i < timeline.ticks.length; i += 1) {
          const tick = timeline.ticks[i]
          if (tick.pct > 0 && tick.pct < 100) laneChildren.push(el('span', { className: 'tn-tl-gridline', key: 'grid' + i, style: { left: tick.pct + '%' } }))
        }
        if (timeline.nowPct !== null) laneChildren.push(el('span', { className: 'tn-tl-now-line', key: 'now', style: { left: timeline.nowPct + '%' } }))
        if (row.windows.length === 0) laneChildren.push(el('span', { className: 'tn-tl-lane-empty', key: 'empty' }, t('cycleTimelineNoWindow')))
        for (let i = 0; i < row.windows.length; i += 1) {
          const w = row.windows[i]
          const leftPct = ((w.start - timeline.min) / timeline.span) * 100
          const rightPct = ((timeline.max - w.end) / timeline.span) * 100
          const tokenKnown = typeof w.tokensUsed === 'number' && Number.isFinite(w.tokensUsed)
          const tip = row.label + (row.sub !== '' ? ' (' + row.sub + ')' : '') + ' · ' + t(w.badgeKey)
            + ' · ' + fmtDateTime(w.start) + ' ~ ' + fmtDateTime(w.end) + ' · ' + t('planFee') + ' ' + fmtMoney(w.fee, currency)
            + (tokenKnown ? ' · ' + t('cycleTimelineTokensTip', { tokens: fmtExact(w.tokensUsed) }) : '')
          laneChildren.push(el('button', {
            type: 'button',
            className: 'tn-tl-card ' + w.variant + (timeline.editingId === w.id ? ' is-editing' : ''),
            key: w.id,
            'data-tn-tip': tip,
            'aria-label': tip,
            onClick: () => { if (typeof onEdit === 'function') onEdit(row, w) },
            style: {
              // 卡片边框必须落在与轴刻度相同的百分比坐标上；不能再为硬阴影留像素内缩，
              // 否则卡片会比真实周期窄一截，边界日也无法与首尾刻度 / 网格线对齐。
              left: leftPct.toFixed(4) + '%',
              right: Math.max(0, rightPct).toFixed(4) + '%',
            },
          },
            el('span', { className: 'tn-tl-card-top' },
              el('span', { className: 'tn-tl-card-status' }, t(w.badgeKey)),
              el('span', { className: 'tn-tl-card-fee' }, fmtMoney(w.fee, currency))),
            el('span', { className: 'tn-tl-card-usage' },
              el('span', { className: 'tn-tl-card-usage-label' }, t('cycleTimelineTokensUsed')),
              el('strong', { className: 'tn-tl-card-usage-count' }, tokenKnown ? fmt(w.tokensUsed) : (timeline.tokenStatus === 'error' ? '—' : '…')),
              el('span', { className: 'tn-tl-card-usage-unit' }, 'tokens')),
            el('span', { className: 'tn-tl-card-date' }, fmtDateLocal(w.start) + ' → ' + fmtDateLocal(w.end))))
        }
        grid.push(el('div', { className: 'tn-tl-lane' + lastClass, key: 'lane:' + row.key }, laneChildren))
      }
      return [header, hint, el('div', {
        className: 'tn-tl-scroll', key: 'scroll',
        ref: scrollRef,
        'data-tl-left-frac': timeline.leftFrac,
        onPointerEnter: timelinePanEnter,
        onPointerDown: timelinePanStart,
        onPointerMove: timelinePanMove,
        onPointerUp: timelinePanEnd,
        onPointerCancel: timelinePanEnd,
        onLostPointerCapture: timelinePanEnd,
      },
        el('div', { className: 'tn-timeline', role: 'group', 'aria-label': t('cycleTimelineTitle'), style: canvasStyle }, grid))]
    }

    function renderCycleTimelineEdit(edit, row, win, currency, busy, error, onChange, onSave, onCancel) {
      const el = React.createElement
      return el('section', { className: 'tn-tl-edit', key: 'edit:' + edit.key + ':' + edit.windowId, role: 'region', 'aria-label': t('cycleTimelineEditTitle') },
        el('div', { className: 'tn-tl-edit-head' },
          el('div', { className: 'tn-tl-edit-copy' },
            el('p', { className: 'tn-tl-kicker' }, t('cycleTimelineEditKicker')),
            el('h3', { className: 'tn-tl-edit-title' }, t('cycleTimelineEditTitle')),
            el('div', { className: 'tn-tl-edit-sub' },
              el('strong', { className: 'tn-tl-edit-key', 'data-tn-tip': row.sub !== '' ? row.label + ' · ' + row.key : row.key }, row.label),
              row.sub !== '' ? el('span', { className: 'tn-tl-key-id', 'data-tn-tip': row.key }, row.sub) : null,
              el('span', { className: 'tn-plan-badge ' + (win.variant === 'archived' ? 'ok' : 'warn') }, t(win.badgeKey)))),
          el('span', { className: 'tn-tl-edit-amount' }, fmtMoney(win.fee, currency))),
        el('p', { className: 'tn-tl-edit-hint' }, t('cycleTimelineEditHint')),
        el('div', { className: 'tn-tl-edit-fields' },
          el('label', { className: 'tn-price-field tn-tl-edit-field' },
            el('span', null, t('cycleStartLabel')),
            el('input', {
              className: 'tn-input tn-num-input', type: 'datetime-local', autoFocus: true, value: edit.start,
              onChange: (e) => onChange('start', e.target.value),
            })),
          el('label', { className: 'tn-price-field tn-tl-edit-field' },
            el('span', null, t('cycleEndLabel')),
            el('input', {
              className: 'tn-input tn-num-input', type: 'datetime-local', value: edit.end,
              onChange: (e) => onChange('end', e.target.value),
            })),
          el('label', { className: 'tn-price-field tn-tl-edit-field tn-tl-edit-fee' },
            el('span', null, t('cycleFeeLabel')),
            el('input', {
              className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any', value: edit.fee,
              onChange: (e) => onChange('fee', e.target.value),
            }))),
        error ? el('p', { className: 'tn-err', role: 'alert' }, error) : null,
        el('div', { className: 'tn-tl-edit-actions' },
          el('button', { type: 'button', className: 'tn-btn', disabled: busy, onClick: onSave }, busy ? t('cycleTimelineEditBusy') : t('cycleTimelineEditSave')),
          el('button', { type: 'button', className: 'tn-btn', disabled: busy, onClick: onCancel }, t('cancel'))))
    }

    function cycleTimelineHeatDays(row, now) {
      const windows = row !== null && row !== undefined && Array.isArray(row.windows) ? row.windows : []
      if (windows.length === 0) return { days: [], start: 0, end: 0, spanEnd: 0 }
      let min = Infinity
      let max = -Infinity
      for (const w of windows) {
        if (w.start < min) min = w.start
        if (w.end > max) max = w.end
      }
      const currentNow = typeof now === 'number' && Number.isFinite(now) ? now : Date.now()
      const capped = Math.min(max, currentNow)
      if (!(capped > min)) return { days: [], start: min, end: capped, spanEnd: max }
      const cursor = new Date(min)
      cursor.setHours(0, 0, 0, 0)
      const last = new Date(capped)
      last.setHours(0, 0, 0, 0)
      const days = []
      let guard = 0
      while (cursor.getTime() <= last.getTime() && guard < 3700) {
        days.push({ date: fmtDateLocal(cursor.getTime()), ts: cursor.getTime() })
        cursor.setDate(cursor.getDate() + 1)
        guard += 1
      }
      return { days, start: min, end: capped, spanEnd: max }
    }

    function heatAlphaOf(ratio) {
      if (!(ratio > 0)) return 0
      return 0.12 + 0.74 * Math.sqrt(Math.min(1, ratio))
    }

    function cycleTimelineHeatOf(daily, key) {
      const buckets = {}
      let maxTokens = 0
      let totalTokens = 0
      let totalCost = 0
      let activeDays = 0
      for (const day of (Array.isArray(daily) ? daily : [])) {
        let tokens = 0
        let cost = 0
        const models = day && Array.isArray(day.models) ? day.models : []
        for (const m of models) {
          if (m === null || m === undefined || m.key !== key || m.planWeighted !== true) continue
          // 同一 (Key·模型) 在同一天可能既有周期内加权用量、又有周期外普通用量:
          // tokens/cost 是当天合计,不能当作纯加权值;优先读分析层单独累计的加权部分。
          tokens += Number(m.weightedTokens ?? m.tokens) || 0
          cost += Number(m.weightedCost ?? m.cost) || 0
        }
        if (!(tokens > 0 || cost > 0)) continue
        buckets[day.date] = { tokens, cost }
        if (tokens > maxTokens) maxTokens = tokens
        totalTokens += tokens
        totalCost += cost
        activeDays += 1
      }
      return { days: buckets, maxTokens, totalTokens, totalCost, activeDays }
    }

    function renderCycleTimelineHeat(row, heat, currency, range, selectedDate, onPickDay) {
      const el = React.createElement
      const days = range !== null && range !== undefined && Array.isArray(range.days) ? range.days : []
      const rangeLabel = range !== null && range !== undefined && range.start > 0
        ? fmtDateLocal(range.start) + ' → ' + fmtDateLocal(range.spanEnd)
        : ''
      const ariaLabel = row.label + ' · ' + t('cycleTimelineHeatTitle') + (rangeLabel !== '' ? ' · ' + rangeLabel : '')
      const buckets = heat.days !== null && typeof heat.days === 'object' ? heat.days : {}
      const steps = [0.25, 0.5, 0.75, 1].map((ratio, i) => el('i', {
        key: i, className: 'tn-tl-heat-step',
        style: { background: 'rgba(36,81,216,' + heatAlphaOf(ratio).toFixed(2) + ')' },
      }))
      const legend = el('div', { className: 'tn-tl-heat-legend' },
        el('span', null, t('cycleTimelineHeatLow')),
        el('i', { className: 'tn-tl-heat-step is-zero' }),
        steps,
        el('span', null, t('cycleTimelineHeatHigh')))

      let body = null
      if (days.length === 0) {
        // 计划窗口尚未开始(没有已过去的日期)时不会发起查询;此时不能停在加载中。
        body = el('div', { className: 'tn-tl-heat-loading' }, t('cycleTimelineHeatEmpty'))
      } else if (heat.status === 'loading' || heat.status === 'idle' || heat.key !== row.key) {
        body = el('div', { className: 'tn-tl-heat-loading' }, t('cycleTimelineHeatLoading'))
      } else if (heat.status === 'error') {
        body = el('p', { className: 'tn-err', role: 'alert' }, t('error', { error: heat.error || '' }))
      } else {
        const cells = days.map((day) => {
          const stat = buckets[day.date] || { tokens: 0, cost: 0 }
          const ratio = heat.maxTokens > 0 ? stat.tokens / heat.maxTokens : 0
          const alpha = heatAlphaOf(ratio)
          const tip = t('cycleTimelineHeatTip', { date: day.date, tokens: fmt(stat.tokens), cost: fmtMoney(stat.cost, currency) })
          const selected = selectedDate === day.date
          return el('button', {
            type: 'button',
            className: 'tn-tl-day' + (stat.tokens > 0 ? ' has-usage' : '') + (selected ? ' is-selected' : ''),
            key: day.date,
            'data-tn-tip': tip,
            'aria-label': tip,
            'aria-pressed': selected,
            onClick: () => { if (typeof onPickDay === 'function') onPickDay(day.date) },
            style: stat.tokens > 0 ? { background: 'rgba(36,81,216,' + alpha.toFixed(2) + ')' } : undefined,
          })
        })
        const selected = typeof selectedDate === 'string' && selectedDate !== ''
        const dayStat = selected ? (buckets[selectedDate] || { tokens: 0, cost: 0 }) : null
        const share = selected && heat.totalTokens > 0 ? (dayStat.tokens / heat.totalTokens) * 100 : 0
        body = el('div', { className: 'tn-tl-heat-ready' },
          el('div', { className: 'tn-tl-heat-days-scroll' },
            el('div', {
              className: 'tn-tl-heat-days',
              style: { gridTemplateColumns: 'repeat(' + days.length + ', minmax(18px, 30px))' },
            }, cells)),
          selected
            ? el('div', { className: 'tn-tl-heat-summary', key: 'day:' + selectedDate },
              el('div', { className: 'tn-tl-heat-stat is-day' },
                el('span', null, t('cycleTimelineHeatDayTokens') + ' · ' + selectedDate),
                el('strong', { 'data-tn-tip': fmtExact(dayStat.tokens) }, fmt(dayStat.tokens)),
                el('span', { className: 'tn-tl-heat-stat-sub' }, t('cycleTimelineHeatPeriodTotal') + ' ' + fmt(heat.totalTokens))),
              el('div', { className: 'tn-tl-heat-stat is-day' },
                el('span', null, t('cycleTimelineHeatDayCost')),
                el('strong', { 'data-tn-tip': fmtExact(dayStat.cost) }, fmtMoney(dayStat.cost, currency)),
                el('span', { className: 'tn-tl-heat-stat-sub' }, t('cycleTimelineHeatPeriodTotal') + ' ' + fmtMoney(heat.totalCost, currency))),
              el('div', { className: 'tn-tl-heat-stat is-day' },
                el('span', null, t('cycleTimelineHeatDayShare')),
                el('strong', null, share.toFixed(1) + '%'),
                el('span', { className: 'tn-tl-heat-stat-sub' }, t('cycleTimelineHeatDaysWithUsage', { days: fmt(heat.activeDays) }))))
            : el('div', { className: 'tn-tl-heat-summary', key: 'total' },
              el('div', { className: 'tn-tl-heat-stat' },
                el('span', null, t('cycleTimelineHeatTotalTokens')),
                el('strong', { 'data-tn-tip': fmtExact(heat.totalTokens) }, fmt(heat.totalTokens))),
              el('div', { className: 'tn-tl-heat-stat' },
                el('span', null, t('cycleTimelineHeatTotalCost')),
                el('strong', { 'data-tn-tip': fmtExact(heat.totalCost) }, fmtMoney(heat.totalCost, currency))),
              el('div', { className: 'tn-tl-heat-stat' },
                el('span', null, t('cycleTimelineHeatActiveDays')),
                el('strong', null, fmt(heat.activeDays)))))
      }
      return el('section', { className: 'tn-tl-heat', key: 'heat:' + row.key, 'aria-label': ariaLabel },
        body,
        el('div', { className: 'tn-tl-heat-foot' },
          el('p', { className: 'tn-tl-edit-hint' }, t('cycleTimelineHeatHint')),
          legend))
    }

    function NotificationsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const pinTop = props.stickyTop === true
      const [perm, setPerm] = React.useState(notifyState)
      const [notifyDraft, setNotifyDraft] = React.useState(null)
      const [err, setErr] = React.useState(null)
      React.useEffect(() => {
        const syncPerm = () => { try { setPerm(notifyState()) } catch { /* ignore */ } }
        window.addEventListener('focus', syncPerm)
        document.addEventListener('visibilitychange', syncPerm)
        return () => {
          window.removeEventListener('focus', syncPerm)
          document.removeEventListener('visibilitychange', syncPerm)
        }
      }, [])
      const cfg = { ...(snap.config || {}), ...(notifyDraft || {}) }
      const patch = (key, value) => {
        setErr(null)
        setNotifyDraft((prev) => ({ ...(prev || {}), [key]: value }))
      }
      const saveNotifications = async () => {
        if (notifyDraft === null) return
        const snapshot = notifyDraft
        const payload = snapshot
        try {
          await api.updateConfig(payload)
          // 回包前若又改了草稿,保留新输入,不能被较旧的成功回包清空。
          setNotifyDraft((prev) => (prev === snapshot ? null : prev))
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        }
      }
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('notifycfg', notifyDraft !== null, saveNotifications)
      })
      const onGrantNotify = async () => {
        const state = await requestNotifyPermission()
        setPerm(state)
        if (state === 'granted') patch('webNotify', true)
      }
      const webOn = cfg.webNotify !== false
      let channelState = 'on'
      if (perm === 'unsupported') channelState = 'unsupported'
      else if (!webOn) channelState = 'off'
      else if (RUNTIME === 'web' && perm === 'denied') channelState = 'denied'
      else if (RUNTIME === 'web' && perm === 'default') channelState = 'pending'
      const channelStatusKey = {
        on: 'notifyStatusOn',
        off: 'notifyStatusOff',
        pending: 'notifyStatusPending',
        denied: 'notifyStatusDenied',
        unsupported: 'notifyStatusUnsupported',
      }[channelState]
      const events = [
        { key: 'notifyOnTurn', label: t('notifyTurn'), desc: t('notifyTurnDesc') },
        { key: 'notifyOnGoal', label: t('notifyGoal'), desc: t('notifyGoalDesc') },
        { key: 'notifyOnApproval', label: t('notifyApproval'), desc: t('notifyApprovalDesc') },
        { key: 'notifyOnQuestion', label: t('notifyQuestion'), desc: t('notifyQuestionDesc') },
      ]
      const enabledCount = events.filter((ev) => cfg[ev.key] !== false).length
      const rawTurnContent = cfg.notifyTurnContent !== null && typeof cfg.notifyTurnContent === 'object' && !Array.isArray(cfg.notifyTurnContent) ? cfg.notifyTurnContent : {}
      const turnContent = {
        summary: rawTurnContent.summary !== false,
        cost: rawTurnContent.cost !== false,
        total: rawTurnContent.total !== false,
        cacheIn: rawTurnContent.cacheIn !== false,
        cacheOut: rawTurnContent.cacheOut !== false,
        output: rawTurnContent.output !== false,
        cacheWrite: rawTurnContent.cacheWrite !== false,
        reasoning: rawTurnContent.reasoning !== false,
      }
      const patchTurnContent = (key, value) => patch('notifyTurnContent', { ...turnContent, [key]: value })
      const contentGroups = [
        {
          label: t('notifyContentBase'),
          options: [
            { key: 'summary', label: t('notifyContentSummary'), tone: 'yellow', glyph: 'triangle' },
            { key: 'cost', label: t('notifyContentCost'), tone: 'red', glyph: 'square' },
            { key: 'total', label: t('notifyContentTotal'), tone: 'blue', glyph: 'circle' },
          ],
        },
        {
          label: t('notifyContentBreakdown'),
          options: [
            { key: 'cacheIn', label: t('cacheIn') },
            { key: 'cacheOut', label: t('cacheOut') },
            { key: 'output', label: t('output') },
            { key: 'cacheWrite', label: t('cacheWrite') },
            { key: 'reasoning', label: t('reasoning') },
          ],
        },
      ]
      const contentTotal = contentGroups.reduce((n, group) => n + group.options.length, 0)
      const selectedContentCount = Object.keys(turnContent).filter((key) => turnContent[key]).length
      const contentGlyph = (kind) => {
        const shape = kind === 'triangle'
          ? el('polygon', { points: '12 3 22 21 2 21' })
          : kind === 'square'
            ? el('rect', { x: 3.5, y: 3.5, width: 17, height: 17 })
            : el('circle', { cx: 12, cy: 12, r: 9.5 })
        return el('svg', { viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': 'true' }, shape)
      }
      const previewFrame = {
        type: 'turn',
        title: t('popupTitle') + ' · ' + fmtMoney(0.7492, '¥'),
        summary: t('notifyPreviewSummary'),
        tokens: { cacheIn: 24474624, cacheOut: 65871, output: 48448, cacheWrite: 0, reasoning: 0 },
        total: 24588943, cost: 0.7492, currency: '¥',
      }
      const windowsPreviewVersion = snap.health && (snap.health.windowsVersion === '10' || snap.health.windowsVersion === '11')
        ? snap.health.windowsVersion
        : ''
      const windowsPreviewLabel = windowsPreviewVersion === '10'
        ? t('notifyPreviewWindows10')
        : windowsPreviewVersion === '11'
          ? t('notifyPreviewWindows11')
          : t('notifyPreviewWindows')
      const previewTitle = nativeNotifyTitle(previewFrame, turnContent)
      const previewLines = nativeNotifyBody(previewFrame, turnContent).split('\n').filter(Boolean)
      const previewInAppToast = el('div', { className: 'tn-toast' },
        el('div', { className: 'tn-toast-main' },
          el('span', { className: 'tn-toast-title' }, previewTitle),
          previewLines.length > 0 ? el('span', { className: 'tn-toast-body' }, previewLines.join('\n')) : null,
          el('span', { className: 'tn-toast-action' }, t('inAppToastOpen') + ' →')))
      const previewWindowsToast = el('div', {
        className: 'tn-notify-preview-toast ' + (windowsPreviewVersion === '10' ? 'is-win10' : 'is-win11'),
        'data-windows-version': windowsPreviewVersion || 'unknown',
      },
        el('div', { className: 'tn-notify-preview-appbar' },
          el('img', { className: 'tn-notify-preview-appicon', src: clientAssetUrl('dsh-icon-12064ff340e6.png'), alt: '', 'aria-hidden': 'true', draggable: false }),
          el('span', { className: 'tn-notify-preview-appname' }, 'DeepSeek Harness'),
          el('span', { className: 'tn-notify-preview-dots', 'aria-hidden': 'true' }, '···'),
          el('span', { className: 'tn-notify-preview-x', 'aria-hidden': 'true' }, '×')),
        el('div', { className: 'tn-notify-preview-title' }, previewTitle),
        previewLines.length > 0
          ? el('div', { className: 'tn-notify-preview-body' },
            previewLines.map((line, i) => el('div', { className: 'tn-notify-preview-line', key: i }, line)))
          : el('div', { className: 'tn-notify-preview-empty' }, t('notifyContentTitleOnly')),
        el('div', { className: 'tn-notify-preview-action' }, t('close')))
      const turnContentPanel = el('div', { className: 'tn-notify-custom', key: 'turn-content-options' },
        el('div', { className: 'tn-notify-custom-head' },
          el('div', { className: 'tn-notify-custom-heading' },
            el('h4', { className: 'tn-notify-custom-title' }, t('notifyContentTitle')),
            el('p', { className: 'tn-notify-custom-hint' }, t('notifyContentHint'))),
          el('div', { className: 'tn-notify-custom-counter', 'aria-live': 'polite' },
            el('span', { className: 'tn-notify-custom-counter-label' }, t('notifyContentSelected')),
            el('b', null, selectedContentCount + ' / ' + contentTotal))),
        el('div', { className: 'tn-notify-custom-body' },
          el('div', { className: 'tn-notify-content-groups' },
            contentGroups.map((group) => el('div', { className: 'tn-notify-content-group', key: group.label },
                el('div', { className: 'tn-notify-content-group-head' },
                  el('span', { className: 'tn-notify-content-group-label' }, group.label)),
                el('div', { className: 'tn-notify-content-list' },
                  group.options.map((opt) => {
                    const on = turnContent[opt.key]
                    return el('label', {
                      className: 'tn-notify-content-row' + (on ? ' is-on' : '') + (opt.tone ? ' tone-' + opt.tone : ''),
                      key: opt.key,
                    },
                      el('span', { className: 'tn-notify-content-symbol', 'aria-hidden': 'true' }, opt.glyph ? contentGlyph(opt.glyph) : null),
                      el('span', { className: 'tn-notify-content-label' }, opt.label),
                      el('input', {
                        type: 'checkbox', className: 'tn-notify-switch', checked: on,
                        'aria-label': opt.label,
                        onChange: (e) => patchTurnContent(opt.key, e.target.checked),
                      }))
                  }))))
            ),
          el('div', { className: 'tn-notify-preview' },
            el('div', { className: 'tn-notify-preview-label' }, t('notifyContentPreview')),
            el('div', { className: 'tn-notify-preview-group' },
              el('div', { className: 'tn-notify-content-group-head' },
                el('span', { className: 'tn-notify-content-group-label' }, t('notifyPreviewInApp'))),
              el('div', { className: 'tn-notify-preview-inapp' }, previewInAppToast)),
            el('div', { className: 'tn-notify-preview-group' },
              el('div', { className: 'tn-notify-content-group-head' },
                el('span', { className: 'tn-notify-content-group-label' }, windowsPreviewLabel)),
              previewWindowsToast))))
      const eventNodes = []
      events.forEach((ev, i) => {
        eventNodes.push(el('label', {
          className: 'tn-notify-row' + (cfg[ev.key] !== false ? ' is-on' : ''),
          key: ev.key,
        },
          el('span', { className: 'tn-notify-row-index', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')),
          el('span', { className: 'tn-notify-row-copy' },
            el('span', { className: 'tn-notify-row-title' }, ev.label),
            el('span', { className: 'tn-notify-row-desc' }, ev.desc)),
          el('input', {
            type: 'checkbox', className: 'tn-notify-switch', checked: cfg[ev.key] !== false,
            'aria-label': ev.label,
            onChange: (e) => patch(ev.key, e.target.checked),
          })))
        if (i === 0) eventNodes.push(turnContentPanel)
      })
      return el('div', { className: 'tn-notify-section' },
        err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
        el('div', { className: 'tn-notify-channel-wrap' + (pinTop ? ' tn-view-top tn-sticky-view-top' : '') },
          el('section', { className: 'tn-notify-channel' + (webOn ? '' : ' is-off') },
          el('div', { className: 'tn-notify-channel-mark' },
            el('span', { className: 'tn-notify-kicker' }, t('notifyChannelKicker')),
            el('span', { className: 'tn-notify-channel-icon', 'aria-hidden': 'true' },
              el('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' },
                el('path', { d: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' }),
                el('path', { d: 'M10 21h4' }))),
            el('span', { className: 'tn-notify-status tn-notify-status-' + channelState }, t(channelStatusKey))),
          el('div', { className: 'tn-notify-channel-body' },
            el('div', { className: 'tn-notify-channel-head' },
              el('h3', { className: 'tn-notify-channel-title' }, t('webNotify')),
              el('label', { className: 'tn-notify-channel-toggle' },
                el('span', null, webOn ? t('notifyStatusOn') : t('notifyStatusOff')),
                el('input', {
                  type: 'checkbox', className: 'tn-notify-switch', checked: webOn,
                  disabled: perm === 'unsupported' || perm === 'denied',
                  'aria-label': t('webNotify'),
                  onChange: (e) => patch('webNotify', e.target.checked),
                }))),
            el('p', { className: 'tn-notify-channel-desc' }, RUNTIME === 'desktop' ? t('webNotifyDescDesktop') : t('webNotifyDesc')),
            perm === 'unsupported'
              ? el('p', { className: 'tn-err tn-notify-perm' }, RUNTIME === 'desktop' ? t('permUnsupportedDesktop') : t('permUnsupported'))
              : null,
            RUNTIME === 'web' && perm === 'denied'
              ? el('p', { className: 'tn-err tn-notify-perm' }, t('permDenied'))
              : null,
            RUNTIME === 'web' && perm === 'default'
              ? el('div', { className: 'tn-notify-auth' },
                el('span', { className: 'tn-hint' }, t('permDefault')),
                el('button', { className: 'tn-btn', onClick: () => { void onGrantNotify() } }, t('grantAction')))
              : null,
            RUNTIME === 'web' && perm === 'granted'
              ? el('p', { className: 'tn-hint tn-notify-perm' }, t('permGranted') + ' · ' + t('webNotifyHint'))
              : null))),
        el('section', { className: 'tn-notify-events' },
          el('div', { className: 'tn-notify-events-head' },
            el('div', { className: 'tn-notify-events-heading' },
              el('h3', { className: 'tn-notify-events-title' }, t('notifyEventsTitle')),
              el('p', { className: 'tn-notify-events-hint' }, t('notifyEventsHint'))),
            el('span', { className: 'tn-notify-tally', 'aria-live': 'polite' }, t('notifyEnabledCount', { count: enabledCount, total: events.length }))),
          el('div', { className: 'tn-notify-list' }, eventNodes)),
        el('p', { className: 'tn-note' }, t('configHint')))
    }

    // Token Plan 页面(0.4.3):从设置中独立出来,承载 Token Plan Key 管理与生效时间轴。
    function TokenPlanPage(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      // 时间轴卡片编辑:仅保存单次周期的开始 / 结束 / 订阅费,不涉及整份计划设置。
      const [timelineEdit, setTimelineEdit] = React.useState(null) // { key, windowId, start, end, fee }
      const [timelineEditErr, setTimelineEditErr] = React.useState(null)
      const [timelineEditBusy, setTimelineEditBusy] = React.useState(false)
      // TokenPlan 草稿的只读镜像:让周期编辑器 / 时间轴看到尚未落盘的周期修改。
      const [planDraftMirror, setPlanDraftMirror] = React.useState(null)
      // 周期编辑器的修改通过它写进 TokenPlanKeyManageSection 的 plans 草稿(不直接落盘)。
      const planDraftBridge = React.useRef(null)
      const timelineScrollRef = React.useRef(null)
      const [timelineHeat, setTimelineHeat] = React.useState({ status: 'idle', key: '', days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null })
      const [timelineTokens, setTimelineTokens] = React.useState({ status: 'idle', analysis: null, error: null })
      const [heatSelectedDate, setHeatSelectedDate] = React.useState(null)
      const cycleEditorOpen = props.cycleEditorOpen === true
      const openCycleEditor = () => { if (typeof props.onCycleEditorChange === 'function') props.onCycleEditorChange(true) }
      const closeCycleEditor = () => {
        setTimelineEdit(null)
        setTimelineEditErr(null)
        setHeatSelectedDate(null)
        if (typeof props.onCycleEditorChange === 'function') props.onCycleEditorChange(false)
      }
      const timelineCurrency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'
      const timelinePlans = planDraftMirror || (snap.config && snap.config.plans)
      const timeline = cycleEditorOpen
        ? cycleTimelineOf(timelinePlans, snap.config && snap.config.providers, Date.now())
        : null
      const timelineEditRow = timelineEdit !== null && timeline !== null
        ? timeline.rows.find((r) => r.key === timelineEdit.key)
        : null
      const timelineEditWindow = timelineEditRow !== undefined && timelineEditRow !== null
        ? timelineEditRow.windows.find((w) => w.id === timelineEdit.windowId)
        : null
      // 0.4.0-preview.3:正在编辑的时间窗 → 时间轴对应卡片加高亮(is-editing)
      if (timeline !== null && timelineEdit !== null) timeline.editingId = timelineEdit.windowId
      // 时间轴左右各带两个月缓冲：初次打开 / 重新打开时把视口停在 dataMin ~ dataMax，
      // 与旧版默认看到的周期区间完全一致；缓冲月只有拖动时间轴后才进入视野。
      React.useLayoutEffect(() => {
        if (!cycleEditorOpen) return
        const scroller = timelineScrollRef.current
        if (!scroller) return
        const lane = scroller.querySelector('.tn-tl-lane')
        const leftFrac = Number(scroller.dataset.tlLeftFrac)
        if (lane && Number.isFinite(leftFrac)) scroller.scrollLeft = leftFrac * lane.getBoundingClientRect().width
      }, [
        cycleEditorOpen,
        timeline !== null ? timeline.rows.length : 0,
        timeline !== null ? timeline.leftFrac : 0,
        timeline !== null ? timeline.dataFrac : 0,
      ])
      // 周期卡片的“已用 tokens”：进入编辑器时按当前时间轴范围拉一次使用分析，
      // 使用现有 analysis 周期口径（不新增 RPC / 不改 host）；加载失败只显示占位，不影响时间轴。
      const timelineTokenRangeKey = timeline !== null ? timeline.min + ':' + timeline.max : ''
      React.useEffect(() => {
        if (!cycleEditorOpen || timeline === null || timeline.rows.length === 0 || timelineTokenRangeKey === '') {
          setTimelineTokens({ status: 'idle', analysis: null, error: null })
          return undefined
        }
        let alive = true
        setTimelineTokens({ status: 'loading', analysis: null, error: null })
        void Promise.resolve()
          .then(() => api.getUsageAnalysis(timeline.min, timeline.max))
          .then((res) => {
            if (!alive) return
            if (res === null || typeof res !== 'object' || res.ok !== true || !res.value) {
              throw new Error(res && res.error && res.error.message ? res.error.message : 'RPC failed')
            }
            setTimelineTokens({ status: 'ready', analysis: res.value, error: null })
          })
          .catch((error) => {
            if (alive) setTimelineTokens({ status: 'error', analysis: null, error: String(error && error.message ? error.message : error) })
          })
        return () => { alive = false }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [cycleEditorOpen, timelineTokenRangeKey])
      if (timeline !== null) {
        timeline.tokenStatus = timelineTokens.status
        if (timelineTokens.status === 'ready') {
          const tokenCounts = cycleTimelineTokenCountsOf(timelineTokens.analysis, timeline)
          for (const row of timeline.rows) {
            for (const w of row.windows) w.tokensUsed = tokenCounts.get(row.key + '\u0000' + w.id)
          }
        }
      }
      const timelineHeatKey = timelineEditRow !== null && timelineEditRow !== undefined ? timelineEditRow.key : ''
      // 用"今天结束"作上限而不是 Date.now():同一渲染日内保持稳定,避免 effect 依赖抖动。
      const heatNow = new Date()
      heatNow.setHours(23, 59, 59, 999)
      const timelineHeatRange = timelineEditRow !== null && timelineEditRow !== undefined
        ? cycleTimelineHeatDays(timelineEditRow, heatNow.getTime())
        : null
      const timelineHeatStart = timelineHeatRange !== null && timelineHeatRange !== undefined ? timelineHeatRange.start : 0
      const timelineHeatEnd = timelineHeatRange !== null && timelineHeatRange !== undefined ? timelineHeatRange.end : 0
      React.useEffect(() => {
        let alive = true
        if (!cycleEditorOpen || timelineHeatKey === '' || timelineHeatRange === null || timelineHeatRange.days.length === 0) {
          setTimelineHeat({ status: 'idle', key: '', days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null })
          return () => { alive = false }
        }
        if (typeof api.getUsageAnalysis !== 'function') {
          setTimelineHeat({ status: 'error', key: timelineHeatKey, days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: t('cycleTimelineHeatEmpty') })
          return () => { alive = false }
        }
        setTimelineHeat({ status: 'loading', key: timelineHeatKey, days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: null })
        api.getUsageAnalysis(timelineHeatStart, timelineHeatEnd).then((res) => {
          if (!alive) return
          if (res === null || typeof res !== 'object' || res.ok !== true || !res.value) {
            throw new Error(res && res.error && res.error.message ? res.error.message : 'RPC failed')
          }
          const heatData = cycleTimelineHeatOf(res.value.daily, timelineHeatKey)
          setTimelineHeat({ status: 'ready', key: timelineHeatKey, ...heatData, error: null })
        }).catch((error) => {
          if (!alive) return
          setTimelineHeat({ status: 'error', key: timelineHeatKey, days: {}, maxTokens: 0, totalTokens: 0, totalCost: 0, activeDays: 0, error: String(error && error.message ? error.message : error) })
        })
        return () => { alive = false }
      }, [cycleEditorOpen, timelineHeatKey, timelineHeatStart, timelineHeatEnd])
      const openTimelineEdit = (row, win) => {
        if (timelineEditBusy) return
        setHeatSelectedDate(null)
        setTimelineEdit({
          key: row.key,
          windowId: win.id,
          start: localInputValue(new Date(win.start)),
          end: localInputValue(new Date(win.end)),
          fee: String(win.fee),
        })
        setTimelineEditErr(null)
      }
      const cancelTimelineEdit = () => {
        if (timelineEditBusy) return
        setTimelineEdit(null)
        setTimelineEditErr(null)
        setHeatSelectedDate(null)
      }
      const pickTimelineHeatDay = (date) => {
        setHeatSelectedDate((prev) => (prev === date ? null : date))
      }
      const saveTimelineEdit = () => {
        if (timelineEdit === null || timelineEditRow === null || timelineEditRow === undefined || timelineEditWindow === null || timelineEditWindow === undefined) return
        const start = cycleEditBoundaryMs(timelineEdit.start, timelineEditWindow.start)
        const end = cycleEditBoundaryMs(timelineEdit.end, timelineEditWindow.end)
        const fee = Number(timelineEdit.fee)
        if (!Number.isFinite(start) || !Number.isFinite(end) || !(end > start)) {
          setTimelineEditErr(t('cycleTimelineEditRangeInvalid'))
          return
        }
        if (!Number.isFinite(fee) || fee < 0) {
          setTimelineEditErr(t('cycleTimelineEditFeeInvalid'))
          return
        }
        const savedPlans = timelinePlans || {}
        const target = savedPlans[timelineEdit.key]
        if (target === null || target === undefined || typeof target !== 'object') {
          setTimelineEditErr(t('cycleTimelineEditMissing'))
          return
        }
        setTimelineEditErr(null)
        const bridge = planDraftBridge.current
        if (!bridge || typeof bridge.patchTimeline !== 'function') {
          setTimelineEditErr(t('cycleTimelineEditMissing'))
          return
        }
        // 只把修改写进 plans 草稿;左下角「保存更改」之前配置保持原值。
        bridge.patchTimeline({
          key: timelineEdit.key,
          kind: timelineEditWindow.kind,
          tid: timelineEditWindow.tid,
          start,
          end,
          fee,
        })
        setTimelineEdit(null)
        setHeatSelectedDate(null)
      }
      // 进入周期编辑器时只隐藏 Token Plan 页面,保持挂载以免未保存草稿丢失。
      return el('div', { className: 'tn-cycle-editor-host' },
        el('div', { className: 'tn-settings-section', style: cycleEditorOpen ? { display: 'none' } : undefined },
          el(TokenPlanKeyManageSection, {
            hooks: props.hooks, api, onDirty: props.onDirty, onOpenCycleEditor: openCycleEditor,
            draftBridge: planDraftBridge, onPlanDraftChange: setPlanDraftMirror,
          })),
        cycleEditorOpen
          ? el('div', { className: 'tn-cycle-editor' },
            renderCycleTimeline(timeline, timelineCurrency, closeCycleEditor, openTimelineEdit, timelineScrollRef),
            timelineEditRow !== null && timelineEditRow !== undefined && timelineHeatRange !== null
              ? renderCycleTimelineHeat(timelineEditRow, timelineHeat, timelineCurrency, timelineHeatRange, heatSelectedDate, pickTimelineHeatDay)
              : null,
            timelineEdit !== null && timelineEditRow !== null && timelineEditRow !== undefined && timelineEditWindow !== null && timelineEditWindow !== undefined
              ? renderCycleTimelineEdit(
                timelineEdit, timelineEditRow, timelineEditWindow, timelineCurrency, timelineEditBusy, timelineEditErr,
                (field, value) => { setTimelineEditErr(null); setTimelineEdit((prev) => (prev === null ? prev : { ...prev, [field]: value })) },
                () => { void saveTimelineEdit() },
                cancelTimelineEdit)
              : null)
          : null)
    }

    function SettingsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [cfgErr, setCfgErr] = React.useState(null)
      // 清除记录数据流程:图形验证码拖动滑块(captchaValue 0..100,拖到底 = 验证通过);
      // clearCode = 随机 8 位验证码;clearInput = 用户输入;clearStage = 0 未确认 / 1 第一次确认
      const [captchaValue, setCaptchaValue] = React.useState(0)
      const [captchaSpan, setCaptchaSpan] = React.useState(0)
      const [captchaArmed, setCaptchaArmed] = React.useState(false)
      const [clearCode, setClearCode] = React.useState('')
      const [clearInput, setClearInput] = React.useState('')
      const [clearStage, setClearStage] = React.useState(0)
      const [clearBusy, setClearBusy] = React.useState(false)
      const [clearMsg, setClearMsg] = React.useState(null)
      const [clearErr, setClearErr] = React.useState(null)
      const dragRef = React.useRef(null)
      const CAPTCHA_KNOB = 46
      // 宿主是否已暴露 clearUsage(未重启 DSH 时旧进程的 remote 没有该方法)
      const [clearAvailable] = React.useState(() => (typeof api.hasClearUsage === 'function' ? api.hasClearUsage() : false))

      const genCode = () => {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
        let s = ''
        for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)]
        return s
      }

      const beginDrag = (e) => {
        if (!clearAvailable || captchaArmed || clearBusy) return
        const track = e.currentTarget
        if (track === null || typeof track.getBoundingClientRect !== 'function') return
        const rect = track.getBoundingClientRect()
        setCaptchaSpan(Math.max(1, rect.width - CAPTCHA_KNOB))
        dragRef.current = { rect }
        if (typeof track.setPointerCapture === 'function') {
          try { track.setPointerCapture(e.pointerId) } catch { /* ignore */ }
        }
        setClearErr(null)
        setClearMsg(null)
        if (typeof e.preventDefault === 'function') e.preventDefault()
      }

      const moveDrag = (e) => {
        const d = dragRef.current
        if (d === null || d === undefined || d.rect === undefined) return
        const span = Math.max(1, d.rect.width - CAPTCHA_KNOB)
        const x = Math.max(0, Math.min(d.rect.width, e.clientX - d.rect.left - CAPTCHA_KNOB / 2))
        setCaptchaValue(Math.round((x / span) * 100))
      }

      const endDrag = (e) => {
        const d = dragRef.current
        if (d === null || d === undefined) return
        dragRef.current = null
        const span = Math.max(1, d.rect.width - CAPTCHA_KNOB)
        const x = Math.max(0, Math.min(d.rect.width, (typeof e.clientX === 'number' ? e.clientX : d.rect.left) - d.rect.left - CAPTCHA_KNOB / 2))
        if (Math.round((x / span) * 100) >= 97) {
          // 拖到底 → 验证通过(锁定绿色),进入输码确认阶段
          setCaptchaArmed(true)
          setCaptchaValue(100)
          if (clearCode === '') setClearCode(genCode())
        } else {
          setCaptchaValue(0)
        }
      }

      const onConfirm = async () => {
        setClearErr(null)
        setClearMsg(null)
        if (!clearAvailable) { setClearErr(t('clearHostUnavailable')); return }
        if (!captchaArmed) { setClearErr(t('clearSlideFirst')); return }
        if (clearInput !== clearCode) { setClearErr(t('clearCodeMismatch')); return }
        if (clearStage === 0) { setClearStage(1); return }
        // 第二次确认 → 真正清除
        setClearBusy(true)
        try {
          const value = await api.clearUsage()
          const count = (value && typeof value.cleared === 'number') ? value.cleared : 0
          setClearStage(0)
          setClearInput('')
          setClearCode('')
          setCaptchaArmed(false)
          setCaptchaValue(0)
          setCaptchaSpan(0)
          setClearMsg(t('clearedOk', { count }))
          if (typeof props.onCleared === 'function') props.onCleared()
        } catch (error) {
          setClearStage(1)
          setClearErr(String(error && error.message ? error.message : error))
        } finally {
          setClearBusy(false)
        }
      }

      // 0.3.8:插件配置改为草稿模式——更改先写入本地草稿(界面即时按草稿值显示),
      // 经悬浮保存按钮 / 切换选项卡 / 退出确认统一保存,不再逐项立即 updateConfig
      const [cfgDraft, setCfgDraft] = React.useState(null)
      const localUnifiedPref = readUnifiedVisualsPref()
      const cfg = {
        ...(snap.config || {}),
        ...(localUnifiedPref !== null ? { unifiedVisuals: localUnifiedPref } : {}),
        ...(cfgDraft || {}),
      }
      const patchCfg = (key, value) => {
        // 视觉效果开关直接作用于当前界面(localStorage 同步写入,旧宿主也生效),
        // 同时进入草稿,由保存按钮写回宿主配置。
        if (key === 'unifiedVisuals' && typeof value === 'boolean') {
          writeUnifiedVisualsPref(value)
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
        }
        setCfgDraft((prev) => ({ ...(prev || {}), [key]: value }))
      }
      const savePluginConfig = async () => {
        if (cfgDraft === null) return
        const snapshot = cfgDraft
        const payload = snapshot
        try {
          if (typeof payload.unifiedVisuals === 'boolean') writeUnifiedVisualsPref(payload.unifiedVisuals)
          await api.updateConfig(payload)
          setCfgDraft((prev) => (prev === snapshot ? null : prev))
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
        } catch (err) {
          setCfgErr(String(err && err.message ? err.message : err))
        }
      }
      // 0.3.8:向设置页容器登记草稿状态与保存函数(每次渲染保持最新闭包)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('cfg', cfgDraft !== null, savePluginConfig)
      })
      return el('div', { className: 'tn-settings-section' },
        // 插件配置(原「消耗统计」视图中的配置项,0.3.8 起草稿 + 统一保存)
        el('div', { className: 'tn-subhead' }, t('settingsSectionTitle')),
        cfgErr ? el('div', { className: 'tn-err' }, t('error', { error: cfgErr })) : null,
        el('div', { className: 'tn-settings-grid' },
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('pluginEnabled')),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: cfg ? cfg.enabled : true, onChange: (e) => patchCfg('enabled', e.target.checked) }),
              t('pluginEnabledDesc'))),
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('storeDays')),
            el('div', { className: 'tn-range-row' },
              el('input', { className: 'tn-range', type: 'range', min: 1, max: 3650, step: 1, value: cfg ? cfg.storeDays : 365, onChange: (e) => patchCfg('storeDays', Number(e.target.value)) }),
              el('span', { className: 'tn-range-value' }, fmt(cfg ? cfg.storeDays : 365) + 'd'))),
        ),
        el('p', { className: 'tn-note' }, t('configHint')),

        // Provider ID 管理(0.3.2)
        el(ProviderIdManageSection, { hooks: props.hooks, api }),

        // 清除记录数据
        el('div', { className: 'tn-subhead' }, t('clearDataTitle')),
        el('div', { className: 'tn-clear-panel' },
          el('p', { className: 'tn-price-note' }, t('clearDataDesc')),
          el('ol', { className: 'tn-clear-steps' },
            el('li', null, t('clearStep1')),
            el('li', null, t('clearStep2')),
            el('li', null, t('clearStep3'))),
          !clearAvailable
            ? el('p', { className: 'tn-clear-err' }, t('clearHostUnavailable'))
            : el('div', { className: 'tn-captcha-row' },
              el('div', {
                className: 'tn-captcha' + (captchaArmed ? ' done' : '') + (!clearAvailable ? ' disabled' : ''),
                onPointerDown: beginDrag,
                onPointerMove: moveDrag,
                onPointerUp: endDrag,
                onPointerCancel: endDrag,
              },
                el('div', { className: 'tn-captcha-fill', style: { width: captchaValue + '%' } }),
                el('div', { className: 'tn-captcha-hint' }, captchaArmed ? t('clearSlideDone') : t('clearSlideHint')),
                el('div', { className: 'tn-captcha-knob', style: { left: Math.round(captchaSpan > 0 ? (captchaValue / 100) * captchaSpan : 0) + 'px' } }, captchaArmed ? '✓' : '»'))),
          el('div', { className: 'tn-custom' },
            clearCode !== '' && captchaArmed
              ? el('span', { className: 'tn-clear-code' }, clearCode)
              : el('span', { className: 'tn-hint' }, captchaArmed ? t('clearCodeHint') : t('clearSlideFirst')),
            clearCode !== '' && captchaArmed
              ? el('button', { className: 'tn-btn', onClick: () => setClearCode(genCode()) }, t('clearCodeRefresh'))
              : null),
          el('div', { className: 'tn-custom' },
            el('input', { className: 'tn-input', placeholder: t('clearCodePlaceholder'), value: clearInput, disabled: !clearAvailable || !captchaArmed || clearBusy, onChange: (e) => setClearInput(e.target.value) })),
          clearErr ? el('p', { className: 'tn-clear-err' }, clearErr) : null,
          clearMsg ? el('p', { className: 'tn-clear-ok' }, clearMsg) : null,
          el('div', { className: 'tn-custom' },
            clearStage === 0
              ? el('button', { className: 'tn-danger-btn', disabled: !clearAvailable || !captchaArmed || clearInput === '' || clearBusy, onClick: () => { void onConfirm() } }, t('clearConfirm1'))
              : el('button', { className: 'tn-danger-btn', disabled: clearBusy, onClick: () => { void onConfirm() } }, clearBusy ? t('clearing') : t('clearConfirm2'))))
      )
    }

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
      const [draft, setDraft] = React.useState(null)
      const [bulkDraft, setBulkDraft] = React.useState({})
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

    // ── 今日消耗(0.3.3):顶部导航第一个标签页 ────────────────────────────────
    // 展示:今天的模型消耗金额占比饼图 + 各模型 tokens 消耗量 + 今天的消费情况。
    // 复用 getUsageStats(今日 00:00 → 现在)与饼图绘制(pieArc / colorMapOf)。
    function TodaySection(props) {
      const api = props.api
      const snap = useStore(props.hooks.taskNotice)
      const el = React.createElement
      const clearVersion = props.clearVersion || 0
      const stickyTop = props.stickyTop === true
      const [data, setData] = React.useState({ status: 'idle', stats: null, entries: [], error: null, entriesError: null, actualSpend: null, actualModels: null })
      const [hover, setHover] = React.useState(null)
      const [entryPage, setEntryPage] = React.useState(0) // 明细翻页:每页最多 20 条

      const todayStart = () => {
        const d = new Date()
        d.setHours(0, 0, 0, 0)
        return d.getTime()
      }

      const todayReq = React.useRef(0)
      const load = React.useCallback(async () => {
        const seq = ++todayReq.current
        setData({ status: 'loading', stats: null, entries: [], error: null, entriesError: null, actualSpend: null, actualModels: null })
        const start = todayStart()
        const end = Date.now()
        const analysisPromise = Promise.resolve()
          .then(() => api.getUsageAnalysis(start, end))
          .then((res) => (res !== null && typeof res === 'object' && res.ok === true) ? res.value : null)
          .catch(() => null)
        // 两次 RPC 相互独立:同时发出,少等一次往返;明细失败仍不影响统计结果。
        let entriesError = null
        const entriesPromise = Promise.resolve()
          .then(() => api.getUsageEntries(start, end))
          .then((er) => {
            if (er !== null && typeof er === 'object' && er.ok === false) {
              throw new Error((er.error && er.error.message) ? er.error.message : 'RPC failed: getUsageEntries')
            }
            return (er !== null && typeof er === 'object' && er.ok === true && er.value && Array.isArray(er.value.entries)) ? er.value.entries : []
          })
          .catch((error) => {
            entriesError = String(error && error.message ? error.message : error)
            return []
          })
        try {
          const result = await api.getUsageStats(start, end)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          const entries = await entriesPromise
          if (seq !== todayReq.current) return
          setData({ status: 'ready', stats: result.value, entries, error: null, entriesError, actualSpend: null, actualModels: null })
          void analysisPromise.then((analysisValue) => {
            if (analysisValue === null || seq !== todayReq.current) return
            const actualSpend = actualTotalOfAnalysis(analysisValue)
            const actualModels = (analysisValue !== null && typeof analysisValue === 'object' && Array.isArray(analysisValue.models)) ? analysisValue.models : []
            setData((prev) => (prev.status === 'ready' && prev.stats === result.value ? { ...prev, actualSpend, actualModels } : prev))
          })
        } catch (error) {
          if (seq !== todayReq.current) return
          setData({ status: 'error', stats: null, entries: [], error: String(error && error.message ? error.message : error), entriesError: null, actualSpend: null, actualModels: null })
        }
      }, [api])

      React.useEffect(() => { void load() }, [load])
      React.useEffect(() => { if (clearVersion > 0) void load() }, [clearVersion, load])

      // 价格/套餐变化后重算今日金额
      // 0.3.14 性能:签名只依赖三份配置对象——悬停饼图会高频重渲染本组件,
      // 不能在每次渲染时 JSON.stringify 整份价格/套餐配置。
      const priceSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      React.useEffect(() => {
        if (data.status === 'ready' && priceSignature !== '') void load()
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [priceSignature])

      const stats = data.stats
      const actualMaps = React.useMemo(() => actualSpendMapsOf(data.actualModels), [data.actualModels])
      const entries = (data && Array.isArray(data.entries)) ? data.entries : []
      const rows = (stats && Array.isArray(stats.keys)) ? stats.keys : []
      // 明细翻页(0.3.7):每页最多 20 条,数据刷新后页码越界自动收敛
      const pageCount = Math.max(1, Math.ceil(entries.length / 20))
      const entryPageIndex = Math.min(entryPage, pageCount - 1)
      const pageEntries = entries.slice(entryPageIndex * 20, entryPageIndex * 20 + 20)
      const pagerEl = entries.length > 20
        ? el('div', { style: { display: 'flex', gap: '8px', alignItems: 'center', marginTop: '6px' } },
          el('button', { className: 'tn-btn', disabled: entryPageIndex === 0, onClick: () => setEntryPage(entryPageIndex - 1) }, t('pagerPrev')),
          el('span', { className: 'tn-hint' }, t('pagerInfo', { page: entryPageIndex + 1, pages: pageCount, n: entries.length })),
          el('button', { className: 'tn-btn', disabled: entryPageIndex >= pageCount - 1, onClick: () => setEntryPage(entryPageIndex + 1) }, t('pagerNext')))
        : null
      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency === '$') ? '$' : '¥'
      const catalog = snap.catalog // 0.3.7:模型显示名来源(全局模型设置优先,官方目录兜底)
      const modelNames = React.useMemo(
        () => modelNameIndexOf(snap.config && snap.config.providers),
        [snap.config && snap.config.providers],
      )
      const dirList = (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : []
      // 0.3.14 性能:聚合 / 配色 / 饼图分块只依赖统计结果与显示配置。鼠标在饼图上
      // 移动会高频重渲染本组件,这些派生数据用 useMemo 复用,不再每次渲染重算。
      const derived = React.useMemo(() => {
        // 按 (Key · 模型) 聚合:今日各模型 tokens 与金额(0.3.12:不同 Key 的同名模型
        // 各成一条,不再跨 Key 合并)
        const modelMap = new Map()
        for (const row of rows) {
          const models = Array.isArray(row.models) ? row.models : []
          const rowKey = (row && typeof row.key === 'string' && row.key !== '') ? row.key : ''
          for (const m of models) {
            const name = (m && typeof m.model === 'string' && m.model !== '') ? m.model : 'unknown'
            const provider = (m && typeof m.provider === 'string' && m.provider !== '') ? m.provider : rowKey
            const gkey = rowKey + '\u0000' + name
            let agg = modelMap.get(gkey)
            if (agg === undefined) {
              agg = { key: rowKey, label: name, model: name, provider, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, tokens: 0, cost: 0 }
              modelMap.set(gkey, agg)
            }
            agg.calls += m.calls
            agg.cacheIn += m.cacheIn
            agg.cacheOut += m.cacheOut
            agg.output += m.output
            agg.cacheWrite += m.cacheWrite
            agg.reasoning += m.reasoning
            agg.tokens += (m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning)
            agg.cost += m.cost || 0
          }
        }
        const modelRows = [...modelMap.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens)
        // 模型配色(0.3.12):一条 (Key · 模型) 一色,同一张图内互不相同
        const colorOf = colorMapOf(modelRows)
        // Provider 色块(仅用于 Provider 图例):按出现顺序取色,不再取模以免第 15 项起重复
        const providerColorMap = new Map()
        for (const m of modelRows) {
          if (!providerColorMap.has(m.provider)) providerColorMap.set(m.provider, colorAt(providerColorMap.size))
        }
        const providerColorOf = (m) => providerColorMap.get(m.provider)
        const totalCost = modelRows.reduce((a, m) => a + (m.cost || 0), 0)
        // 图例项(0.3.7):色块 + Provider 显示名 · ID(不区分模型、不显示模型名与用量)
        const legendItems = [...providerColorMap.keys()].map((pid) => {
          const lbl = providerRowLabel({ key: pid, provider: pid, providerName: providerDisplayOf(dirList, pid) }, dirList)
          return { pid, color: providerColorMap.get(pid), text: lbl.main + (lbl.sub ? ' · ' + lbl.sub : '') }
        })
        // 图例列宽按最长标签的字数自适应(12px 字号:CJK ≈12px/字、拉丁 ≈7px/字,另加色块与间距 22px);
        // min(…px, 50%) 保证每行至少 2 项,grid 上下行对齐——ID 越短每行放的图例越多
        const legendTrackPx = Math.max(140, ...legendItems.map((it) => {
          let w = 22
          for (const ch of it.text) w += ch.charCodeAt(0) > 0x2e80 ? 12 : 7
          return w
        }))
        // 饼图分块(今日 (Key · 模型) 金额占比;单模型整圆拆半环,0.3.3)
        const pieModels = totalCost > 0 ? modelRows.filter((m) => (m.cost || 0) > 0) : []
        const slices = buildSlices(pieModels, totalCost, colorOf)
        const totals = modelRows.reduce((a, m) => ({
          calls: a.calls + m.calls,
          cacheIn: a.cacheIn + m.cacheIn,
          cacheOut: a.cacheOut + m.cacheOut,
          output: a.output + m.output,
          tokens: a.tokens + m.tokens,
          cost: a.cost + (m.cost || 0),
        }), { calls: 0, cacheIn: 0, cacheOut: 0, output: 0, tokens: 0, cost: 0 })
        return { modelRows, colorOf, providerColorOf, legendItems, legendTrackPx, pieModels, slices, totalCost, totals }
        // rows 只在统计刷新时变化;snap.config 变化会带来新的显示名/币种
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rows, snap.config])
      const { modelRows, colorOf, providerColorOf, legendItems, legendTrackPx, pieModels, slices, totalCost, totals } = derived
      // 悬停索引在数据刷新(切片变少/清空)后可能越界,越界时不渲染气泡
      const hovered = (hover !== null && slices[hover.idx] !== undefined) ? slices[hover.idx] : null

      return el('div', { className: 'tn-analysis' },
        (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
        data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load() } }, t('retry'))) : null,
        data.status === 'ready' && modelRows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
        data.status === 'ready' && modelRows.length > 0
          ? el('div', { className: 'tn-analysis-body tn-today-body' },
            // 今日三项核心数字合为一条指标带：总消耗黄、花费蓝。
            el('div', { className: stickyTop ? 'tn-today-sticky-metrics' : undefined },
              el('div', { className: 'tn-metrics tn-metrics-3' },
              el('div', { className: 'tn-card' },
                tokenMetricLabel(t('statTokens')),
                el('div', { className: 'tn-card-value' }, num(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning))),
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('statCalls')),
                el('div', { className: 'tn-card-value' }, num(stats.calls))),
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('costChip')),
                el('div', { className: 'tn-card-value' }, money(stats.totals.cost, currency)),
                typeof data.actualSpend === 'number'
                  ? el('div', { className: 'tn-card-sub', 'data-tn-tip': t('actualSpendHint') }, t('realSpendLabel') + ' ', money(data.actualSpend, currency))
                  : null))),
            // 比例图放在浅色焦点面板里，图例与表格不再各自成为孤岛。
            el('section', { className: 'tn-spotlight' },
              el('div', { className: 'tn-block-head' },
                el('h3', { className: 'tn-block-title' }, t('todayPieTitle'))),
              el('div', { className: 'tn-pie-wrap' },
                el('div', { className: 'tn-pie-box', onMouseLeave: () => setHover(null) },
                  el('svg', { width: 180, height: 180, viewBox: '0 0 180 180' },
                    slices.map((s, si) => el('path', {
                      key: chartIdOf(s.m) + ':' + si,
                      d: pieArc(90, 90, 74, 46, s.start, s.end),
                      fill: s.color,
                      stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                      strokeWidth: s.seam ? 0 : 1.5,
                      style: { cursor: 'pointer', opacity: hovered !== null && hovered.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
                      onMouseMove: (e) => {
                        setHover({ idx: si, x: e.clientX, y: e.clientY })
                      },
                      onMouseLeave: () => setHover(null),
                    })),
                    el('text', { x: 90, y: 90, textAnchor: 'middle', fontSize: 14, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))', 'aria-label': fmtExact(totalCost) }, fmtMoney(totalCost, currency)),
                    el('text', { x: 90, y: 107, textAnchor: 'middle', fontSize: 10, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('total'))),
                  hovered !== null
                    ? el(ChartTip, { x: hover.x, y: hover.y },
                      el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hovered.m.model }, modelDisplayName(hovered.m.model, catalog, modelNames, hovered.m.provider)),
                      el('div', null, t('total') + ' ' + fmt(hovered.m.tokens) + ' ' + t('tokensUnit')),
                      el('div', null, t('money') + ' ' + fmtMoney(hovered.m.cost, currency) + ' · ' + ((hovered.m.cost / totalCost) * 100).toFixed(1) + '%'))
                    : null),
                el('div', { className: 'tn-legend' },
                  pieModels.map((m) => el('div', { className: 'tn-legend-item', key: chartIdOf(m) },
                    el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
                    el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames, m.provider) + (m.key ? ' · ' + providerDisplayOf(dirList, m.key) : '')),
                    el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currency) + ' · ' + ((m.cost / totalCost) * 100).toFixed(1) + '%'))),
                  el('div', { className: 'tn-legend-item' },
                    el('span', { className: 'tn-legend-name', style: { fontWeight: 600 } }, t('total')),
                    el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(totalCost) }, fmtMoney(totalCost, currency)))))),
            // 各模型 tokens
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('h3', { className: 'tn-block-title' }, t('todayModelTokensTitle'))),
              el('div', { className: 'tn-table-wrap' },
                el('table', { className: 'tn-table' },
                  el('thead', null,
                    el('tr', null,
                      el('th', null, t('modelColumn')),
                      el('th', { className: 'num' }, t('calls')),
                      el('th', { className: 'num' }, t('cacheIn')),
                      el('th', { className: 'num' }, t('cacheOut')),
                      el('th', { className: 'num' }, t('output')),
                      el('th', { className: 'num' }, t('total')),
                      el('th', { className: 'num' }, t('money')))),
                  el('tbody', null,
                    modelRows.map((m) => el('tr', { key: chartIdOf(m) },
                      el('td', null,
                        el('span', { className: 'tn-legend-dot', style: { background: providerColorOf(m), display: 'inline-block', marginRight: '6px', verticalAlign: '-1px' } }),
                        el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames, m.provider)),
                        m.provider ? el('span', { className: 'tn-model-meta', style: { marginLeft: '6px' } }, m.provider) : null),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.calls) }, fmt(m.calls)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn) }, fmt(m.cacheIn)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheOut) }, fmt(m.cacheOut)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.output) }, fmt(m.output)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.tokens) }, fmt(m.tokens)),
                      amountCell(m.cost, actualMaps.byKeyModel.get(m.key + '\u0000' + m.model), currency))),
                    el('tr', { className: 'tn-row-total' },
                      el('td', null, t('total')),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.calls) }, fmt(totals.calls)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.cacheIn) }, fmt(totals.cacheIn)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.cacheOut) }, fmt(totals.cacheOut)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.output) }, fmt(totals.output)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(totals.tokens) }, fmt(totals.tokens)),
                      amountCell(totals.cost, data.actualSpend, currency))))),
              // 图例:色块 = Provider ID(同 Provider 同色;不区分模型、不显示模型名与用量)
              el('div', { className: 'tn-legend-grid', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(min(' + legendTrackPx + 'px, 50%), 1fr))' } },
                legendItems.map((it) => el('div', { className: 'tn-legend-item', key: it.pid },
                  el('span', { className: 'tn-legend-dot', style: { background: it.color } }),
                  el('span', { className: 'tn-legend-name', 'data-tn-tip': it.pid }, it.text))))),
            // 今日消耗明细(0.3.3):每次产生消耗的单次记录(时间倒序)
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('todayEntriesTitle')),
                  helpEl(t('todayEntriesHint')))),
              data.entriesError
                ? el('div', { className: 'tn-toolbar' },
                  el('span', { className: 'tn-err' }, t('error', { error: data.entriesError })),
                  el('button', { className: 'tn-btn', onClick: () => { void load() } }, t('retry')))
                : el('div', { className: 'tn-table-wrap tn-swap', key: 'entries:' + entryPageIndex },
                el('table', { className: 'tn-table' },
                  el('thead', null,
                    el('tr', null,
                      el('th', null, t('timeColumn')),
                      el('th', null, t('modelColumn')),
                      el('th', null, t('key')),
                      el('th', { className: 'num' }, t('cacheIn')),
                      el('th', { className: 'num' }, t('cacheOut')),
                      el('th', { className: 'num' }, t('output')),
                      el('th', { className: 'num' }, t('total')),
                      el('th', { className: 'num' }, t('money')))),
                  el('tbody', null,
                    entries.length === 0
                      ? el('tr', null, el('td', { colSpan: 8, className: 'tn-empty' }, t('empty')))
                      : pageEntries.map((en, ei) => {
                        const total = (en.cacheIn || 0) + (en.cacheOut || 0) + (en.output || 0) + (en.cacheWrite || 0) + (en.reasoning || 0)
                        const lbl = providerRowLabel(en, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                        return el('tr', { key: ei },
                          el('td', null, fmtDateTime(en.at)),
                          el('td', null, el('span', { 'data-tn-tip': en.model }, modelDisplayName(en.model, catalog, modelNames, en.provider))),
                          el('td', null, lbl.main, lbl.sub ? el('div', { className: 'tn-model-row' }, lbl.sub) : null),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.cacheIn) }, fmt(en.cacheIn)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.cacheOut) }, fmt(en.cacheOut)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.output) }, fmt(en.output)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(total) }, fmt(total)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(en.cost) }, fmtMoney(en.cost, currency)))
                      })))),
              pagerEl))
          : null)
    }

    /** 真实消费金额合计:分析结果里逐模型的 actualCost 相加,缺失时回退 cost。 */
    function actualTotalOfAnalysis(analysis) {
      if (analysis === null || typeof analysis !== 'object' || !Array.isArray(analysis.models)) return null
      let total = 0
      for (const m of analysis.models) {
        if (m === null || typeof m !== 'object') continue
        if (typeof m.actualCost === 'number' && Number.isFinite(m.actualCost)) total += m.actualCost
        else if (typeof m.cost === 'number' && Number.isFinite(m.cost)) total += m.cost
      }
      return total
    }

    /** 由分析 models 建立真实消费映射:Key·模型 / Key / 模型 三种汇总。 */
    function actualSpendMapsOf(models) {
      const byKeyModel = new Map()
      const byKey = new Map()
      const byModel = new Map()
      const add = (map, name, value) => { map.set(name, (map.get(name) ?? 0) + value) }
      if (Array.isArray(models)) {
        for (const m of models) {
          if (m === null || typeof m !== 'object') continue
          const actual = (typeof m.actualCost === 'number' && Number.isFinite(m.actualCost))
            ? m.actualCost
            : ((typeof m.cost === 'number' && Number.isFinite(m.cost)) ? m.cost : null)
          if (actual === null) continue
          if (typeof m.key === 'string') add(byKey, m.key, actual)
          if (typeof m.model === 'string') add(byModel, m.model, actual)
          if (typeof m.key === 'string' && typeof m.model === 'string') add(byKeyModel, m.key + '\u0000' + m.model, actual)
        }
      }
      return { byKeyModel, byKey, byModel }
    }

    /** 真实消费金额与统计口径金额是否有差异(容忍浮点累加误差)。 */
    function actualAmountDiffers(actual, cost) {
      return typeof actual === 'number' && Number.isFinite(actual)
        && Math.abs(actual - ((typeof cost === 'number' && Number.isFinite(cost)) ? cost : 0)) > 1e-6
    }

    /** 金额单元格:实际金额与统计口径不同时,在金额下方以小字显示真实消费金额。 */
    function amountCell(cost, actual, currency) {
      const el = React.createElement
      return el('td', { className: 'num', 'data-tn-tip': fmtExact(cost) },
        fmtMoney(cost, currency),
        actualAmountDiffers(actual, cost)
          ? el('div', { className: 'tn-table-sub', 'data-tn-tip': t('actualSpendHint') },
            t('actualShortLabel') + ' ' + fmtMoney(actual, currency))
          : null)
    }

    /** 指标带 token 类标签:主标签用正文字号,单位降一级,避免「总消耗 /tokens」挤成同一层。 */
    function tokenMetricLabel(label) {
      const el = React.createElement
      return el('p', { className: 'tn-card-label' },
        el('span', { className: 'tn-card-label-text' }, label),
        ' ',
        el('span', { className: 'tn-card-unit' }, '/tokens'))
    }

    /**
     * 使用分析页的派生数据(0.3.14):纯函数 + useMemo 复用——鼠标悬停饼图会高频
     * 重渲染 AnalysisSection,饼图分块 / 全量 (Key·模型) 配色 / 每日模型图例不能再
     * 每次渲染重算。
     * @param {object|null} analysis RPC 返回值
     * @param {boolean} otherOpen 「其它」下钻是否展开
     * @param {object} config 插件配置(币种 / Provider 目录)
     * @param {object} catalog 官方价格目录(模型显示名兜底)
     */
    function analysisViewOf(analysis, otherOpen, config, catalog) {
      const currencySymbol = (analysis && typeof analysis.currency === 'string' && analysis.currency === '$')
        ? '$'
        : ((config && config.pricing && config.pricing.currency === '$') ? '$' : '¥')
      const models = (analysis && Array.isArray(analysis.models)) ? analysis.models : []
      const keys = (analysis && Array.isArray(analysis.keys)) ? analysis.keys : []
      const rankings = (analysis && Array.isArray(analysis.rankings)) ? analysis.rankings : []
      const perCallModels = (analysis && Array.isArray(analysis.perCallModels)) ? analysis.perCallModels : []
      const daily = (analysis && Array.isArray(analysis.daily)) ? analysis.daily : []
      const maxDailyCost = (analysis && typeof analysis.maxDailyCost === 'number') ? analysis.maxDailyCost : 0
      const totalCost = models.reduce((a, m) => a + (m.cost || 0), 0)
      // 0.3.14:占比不足 10% 的小额模型合并为「其它」——合计不超过 25%,超出部分
      // 仍然独立显示(只合并占比最小的那几个);点击「其它」扇形可下钻看内部占比。
      const otherThreshold = totalCost * 0.1
      const otherBudget = totalCost * 0.25
      const smallModels = models
        .filter((m) => (m.cost || 0) > 0 && (m.cost || 0) < otherThreshold)
        .sort((a, b) => a.cost - b.cost)
      const smallCost = smallModels.reduce((a, m) => a + m.cost, 0)
      const otherRows = []
      if (smallCost <= otherBudget) {
        otherRows.push(...smallModels)
      } else {
        let acc = 0
        for (const m of smallModels) {
          if (acc + m.cost > otherBudget) break
          acc += m.cost
          otherRows.push(m)
        }
      }
      const otherIds = new Set(otherRows.map((m) => chartIdOf(m)))
      const otherSum = (pick) => otherRows.reduce((a, m) => a + (pick(m) || 0), 0)
      const otherModel = otherRows.length > 0
        ? {
          key: 'other',
          model: t('otherLabel'),
          provider: '',
          other: true,
          calls: otherSum((m) => m.calls),
          tokens: otherSum((m) => m.tokens),
          cacheIn: otherSum((m) => m.cacheIn),
          cacheOut: otherSum((m) => m.cacheOut),
          output: otherSum((m) => m.output),
          cacheWrite: otherSum((m) => m.cacheWrite),
          reasoning: otherSum((m) => m.reasoning),
          cost: otherSum((m) => m.cost),
          actualCost: otherSum((m) => (m.actualCost !== undefined ? m.actualCost : m.cost)),
          officialCost: otherSum((m) => m.officialCost),
        }
        : null
      const pieModels = totalCost > 0
        ? models.filter((m) => (m.cost || 0) > 0 && !otherIds.has(chartIdOf(m))).concat(otherModel !== null ? [otherModel] : [])
        : []
      // 官方价格金额固定为外圈100%;实际消费超过后依次落入红色分段。
      const actualTotal = models.reduce((a, m) => a + (m.actualCost ?? m.cost ?? 0), 0)
      const officialTotal = models.reduce((a, m) => a + (m.officialCost || 0), 0)
      const savedAmount = Math.max(0, officialTotal - actualTotal)
      const lossAmount = Math.max(0, actualTotal - officialTotal)
      const ringTotal = officialTotal
      const excess = Math.min(lossAmount, ringTotal)
      const redAmount = Math.min(excess, ringTotal / 2)
      const darkRedAmount = excess - redAmount
      const outerParts = ringTotal > 0
        ? actualTotal <= ringTotal
          ? [
            { cost: actualTotal, color: 'var(--dsw-alias-state-business-primary,#4f8cff)', kind: 'actual' },
            { cost: savedAmount, color: 'var(--dsw-alias-state-ok-primary,#3ba272)', kind: 'saved' },
          ].filter((p) => p.cost > 0)
          : [
            { cost: ringTotal - excess, color: 'var(--dsw-alias-state-business-primary,#4f8cff)', kind: 'actual' },
            { cost: redAmount, color: 'var(--dsw-alias-state-error-primary,#e05b5b)', kind: 'excess' },
            { cost: darkRedAmount, color: 'var(--dsw-alias-state-error-secondary,#a62626)', kind: 'excess' },
          ].filter((p) => p.cost > 0)
        : []
      // 0.3.7 修复:模型显示名来自全局模型设置(analysis.models 带 provider,可精确定位)
      const modelNames = modelNameIndexOf(config && config.providers)
      const dirList = (config && Array.isArray(config.providers)) ? config.providers : []

      // 0.3.12:图例配色 = 一条 (Key · 模型) 一色——饼图与每日费用表共用同一映射
      // (先登记饼图再补每日独有模型),任意条数下颜色都不重复,同一条目跨日期同色。
      const colorOf = colorMapOf([...pieModels, ...daily.flatMap((d) => (Array.isArray(d.models) ? d.models : []))])

      // 饼图分块(单模型整圆拆半环,0.3.3)
      const slices = buildSlices(pieModels, totalCost, colorOf)
      // 外圈两段(省钱 / 亏本),复用 buildSlices 的整圆拆半环处理
      const outerArcs = buildSlices(outerParts, ringTotal, (p) => p.color)
      // 「其它」下钻饼图(0.3.14):被合并模型在其它内部的占比
      const otherTotal = otherRows.reduce((a, m) => a + (m.cost || 0), 0)
      const otherSlices = otherOpen && otherTotal > 0 ? buildSlices(otherRows, otherTotal, colorOf) : []
      return {
        analysis, catalog, currencySymbol, models, keys, rankings, perCallModels, daily, maxDailyCost,
        totalCost, otherRows, otherModel, pieModels, actualTotal, officialTotal, savedAmount, lossAmount,
        modelNames, dirList, colorOf, slices, outerArcs, otherTotal, otherSlices,
      }
    }

    /** 滚轮停稳后的吸附目标：越过对齐点最多 200px、尚未到达最多 100px，取最近且未吸附过的点。 */
    function wheelSnapTarget(current, targets, anchor) {
      let candidate = null
      let nearest = Infinity
      for (const target of targets) {
        if (anchor !== null && anchor !== undefined && Math.abs(target - anchor) < 1.5) continue
        const offset = current - target
        if (offset > 200 || offset < -100) continue
        const distance = Math.abs(offset)
        if (distance < nearest) { nearest = distance; candidate = target }
      }
      return candidate
    }

    function AnalysisSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const pinTop = props.stickyTop === true
      const [rangeId, setRangeId] = React.useState('1m')
      const [customFrom, setCustomFrom] = React.useState(localInputValue(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)))
      const [customTo, setCustomTo] = React.useState(localInputValue(new Date()))
      const [data, setData] = React.useState({ status: 'idle', analysis: null, error: null })
      const [hover, setHover] = React.useState(null)
      const [hoverOther, setHoverOther] = React.useState(null)
      const [hoverOuter, setHoverOuter] = React.useState(null)
      const [otherOpen, setOtherOpen] = React.useState(false)
      const [hoverDay, setHoverDay] = React.useState(null)
      const [resetting, setResetting] = React.useState(null)
      const [actionErr, setActionErr] = React.useState(null)
      const [queryNonce, setQueryNonce] = React.useState(0)
      const [compactSpotlight, setCompactSpotlight] = React.useState(false)
      const analysisRootRef = React.useRef(null)
      const donutShareRef = React.useRef(null)
      const barsShareRef = React.useRef(null)
      const [shareHeights, setShareHeights] = React.useState({ donut: 0, bars: 0 })
      const compactRef = React.useRef(false)
      const wheelLockRef = React.useRef(false)
      const wheelTimerRef = React.useRef(null)
      const wheelLockSeqRef = React.useRef(0)
      // 清除账本后(设置页)自动重查分析
      const clearVersion = props.clearVersion || 0

      const computeRange = (id) => {
        return rangeBounds(id, customFrom, customTo, Date.now())
      }

      const analysisReq = React.useRef(0)
      const load = React.useCallback(async (id) => {
        const seq = ++analysisReq.current
        const { fromMs, toMs } = computeRange(id)
        setActionErr(null)
        setData({ status: 'loading', analysis: null, error: null })
        try {
          const result = await api.getUsageAnalysis(fromMs, toMs)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          if (seq !== analysisReq.current) return
          setData({ status: 'ready', analysis: result.value, error: null })
        } catch (error) {
          if (seq !== analysisReq.current) return
          setData({ status: 'error', analysis: null, error: String(error && error.message ? error.message : error) })
        }
      }, [customFrom, customTo])

      React.useEffect(() => {
        void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rangeId, queryNonce])

      React.useEffect(() => {
        if (clearVersion > 0) void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [clearVersion])

      // 使用分析页顶部饼图面板:第一次鼠标下滑先锁住滚动,把圆环压缩成分段图,
      // 过渡结束后解除锁定,让后续滚轮正常滚动页面;回到顶部恢复圆环。
      React.useEffect(() => {
        if (!pinTop) { compactRef.current = false; setCompactSpotlight(false); return undefined }
        const root = analysisRootRef.current
        if (!root) return undefined
        // 首次加载时内容可能还不足以溢出,不能按当前 scrollHeight 找滚动容器;直接找最近的滚动宿主。
        const scroller = nearestScrollHost(root)
        if (!scroller) return undefined
        const syncScroll = () => {
          let top = 0
          try { top = Number(scroller.scrollTop) || 0 } catch { top = 0 }
          if (wheelLockRef.current) {
            if (top !== 0) {
              try { scroller.scrollTop = 0 } catch { /* ignore */ }
            }
            return
          }
          if (top > 0) {
            if (!compactRef.current) { compactRef.current = true; setCompactSpotlight(true) }
          } else if (compactRef.current) {
            compactRef.current = false
            setCompactSpotlight(false)
          }
        }
        const activeShareAnimations = (stack) => {
          if (!stack || typeof stack.getAnimations !== 'function') return null
          return stack.getAnimations({ subtree: true }).filter((animation) => {
            if (animation.playState !== 'running' && animation.playState !== 'pending') return false
            const timing = animation.effect && typeof animation.effect.getComputedTiming === 'function'
              ? animation.effect.getComputedTiming()
              : null
            return timing === null || timing.iterations !== Infinity
          })
        }
        const waitForCompactionEnd = async (seq) => {
          while (wheelLockRef.current && wheelLockSeqRef.current === seq) {
            const stack = root.querySelector('.tn-share-stack')
            if (!stack || !stack.classList.contains('is-bars')) {
              await new Promise((resolve) => requestAnimationFrame(resolve))
              continue
            }
            if (typeof stack.getAnimations !== 'function') {
              await new Promise((resolve) => setTimeout(resolve, 420))
              break
            }
            const animations = activeShareAnimations(stack)
            if (animations.length === 0) {
              // 给 ResizeObserver / 重测触发的新过渡一点启动时间，再确认没有在跑的动画。
              await new Promise((resolve) => requestAnimationFrame(resolve))
              const rest = activeShareAnimations(root.querySelector('.tn-share-stack'))
              if (!rest || rest.length === 0) break
              continue
            }
            await Promise.all(animations.map((animation) => animation.finished.catch(() => {})))
          }
          if (wheelLockSeqRef.current === seq && wheelLockRef.current) {
            wheelLockRef.current = false
            if (wheelTimerRef.current !== null) {
              clearTimeout(wheelTimerRef.current)
              wheelTimerRef.current = null
            }
          }
        }
        const onWheel = (e) => {
          const raw = Number(e.deltaY) || 0
          if (raw === 0) return
          const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? Math.max(240, scroller.clientHeight || 0) : 1
          const dy = raw * unit
          if (wheelLockRef.current) {
            if (e.cancelable) e.preventDefault()
            return
          }
          let top = 0
          try { top = Number(scroller.scrollTop) || 0 } catch { top = 0 }
          if (!compactRef.current && top <= 0 && dy > 0 && donutShareRef.current) {
            // 先压缩:过渡期间吞掉滚轮,页面保持不动;动画结束后的下一次滚轮再滚动页面。
            if (e.cancelable) e.preventDefault()
            const seq = ++wheelLockSeqRef.current
            wheelLockRef.current = true
            compactRef.current = true
            setCompactSpotlight(true)
            if (wheelTimerRef.current !== null) {
              clearTimeout(wheelTimerRef.current)
            }
            // 安全兜底：动画异常不结束时避免永久锁滚轮；正常路径由 waitForCompactionEnd 解锁。
            wheelTimerRef.current = setTimeout(() => {
              if (wheelLockSeqRef.current !== seq) return
              wheelTimerRef.current = null
              wheelLockRef.current = false
            }, 12000)
            void waitForCompactionEnd(seq)
            return
          }
          if (compactRef.current && top <= 0 && dy < 0) {
            // 已经在顶部再向上滚:直接恢复圆环。
            if (e.cancelable) e.preventDefault()
            compactRef.current = false
            setCompactSpotlight(false)
            return
          }
        }
        syncScroll()
        scroller.addEventListener('scroll', syncScroll, { passive: true })
        scroller.addEventListener('wheel', onWheel, { passive: false })
        return () => {
          scroller.removeEventListener('scroll', syncScroll)
          scroller.removeEventListener('wheel', onWheel)
          if (wheelTimerRef.current !== null) {
            clearTimeout(wheelTimerRef.current)
            wheelTimerRef.current = null
          }
          wheelLockSeqRef.current += 1
          wheelLockRef.current = false
        }
      }, [pinTop])

      // 圆环 ↔ 分段直线图的高度动画:先量出两套内容的真实高度,再用明确的 max-height
      // 做线性插值,避免 grid 的 fr 行高在收起过程中把另一侧撑高产生回弹 / 空白。
      React.useLayoutEffect(() => {
        const measure = () => {
          const donut = donutShareRef.current ? donutShareRef.current.offsetHeight : 0
          const bars = barsShareRef.current ? barsShareRef.current.offsetHeight : 0
          setShareHeights((prev) => (prev.donut === donut && prev.bars === bars ? prev : { donut, bars }))
        }
        measure()
        if (typeof ResizeObserver !== 'function') return undefined
        const observer = new ResizeObserver(measure)
        if (donutShareRef.current) observer.observe(donutShareRef.current)
        if (barsShareRef.current) observer.observe(barsShareRef.current)
        return () => observer.disconnect()
      }, [data.status, otherOpen, rangeId, queryNonce])

      // 价格 / 套餐 / 峰谷变化后(价格编辑页保存)立即重算分析
      const priceSignature = React.useMemo(
        () => (snap.config ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak]) : ''),
        [snap.config && snap.config.pricing, snap.config && snap.config.plans, snap.config && snap.config.peak],
      )
      React.useEffect(() => {
        if (data.status === 'ready' && priceSignature !== '') void load(rangeId)
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [priceSignature])

      // ── Token Plan 重置保护(0.3.3)+ 续费确认(0.3.4)─────────────────────
      // 重置/撤回需要:① 输入随机 4 位数字验证码 → ② 两次点击不同位置的确认
      // 按钮才执行。resetFlow = { key, mode: 'reset'|'undo'|'renew'|'dismiss',
      // code, input, stage };renew/dismiss 无需验证码(两段确认即可)。
      const [resetFlow, setResetFlow] = React.useState(null)
      // 已重置、可撤回的 Key(以服务端 plan._undo 快照为准;本地跟踪 + 启动时兜底)
      const [undoKeys, setUndoKeys] = React.useState(() => {
        const s = new Set()
        try {
          const plans = snap.config && snap.config.plans ? snap.config.plans : {}
          for (const k of Object.keys(plans)) {
            if (plans[k] && plans[k]._undo) s.add(k)
          }
        } catch { /* ignore */ }
        return s
      })
      const markUndoable = (key) => setUndoKeys((prev) => new Set(prev).add(key))
      const clearUndoable = (key) => setUndoKeys((prev) => { const n = new Set(prev); n.delete(key); return n })

      const startResetFlow = (key, mode) => {
        setActionErr(null)
        if (mode === 'undo' && !(api.hasUndoPlanCycle ? api.hasUndoPlanCycle() : false)) {
          setActionErr(String(t('undoHostUnavailable')))
          return
        }
        setResetFlow({ key, mode, code: mode === 'reset' || mode === 'undo' ? gen4() : '', input: '', stage: 0 })
      }
      const cancelResetFlow = () => setResetFlow(null)

      // 第一次确认:reset/undo 需验证码正确才进入第二次确认(不同位置);
      // renew/dismiss 无需验证码,首次点击即进入确认步骤。
      const confirmResetStep = () => {
        const flow = resetFlow
        if (flow === null) return
        if ((flow.mode === 'reset' || flow.mode === 'undo') && flow.input !== flow.code) return
        setResetFlow({ ...flow, stage: 1 })
      }

      // 第二次确认:真正执行重置 / 撤回 / 续费重置 / 清除待确认
      const executeReset = async () => {
        const flow = resetFlow
        if (flow === null || flow.stage !== 1 || resetting !== null) return
        const key = flow.key
        setActionErr(null)
        setResetting(key)
        try {
          const { fromMs, toMs } = computeRange(rangeId)
          const result = flow.mode === 'undo'
            ? await api.undoPlanCycle(key, fromMs, toMs)
            : flow.mode === 'renew'
              ? await api.renewPlanCycle(key, false, fromMs, toMs)
              : flow.mode === 'dismiss'
                ? await api.dismissPlanPending(key, fromMs, toMs)
                : await api.resetPlanCycle(key, fromMs, toMs)
          if (result !== null && typeof result === 'object' && result.ok === true && result.value) {
            setData({ status: 'ready', analysis: result.value, error: null })
            if (flow.mode === 'undo') clearUndoable(key)
            else markUndoable(key)
            // 0.3.4:renew/dismiss 改了 pending 状态,刷新配置快照;续费后再问套餐是否变更
            if (flow.mode === 'renew' || flow.mode === 'dismiss') {
              try { await api.reload() } catch { /* ignore */ }
              if (flow.mode === 'renew') openPluginView('tokenplan')
            }
          }
        } catch (error) {
          // 动作失败不清空已有分析内容与滚动位置,只在页内提示并提供重试入口。
          setActionErr(String(error && error.message ? error.message : error))
        } finally {
          setResetting(null)
          setResetFlow(null)
        }
      }

      // 0.3.4:「进入重置页」→ 切到使用分析并打开该 Key 的重置流程
      const externalReset = props.externalReset
      React.useEffect(() => {
        if (externalReset !== null && externalReset !== undefined && typeof externalReset.key === 'string') {
          startResetFlow(externalReset.key, 'reset')
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [externalReset !== null && externalReset !== undefined ? externalReset.nonce : 0])

      // 0.3.14 性能:分析页的派生数据(饼图分块 / 全量 (Key·模型) 配色 / 每日模型
      // 图例)只依赖分析结果与「其它」下钻状态。鼠标在饼图上移动会高频重渲染本组件,
      // 这些计算必须复用——由 analysisViewOf 纯函数 + useMemo 完成。
      const view = React.useMemo(
        () => analysisViewOf(data.analysis, otherOpen, snap.config, snap.catalog),
        [data.analysis, otherOpen, snap.config, snap.catalog],
      )
      const {
        analysis, catalog, currencySymbol, models, keys, rankings, perCallModels, daily, maxDailyCost,
        totalCost, otherRows, otherModel, pieModels, actualTotal, officialTotal, savedAmount, lossAmount,
        modelNames, dirList, colorOf, slices, outerArcs, otherTotal, otherSlices,
      } = view
      // 悬停索引在数据刷新(切片变少/清空)后可能越界,越界时不渲染气泡。
      const hovered = (hover !== null && slices[hover.idx] !== undefined) ? slices[hover.idx] : null
      const hoveredOther = (hoverOther !== null && otherSlices[hoverOther.idx] !== undefined) ? otherSlices[hoverOther.idx] : null
      const hoveredOuter = (hoverOuter !== null && outerArcs[hoverOuter.idx] !== undefined) ? outerArcs[hoverOuter.idx] : null
      const ringLabelOf = (kind) => kind === 'saved' ? t('ringSaved') : kind === 'excess' ? t('ringExcess') : t('actualMoneyLabel')

      // 日历:展示范围结束所在月份;格子的颜色深度 = 当天消耗 / 最大日消耗
      const calendar = React.useMemo(() => {
        const toMsEnd = (analysis && typeof analysis.toMs === 'number') ? analysis.toMs : Date.now()
        const fromMs0 = (analysis && typeof analysis.fromMs === 'number') ? analysis.fromMs : 0
        const calDate = new Date(toMsEnd)
        const calYear = calDate.getFullYear()
        const calMonth = calDate.getMonth()
        const firstDow = (new Date(calYear, calMonth, 1).getDay() + 6) % 7
        const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
        const dailyMap = new Map()
        for (const d of daily) dailyMap.set(d.date, d)
        const todayKey = fmtDateLocal(Date.now())
        const weekHeaders = t('dayOfWeekHeaders')
        const calCells = []
        for (let i = 0; i < firstDow; i += 1) calCells.push(null)
        for (let d = 1; d <= daysInMonth; d += 1) {
          const ts = new Date(calYear, calMonth, d).getTime()
          calCells.push({ d, ts, inRange: ts >= fromMs0 && ts <= toMsEnd })
        }
        return { dailyMap, todayKey, weekHeaders, calCells }
      }, [analysis, daily])
      const { dailyMap, todayKey, weekHeaders, calCells } = calendar
      const focusDay = hoverDay !== null ? hoverDay : (daily.length > 0 ? daily[0].date : null)
      const focusInfo = focusDay !== null ? dailyMap.get(focusDay) : null


      const planKeys = keys.filter((k) => k.plan !== null)
      const ready = data.status === 'ready' && analysis !== null
      const barData = React.useMemo(() => {
        const otherBarRows = [...otherRows].sort((a, b) => (b.cost || 0) - (a.cost || 0))
        const barRows = []
        const barSegments = []
        for (const m of pieModels) {
          barRows.push({ m, sub: false })
          if (m.other === true && otherOpen) {
            for (const sub of otherBarRows) barRows.push({ m: sub, sub: true })
            barSegments.push(...otherBarRows)
          } else {
            barSegments.push(m)
          }
        }
        return { barRows, barSegments }
      }, [pieModels, otherOpen, otherRows])
      const { barRows, barSegments } = barData
      const keyTotals = React.useMemo(() => keys.reduce((a, r) => ({
        calls: a.calls + r.calls,
        tokens: a.tokens + r.tokens,
        cost: a.cost + r.cost,
      }), { calls: 0, tokens: 0, cost: 0 }), [keys])

      return el('div', { className: 'tn-analysis', ref: analysisRootRef },
        el('div', { className: 'tn-view-top' + (pinTop ? ' tn-sticky-view-top' : '') },
          el('div', { className: 'tn-toolbar tn-filterbar' },
          RANGES.map((range) =>
            el('button', {
              className: 'tn-chip' + (rangeId === range.id ? ' active' : ''),
              key: range.id,
              onClick: () => setRangeId(range.id),
            }, t(range.key))),
          el('button', { className: 'tn-btn tn-query-btn', onClick: () => setQueryNonce((n) => n + 1) }, t('query'))),
        rangeId === 'custom'
          ? el('div', { className: 'tn-custom' },
            el('label', { className: 'tn-hint' }, t('customFrom')),
            el('input', { className: 'tn-input', type: 'datetime-local', value: customFrom, onChange: (e) => setCustomFrom(e.target.value) }),
            el('label', { className: 'tn-hint' }, t('customTo')),
            el('input', { className: 'tn-input', type: 'datetime-local', value: customTo, onChange: (e) => setCustomTo(e.target.value) }))
          : null,
          ready
            ? el('section', { className: 'tn-spotlight' + (compactSpotlight ? ' is-compact' : '') },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('pieTitle')),
                  helpEl(t('pieHint') + ' ' + t('actualMoneyHint') + ' ' + t('otherPieHint'))),
                compactSpotlight
                  ? el('span', { className: 'tn-share-total' }, t('total') + ' ' + fmtMoney(totalCost, currencySymbol) + ' → ' + fmtMoney(actualTotal, currencySymbol))
                  : null),
              el('div', { className: 'tn-share-stack' + (compactSpotlight ? ' is-bars' : '') },
                el('div', { className: 'tn-share-pane tn-share-pane-donut', style: { maxHeight: shareHeights.donut > 0 ? (compactSpotlight ? 0 : shareHeights.donut) + 'px' : undefined } },
                  el('div', { className: 'tn-share-pane-inner', ref: donutShareRef },
                    el('div', { className: 'tn-pie-wrap' },
                    el('div', { className: 'tn-pie-box', onMouseLeave: () => { setHover(null); setHoverOther(null); setHoverOuter(null) } },
                el('svg', { width: 180, height: 180, viewBox: '0 0 180 180' },
                  // 外圈:固定两段(实际消费 ↔ 省下 / 亏损),整圈 = max(按量, 实际)
                  outerArcs.map((s, si) => el('path', {
                    key: 'outer-' + si,
                    d: pieArc(90, 90, 88, 73, s.start, s.end),
                    fill: s.color,
                    stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                    strokeWidth: s.seam ? 0 : 1,
                    'aria-label': ringLabelOf(s.m.kind) + ' ' + fmtMoney(s.m.cost, currencySymbol) + ' · ' + ((s.m.cost / officialTotal) * 100).toFixed(1) + '%',
                    onMouseMove: (e) => {
                      setHover(null)
                      setHoverOuter({ idx: si, x: e.clientX, y: e.clientY })
                    },
                    onMouseLeave: () => setHoverOuter(null),
                  })),
                  // 内圈:消耗金额占比
                  slices.map((s, si) => el('path', {
                    key: chartIdOf(s.m) + ':' + si,
                    onClick: () => { if (s.m.other === true) setOtherOpen(true) },
                    d: pieArc(90, 90, 71, 46, s.start, s.end),
                    fill: s.color,
                    stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                    strokeWidth: s.seam ? 0 : 1.5,
                    style: { cursor: 'pointer', opacity: hovered !== null && hovered.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
                    onMouseMove: (e) => {
                      setHoverOuter(null)
                      setHover({ idx: si, x: e.clientX, y: e.clientY })
                    },
                    onMouseLeave: () => setHover(null),
                  })),
                  el('text', { x: 90, y: 90, textAnchor: 'middle', fontSize: 13, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))', 'aria-label': fmtExact(actualTotal) + ' / ' + fmtExact(officialTotal) }, fmtMoney(actualTotal, currencySymbol)),
                  el('text', { x: 90, y: 104, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('actualMoneyLabel'))),
                lossAmount > 0
                  ? el('div', { className: 'tn-block-note', style: { color: 'var(--dsw-alias-state-error-primary,#e05b5b)' } }, t('lossHint', { amount: fmtMoney(lossAmount, currencySymbol), pct: ((lossAmount / officialTotal) * 100).toFixed(1) }))
                  : savedAmount > 0
                    ? el('div', { className: 'tn-block-note', style: { color: 'var(--dsw-alias-state-ok-primary,#3ba272)' } }, t('savedHint', { amount: fmtMoney(savedAmount, currencySymbol), pct: ((savedAmount / officialTotal) * 100).toFixed(1) }))
                    : null,
                hovered !== null && hovered !== undefined
                  ? el(ChartTip, { x: hover.x, y: hover.y },
                    el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hovered.m.model }, hovered.m.other === true
                      ? t('otherLabel')
                      : providerDisplayOf(dirList, hovered.m.key) + ' · ' + modelDisplayName(hovered.m.model, catalog, modelNames, hovered.m.provider)),
                    el('div', null, t('calls') + ' ' + fmt(hovered.m.calls) + ' · ' + t('total') + ' ' + fmt(hovered.m.tokens) + ' ' + t('tokensUnit')),
                    el('div', null, t('cacheIn') + ' ' + fmt(hovered.m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(hovered.m.cacheOut) + ' · ' + t('output') + ' ' + fmt(hovered.m.output)),
                    hovered.m.cacheWrite > 0 || hovered.m.reasoning > 0
                      ? el('div', null, t('cacheWrite') + ' ' + fmt(hovered.m.cacheWrite) + ' · ' + t('reasoning') + ' ' + fmt(hovered.m.reasoning))
                      : null,
                    el('div', null, t('money') + ' ' + fmtMoney(hovered.m.cost, currencySymbol) + ' · ' + ((hovered.m.cost / totalCost) * 100).toFixed(1) + '%'),
                    el('div', null, t('actualMoneyLabel') + ' ' + fmtMoney(hovered.m.actualCost, currencySymbol) + (actualTotal > 0 ? ' · ' + ((hovered.m.actualCost / actualTotal) * 100).toFixed(1) + '%' : '')))
                  : null,
                hoveredOuter !== null
                  ? el(ChartTip, { x: hoverOuter.x, y: hoverOuter.y },
                    el('div', { style: { fontWeight: 600 } }, ringLabelOf(hoveredOuter.m.kind)),
                    el('div', null, fmtMoney(hoveredOuter.m.cost, currencySymbol) + ' · ' + ((hoveredOuter.m.cost / officialTotal) * 100).toFixed(1) + '%'))
                  : null),
              // 「其它」下钻饼图(0.3.14):被合并模型在「其它」内部的占比
              otherOpen && otherModel !== null
                ? el('div', { className: 'tn-pie-box tn-other-pie', key: 'other-pie', onMouseLeave: () => setHoverOther(null) },
                  el('div', { className: 'tn-block-note' }, t('otherPieTitle') + ' · ' + fmtMoney(otherTotal, currencySymbol)),
                  el('svg', { width: 150, height: 150, viewBox: '0 0 150 150' },
                    otherSlices.map((s, si) => el('path', {
                      key: 'o' + chartIdOf(s.m) + ':' + si,
                      d: pieArc(75, 75, 62, 38, s.start, s.end),
                      fill: colorOf(s.m),
                      stroke: s.seam ? 'none' : 'var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))',
                      strokeWidth: s.seam ? 0 : 1.5,
                      style: { cursor: 'pointer', opacity: hoveredOther !== null && hoveredOther.i !== s.i ? 0.45 : 1, transition: 'opacity .15s' },
                      onMouseMove: (e) => {
                        setHoverOther({ idx: si, x: e.clientX, y: e.clientY })
                      },
                      onMouseLeave: () => setHoverOther(null),
                    })),
                    el('text', { x: 75, y: 75, textAnchor: 'middle', fontSize: 11, fontWeight: 600, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))' }, fmtMoney(otherTotal, currencySymbol)),
                    el('text', { x: 75, y: 89, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('otherLabel'))),
                  hoveredOther !== null
                    ? el(ChartTip, { x: hoverOther.x, y: hoverOther.y },
                      el('div', { style: { fontWeight: 600 }, 'data-tn-tip': hoveredOther.m.model }, providerDisplayOf(dirList, hoveredOther.m.key) + ' · ' + modelDisplayName(hoveredOther.m.model, catalog, modelNames, hoveredOther.m.provider)),
                      el('div', null, t('money') + ' ' + fmtMoney(hoveredOther.m.cost, currencySymbol) + ' · ' + t('otherShareOfOther', { pct: ((hoveredOther.m.cost / otherTotal) * 100).toFixed(1) })))
                    : null)
                : null,
              el('div', { className: 'tn-legend' },
                pieModels.map((m) => el('div', { className: 'tn-legend-item', key: chartIdOf(m) },
                  el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
                  m.other === true
                    ? el('button', { type: 'button', className: 'tn-legend-name tn-link-btn', 'data-tn-tip': t('otherPieHint'), 'aria-expanded': otherOpen, onClick: () => setOtherOpen(!otherOpen) },
                      t('otherLabel') + ' (' + String(otherRows.length) + ')')
                    : el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model },
                      providerDisplayOf(dirList, m.key) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider)),
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currencySymbol) + ' · ' + ((m.cost / totalCost) * 100).toFixed(1) + '%'),
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.actualCost) }, '→ ' + fmtMoney(m.actualCost, currencySymbol)))),
                el('div', { className: 'tn-legend-item' },
                  el('span', { className: 'tn-legend-name', style: { fontWeight: 600 } }, t('total')),
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(totalCost) }, fmtMoney(totalCost, currencySymbol) + ' → ' + fmtMoney(actualTotal, currencySymbol))))))),
                el('div', { className: 'tn-share-pane tn-share-pane-bars', style: { maxHeight: (compactSpotlight ? shareHeights.bars : 0) + 'px' } },
                  el('div', { className: 'tn-share-pane-inner', ref: barsShareRef },
                    el('div', { className: 'tn-share-bar-panel' },
                      el('div', { className: 'tn-share-segments', 'aria-hidden': true },
                        barSegments.map((m, si) => el('span', {
                          className: 'tn-share-segment',
                          key: 'segment:' + chartIdOf(m) + ':' + si,
                          style: { flexGrow: Math.max(0, Number(m.cost) || 0), background: colorOf(m) },
                        }))),
                      el('div', { className: 'tn-share-legend', role: 'list', 'aria-label': t('pieTitle') },
                        barRows.map((row) => {
                          const m = row.m
                          const pct = totalCost > 0 ? (m.cost / totalCost) * 100 : 0
                          return el('div', {
                            className: 'tn-legend-item' + (row.sub ? ' is-sub' : ''),
                            key: (row.sub ? 'sub:' : 'row:') + chartIdOf(m),
                            role: 'listitem',
                          },
                            el('span', { className: 'tn-legend-dot', style: { background: colorOf(m) } }),
                            m.other === true
                              ? el('button', { type: 'button', className: 'tn-legend-name tn-link-btn', 'data-tn-tip': t('otherPieHint'), 'aria-expanded': otherOpen, onClick: () => setOtherOpen(!otherOpen) },
                                t('otherLabel') + ' (' + String(otherRows.length) + ')')
                              : el('span', { className: 'tn-legend-name', 'data-tn-tip': m.model },
                                providerDisplayOf(dirList, m.key) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider)),
                            el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currencySymbol) + ' · ' + pct.toFixed(1) + '%'),
                            el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(m.actualCost) }, '→ ' + fmtMoney(m.actualCost, currencySymbol)))
                        }))
                    )
                  )
                )
              )) : null),
        (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
        data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load(rangeId) } }, t('retry'))) : null,
        actionErr !== null ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err', role: 'alert' }, actionErr)) : null,
        ready && models.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
        ready
          ? el('div', { className: 'tn-analysis-body' },
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('h3', { className: 'tn-block-title' }, t('keyQuotaTitle'))),
              el('div', { className: 'tn-table-wrap' },
              el('table', { className: 'tn-table' },
                el('thead', null,
                  el('tr', null,
                    el('th', null, t('key')),
                    el('th', null, t('provider')),
                    el('th', { className: 'num' }, t('calls')),
                    el('th', { className: 'num' }, t('total')),
                    el('th', { className: 'num' }, t('money')))),
                el('tbody', null,
                  keys.map((row) => {
                    const lbl = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                    return el('tr', { key: row.key },
                      el('td', null, lbl.main, lbl.sub ? el('div', { className: 'tn-model-row' }, lbl.sub) : null),
                      el('td', null, row.provider || '—'),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(row.tokens) }, fmt(row.tokens)),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cost) }, fmtMoney(row.cost, currencySymbol)))
                  }),
                  el('tr', { className: 'tn-row-total' },
                    el('td', null, t('total')),
                    el('td', null, ''),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keyTotals.calls) }, fmt(keyTotals.calls)),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keyTotals.tokens) }, fmt(keyTotals.tokens)),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keyTotals.cost) }, fmtMoney(keyTotals.cost, currencySymbol))))))),

            // ── 第二部分:Token Plan 回本提示 ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('planBreakTitle')),
                  helpEl(t('planBreakHint')))),
              planKeys.length === 0
              ? el('p', { className: 'tn-empty' }, t('noPlan'))
              : el('div', { className: 'tn-plan-cards tn-plan-subscriptions' },
                planKeys.map((row, planIndex) => {
                  const p = row.plan
                  const planFee = Number(p.fee) || 0
                  const rangeWeighted = Number(p.rangeWeightedCost) || 0
                  const rangePayg = Number(p.rangePaygCost) || 0
                  const noRangeUsage = rangeWeighted <= 0 && rangePayg <= 0
                  // 以筛选范围内实际分摊的订阅费判断是否免费；不能只看当前套餐。
                  const feeZero = rangeWeighted <= 0 && (rangePayg > 0 || planFee <= 0)
                  const rawPct = !feeZero && !noRangeUsage ? Math.max(0, (rangePayg / rangeWeighted) * 100) : 0
                  const pct = Math.min(100, rawPct)
                  const lbl = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                  const rangePayback = !feeZero && !noRangeUsage && rangePayg >= rangeWeighted
                  const payBadgeClass = feeZero ? 'neutral' : (noRangeUsage ? 'neutral' : (rangePayback ? 'ok' : 'neutral'))
                  const payBadgeText = feeZero
                    ? t('planFreeBadge')
                    : (noRangeUsage ? t('planRangeNoUsageBadge') : (rangePayback ? t('brokenEven') : t('notBrokenEven')))
                  const payNote = feeZero
                    ? t('planFreeHint')
                    : (noRangeUsage
                        ? t('planRangeNoUsage')
                        : (rangePayback
                            ? t('planRangeExceeded', { amount: fmtMoney(rangePayg - rangeWeighted, currencySymbol) })
                            : t('planRangeNeedMore', { amount: fmtMoney(rangeWeighted - rangePayg, currencySymbol) })))
                  const endMs = Number(p.cycleEnd)
                  const hasEnd = Number.isFinite(endMs)
                  const msToEnd = hasEnd ? endMs - Date.now() : 0
                  const validityText = !hasEnd
                    ? ''
                    : (msToEnd > 0
                        ? t('planDaysLeft', { days: fmt(Math.max(1, Math.ceil(msToEnd / 86400000))) })
                        : (msToEnd <= -86400000
                            ? t('planDaysExpired', { days: fmt(Math.floor(-msToEnd / 86400000)) })
                            : t('planExpiredJustNow')))
                  const validityExpired = hasEnd && msToEnd <= 0
                  // 历史区优先用全部归档周期；没有 cycles 的旧数据回退到上一轮，避免与上一轮重复展示。
                  const historyRows = Array.isArray(p.cycles) && p.cycles.length > 0
                    ? p.cycles
                    : (p.prevCycle !== null && p.prevCycle !== undefined
                        ? [{ start: p.prevCycle.start, end: p.prevCycle.end, fee: p.prevCycle.fee, tokens: p.prevCycle.tokens || 0, cost: p.prevCycle.cost || 0 }]
                        : [])
                  const resetFlowEl = resetFlow !== null && resetFlow.key === row.key
                    ? el('div', { className: 'tn-plan-actions' },
                      (resetFlow.mode === 'renew' || resetFlow.mode === 'dismiss')
                        ? el('div', { className: 'tn-reset-flow' },
                          el('div', { className: 'tn-reset-flow-hint' },
                            resetFlow.mode === 'renew' ? t('planRenewSummary') : t('planNoRenewConfirm')),
                          el('div', { className: 'tn-reset-flow-row' },
                            el('button', { className: 'tn-danger-btn', disabled: resetting === row.key, onClick: () => { void executeReset() } },
                              resetting === row.key ? t('resetting') : (resetFlow.mode === 'renew' ? t('planRenewConfirm') : t('planNoRenewConfirm'))),
                            el('button', { className: 'tn-btn tn-reset-cancel', onClick: () => cancelResetFlow() }, t('resetCancel'))))
                        : el('div', { className: 'tn-reset-flow' },
                          el('div', { className: 'tn-reset-flow-hint' },
                            resetFlow.mode === 'undo' ? t('undoCycleHint') : t('resetCycleHint'),
                            ' ' + t('resetCodeLabel') + ': ',
                            el('b', { className: 'tn-reset-code' }, resetFlow.code)),
                          el('div', { className: 'tn-reset-flow-row' },
                            el('input', {
                              className: 'tn-input tn-num-input',
                              type: 'number', min: 0, max: 9999, step: 1,
                              placeholder: t('resetCodePlaceholder'),
                              value: resetFlow.input,
                              onChange: (e) => { const v = e.target.value; setResetFlow((f) => (f === null ? f : { ...f, input: v.length > 4 ? v.slice(0, 4) : v })) },
                            }),
                            resetFlow.stage === 0
                              ? el('button', { className: 'tn-btn', disabled: resetFlow.input !== resetFlow.code, onClick: () => confirmResetStep() }, t('resetConfirmA'))
                              : el('button', { className: 'tn-danger-btn', disabled: resetting === row.key, onClick: () => { void executeReset() } }, resetFlow.mode === 'undo' ? t('undoConfirmB') : t('resetConfirmB'))),
                          resetFlow.stage === 0
                            ? el('button', { className: 'tn-btn tn-reset-cancel', onClick: () => cancelResetFlow() }, t('resetCancel'))
                            : null))
                    : null
                  return el('article', {
                    className: 'tn-plan-card tn-plan-subscription', key: row.key,
                    'aria-labelledby': 'tn-plan-title-' + planIndex,
                  },
                    el('div', { className: 'tn-plan-head' },
                      el('div', { className: 'tn-plan-ident' },
                        el('div', { className: 'tn-plan-name-row' },
                          el('h4', { className: 'tn-plan-key', id: 'tn-plan-title-' + planIndex }, lbl.main)),
                        lbl.sub ? el('div', { className: 'tn-plan-meta' }, lbl.sub) : null),
                      el('div', { className: 'tn-plan-head-tags' },
                        p.autoRenew ? el('span', { className: 'tn-plan-tag' }, t('planAutoRenew')) : null,
                        Array.isArray(p.mergedKeys) && p.mergedKeys.length > 0
                          ? el('span', { className: 'tn-plan-tag' }, t('planMerge') + ' ×' + p.mergedKeys.length)
                          : null,
                        validityText !== ''
                          ? el('span', { className: 'tn-plan-validity' + (validityExpired ? ' is-expired' : '') }, validityText)
                          : null)),
                    p.expired
                      ? el('div', { className: 'tn-plan-alert', role: 'note' },
                        el('strong', null, t('planExpiredBadge')),
                        el('span', null, t('planExpiredAnalysisHint')))
                      : null,
                    el('div', { className: 'tn-plan-body' },
                      el('section', { className: 'tn-plan-pay', 'aria-label': t('breakevenTitle') },
                        el('div', { className: 'tn-plan-payhead' },
                          el('span', { className: 'tn-plan-pay-title' }, t('breakevenTitle')),
                          el('span', { className: 'tn-plan-badge ' + payBadgeClass }, payBadgeText)),
                        el('div', { className: 'tn-plan-metrics' },
                          el('div', { className: 'tn-plan-metric' },
                            el('span', null, t('planRangeWeighted')),
                            el('strong', { 'data-tn-tip': fmtExact(rangeWeighted) }, fmtMoney(rangeWeighted, currencySymbol))),
                          el('div', { className: 'tn-plan-metric' },
                            el('span', null, t('planRangePayg')),
                            el('strong', { 'data-tn-tip': fmtExact(rangePayg) }, fmtMoney(rangePayg, currencySymbol)))),
                        feeZero || noRangeUsage
                          ? null
                          : el('div', {
                            className: 'tn-plan-bar', role: 'progressbar',
                            'aria-label': t('breakevenTitle') + ': ' + lbl.main,
                            'aria-valuemin': 0,
                            'aria-valuemax': Math.max(100, Math.ceil(rawPct)),
                            'aria-valuenow': Math.round(rawPct),
                            'aria-valuetext': Math.round(rawPct) + '%',
                          }, el('span', { className: 'tn-plan-fill', style: { width: pct + '%' } })),
                        el('p', { className: 'tn-plan-paynote' }, payNote),
                        feeZero || noRangeUsage ? null : el('p', { className: 'tn-plan-basis' }, t('planRangeBasis'))),
                      el('div', { className: 'tn-plan-facts-col' },
                        el('dl', { className: 'tn-plan-facts' },
                          el('div', { className: 'tn-plan-fact' },
                            el('dt', null, t('tokensPerCreditLabel')),
                            el('dd', null, p.tokensPerCredit !== null && p.tokensPerCredit !== undefined
                              ? fmt(Math.round(p.tokensPerCredit)) + ' ' + t('tokensUnit')
                              : '—')),
                          el('div', { className: 'tn-plan-fact' },
                            el('dt', null, t('planCumulative')),
                            el('dd', null, fmt(p.cumulativeTokens) + ' ' + t('tokensUnit') + ' / ' + t('planFee') + ' ' + fmtMoney(p.cumulativeFee, currencySymbol)))),
                        p.nextPlan !== null && p.nextPlan !== undefined
                          ? el('div', { className: 'tn-plan-next' },
                            t('planNextPlan', { fee: fmtMoney(p.nextPlan.fee, currencySymbol), days: fmt(p.nextPlan.periodDays) }))
                          : null,
                        el('div', { className: 'tn-plan-models' },
                          el('div', { className: 'tn-plan-models-title' }, t('planModelCostTitle')),
                          row.models.length === 0
                            ? el('div', { className: 'tn-plan-models-empty' }, t('empty'))
                            : el('div', { className: 'tn-plan-model-list' },
                              row.models.map((m, modelIndex) => el('div', { className: 'tn-plan-model-row', key: (m.model || '') + '\u0000' + modelIndex },
                                el('span', { className: 'tn-plan-model-name', 'data-tn-tip': m.model },
                                  modelDisplayName(m.model, catalog, modelNames, m.provider || row.key)),
                                el('span', { className: 'tn-plan-model-cost', 'data-tn-tip': fmtExact(m.cost) },
                                  fmtMoney(m.cost, currencySymbol)),
                                el('span', { className: 'tn-plan-model-tokens', 'data-tn-tip': fmtExact(m.tokens) },
                                  fmt(m.tokens) + ' ' + t('tokensUnit')))))))),
                    // 0.3.4:429/402 待确认横幅(临时账本 + 续费/未续费入口)
                    p.pending !== null && p.pending !== undefined
                      ? el('div', { className: 'tn-pending' },
                        el('div', null, t('planPendingBanner')),
                        el('div', { className: 'tn-plan-pending-line' },
                          t('total') + ': ' + fmt(p.pending.tokens) + ' ' + t('tokensUnit') + ' · ' + t('money') + ' ' + fmtMoney(p.pending.cost, currencySymbol)),
                        el('div', { className: 'tn-pending-flow' },
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'renew') } }, t('planRenew')),
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'dismiss') } }, t('planNotRenew'))))
                      : null,
                    el('div', { className: 'tn-plan-foot' },
                      historyRows.length > 0
                        ? el('details', { className: 'tn-plan-hist' },
                          el('summary', { 'data-tn-tip': t('planHistoryTitle') }, t('planHistory') + ' · ' + historyRows.length),
                          el('div', { className: 'tn-hist-list' },
                            historyRows.map((c, i) => el('div', { className: 'tn-hist-row', key: i },
                              t('planHistRow', {
                                start: fmtDateTime(c.start),
                                end: fmtDateTime(c.end),
                                fee: fmtMoney(c.fee, currencySymbol),
                                tokens: fmt(c.tokens),
                                cost: fmtMoney(c.cost, currencySymbol),
                              })))))
                        : null,
                      resetFlowEl))
                }))),

            // ── 第二部分之二:按次调用回本提示
             el('section', { className: 'tn-block' },
               el('div', { className: 'tn-block-head' },
                 el('div', { className: 'tn-block-heading' },
                   el('h3', { className: 'tn-block-title' }, t('perCallBreakTitle')),
                   helpEl(t('perCallBreakHint')))),
               perCallModels.length === 0 ? el('p', { className: 'tn-empty' }, t('noPerCall')) : el('div', { className: 'tn-plan-cards' }, perCallModels.map((r) => {
               const cheaper = r.callCost <= r.tokenCost
               const high = Math.max(r.callCost, r.tokenCost)
               const ratio = high > 0 ? Math.max(0.12, Math.min(1, Math.min(r.callCost, r.tokenCost) / high)) : 1
               const label = providerRowLabel(r, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
               return el('div', { className: 'tn-plan-card', key: r.key + '\u0000' + r.model },
                 el('div', { className: 'tn-plan-head' }, el('span', { className: 'tn-plan-key' }, label.main + ' · ' + modelDisplayName(r.model, catalog, modelNames, r.provider)), el('span', { className: 'tn-plan-badge ' + (cheaper ? 'ok' : 'warn') }, cheaper ? t('perCallCheaperCall') : t('perCallCheaperToken'))),
                 el('div', { className: 'tn-plan-meta' }, t('perCallCalls', { n: fmt(r.calls) }) + ' · ' + fmt(r.tokens) + ' ' + t('tokensUnit')),
                 el('div', { className: 'tn-tier-row' }, el('span', null, t('perCallTokenPrice') + ': ' + fmtMoney(r.tokenCost, currencySymbol)), el('span', null, t('perCallCallPrice') + ': ' + fmtMoney(r.callCost, currencySymbol))),
                 el('svg', { width: 150, height: 86, viewBox: '0 0 150 86', role: 'img', 'aria-label': t('perCallBreakTitle') }, el('circle', { cx: 75, cy: 43, r: 35, fill: 'rgba(217,161,59,.12)', stroke: 'var(--dsw-alias-state-warn-primary,#d9a13b)', strokeWidth: 1.5 }), el('circle', { cx: 75, cy: 43, r: 35 * ratio, fill: 'rgba(59,162,114,.35)', stroke: 'var(--dsw-alias-state-ok-primary,#3ba272)', strokeWidth: 1.5 }), el('text', { x: 75, y: 40, textAnchor: 'middle', fontSize: 9, fill: 'var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))' }, t('perCallVennLow')), el('text', { x: 75, y: 53, textAnchor: 'middle', fontSize: 8, fill: 'var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))' }, t('perCallVennHigh'))),
                 el('div', { className: 'tn-plan-meta' }, t('perCallDiff', { diff: fmtMoney(Math.abs(r.tokenCost - r.callCost), currencySymbol) }))
               )
             }))),

            // ── 第三部分:性价比计算(所有 Key·模型 一起排名比较) ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('ratioTitle')),
                  helpEl(t('ratioHint')))),
              rankings.length > 0
              ? el('div', { className: 'tn-table-wrap' },
                el('table', { className: 'tn-table' },
                  el('thead', null,
                    el('tr', null,
                      el('th', { className: 'num' }, t('rankColumn')),
                      el('th', null, t('keyModelColumn')),
                      el('th', { className: 'num' }, t('total')),
                      el('th', { className: 'num' }, t('spend')),
                      el('th', { className: 'num' }, t('tokensPerCny')))),
                  el('tbody', null,
                    rankings.map((r, i) => {
                      const lbl = providerRowLabel(r, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                      return el('tr', { key: r.key + '\u0000' + r.model },
                        el('td', { className: 'num' }, fmt(i + 1)),
                        el('td', null, lbl.main + ' · ', el('span', { 'data-tn-tip': r.model }, modelDisplayName(r.model, catalog, modelNames, r.key))),
                        el('td', { className: 'num', 'data-tn-tip': fmtExact(r.tokens) }, fmt(r.tokens)),
                        el('td', { className: 'num', 'data-tn-tip': fmtExact(r.amount) }, fmtMoney(r.amount, currencySymbol)),
                        el('td', { className: 'num', 'data-tn-tip': r.ratio > 0 ? fmtExact(r.ratio) : undefined }, r.ratio > 0 ? fmt(r.ratio) : '—'))
                    }))))
              : null),

            // ── 第四部分:每日费用消耗表 ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('dailyTitle')),
                  helpEl(t('dailyHint')))),
              el('div', { className: 'tn-daily-layout' },
                el('div', { className: 'tn-daily-side' },
                  el('div', { className: 'tn-calendar' },
              weekHeaders.map((w, i) => el('div', { className: 'tn-cal-head', key: 'h' + i }, w)),
              calCells.map((c, i) => {
                if (c === null) return el('div', { className: 'tn-cal-cell out', key: 'e' + i }, '')
                const dayKey = fmtDateLocal(c.ts)
                const info = c.inRange ? dailyMap.get(dayKey) : undefined
                const bg = (c.inRange && info && info.cost > 0)
                  ? 'rgba(79,140,255,' + (0.10 + 0.80 * (maxDailyCost > 0 ? Math.min(1, info.cost / maxDailyCost) : 0)).toFixed(3) + ')'
                  : 'transparent'
                const isToday = dayKey === todayKey
                return el('div', {
                  className: 'tn-cal-cell' + (c.inRange ? '' : ' out') + (isToday ? ' today' : ''),
                  key: 'd' + i,
                  style: { background: bg },
                  'data-tn-tip': c.inRange && info ? dayKey + ': ' + fmtMoney(info.cost, currencySymbol) + ' · ' + fmt(info.tokens) + ' ' + t('tokensUnit') : dayKey,
                  onMouseEnter: () => { if (c.inRange) setHoverDay(dayKey) },
                  onMouseLeave: () => setHoverDay(null),
                }, String(c.d))
              })),
                  focusInfo !== null && focusInfo !== undefined
                    ? el('div', { className: 'tn-block-note' },
                      '· ' + focusDay + ': ' + fmtMoney(focusInfo.cost, currencySymbol) + ' · ' + fmt(focusInfo.tokens) + ' ' + t('tokensUnit'))
                    : null,
                  el('p', { className: 'tn-block-note' }, t('dailyScrollHint'))),
                el('div', { className: 'tn-daily-scroll' },
              daily.map((d) => el('div', { className: 'tn-daily-day', key: d.date },
                el('div', { className: 'tn-daily-head' },
                  el('span', { className: 'tn-daily-date' }, d.date),
                  el('span', { className: 'tn-daily-total' }, fmtMoney(d.cost, currencySymbol) + ' · ' + fmt(d.tokens) + ' ' + t('tokensUnit'))),
                d.cost > 0
                  ? el('div', { className: 'tn-daily-stack' },
                    d.models.map((m, i) => el('div', {
                      className: 'tn-daily-seg',
                      key: chartIdOf(m) + '\u0000' + i,
                      style: { width: (d.cost > 0 ? (m.cost / d.cost) * 100 : 0) + '%', background: colorOf(m) },
                    })))
                  : null,
                d.models.map((m) => el('div', { className: 'tn-daily-model', key: chartIdOf(m) },
                  el('span', { className: 'tn-daily-dot', style: { background: colorOf(m) } }),
                  el('span', { className: 'tn-daily-model-name', 'data-tn-tip': m.model }, providerDisplayOf(dirList, m.key) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider)),
                  m.planWeighted ? el('span', { className: 'tn-badge weighted' }, t('weightedBadge')) : null,
                  m.pending ? el('span', { className: 'tn-badge pending' }, t('pendingBadge')) : null,
                  el('span', { 'data-tn-tip': fmtExact(m.tokens) }, fmt(m.tokens) + ' ' + t('tokensUnit')),
                  el('b', { 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currencySymbol))))))))))
          : null)
    }

    // ── 插件主体 ────────────────────────────────────────────────────────────

    // 0.3.5:uiSession / slots 一并声明。此前 apply 里是一次性 ctx.get():
    // 若插件先于服务就绪而加载,操作提醒监听(授权/提问)会被静默跳过,
    // 该页面生命周期内不再发提醒(偶发失效的来源之一)。
    // 声明 inject 后由 Cordis 停靠等待服务就绪再激活(与官方 UI 插件一致)。
    // 0.3.9:sessions = 官方会话列表服务(按窗口消耗的窗口显示名来源)。
    // ── 统一视觉效果: 内置包豪斯工作台皮肤 ────────────────────────────────
    // 由设置里的 unifiedVisuals 选项控制。停用后只移除本插件注册的 token 层与样式。
    const UNIFIED_VISUALS_SOURCE = 'dsh-task-notice:unified-visuals'
    const UNIFIED_VISUALS_ATTR = 'data-dsh-unified-visuals'
    // 选项先记在浏览器本地:宿主即使还在运行旧版(没有 unifiedVisuals 字段),
    // 也能立即生效并跨页面刷新保存;下次宿主重载后两边值一致。
    // v2:忽略旧版集成测试留下的本地值,新默认开启一次。
    const UNIFIED_VISUALS_PREF_KEY = 'dsh-task-notice.unifiedVisuals.v2'
    const UNIFIED_VISUALS_EVENT = 'dsh-task-notice:unified-visuals-change'
    function readUnifiedVisualsPref() {
      try {
        const v = window.localStorage.getItem(UNIFIED_VISUALS_PREF_KEY)
        if (v === '0') return false
        if (v === '1') return true
      } catch { /* localStorage 不可用时走宿主配置 */ }
      return null
    }
    function writeUnifiedVisualsPref(value) {
      try {
        if (value === null || value === undefined) window.localStorage.removeItem(UNIFIED_VISUALS_PREF_KEY)
        else window.localStorage.setItem(UNIFIED_VISUALS_PREF_KEY, value ? '1' : '0')
      } catch { /* ignore */ }
    }
    function unifiedVisualsWanted(configValue) {
      const local = readUnifiedVisualsPref()
      return local !== null ? local : configValue !== false
    }

    // The palette mirrors the task-notice workbench: warm paper, near-black ink,
    // one red / one yellow / one blue accent, square corners and hard shadows.
    const UNIFIED_VISUAL_TOKENS = {
      '--bh-ink': '#161513',
      '--bh-ink-2': '#403c35',
      '--bh-ink-3': '#625b50',
      '--bh-paper': '#f3eddf',
      '--bh-paper-2': '#fbf6eb',
      '--bh-paper-3': '#fffaf0',
      '--bh-sidebar': '#e9dfcb',
      '--bh-sand': '#e8deca',
      '--bh-sand-deep': '#d8c9ad',
      '--bh-red': '#d6382a',
      '--bh-red-dark': '#c72e22',
      '--bh-blue': '#2451d8',
      '--bh-blue-dark': '#193aa3',
      '--bh-yellow': '#f2c43c',
      '--bh-yellow-light': '#f7e5a8',
      '--bh-green': '#1d6a53',
      '--bh-warn': '#895900',
      '--bh-cream': '#fffdf6',
      '--bh-font-body': '"Bahnschrift Latin", "OPPOSans", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
      '--bh-font-display': '"Bahnschrift Latin", "OPPOSans", "Segoe UI", sans-serif',
      '--bh-shadow-1': '2px 2px 0 #161513',
      '--bh-shadow-2': '4px 4px 0 #161513',
      '--bh-shadow-red': '5px 5px 0 #d6382a',

      // Typography and geometry.
      '--dsw-font-family': '"Bahnschrift Latin", "OPPOSans", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
      '--dsw-font-family-brand': '"Bahnschrift Latin", "OPPOSans", "Segoe UI", sans-serif',
      '--dsw-radius-xs': '0px',
      '--dsw-radius-sm': '0px',
      '--dsw-radius-md': '0px',
      '--dsw-radius-lg': '0px',
      '--dsw-radius-xl': '0px',
      '--dsw-radius-panel': '0px',
      '--dsw-shadow-lv1': '2px 2px 0 #161513',
      '--dsw-shadow-lv1-blur': '3px 3px 0 #161513',
      '--dsw-shadow-lv2': '4px 4px 0 #161513',
      '--dsw-shadow-lv3': '6px 6px 0 #161513',
      '--dsw-elevation-stroke-color': '#161513',
      '--dsw-menu-backdrop-filter': 'none',
      '--dsw-mask-blur': 'none',
      '--dsw-focus-ring-color': '#2451d8',
      '--dsw-focus-ring-width': '2px',
      '--ds-transition-duration': '0.14s',
      '--ds-transition-duration-fast': '0.08s',
      '--ds-transition-duration-slow': '0.22s',

      // Core surfaces and ink.
      '--dsw-alias-bg-base': '#f3eddf',
      '--dsw-alias-bg-layer-1': '#fbf6eb',
      '--dsw-alias-bg-layer-2': '#fffaf0',
      '--dsw-alias-bg-layer-3': '#e8deca',
      '--dsw-alias-bg-overlay': '#fffaf0',
      '--dsw-alias-bg-module-platform': '#e8deca',
      '--dsw-alias-bg-multi-select': '#e8deca',
      '--dsw-alias-bg-document-preview': '#fbf6eb',
      '--dsw-alias-label-document-preview': '#403c35',
      '--dsw-alias-bg-presentation-stage': '#161513',
      '--dsw-alias-bg-mask-1': 'rgba(22, 21, 19, 0.28)',
      '--dsw-alias-bg-mask-2': 'rgba(22, 21, 19, 0.10)',
      '--dsw-alias-bg-mask-3': 'rgba(22, 21, 19, 0.56)',
      '--dsw-alias-bg-mask-drop': 'rgba(243, 237, 223, 0.82)',
      '--dsw-alias-bg-skeleton': 'rgba(22, 21, 19, 0.08)',
      '--dsw-alias-border-l1': '#161513',
      '--dsw-alias-border-l2': '#161513',
      '--dsw-alias-border-l2-darkmode-thin': '#161513',
      '--dsw-alias-border-l3': '#161513',
      '--dsw-alias-border-l4': '#161513',
      '--dsw-alias-border-selected': '#2451d8',
      '--dsw-alias-border-inverted': 'rgba(22, 21, 19, 0.12)',
      '--dsw-alias-border-inverted2': 'rgba(22, 21, 19, 0.08)',
      '--dsw-alias-label-primary': '#161513',
      '--dsw-alias-label-secondary': '#403c35',
      '--dsw-alias-label-tertiary': '#625b50',
      '--dsw-alias-label-caption': '#6b6253',
      '--dsw-alias-label-dimmed': '#c8bca4',
      '--dsw-alias-label-primary-dimmed': '#1d1a16',
      '--dsw-alias-label-primary-bluish': '#2451d8',
      '--dsw-alias-label-primary-foreground': '#fffdf6',
      '--dsw-alias-label-primary-inverted': '#fffdf6',
      '--dsw-alias-label-on-color': '#fffdf6',
      '--dsw-alias-label-shimmer': 'rgba(22, 21, 19, 0.28)',
      '--dsw-alias-label-deep-diving': '#193aa3',
      '--dsw-alias-label-deep-diving-shimmer': '#8da4ed',
      '--dsw-alias-link': '#193aa3',
      '--dsw-alias-menu-icon': '#161513',
      '--dsw-alias-brand-primary': '#2451d8',
      '--dsw-alias-brand-primary-invert': '#161513',
      '--dsw-alias-brand-text': '#161513',
      '--dsw-alias-brand-primary-new-colorprimary-new-color': '#2451d8',

      // Buttons, interaction and navigation.
      '--dsw-alias-button-primary-fill': '#2451d8',
      '--dsw-alias-button-primary-hover': '#193aa3',
      '--dsw-alias-button-primary-dimmed': '#b7ab92',
      '--dsw-alias-button-contrast-fill': '#161513',
      '--dsw-alias-button-elevated-fill': '#fbf6eb',
      '--dsw-alias-button-floating-fill': '#fffaf0',
      '--dsw-alias-button-floating-hover': '#f2c43c',
      '--dsw-alias-button-ghost-active-fill': '#f2c43c',
      '--dsw-alias-button-ghost-active-hover': '#eab82a',
      '--dsw-alias-button-ghost-active-border': '#161513',
      '--dsw-alias-button-info-fill': '#2451d8',
      '--dsw-alias-button-info-hover': '#193aa3',
      '--dsw-alias-button-tool-bar-fill-invisible': 'rgba(22, 21, 19, 0.08)',
      '--dsw-alias-button-tool-bar-fill': 'rgba(22, 21, 19, 0.46)',
      '--dsw-alias-button-tool-bar-hover': 'rgba(36, 81, 216, 0.14)',
      '--dsw-alias-interactive-bg-hover': 'rgba(242, 196, 60, 0.42)',
      '--dsw-alias-interactive-bg-hover-solid': '#f6e4ad',
      '--dsw-alias-interactive-bg-hover-accent': 'rgba(242, 196, 60, 0.72)',
      '--dsw-alias-interactive-bg-hover-danger': 'rgba(214, 56, 42, 0.14)',
      '--dsw-alias-interactive-bg-active': 'rgba(36, 81, 216, 0.16)',
      '--dsw-specific-sidebar-fill': '#e9dfcb',
      '--dsw-specific-sidebar-nav-item-active': '#f2c43c',
      '--dsw-specific-sidebar-nav-item-active-accent': '#f2c43c',
      '--dsw-specific-input-major': '#fffaf0',
      '--dsw-specific-login-input': '#fffaf0',
      '--dsw-specific-selector': '#e8deca',
      '--dsw-specific-tip': '#fbf6eb',
      '--dsw-specific-guide-hero': '#f2c43c',
      '--dsw-specific-bubble': '#f2c43c',
      '--dsw-specific-bubble-highlight': '#f7d96e',
      '--dsw-specific-file-upload-track': '#e8deca',
      '--dsw-specific-sidebar-right-flash': '#f2c43c',
      '--dsw-alias-card-fill': '#fbf6eb',
      '--dsw-alias-card-fill-hover': '#f6e4ad',
      '--dsw-alias-card-tile-fill': '#fffaf0',
      '--dsw-alias-appearance-selected-fill': '#f2c43c',
      '--dsw-alias-appearance-selected-border': '#161513',
      '--dsw-specific-menu': '#fffaf0',
      '--dsw-menu-surface-fill': '#fffaf0',
      '--dsw-alias-menu-group-header-fill': '#f0e5d1',
      '--dsw-alias-turn-trigger-bg': '#fbf6eb',
      '--dsw-alias-turn-trigger-bg-hover': '#f6e4ad',
      '--dsw-alias-trajectory-accent': '#2451d8',
      '--dsw-alias-switch-thumb': '#fffdf6',
      '--dsw-alias-chart-messages': '#2451d8',
      '--dsw-alias-chart-system': '#9b8d76',
      '--dsw-alias-chart-tools': '#d6382a',

      // States and tools.
      '--dsw-alias-state-business-primary': '#2451d8',
      '--dsw-alias-state-business-tertiary': '#d8e0ff',
      '--dsw-alias-state-error-primary': '#c72e22',
      '--dsw-alias-state-error-secondary': '#8d1c14',
      '--dsw-alias-state-idle-primary': '#a5967e',
      '--dsw-alias-state-success-primary': '#1d6a53',
      '--dsw-alias-state-success-secondary': '#2b876a',
      '--dsw-alias-state-success-tertiary': '#d9eadf',
      '--dsw-alias-state-warn-primary': '#b87912',
      '--dsw-alias-state-warn-secondary': '#f2c43c',
      '--dsw-alias-state-warn-label': '#895900',
      '--dsw-alias-state-warn-tertiary': '#f7e3a7',
      '--dsw-alias-state-done-primary': '#2451d8',
      '--dsw-alias-tooltip-bg': '#161513',
      '--dsw-alias-tooltip-label': '#fffdf6',
      '--dsw-alias-tooltip-key-bg': '#3b342b',
      '--dsw-alias-toast-bg': '#161513',
      '--dsw-alias-toast-label': '#fffdf6',
      '--dsw-alias-toast-action': '#f2c43c',
      '--dsw-alias-hovercard-bg': '#161513',
      '--dsw-alias-hovercard-label-primary': '#fffdf6',
      '--dsw-alias-hovercard-label-secondary': '#d8ceb9',
      '--dsw-alias-hovercard-label-tertiary': '#b7aa91',
      '--dsw-alias-hovercard-state-done': '#f2c43c',
      '--dsw-alias-hovercard-state-error': '#ef7568',

      // Markdown, code and diffs.
      '--dsw-alias-markdown-citation': '#f0e5d1',
      '--dsw-alias-markdown-code-block': '#ede2cd',
      '--dsw-alias-markdown-code-block-banner': '#f7efdf',
      '--dsw-alias-markdown-code-segment-selected': '#fffaf0',
      '--dsw-alias-markdown-code-segment-unselected': '#e8deca',
      '--dsw-alias-markdown-inline-code': '#eee1c8',
      '--dsw-alias-markdown-placeholder': '#f0e5d1',
      '--dsw-alias-markdown-tag': '#e8deca',
      '--dsw-alias-code-diff-added': 'rgba(29, 106, 83, 0.12)',
      '--dsw-alias-code-diff-deleted': 'rgba(199, 46, 34, 0.12)',
      '--dsw-alias-file-diff-added-bg': '#e2eedf',
      '--dsw-alias-file-diff-added-gutter': '#d8e6d5',
      '--dsw-alias-file-diff-added-marker': '#1d6a53',
      '--dsw-alias-file-diff-deleted-bg': '#f6dfd9',
      '--dsw-alias-file-diff-deleted-gutter': '#f0d2cb',
      '--dsw-alias-file-diff-deleted-marker': '#c72e22',
      '--dsw-alias-scrollbar-bg-l1': '#cbbca1',
      '--dsw-alias-scrollbar-bg-l2': '#cbbca1',
      '--dsw-alias-scrollbar-hover-l1': '#161513',
      '--dsw-alias-scrollbar-hover-l2': '#161513',
      '--dsw-alias-json-tree-hover': 'rgba(22, 21, 19, 0.06)',
      '--dsw-alias-json-tree-icon': '#625b50',
      '--dsw-alias-json-tree-keyword': '#2451d8',
      '--dsw-alias-json-tree-number': '#2451d8',
      '--dsw-alias-json-tree-property': '#c72e22',
      '--dsw-alias-json-tree-punctuation': '#403c35',
      '--dsw-alias-json-tree-string': '#1d6a53',

      // Keep host static palettes warm too: components may use these atoms directly.
      '--dsw-static-neutral-00': '#fffaf0',
      '--dsw-static-neutral-50': '#faf4e8',
      '--dsw-static-neutral-100': '#f7efdf',
      '--dsw-static-neutral-150': '#f0e5d1',
      '--dsw-static-neutral-200': '#e8deca',
      '--dsw-static-neutral-250': '#dfd2ba',
      '--dsw-static-neutral-300': '#cbbca1',
      '--dsw-static-neutral-400': '#9c8e77',
      '--dsw-static-neutral-500': '#7a6e5b',
      '--dsw-static-neutral-550': '#6b604f',
      '--dsw-static-neutral-600': '#5d5344',
      '--dsw-static-neutral-700': '#493f32',
      '--dsw-static-neutral-800': '#302b24',
      '--dsw-static-neutral-850': '#25211b',
      '--dsw-static-neutral-900': '#1d1a16',
      '--dsw-static-neutral-1000': '#161513',
      '--dsw-static-neutral-bluish-00': '#fffaf0',
      '--dsw-static-neutral-bluish-50': '#faf4e8',
      '--dsw-static-neutral-bluish-55': '#f8f1e3',
      '--dsw-static-neutral-bluish-60': '#f5edde',
      '--dsw-static-neutral-bluish-75': '#efe4d0',
      '--dsw-static-neutral-bluish-90': '#e8deca',
      '--dsw-static-neutral-bluish-100': '#e8deca',
      '--dsw-static-neutral-bluish-150': '#dfd2ba',
      '--dsw-static-neutral-bluish-200': '#d8c8ad',
      '--dsw-static-neutral-bluish-300': '#b7a588',
      '--dsw-static-neutral-bluish-310': '#aa9779',
      '--dsw-static-neutral-bluish-400': '#8b7d66',
      '--dsw-static-neutral-bluish-500': '#746751',
      '--dsw-static-neutral-bluish-600': '#5b503f',
      '--dsw-static-neutral-bluish-700': '#403c35',
      '--dsw-static-neutral-bluish-800': '#26221d',
      '--dsw-static-neutral-bluish-850': '#1e1b17',
      '--dsw-static-neutral-bluish-900': '#181613',
      '--dsw-static-neutral-bluish-950': '#161513',
      '--dsw-static-neutral-bluish-1000': '#161513',
      '--dsw-static-amber-100': '#fff3c9',
      '--dsw-static-amber-400': '#f2c43c',
      '--dsw-static-amber-500': '#dda21f',
      '--dsw-static-amber-600': '#895900',
      '--dsw-static-amber-900': '#3b2d0b',
      '--dsw-static-blue-50': '#eef2ff',
      '--dsw-static-blue-75': '#e0e7ff',
      '--dsw-static-blue-100': '#d8e0ff',
      '--dsw-static-blue-300': '#8da4ed',
      '--dsw-static-blue-400': '#4a71e8',
      '--dsw-static-blue-450': '#3563e2',
      '--dsw-static-blue-500': '#2451d8',
      '--dsw-static-blue-600': '#193aa3',
      '--dsw-static-blue-800': '#17358f',
      '--dsw-static-deepseek-50': '#fff7dd',
      '--dsw-static-deepseek-100': '#f8e6a8',
      '--dsw-static-deepseek-200': '#f2d783',
      '--dsw-static-deepseek-300': '#eac15a',
      '--dsw-static-deepseek-400': '#3b66e0',
      '--dsw-static-deepseek-500': '#2451d8',
      '--dsw-static-deepseek-600': '#193aa3',
      '--dsw-static-red-50': '#fce9e4',
      '--dsw-static-red-100': '#f7d1c9',
      '--dsw-static-red-400': '#e05a4b',
      '--dsw-static-red-500': '#d6382a',
      '--dsw-static-red-600': '#c72e22',
      '--dsw-static-red-400-a12': 'rgba(224, 90, 75, 0.12)',
      '--dsw-static-red-600-a08': 'rgba(199, 46, 34, 0.08)',
      '--dsw-static-red-900': '#5f1710',
      '--dsw-static-green-100': '#d9eadf',
      '--dsw-static-green-400': '#3a9a7b',
      '--dsw-static-green-500': '#1d6a53',
      '--dsw-static-green-500-a08': 'rgba(29, 106, 83, 0.08)',
      '--dsw-static-green-500-a12': 'rgba(29, 106, 83, 0.12)',
      '--dsw-static-green-900': '#123c30',
    }

    const UNIFIED_VISUAL_MODES = {}
    for (const [name, value] of Object.entries(UNIFIED_VISUAL_TOKENS)) UNIFIED_VISUAL_MODES[name] = { light: value, dark: value }

    const UNIFIED_VISUAL_CSS = `
html[data-dsh-unified-visuals] body {
  background: var(--bh-paper) !important;
  color: var(--bh-ink);
  caret-color: var(--bh-blue);
  font-family: var(--bh-font-body);
  --dsw-font-family: var(--bh-font-body);
  --dsw-font-family-brand: var(--bh-font-display);
}
html[data-dsh-unified-visuals] body * {
  --dsw-elevation-stroke: 0 0 0 1px var(--bh-ink);
  --dsw-elevation-panel: 0 0 0 1px var(--bh-ink), 4px 4px 0 var(--bh-ink);
  --dsw-elevation-prominent: 0 0 0 1px var(--bh-ink), 6px 6px 0 var(--bh-ink);
  --dsw-elevation-soft: 0 0 0 1px var(--bh-ink), 3px 3px 0 var(--bh-ink);
}
html[data-dsh-unified-visuals] body ::selection {
  background: var(--bh-blue);
  color: var(--bh-cream);
}
html[data-dsh-unified-visuals] body :is(h1, h2, h3, h4, [role="heading"]):not(.tn-window *):not(.tn-section *):not(.tn-exit-card *) {
  font-family: var(--bh-font-display);
  font-weight: 700;
  letter-spacing: -0.02em;
}
html[data-dsh-unified-visuals] body a {
  color: var(--bh-blue-dark);
  text-decoration-thickness: 1.5px;
  text-underline-offset: 2px;
}
html[data-dsh-unified-visuals] body mark {
  color: var(--bh-ink);
  background: var(--bh-yellow-light);
  border-radius: 0;
  padding: 0 0.15em;
}
/* 方角是这套工作台的骨干。清掉宿主及第三方面板里硬编码的圆角;
   本插件自己的窗口/退出卡片已经自带方角,且保留原插件页的几何标记。 */
html[data-dsh-unified-visuals] body,
html[data-dsh-unified-visuals] body *:not(.tn-window):not(.tn-window *):not(.tn-exit-veil):not(.tn-exit-veil *) {
  border-radius: 0 !important;
}
html[data-dsh-unified-visuals] #root {
  color: var(--bh-ink);
}
html[data-dsh-unified-visuals] body [class*="_mainPanel"] {
  background: var(--bh-paper);
}
html[data-dsh-unified-visuals] body [class*="_sidebarCol"] {
  background-color: var(--bh-sidebar) !important;
  border-right: 2px solid var(--bh-ink);
}
html[data-dsh-unified-visuals] body [class*="_footArea"] {
  border-top: 2px solid var(--bh-ink);
  margin-top: 4px;
}
html[data-dsh-unified-visuals] body button[class*="_newSession"] {
  background: var(--bh-blue) !important;
  color: var(--bh-cream) !important;
  border: 2px solid var(--bh-ink) !important;
  box-shadow: 3px 3px 0 var(--bh-ink) !important;
  font-family: var(--bh-font-display);
  font-weight: 700 !important;
  font-size: 14px !important;
  letter-spacing: 0.01em;
  transition: background 0.12s ease, color 0.12s ease, transform 0.12s ease, box-shadow 0.12s ease;
}
html[data-dsh-unified-visuals] body button[class*="_newSession"]:hover {
  background: var(--bh-ink) !important;
  color: var(--bh-yellow) !important;
}
html[data-dsh-unified-visuals] body button[class*="_newSession"]:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 1px 0 var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body button[class*="_panelRow"] {
  border: 1.5px solid transparent;
  border-radius: 0 !important;
  color: var(--bh-ink) !important;
  font-weight: 600;
}
html[data-dsh-unified-visuals] body button[class*="_panelRow"]:hover {
  background: var(--bh-yellow) !important;
  border-color: var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body [class*="_sessionRow"][class*="_selected"] {
  background: var(--bh-yellow-light) !important;
  box-shadow: inset 4px 0 0 var(--bh-red);
  color: var(--bh-ink);
  font-weight: 700;
}
html[data-dsh-unified-visuals] body [class*="_projectRow"]:hover,
html[data-dsh-unified-visuals] body [class*="_sessionRow"]:not([class*="_selected"]):hover {
  background: rgba(242, 196, 60, 0.32) !important;
}
html[data-dsh-unified-visuals] body [class*="_mainPanel"] header[class*="_header"] {
  background-color: var(--bh-paper-2) !important;
  background-image: linear-gradient(90deg, var(--bh-red) 0 33.333%, var(--bh-yellow) 33.333% 66.666%, var(--bh-blue) 66.666% 100%) !important;
  background-repeat: no-repeat !important;
  background-position: left bottom !important;
  background-size: 100% 4px !important;
  border-bottom: 2px solid var(--bh-ink);
}
html[data-dsh-unified-visuals] body [class*="_mainPanel"] header[class*="_header"] [class*="_crumbCurrent"] {
  font-family: var(--bh-font-display);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--bh-ink);
}
/* 只改会话页头的「对话 / 轨迹」视图标签。右侧栏、设置页与弹层各自有
   自己的标签组件(带选中指示线),不能套用这里的实心蓝底样式。 */
html[data-dsh-unified-visuals] body header [data-conversation-tabs] {
  gap: 0 !important;
  align-items: stretch !important;
}
html[data-dsh-unified-visuals] body header [data-conversation-tabs] [role="tab"] {
  background: transparent !important;
  color: var(--bh-ink) !important;
  border: 2px solid transparent !important;
  border-bottom: 0 !important;
  border-radius: 0 !important;
  box-sizing: border-box !important;
  flex: none !important;
  min-height: 35px !important;
  /* 宿主的标签用横向负外边距扩大点击区,且 gap:32px 抵消它。
     改实心色块后必须同时取消横向负边距,否则相邻标签会互相盖住。 */
  margin: -10px 0 0 !important;
  padding: 8px 15px 7px !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  line-height: 16px !important;
  box-shadow: none !important;
}
html[data-dsh-unified-visuals] body header [data-conversation-tabs] [role="tab"]::after {
  display: none !important;
}
html[data-dsh-unified-visuals] body header [data-conversation-tabs] [role="tab"]:hover {
  background: var(--bh-yellow) !important;
  color: var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body header [data-conversation-tabs] [role="tab"][aria-selected="true"] {
  background: var(--bh-blue) !important;
  color: var(--bh-cream) !important;
  border-color: var(--bh-ink) !important;
  font-weight: 700 !important;
}
html[data-dsh-unified-visuals] body [class*="_mainPanel"] [class*="_bubble"] {
  background: var(--bh-yellow) !important;
  color: var(--bh-ink) !important;
  border: 2px solid var(--bh-ink) !important;
  border-radius: 0 !important;
  box-shadow: 3px 3px 0 var(--bh-ink) !important;
  padding: 10px 14px !important;
  font-weight: 500;
}
html[data-dsh-unified-visuals] body aside[class*="_panel"] {
  background: var(--bh-paper-2) !important;
  border: 2px solid var(--bh-ink) !important;
  border-radius: 0 !important;
  box-shadow: 4px 4px 0 var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body .DXuOLW_root {
  background: var(--bh-paper-2) !important;
  border: 0 !important;
  box-shadow: inset 0 0 0 1.5px var(--bh-ink), 3px 0 0 var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body .GRgSLq_card {
  background: var(--bh-paper-3) !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: inset 0 0 0 2px var(--bh-ink), 4px 0 0 var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body .GRgSLq_card:focus-within {
  box-shadow: inset 0 0 0 2px var(--bh-blue), 4px 0 0 var(--bh-blue) !important;
}
html[data-dsh-unified-visuals] body .GRgSLq_input {
  color: var(--bh-ink);
  font-family: var(--bh-font-body);
}
html[data-dsh-unified-visuals] body .GRgSLq_dock {
  column-gap: 6px !important;
  row-gap: 2px !important;
  flex-wrap: wrap !important;
  justify-content: center !important;
  padding-top: 2px !important;
  color: var(--bh-ink-2) !important;
}
html[data-dsh-unified-visuals] body .GRgSLq_dock button {
  background: transparent !important;
  color: var(--bh-ink-2) !important;
  border: 0 !important;
  border-radius: 0 !important;
  box-shadow: none !important;
  font-weight: 500 !important;
  font-size: 11.5px !important;
  padding-left: 4px !important;
  padding-right: 4px !important;
}
html[data-dsh-unified-visuals] body .GRgSLq_dock button:hover {
  background: var(--bh-yellow-light) !important;
  color: var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body .cm-btn {
  border-radius: 0 !important;
}
html[data-dsh-unified-visuals] body .cm-dp {
  border: 0 !important;
  background: transparent !important;
  color: var(--bh-ink-2) !important;
  font-weight: 500 !important;
  font-size: 11.5px !important;
  box-shadow: none !important;
}
html[data-dsh-unified-visuals] body [role="menuitem"]:hover,
html[data-dsh-unified-visuals] body [role="menuitemradio"]:hover,
html[data-dsh-unified-visuals] body [role="option"]:hover {
  background: var(--bh-yellow) !important;
  color: var(--bh-ink) !important;
}
html[data-dsh-unified-visuals] body table th {
  background: var(--bh-yellow-light);
  color: var(--bh-ink);
  font-weight: 700;
}
html[data-dsh-unified-visuals] body code,
html[data-dsh-unified-visuals] body pre {
  border-radius: 0 !important;
}
html[data-dsh-unified-visuals] body button:focus-visible,
html[data-dsh-unified-visuals] body [role="tab"]:focus-visible,
html[data-dsh-unified-visuals] body a:focus-visible {
  outline: 2px solid var(--bh-blue) !important;
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  html[data-dsh-unified-visuals] body * {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
`

    /**
     * 安装/卸载「统一视觉效果」:一层可由 DSH 主题服务回收的 token 覆盖 + 一份
     * 作用域全局样式。返回的清理函数是幂等的(调用两次无副作用),用于选项关闭、
     * 主题服务退出和插件卸载三个生命周期入口。
     */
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

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
