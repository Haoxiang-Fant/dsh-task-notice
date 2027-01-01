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
      // 退出设置页确认浮层(带着未保存草稿真正退出 / Esc 关闭时提示保留更改或放弃)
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
.tn-window .tn-custom>.tn-query-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 64px;width:64px;height:32px;min-height:32px;margin-left:auto;align-self:center;padding:0 4px;background:var(--tn-yellow);color:var(--tn-ink);font-weight:700;line-height:1.2}
.tn-window .tn-custom>.tn-query-btn:hover{background:var(--tn-ink);color:var(--tn-yellow)}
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
.tn-exit-card .tn-exit-actions{gap:10px}
.tn-exit-card .tn-exit-actions .tn-btn,.tn-exit-card .tn-exit-actions .tn-danger-btn{min-height:34px;padding:7px 15px}
.tn-exit-card .tn-exit-actions .tn-exit-primary{border-color:var(--tn-ink);background:var(--tn-yellow);color:var(--tn-ink);font-weight:700;box-shadow:3px 3px 0 var(--tn-ink)}
.tn-exit-card .tn-exit-actions .tn-exit-primary:hover{border-color:var(--tn-ink);background:var(--tn-ink);color:var(--tn-yellow);box-shadow:3px 3px 0 var(--tn-yellow)}
.tn-exit-card .tn-exit-actions .tn-exit-primary:active{transform:translate(3px,3px);box-shadow:none}
.tn-exit-card .tn-exit-actions .tn-exit-primary:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-exit-card .tn-exit-actions .tn-danger-btn{border-color:#9a271c;background:transparent;color:#9a271c;box-shadow:none}
.tn-exit-card .tn-exit-actions .tn-danger-btn:hover{border-color:var(--tn-ink);background:var(--tn-red);color:#fffdf6}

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
.tn-pm-cyclebar{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;padding:6px;border:1px solid rgba(22,21,19,.28);background:var(--tn-paper)}
.tn-window .tn-pm .tn-pm-cycle-btn{min-height:30px;padding:4px 10px;font-size:11.5px;line-height:1.3;white-space:nowrap}
.tn-window .tn-pm .tn-pm-cycle-btn:hover:not(:disabled){background:var(--tn-yellow);color:var(--tn-ink);border-color:var(--tn-ink);box-shadow:2px 2px 0 var(--tn-ink);transform:translate(-1px,-1px)}
.tn-window .tn-pm .tn-pm-cycle-btn:active:not(:disabled){background:var(--tn-yellow);color:var(--tn-ink);transform:translate(1px,1px);box-shadow:none}
.tn-window .tn-pm .tn-pm-cycle-btn:disabled{opacity:.34;cursor:not-allowed;box-shadow:none}
.tn-pm-cyclepos{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;min-width:0;text-align:center}
.tn-pm-cyclepos strong{font-size:11.5px;line-height:1.4;font-weight:700;color:var(--tn-ink)}
.tn-pm-cyclepos span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;line-height:1.45;color:#625b50;font-variant-numeric:tabular-nums}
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
@media (max-width:520px){.tn-pm-confirm-veil{padding:14px}.tn-pm-confirm{padding:19px 18px 16px;box-shadow:5px 5px 0 var(--tn-red)}.tn-pm-confirm-title{font-size:18px}.tn-pm-confirm-actions .tn-btn,.tn-pm-confirm-actions .tn-danger-btn{flex:1 1 140px}.tn-pm-cyclebar{grid-template-columns:1fr 1fr;gap:7px}.tn-pm-cyclepos{grid-column:1/-1;grid-row:1}.tn-pm-cyclebar .tn-pm-cycle-btn{width:100%}.tn-pm-cyclebar .tn-pm-cycle-btn:first-of-type{grid-column:1;grid-row:2}.tn-pm-cyclebar .tn-pm-cycle-btn:last-of-type{grid-column:2;grid-row:2}}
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

/* 0.5.0-alpha.1 · 设置页:偏好卡片、Provider 目录与危险操作区。 */
.tn-window .tn-settings-section{gap:26px}
.tn-settings-panel{display:flex;flex-direction:column;gap:12px;min-width:0}
.tn-settings-panel-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px 18px;flex-wrap:wrap;min-width:0}
.tn-settings-panel-heading{display:flex;flex-direction:column;gap:6px;min-width:0}
.tn-settings-title-line{display:flex;align-items:center;gap:10px;flex-wrap:wrap;min-width:0}
.tn-settings-panel-desc{max-width:78ch;margin:0;font-size:12px;line-height:1.65;color:#5b554a;text-wrap:pretty}
.tn-settings-panel-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:none;flex-wrap:wrap}
.tn-settings-count,.tn-settings-danger-badge{display:inline-flex;align-items:center;min-height:22px;padding:2px 8px;border:1px solid rgba(22,21,19,.35);background:var(--tn-paper2);font:600 10.5px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;color:#625b50;white-space:nowrap}
.tn-settings-danger-badge{border-color:var(--tn-red);background:#fbe4df;color:#8d1c14}
.tn-settings-feedback{margin:0;font-size:12px;line-height:1.6}
.tn-settings-empty{display:flex;align-items:center;justify-content:center;min-height:112px;padding:20px;border:1.5px dashed rgba(22,21,19,.35);background:var(--tn-paper2);font-size:12px;line-height:1.65;text-align:center;color:#625b50}
.tn-window .tn-settings-grid>.tn-settings-card{display:flex;flex-direction:column;gap:10px;min-width:0;min-height:168px;padding:18px 20px}
.tn-settings-card-head{display:flex;align-items:center;gap:10px;min-width:0}
.tn-settings-card-index{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;flex:none;border:1.5px solid var(--tn-ink);background:var(--tn-yellow);font:700 10px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.04em;color:var(--tn-ink)}
.tn-settings-card-title{margin:0;font:700 14px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.005em;color:var(--tn-ink)}
.tn-settings-card-desc{max-width:52ch;margin:0;font-size:12px;line-height:1.65;color:#5b554a;text-wrap:pretty}
.tn-settings-card-control{display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;min-width:0;margin-top:auto}
.tn-settings-state{display:inline-flex;align-items:center;min-height:22px;padding:2px 8px;border:1px solid currentColor;font:600 10.5px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;color:#625b50;white-space:nowrap}
.tn-settings-state.is-on{border-color:var(--tn-ink);background:var(--tn-blue);color:#fffdf6}
.tn-settings-range-row{flex:1;min-width:0;gap:14px;flex-wrap:nowrap}
.tn-settings-range-row .tn-range{flex:1;min-width:0}
.tn-settings-range-value{display:inline-flex;align-items:baseline;justify-content:flex-end;gap:4px;flex:none;min-width:86px;color:var(--tn-ink)}
.tn-settings-range-value strong{font:700 24px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.tn-settings-range-value small{font:600 10px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.04em;color:#625b50}
.tn-settings-update-channel{display:inline-flex;align-items:center;min-height:22px;padding:2px 8px;border:1px solid rgba(22,21,19,.35);background:var(--tn-paper2);font:600 10.5px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.02em;color:#625b50;white-space:nowrap}
.tn-window .tn-settings-update .tn-update-btn{min-height:34px;padding:7px 16px;font-weight:700;box-shadow:2px 2px 0 rgba(22,21,19,.22)}
.tn-window .tn-settings-update .tn-update-btn:hover{box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-settings-update .tn-update-btn.is-primary{border-color:var(--tn-ink);background:var(--tn-red);color:#fffdf6;box-shadow:2px 2px 0 var(--tn-ink)}
.tn-window .tn-settings-update .tn-update-btn.is-primary:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-settings-update .tn-update-btn:disabled,.tn-window .tn-settings-update .tn-update-btn:disabled:hover{border-color:rgba(22,21,19,.35);background:var(--tn-paper3);color:#8d8577;box-shadow:none;opacity:1;cursor:not-allowed;transform:none}
.tn-update-board{display:flex;align-items:center;justify-content:space-between;gap:16px 26px;flex-wrap:wrap;min-width:0;padding:16px 18px;border:1.5px solid var(--tn-ink);border-left:6px solid var(--tn-blue);background:var(--tn-paper2)}
.tn-settings-update.is-available .tn-update-board{border-left-color:var(--tn-red);background:#fff8e6}
.tn-settings-update.is-done .tn-update-board{border-left-color:#1d6a53;background:#f1f7f1}
.tn-settings-update.is-error .tn-update-board{border-left-color:var(--tn-red);background:#fbf3e8}
.tn-update-versions{display:flex;align-items:center;gap:12px 18px;flex-wrap:wrap;min-width:0}
.tn-update-version{display:flex;flex-direction:column;gap:3px;min-width:0}
.tn-update-label{font:600 10px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#625b50}
.tn-update-version strong{font:700 18px/1.2 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.01em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere;color:var(--tn-ink)}
.tn-settings-update.is-available .tn-update-version.has-latest strong{color:#8d1c14}
.tn-update-arrow{align-self:flex-end;padding-bottom:1px;font:400 16px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:#8d8577}
.tn-update-state{display:flex;flex:1 1 260px;flex-direction:column;align-items:flex-end;gap:4px;min-width:0}
.tn-update-status{margin:0;font-size:12px;line-height:1.55;text-align:right;text-wrap:pretty;color:#403c35}
.tn-settings-update.is-error .tn-update-status{color:#8d1c14}
.tn-update-link{align-self:flex-end;font:600 11px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;color:var(--tn-blue);text-decoration:underline;text-underline-offset:2px}
.tn-update-link:hover{color:var(--tn-ink)}
.tn-update-details{align-self:flex-end;max-width:100%;font-size:11px;line-height:1.5;color:#625b50}
.tn-update-details summary{cursor:pointer;text-align:right;font-weight:600}
.tn-update-details pre{max-width:60ch;max-height:140px;margin:6px 0 0;padding:8px 10px;overflow:auto;border:1px solid rgba(22,21,19,.25);background:var(--tn-paper);font:500 10.5px/1.5 ui-monospace,"Cascadia Code",Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left}
.tn-window .tn-settings-providers .tn-settings-panel-actions .tn-btn{min-height:30px;padding:5px 11px;font-size:11.5px}
.tn-provider-list{display:flex;flex-direction:column;min-width:0;border:1.5px solid var(--tn-ink);background:var(--tn-paper2);overflow:hidden}
.tn-provider-row{display:grid;grid-template-columns:30px minmax(150px,1.05fr) minmax(110px,.72fr) minmax(180px,1.5fr) auto;align-items:center;gap:12px 18px;min-width:0;padding:14px 16px;border-bottom:1px solid rgba(22,21,19,.18);transition:background-color .12s ease}
.tn-provider-row:last-child{border-bottom:0}
.tn-provider-row:hover{background:#f6ecd4}
.tn-provider-index{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:1.5px solid var(--tn-ink);background:var(--tn-paper3);font:700 10px/1 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.04em;color:var(--tn-ink)}
.tn-provider-ident,.tn-provider-field{display:flex;flex-direction:column;gap:4px;min-width:0}
.tn-provider-name{font:700 14px/1.35 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.005em;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-provider-id{font:600 10.5px/1.45 ui-monospace,"Cascadia Code",Consolas,monospace;color:#625b50;overflow-wrap:anywhere}
.tn-provider-field-label{font:600 10px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.04em;color:#625b50}
.tn-provider-env-value{font:600 11px/1.45 ui-monospace,"Cascadia Code",Consolas,monospace;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-provider-model-list{display:flex;align-items:center;flex-wrap:wrap;gap:4px;min-width:0}
.tn-provider-model{display:inline-flex;align-items:baseline;gap:4px;max-width:100%;padding:3px 7px;border:1px solid rgba(22,21,19,.28);background:var(--tn-paper);font-size:11px;line-height:1.4;color:var(--tn-ink)}
.tn-provider-model strong{font-weight:600;overflow-wrap:anywhere}
.tn-provider-model code{font:500 10px/1.4 ui-monospace,"Cascadia Code",Consolas,monospace;color:#625b50;overflow-wrap:anywhere}
.tn-provider-model-empty{font-size:11.5px;line-height:1.55;color:#625b50}
.tn-window .tn-settings-providers .tn-provider-delete{min-height:28px;padding:4px 9px;border-color:rgba(154,39,28,.5);background:transparent;color:#9a271c;font-size:11px;line-height:1.3;white-space:nowrap}
.tn-window .tn-settings-providers .tn-provider-delete:hover{border-color:var(--tn-ink);background:var(--tn-red);color:#fffdf6}
.tn-window .tn-settings-danger .tn-clear-panel{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(290px,.95fr);gap:24px;padding:20px 22px;border:1.5px solid var(--tn-ink);border-left:6px solid var(--tn-red);background:var(--tn-paper2);box-shadow:none}
.tn-clear-copy{display:flex;flex-direction:column;gap:12px;min-width:0}
.tn-clear-desc{max-width:62ch;margin:0;font-size:12.5px;line-height:1.7;color:#403c35}
.tn-clear-steps-kicker{display:inline-flex;align-items:center;gap:7px;font:700 10.5px/1.3 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.06em;color:#625b50}
.tn-clear-steps-kicker::before{content:"";width:8px;height:8px;flex:none;background:var(--tn-red)}
.tn-window .tn-clear-steps{display:flex;flex-direction:column;gap:7px;margin:0;padding:0;list-style:none;font-size:12px;line-height:1.55;color:#403c35}
.tn-clear-action{display:flex;flex-direction:column;gap:11px;align-self:start;min-width:0;padding:16px;border:1.5px solid var(--tn-ink);background:var(--tn-paper)}
.tn-clear-action-title{font:700 13px/1.4 "Bahnschrift Latin","OPPOSans","Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:-.005em;color:var(--tn-ink)}
.tn-window .tn-clear-action .tn-captcha{box-sizing:border-box;width:100%;max-width:none;min-width:0;height:42px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2)}
.tn-window .tn-clear-action .tn-captcha-fill{background:rgba(36,81,216,.14)}
.tn-window .tn-clear-action .tn-captcha-hint{font-size:11.5px;color:#625b50}
.tn-window .tn-clear-action .tn-captcha-knob{width:46px;border-left:1.5px solid var(--tn-ink);background:var(--tn-blue);color:#fffdf6;font-weight:700}
.tn-window .tn-clear-action .tn-captcha.done .tn-captcha-fill{background:rgba(29,106,83,.18)}
.tn-window .tn-clear-action .tn-captcha.done .tn-captcha-knob{border-left-color:var(--tn-ink);background:#1d6a53;color:#fffdf6}
.tn-window .tn-clear-action .tn-captcha.done .tn-captcha-hint{color:#1d6a53}
.tn-clear-code-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;min-width:0}
.tn-clear-code-row .tn-hint{flex:1 1 180px;min-width:0}
.tn-window .tn-clear-code{display:inline-flex;align-items:center;min-height:38px;padding:7px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-ink);color:var(--tn-yellow);font:700 17px/1.2 ui-monospace,"Cascadia Code",Consolas,monospace;letter-spacing:.24em;user-select:all}
.tn-window .tn-clear-code-input{box-sizing:border-box;width:100%;height:38px;margin:0}
.tn-window .tn-clear-action .tn-clear-err,.tn-window .tn-clear-action .tn-clear-ok{margin:0;font-size:11.5px;line-height:1.55}
.tn-window .tn-clear-action .tn-clear-submit{width:100%;min-height:36px;font-weight:700;white-space:normal}
@media (max-width:900px){
  .tn-provider-row{grid-template-columns:30px minmax(0,1fr) auto;grid-template-areas:"index ident delete" "env env env" "models models models";align-items:start;gap:10px 12px}
  .tn-provider-index{grid-area:index}
  .tn-provider-ident{grid-area:ident}
  .tn-provider-env{grid-area:env}
  .tn-provider-models{grid-area:models}
  .tn-provider-delete{grid-area:delete;justify-self:end;align-self:start}
  .tn-window .tn-settings-danger .tn-clear-panel{grid-template-columns:1fr}
}
@media (max-width:720px){
  .tn-settings-section{gap:22px}
  .tn-window .tn-settings-grid>.tn-settings-card{min-height:0;padding:16px}
  .tn-provider-row{padding:14px}
  .tn-update-board{align-items:flex-start;padding:14px}
  .tn-update-state{align-items:flex-start;flex-basis:100%}
  .tn-update-status{text-align:left}
  .tn-update-link,.tn-update-details{align-self:flex-start}
  .tn-update-details summary{text-align:left}
  .tn-update-version strong{font-size:16px}
  .tn-window .tn-settings-danger .tn-clear-panel{padding:16px}
  .tn-clear-action{padding:14px}
}

/* 0.5.0-alpha.1 · 可选兼容:修正 dsh-better-sidebar 的「任务详情」弹窗排版。
   这里只写 CSS 选择器,不读取/调用另一个插件的 JS 接口;没有该插件时这些
   选择器不会命中,对 dsh-task-notice 自身和宿主没有副作用。 */
[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"]{
  gap:12px;
  padding:var(--ds-sidebar-gutter,16px);
}
[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"] > [class*="taskHeadRow"]{
  margin-bottom:0;
}
[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"] > [class*="taskFacts"]{
  margin:0;
}
[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"] > [class*="taskFacts"]:not(:has(> :nth-child(2))){
  display:none;
}
[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"] > [class*="taskFacts"] > :first-child{
  display:none;
}
[data-floating-window] [data-window-body-layout="fill"] > [class*="taskBody"] > [class*="taskField"]{
  padding-top:12px;
  border-top:1px solid var(--dsw-alias-border-l1);
}
[data-floating-window] [data-window-footer] > [class*="jobPopActions"]:has(> [class*="taskDanger"]){
  justify-content:flex-start;
  flex-wrap:wrap;
  gap:8px;
}
[data-floating-window] [data-window-footer] > [class*="jobPopActions"]:has(> [class*="taskDanger"]) > [class*="taskDanger"]{
  margin-left:auto;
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
