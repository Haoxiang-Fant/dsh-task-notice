/**
 * dsh-task-notice 浏览器端 bundle(单文件,经 __ModuleLoader__ 加载)。
 *
 * 通知只走系统通道,不在页面里渲染通知:
 *  - 浏览器环境使用 Web Notifications API;
 *  - DSH Desktop 环境使用 Electron 原生 Notification API(无需浏览器授权)。
 *  两者最终都由 Windows 展示横幅并写入操作中心。
 *  - 设置页 settings.section「任务通知与消耗」:按 1年/6个月/3个月/1个月/
 *    15天/1周/24小时/自定义 时间范围,按 API Key 汇总 Token 消耗
 *    (缓存输入 / 缓外输入 / 输出 + 调用次数)与金额。
 *  - 设置页 settings.section「任务通知与消耗」顶部导航栏(0.3.1):在原来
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

    const css = [
      '/* dsh-task-notice: 系统通知与消耗统计设置页 */',
      // 设置页
      '.tn-section{display:flex;flex-direction:column;gap:16px;padding:4px 2px 24px;font-size:13px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee))}',
      '.tn-health{display:flex;flex-direction:column;gap:8px;padding:12px 14px;border-radius:10px;border:1px solid var(--dsw-alias-state-error-primary,#e05b5b);background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#e05b5b) 10%,transparent)}',
      '.tn-health-title{font-size:13px;font-weight:600;color:var(--dsw-alias-state-error-primary,#e05b5b)}',
      '.tn-health-reason{font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb))}',
      '.tn-health-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999))}',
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
      '.tn-btn{font:inherit;font-size:12px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));background:var(--dsw-alias-button-elevated-fill,var(--dsh-alias-button-elevated-fill,#2a2a2a));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:8px;padding:4px 12px;cursor:pointer}',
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
      '.tn-num-input{width:100%;box-sizing:border-box}',
      '.tn-plan-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-cycle-row{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap;margin-top:4px}',
      '.tn-cycle-row>.tn-plan-meta{flex:none;width:128px;padding-bottom:5px}',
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
      '.tn-price-note{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6}',
      '.tn-legacy-note{border:1px solid var(--dsw-alias-state-warn-primary,#d9a13b);border-radius:10px;padding:8px 12px;font-size:12px;color:var(--dsw-alias-state-warn-primary,#d9a13b);line-height:1.6}',
      '.tn-model-row2{display:flex;flex-direction:column;gap:6px;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))}',
      // 价格编辑页重设(0.3.5):模型卡片 / Provider 子卡片 / 峰谷规则页
      '.tn-card2{display:flex;flex-direction:column;gap:6px;border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:10px;padding:10px 12px;background:var(--dsw-alias-bg-layer-1,var(--dsh-alias-bg-layer-1,#181818))}',
      '.tn-card-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;cursor:pointer;user-select:none}',
      '.tn-expand-mark{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));width:12px;flex:none}',
      '.tn-card-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:2px}',
      '.tn-prov-list{display:flex;flex-direction:column;gap:8px;margin-top:4px}',
      '.tn-prov-card{display:flex;flex-direction:column;gap:6px;border:1px dashed var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:8px;padding:8px 10px;background:var(--dsw-alias-bg-layer-0,var(--dsh-alias-bg-layer-0,transparent))}',
      '.tn-prov-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-prov-actions{margin-left:auto;display:flex;gap:8px}',
      '.tn-rule-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;border-top:1px dashed var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));padding-top:8px;margin-top:8px}',
      '.tn-rule-idx{font-size:12px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));padding-bottom:6px}',
      '.tn-rule-mult{max-width:110px}',
      '.tn-badge.peakv{color:#ff9800;border-color:#ff9800}',
      '.tn-peak-topbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:4px}',
      '.tn-model-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.tn-model-name{font-weight:600;font-size:13px;word-break:break-all}',
      '.tn-model-meta{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));display:flex;gap:6px;flex-wrap:wrap;align-items:center}',
      '.tn-badge{display:inline-block;font-size:10px;line-height:16px;padding:0 6px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,#333);white-space:nowrap}',
      '.tn-badge.official{color:var(--dsw-alias-state-info-primary,#3b82f6);border-color:var(--dsw-alias-state-info-primary,#3b82f6)}',
      '.tn-badge.custom{color:var(--dsw-alias-state-ok-primary,#3ba272);border-color:var(--dsw-alias-state-ok-primary,#3ba272)}',
      '.tn-badge.legacy{color:var(--dsw-alias-state-warn-primary,#d9a13b);border-color:var(--dsw-alias-state-warn-primary,#d9a13b)}',
      '.tn-toggle{font:inherit;font-size:11px;color:var(--dsw-alias-label-primary,#eee);background:var(--dsw-alias-button-elevated-fill,#2a2a2a);border:1px solid var(--dsw-alias-border-l1,#333);border-radius:8px;padding:2px 10px;cursor:pointer;white-space:nowrap}',
      '.tn-toggle.on{color:#fff;background:var(--dsw-alias-state-ok-primary,#3ba272);border-color:transparent}',
      '.tn-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.14))}',
      '.tn-toggle.on:hover{background:#2f8f60}',
      '.tn-official-summary{font-size:11px;color:var(--dsw-alias-label-tertiary,var(--dsh-alias-label-tertiary,#999));line-height:1.6;word-break:break-all}',
      '.tn-add-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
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
      '.tn-exit-card{background:var(--dsw-alias-bg-layer-2,var(--dsh-alias-bg-layer-2,#1f1f1f));border:1px solid var(--dsw-alias-border-l1,var(--dsh-alias-border-l1,#333));border-radius:12px;padding:16px 18px;max-width:340px;box-shadow:0 12px 32px rgba(0,0,0,.4);font-size:13px;color:var(--dsw-alias-label-primary,var(--dsh-alias-label-primary,#eee));display:flex;flex-direction:column;gap:10px}',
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
      '.tn-tip{position:fixed;z-index:2147483600;box-sizing:border-box;width:max-content;max-width:min(360px,calc(100vw - 24px));margin:0;padding:8px 11px;border:1.5px solid #161513;border-radius:0;background:#161513;box-shadow:4px 4px 0 #f2c43c;color:#fbf6eb;font:500 12px/1.65 "Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:0;text-align:left;white-space:normal;overflow-wrap:anywhere;pointer-events:none}',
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
      '.tn-plan-model{font-size:11px;color:var(--dsw-alias-label-secondary,var(--dsh-alias-label-secondary,#bbb));display:flex;gap:6px 12px;flex-wrap:wrap;line-height:1.6}',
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
      '.tn-widget-list{display:flex;flex-direction:column;gap:10px}',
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
      '.tn-foot-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:flex-start;gap:7px;width:100%;min-width:0;height:32px;padding:5px 9px;border:0;border-radius:var(--dsw-radius-md,8px);background:transparent;color:var(--dsw-alias-label-primary,currentColor);font:inherit;font-size:14px;line-height:22px;font-weight:400;text-align:left;cursor:pointer;box-shadow:none;transition:background-color .12s}',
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
.tn-window{position:relative;width:min(1280px,100%);height:min(880px,calc(100dvh - var(--dsh-windows-titlebar-height,0px) - 40px));min-height:360px;display:flex;flex-direction:column;box-sizing:border-box;color:var(--tn-ink);background:var(--tn-paper);border:2px solid var(--tn-ink);border-radius:0;box-shadow:8px 8px 0 var(--tn-red);overflow:hidden;color-scheme:light;font-family:"Segoe UI","Microsoft YaHei UI",sans-serif}
.tn-window *,.tn-exit-card *{box-sizing:border-box}
.tn-workbench{flex:1;min-width:0;min-height:0;display:flex}
.tn-rail{width:228px;flex:none;min-height:0;display:flex;flex-direction:column;gap:18px;padding:40px 16px 18px;background:var(--tn-paper2);border-right:2px solid var(--tn-ink)}
.tn-rail-brand{display:flex;flex-direction:column;gap:6px;height:var(--tn-head-height,77.2px);padding:0 8px 16px;border-bottom:2px solid var(--tn-ink)}
.tn-rail-kicker{display:block;margin:0;font:700 10px/1.2 "Bahnschrift","Segoe UI",sans-serif;letter-spacing:.18em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.tn-rail-title{display:block;margin:0;font:800 20px/1.2 "Bahnschrift","Microsoft YaHei UI","Segoe UI",sans-serif;letter-spacing:-.025em;color:var(--tn-ink)}
.tn-nav{display:flex;flex-direction:column;gap:3px;min-height:0}
.tn-nav-label{display:block;margin:12px 8px 4px;font:700 10px/1.2 "Bahnschrift","Microsoft YaHei UI","Segoe UI",sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#625b50}
.tn-nav-label:first-child{margin-top:0}
.tn-nav-item{display:flex;align-items:center;gap:11px;width:100%;min-height:38px;padding:7px 10px;border:1.5px solid transparent;border-radius:0;background:transparent;color:var(--tn-ink);font:600 13px/1.25 "Segoe UI","Microsoft YaHei UI",sans-serif;text-align:left;cursor:pointer;transition:background-color .12s,color .12s,transform .12s}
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
.tn-rail-version{margin-left:auto;font:700 10px/1 "Bahnschrift","Segoe UI",sans-serif;letter-spacing:.05em;color:#625b50;white-space:nowrap}
.tn-save-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-height:38px;padding:7px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-yellow);color:var(--tn-ink);font:700 12px/1.3 "Segoe UI","Microsoft YaHei UI",sans-serif;cursor:pointer;box-shadow:3px 3px 0 var(--tn-ink);transition:background-color .12s,transform .12s,box-shadow .12s}
.tn-save-btn:hover{background:var(--tn-paper2)}
.tn-save-btn:active{transform:translate(3px,3px);box-shadow:none}
.tn-save-btn:disabled,.tn-save-btn:disabled:hover{background:var(--tn-paper3);border-color:#8d8577;color:#8d8577;box-shadow:none;cursor:not-allowed;transform:none}
.tn-save-btn:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-save-btn svg{width:15px;height:15px;flex:none}
.tn-exit-btn{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:40px;padding:7px 9px 7px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-red);color:#fffdf6;font:700 12px/1.2 "Bahnschrift","Microsoft YaHei UI","Segoe UI",sans-serif;letter-spacing:.03em;cursor:pointer;box-shadow:3px 3px 0 var(--tn-ink);transition:background-color .12s,color .12s,transform .12s,box-shadow .12s}
.tn-exit-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tn-exit-btn:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-exit-btn:active{transform:translate(3px,3px);box-shadow:none}
.tn-exit-btn:focus-visible{outline:2px solid var(--tn-yellow);outline-offset:2px}
.tn-exit-key{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:20px;padding:3px 5px 0 7px;border:1px solid currentColor;font:700 9px/1 "Bahnschrift","Segoe UI",sans-serif;letter-spacing:.08em}
.tn-main{position:relative;flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--tn-paper)}
.tn-window-body{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;background:var(--tn-paper);scrollbar-color:var(--tn-ink) var(--tn-paper3);scrollbar-width:thin}
.tn-window-body::-webkit-scrollbar{width:9px}
.tn-window-body::-webkit-scrollbar-track{background:var(--tn-paper3)}
.tn-window-body::-webkit-scrollbar-thumb{background:var(--tn-ink);border:2px solid var(--tn-paper3)}
.tn-content{width:100%;max-width:1060px;margin:0 auto;padding:40px 28px 50px;display:flex;flex-direction:column;gap:20px}
.tn-page-head{display:flex;align-items:flex-start;justify-content:space-between;gap:18px;padding:0 0 15px;border-bottom:2px solid var(--tn-ink)}
.tn-page-heading{flex:1 1 auto;min-width:0}
.tn-page-title{margin:0;font:800 30px/1.08 "Bahnschrift","Microsoft YaHei UI","Segoe UI",sans-serif;letter-spacing:-.025em;color:var(--tn-ink);overflow-wrap:anywhere}
.tn-page-desc{margin:8px 0 0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.tn-page-count{flex:none;display:flex;align-items:baseline;gap:5px;padding-top:3px;font:700 11px/1 "Bahnschrift","Segoe UI",sans-serif;letter-spacing:.05em;color:#625b50;white-space:nowrap}
.tn-page-count b{font-size:26px;line-height:1;color:var(--tn-ink);letter-spacing:-.03em}
.tn-window .tn-section{padding:0;gap:0}
.tn-window .tn-stats-body,.tn-window .tn-analysis,.tn-window .tn-price-page,.tn-window .tn-settings-section{display:flex;flex-direction:column;gap:18px;padding:0;font-size:13px;color:var(--tn-ink)}
.tn-analysis-body{display:flex;flex-direction:column;gap:18px;min-width:0}
.tn-stats-body>.tn-block:first-of-type{padding-top:0;border-top:0}
.tn-block{display:flex;flex-direction:column;gap:10px;min-width:0;padding-top:20px;border-top:1px solid rgba(22,21,19,.24)}
.tn-block:first-child{padding-top:0;border-top:0}
.tn-spotlight{display:flex;flex-direction:column;gap:12px;min-width:0;padding:18px 20px;border:1.5px solid var(--tn-ink);background:var(--tn-paper2)}
.tn-block-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px 18px;flex-wrap:wrap}
.tn-block-heading{display:flex;align-items:center;gap:8px 14px;flex-wrap:wrap;min-width:0}
.tn-block-heading>.tn-help{margin:0}
.tn-block-head>.tn-block-title{margin:0}
.tn-block-head>.tn-help{margin-top:1px}
.tn-window .tn-block-title,.tn-window .tn-subhead,.tn-window .tn-brand-head{margin:0;padding-left:10px;border-left:4px solid var(--tn-red);border-radius:0;font-weight:800;letter-spacing:-.01em;line-height:1.4;color:var(--tn-ink)}
.tn-window .tn-block-title{font-size:16px}
.tn-window .tn-subhead{font-size:15px}
.tn-window .tn-brand-head{font-size:12px;border-left-width:3px;padding-left:8px}
.tn-window .tn-block-note,.tn-window .tn-price-note,.tn-window .tn-price-hint,.tn-window .tn-note,.tn-window .tn-hint,.tn-window .tn-official-summary,.tn-window .tn-plan-meta{color:#5b554a}
.tn-window .tn-block-note{max-width:86ch;margin:0;font-size:12px;line-height:1.65}
.tn-window .tn-note{max-width:90ch;margin:0;font-size:11px;line-height:1.65}
.tn-window .tn-hint{font-size:11px;line-height:1.55}
.tn-window .tn-price-hint{font-size:11px;line-height:1.55}
.tn-help{display:inline-flex;align-items:center;width:max-content;max-width:100%;font-size:12px;color:#5b554a}
.tn-help-trigger{display:inline-flex;align-items:center;gap:6px;cursor:help;font-size:11px;font-weight:700;letter-spacing:.03em;color:var(--tn-blue);user-select:none}
.tn-help-trigger::before{content:"+";display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex:none;border:1px solid currentColor;font:700 10px/1 "Bahnschrift","Segoe UI",sans-serif}
.tn-help:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-card,.tn-window .tn-card2,.tn-window .tn-plan-card,.tn-window .tn-settings-block,.tn-window .tn-widget-card,.tn-window .tn-clear-panel,.tn-window .tn-health,.tn-window .tn-prov-card,.tn-window .tn-model-row2,.tn-exit-card{border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);box-shadow:none}
.tn-window .tn-card{padding:14px 16px}
.tn-window .tn-plan-card{padding:16px 18px;gap:8px}
.tn-window .tn-settings-block{padding:18px 20px;gap:12px}
.tn-window .tn-card2{padding:0;gap:0;overflow:hidden}
.tn-window .tn-widget-card{display:flex;flex-direction:column;gap:8px;padding:18px 20px;cursor:pointer;transition:background-color .12s,transform .12s}
.tn-window .tn-widget-card:hover{background:#f7e8b8;border-color:var(--tn-ink)}
.tn-window .tn-widget-card:active{transform:translate(1px,1px)}
.tn-window .tn-prov-card{padding:10px 12px;gap:6px;border-width:1px;background:var(--tn-paper)}
.tn-window .tn-model-row2{padding:10px 12px}
.tn-window .tn-pending{border-color:#a26a00;background:#fbf1d8;color:var(--tn-ink);padding:10px 12px;gap:8px}
.tn-window .tn-health{border-color:var(--tn-red);background:#fbe4df;padding:14px 16px}
.tn-window .tn-clear-panel{border:1.5px dashed var(--tn-red);background:#fbf3e8;padding:16px 18px}
.tn-window .tn-card-label{margin:0 0 8px;font:700 11px/1.35 "Segoe UI","Microsoft YaHei UI",sans-serif;letter-spacing:.03em;color:var(--tn-ink)}
.tn-metrics{display:grid;min-width:0;border:2px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);overflow:hidden}
.tn-metrics-6{grid-template-columns:repeat(6,minmax(0,1fr))}
.tn-metrics-3{grid-template-columns:repeat(3,minmax(0,1fr))}
.tn-metrics .tn-card{min-width:0;padding:15px 14px 16px 16px;border:0;border-right:1px solid var(--tn-ink);border-radius:0;background:transparent;box-shadow:none}
.tn-metrics .tn-card:last-child{border-right:0;background:var(--tn-blue);color:#fffdf6}
.tn-metrics .tn-card:first-child{background:var(--tn-yellow);color:var(--tn-ink)}
.tn-metrics .tn-card-label{margin:0 0 10px;font:700 10px/1.3 "Bahnschrift","Microsoft YaHei UI","Segoe UI",sans-serif;letter-spacing:.08em;text-transform:uppercase;color:inherit;opacity:.78}
.tn-metrics .tn-card:last-child .tn-card-label{opacity:1;color:#fffdf6}
.tn-metrics .tn-card-value{font:800 clamp(20px,1.8vw,28px)/1.08 "Bahnschrift","Segoe UI",sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.02em;white-space:nowrap}
.tn-metrics .tn-card:first-child .tn-card-value{font-size:clamp(22px,2vw,31px)}
.tn-window .tn-toolbar{gap:6px}
.tn-window .tn-filterbar{align-items:center;padding:10px 12px;border:1px solid rgba(22,21,19,.35);background:var(--tn-paper2)}
.tn-window .tn-filterbar>.tn-chip{display:inline-flex;align-items:center;justify-content:center;flex:0 0 64px;width:64px;height:32px;min-height:32px;padding:0 4px;line-height:1.2}
.tn-seg{display:inline-flex;flex-wrap:wrap}
.tn-seg .tn-chip{border-right-width:0}
.tn-seg .tn-chip:last-child{border-right-width:1.5px}
.tn-window .tn-chip{padding:5px 12px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);color:var(--tn-ink);font-size:12px;font-weight:600}
.tn-window .tn-chip:hover{background:var(--tn-yellow)}
.tn-window .tn-chip.active{background:var(--tn-blue);border-color:var(--tn-ink);color:#fffdf6;font-weight:700}
.tn-window .tn-btn,.tn-window .tn-official-btn,.tn-window .tn-retry,.tn-window .tn-toggle,.tn-exit-card .tn-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);color:var(--tn-ink);font:600 12px/1.3 "Segoe UI","Microsoft YaHei UI",sans-serif;padding:5px 12px;cursor:pointer;box-shadow:none;transition:background-color .12s,color .12s,transform .12s}
.tn-window .tn-toggle{font-size:11px;padding:3px 10px;letter-spacing:.04em}
.tn-window .tn-btn:hover,.tn-window .tn-official-btn:hover,.tn-window .tn-retry:hover,.tn-exit-card .tn-btn:hover{background:var(--tn-ink);color:var(--tn-paper2)}
.tn-window .tn-toggle.on{background:var(--tn-blue);border-color:var(--tn-ink);color:#fffdf6}
.tn-window .tn-toggle.on:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-danger-btn,.tn-exit-card .tn-danger-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;border:1.5px solid var(--tn-ink);border-radius:0;background:var(--tn-red);color:#fffdf6;font:700 12px/1.3 "Segoe UI","Microsoft YaHei UI",sans-serif;padding:5px 12px;cursor:pointer}
.tn-window .tn-danger-btn:hover,.tn-exit-card .tn-danger-btn:hover{filter:none;background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-btn:active,.tn-window .tn-toggle:active,.tn-window .tn-danger-btn:active,.tn-window .tn-official-btn:active,.tn-exit-card .tn-btn:active{transform:translate(1px,1px)}
.tn-window .tn-btn:focus-visible,.tn-window .tn-chip:focus-visible,.tn-window .tn-toggle:focus-visible,.tn-window .tn-danger-btn:focus-visible{outline:2px solid var(--tn-blue);outline-offset:2px}
.tn-window .tn-filterbar>.tn-query-btn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 64px;width:64px;height:32px;min-height:32px;margin-left:auto;align-self:center;padding:0 4px;background:var(--tn-yellow);color:var(--tn-ink);font-weight:700;line-height:1.2}
.tn-window .tn-filterbar>.tn-query-btn:hover{background:var(--tn-ink);color:var(--tn-yellow)}
.tn-window .tn-input,.tn-window select,.tn-window textarea{font:inherit;font-size:12px;color:var(--tn-ink);background:var(--tn-paper2);border:1.5px solid var(--tn-ink);border-radius:0;padding:5px 8px;outline:none}
.tn-window .tn-input:focus,.tn-window select:focus,.tn-window textarea:focus{outline:2px solid var(--tn-blue);outline-offset:1px}
.tn-window input[type=checkbox],.tn-window .tn-range{accent-color:var(--tn-blue)}
.tn-window input[type=checkbox]{flex:none}
.tn-window .tn-check{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55}
.tn-window .tn-table-wrap,.tn-window .tn-daily-scroll{border:1px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);overflow:auto}
.tn-window .tn-table th{padding:8px 12px;background:var(--tn-paper3);color:var(--tn-ink);font-weight:700;font-size:11px;letter-spacing:.02em;border-bottom:2px solid var(--tn-ink)}
.tn-window .tn-table td{padding:8px 12px;border-bottom-color:rgba(22,21,19,.22);vertical-align:top}
.tn-window .tn-table tbody tr:hover td{background:#f6ecd4}
.tn-window .tn-table td.num,.tn-window .tn-table th.num{font-family:"Bahnschrift","Segoe UI",sans-serif;font-variant-numeric:tabular-nums}
.tn-window .tn-table .tn-row-total td{background:var(--tn-paper3);font-weight:700;border-top:1.5px solid var(--tn-ink)}
.tn-window .tn-table summary{cursor:pointer;margin-top:3px;font-size:11px;color:var(--tn-blue);font-weight:600}
.tn-window .tn-model-row{color:#625b50;font-size:11px}
.tn-window .tn-badge,.tn-window .tn-plan-badge,.tn-window .tn-tier-badge{border-radius:0;border-width:1.2px;font-weight:700;line-height:18px;padding:0 6px}
.tn-window .tn-badge.peakv,.tn-window .tn-tier-badge.peak,.tn-window .tn-badge.weighted{color:#7a4c00;border-color:#7a4c00}
.tn-window .tn-official-btn{padding:3px 10px;font-size:11px}
.tn-window .tn-plan-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px}
.tn-window .tn-plan-key{font-size:14px;font-weight:800}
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
.tn-window .tn-cal-cell.today{border:2px solid var(--tn-ink);font-weight:700}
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
.tn-window .tn-widget-icon{flex:none;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:1.5px solid var(--tn-ink);background:var(--tn-yellow);color:var(--tn-ink);font:700 11px/1 "Bahnschrift","Segoe UI",sans-serif;letter-spacing:.05em}
.tn-window .tn-widget-name{font-size:15px;font-weight:800}
.tn-window .tn-widget-desc{max-width:88ch;color:#4a443a;font-size:12px;line-height:1.65}
.tn-window .tn-widget-card .tn-toggle{margin-left:auto;flex:none}
.tn-settings-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;align-items:stretch}
.tn-settings-grid>.tn-card{padding:15px 16px;min-width:0}
.tn-window .tn-settings-block{padding:20px 0 0;gap:12px;border:0;border-top:1px solid rgba(22,21,19,.24);background:transparent;box-shadow:none}
.tn-window .tn-settings-block .tn-table .tn-danger-btn{background:transparent;color:#9a271c;border-color:#9a271c;padding:3px 8px;font-size:11px;line-height:1.4}
.tn-window .tn-settings-block .tn-table .tn-danger-btn:hover{background:var(--tn-red);color:#fffdf6;border-color:var(--tn-ink)}
.tn-window .tn-settings-section>.tn-subhead{margin-top:2px}
.tn-window .tn-price-page>.tn-cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;align-items:stretch}
.tn-window .tn-price-page>.tn-cards>.tn-card{padding:16px 18px;min-width:0}
.tn-window .tn-card2 .tn-card-head{padding:12px 14px;gap:8px;cursor:pointer}
.tn-window .tn-card2 .tn-card-head:focus-visible{outline:2px solid var(--tn-blue);outline-offset:-2px}
.tn-window .tn-card2.open .tn-card-head{border-bottom:1px solid rgba(22,21,19,.22)}
.tn-window .tn-card2:not(.open) .tn-card-head:hover{background:#f7e8b8}
.tn-window .tn-card2:not(.open) .tn-card-body,.tn-window .tn-card2:not(.open) .tn-card-actions{display:none}
.tn-window .tn-expand-mark{flex:none;display:inline-flex;align-items:center;justify-content:center;width:18px;height:18px;border:1px solid var(--tn-ink);color:var(--tn-ink);font-size:11px;line-height:1}
.tn-window .tn-model-name{font-size:14px;font-weight:800}
.tn-window .tn-card-body{display:flex;flex-direction:column;gap:8px;padding:12px 14px 6px}
.tn-window .tn-card-actions{padding:2px 14px 12px;margin-top:0}
.tn-window .tn-card2>.tn-prov-list{padding:0 14px 14px;margin-top:0}
.tn-add-inline{display:flex;align-items:center;gap:8px;flex-wrap:nowrap;flex:none}
.tn-add-inline .tn-input{flex:0 1 260px;width:260px;max-width:260px;min-width:0}
.tn-add-inline .tn-btn{flex:none;white-space:nowrap}
.tn-window .tn-exit-hint{color:var(--dsw-alias-label-secondary)}
.tn-exit-veil{background:rgba(12,11,9,.76)}
.tn-exit-card{border:2px solid var(--tn-ink);border-radius:0;background:var(--tn-paper2);color:var(--tn-ink);box-shadow:8px 8px 0 var(--tn-red);padding:18px 20px;max-width:380px}
.tn-exit-card .tn-exit-title{font:800 16px/1.3 "Bahnschrift","Microsoft YaHei UI","Segoe UI",sans-serif}
@media (max-width:1120px){.tn-metrics-6{grid-template-columns:repeat(3,minmax(0,1fr))}.tn-metrics-6 .tn-card:nth-child(3){border-right:0}.tn-metrics-6 .tn-card:nth-child(-n+3){border-bottom:1px solid var(--tn-ink)}}
@media (max-width:980px){.tn-workbench{flex-direction:column}.tn-rail{width:100%;flex-direction:row;align-items:center;flex-wrap:wrap;gap:10px 16px;padding:12px 16px;border-right:0;border-bottom:2px solid var(--tn-ink)}.tn-rail-brand{height:auto;padding:0 14px 0 0;border-bottom:0;border-right:1px solid rgba(22,21,19,.3)}.tn-rail-kicker{display:none}.tn-rail-title{font-size:16px}.tn-nav{flex:1;flex-direction:row;gap:2px;overflow-x:auto;scrollbar-width:none}.tn-nav-label{display:none}.tn-nav-item{width:auto;min-height:34px;padding:6px 10px;gap:6px;white-space:nowrap}.tn-rail-foot{margin-top:0;padding:0;border-top:0;flex-direction:row;align-items:center;gap:8px}.tn-rail-status,.tn-rail-version{display:none}.tn-exit-btn{width:auto;min-height:34px}.tn-save-btn{width:auto}.tn-content{padding:20px 20px 44px}.tn-daily-layout{grid-template-columns:1fr}.tn-window .tn-price-page>.tn-cards{grid-template-columns:1fr}}
@media (max-width:720px){.tn-page-overlay{padding:calc(var(--dsh-windows-titlebar-height,0px) + 8px) 8px 8px}.tn-window{width:100%;height:calc(100dvh - var(--dsh-windows-titlebar-height,0px) - 16px);box-shadow:4px 4px 0 var(--tn-red)}.tn-content{padding:16px 14px 38px;gap:16px}.tn-page-title{font-size:24px}.tn-page-desc{font-size:11px}.tn-metrics-6,.tn-metrics-3{grid-template-columns:repeat(2,minmax(0,1fr))}.tn-metrics .tn-card{border-right:0;border-bottom:1px solid var(--tn-ink)}.tn-metrics .tn-card:nth-child(odd){border-right:1px solid var(--tn-ink)}.tn-metrics .tn-card:last-child{border-bottom:0}.tn-metrics .tn-card:nth-last-child(2):nth-child(odd){border-bottom:0}.tn-settings-grid{grid-template-columns:1fr}.tn-window .tn-plan-cards{grid-template-columns:1fr}.tn-window .tn-top-btn{right:10px;bottom:10px}.tn-rail-brand{display:none}.tn-window .tn-card-head{gap:6px}.tn-window .tn-table th,.tn-window .tn-table td{padding:7px 9px}.tn-add-inline{flex:1 1 100%;flex-wrap:wrap}.tn-add-inline .tn-input{flex:1 1 180px;width:auto;max-width:none}}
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
        disabledTitle: '插件已停用',
        disabledReasons: '安全启动检测到以下问题,插件已取消运行(DSH 正常工作):',
        healthOk: '安全启动检查通过,插件运行正常。',
        versionInfo: 'DSH {dsh} · 插件 {plugin} · Node {node}',
        modelsTitle: '按模型明细',
        note: '「缓存输入」= 命中缓存输入(cacheRead);「缓外输入」= 未命中缓存输入;「输出」= 生成输出。消耗按每次模型调用实际 usage 记账,并按请求使用的 API Key 归集。',
        notifyTurn: '每轮任务系统通知',
        notifyTurnDesc: '每完成一轮任务时发送 Windows 系统通知',
        notifyGoal: '目标完成系统通知',
        notifyGoalDesc: '目标(goal)完成时发送 Windows 系统通知',
        notifyApproval: '权限请求提醒',
        notifyApprovalDesc: '代理请求权限(如执行命令/越权操作)时通知',
        notifyQuestion: '提问提醒',
        notifyQuestionDesc: '代理提问需要你回答时通知',
        approvalTitle: '需要授权',
        approvalSummary: '工具「{toolName}」请求执行,请批准或拒绝。',
        approvalGenericSummary: '代理请求执行受限操作,请批准或拒绝。',
        questionTitle: '需要你回答',
        questionMore: '共 {count} 个问题',
        interactionRemind: '操作提醒(权限 / 提问)',
        storeDays: '账本保留天数',
        pluginEnabled: '插件总开关',
        pluginEnabledDesc: '关闭后停止通知与记账',
        unifiedVisuals: '统一视觉效果',
        unifiedVisualsDesc: '让整个 DSH 使用与任务通知页一致的包豪斯工作台外观:奶油纸底、粗墨线、红黄蓝几何与硬阴影。关闭后恢复宿主原主题。',
        visualsToolboxHint: '默认开启。关闭后立即恢复宿主原有主题;可随时在本页重新开启。',
        close: '关闭',
        configHint: '通知、保留天数等更改先记入草稿；点击左下角「保存更改」或切换到其他页面即会保存。',
        goal: '目标',
        turn: '任务',
        webNotify: 'Windows 系统通知',
        webNotifyDesc: '当前为浏览器环境:通过 Web Notifications API 发送 Windows 系统通知(桌面横幅 + 操作中心);需在下方授权,点击通知回到本页。',
        webNotifyDescDesktop: '当前为 DSH Desktop:自动调用 Electron 原生 Notification API 发送 Windows 系统通知(桌面横幅 + 操作中心),无需浏览器授权;点击通知回到本页。',
        webNotifyHint: '授权后,页面在前台或后台都会发送 Windows 系统通知。',
        permGranted: '已授权',
        permDefault: '尚未授权 — 点击「授权并开启」,浏览器将询问是否允许通知。',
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
        exitPromptText: '窗口已关闭，但仍有尚未保存的更改。请选择保留或放弃这些更改。',
        exitPromptKeep: '保留更改',
        exitPromptDiscard: '放弃更改',
        planToggle: 'Token Plan 订阅',
        planToggleDesc: '此 Key 使用订阅套餐计费,按消耗金额与订阅费对比判断是否回本',
        planFee: '订阅费',
        planCredits: '套餐包含 Credit',
        breakevenTitle: '回本判断',
        brokenEven: '已回本',
        notBrokenEven: '未回本',
        planProgress: '已用 {used} / 订阅费 {fee}',
        planConvert: '换算 1 Credit = ? Tokens',
        convertResult: '1 Credit ≈ {tokens} tokens',
        convertHint: '当前范围共用 {tokens} tokens ÷ {credits} Credits',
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
        pricePageHint: '同一模型跨 Key 统一计价；未自定义按官方价，保存后立即生效并重算金额。',
        priceModelRows: '模型价格(跨 Key 合并)',
        modelMergedNote: '以下模型来自全部 Key 的消耗记录;同一模型只保留一行,修改价格即对所有使用该模型的 Key 生效。',
        activateCustom: '激活自定义',
        deactivateCustom: '使用官方价',
        activeBadge: '已激活',
        officialBadge: '官方价',
        addModel: '添加模型',
        addModelPlaceholder: '输入模型名称后添加',
        modelExists: '该模型已存在',
        noOfficialPrice: '未收录官方价,未激活时按全局默认价计费',
        officialColon: '官方价',
        legacyPriceNote: '0.1/0.2 版本记录的旧消耗默认按低谷价计费(旧数据没有峰谷语义);0.3 起记录的消耗按每次调用时刻的峰/谷档计费。',
        priceSaveNow: '保存后立即生效:汇总卡片、按 Key 表、按模型表与完工通知金额立即按新价格重算。',
        modelUsageInKeys: '使用 Key',
        planSectionTitle: 'Token Plan 订阅(按 Key)',
        planMovedToSettings: 'Token Plan 设置已移至 设置 → Token Plan Key 管理(本页仅保存价格;套餐保持现状不受影响)。',
        // 价格编辑页重设(0.3.5):模型卡片 + Provider ID 子卡片 + 主体峰谷规则页
        customPrice: '自定义价格',
        useCollective: '使用集体价格',
        collectiveLabel: '集体价格',
        providerSubLabel: 'Provider ID',
        noProvidersHint: '该模型暂无 Provider ID(来自 Provider 目录与消耗记录)。',
        peakSettings: '设置',
        peakOnBadge: '峰谷',
        rulesSummaryLabel: '峰谷规则',
        weekdaysShort: '仅工作日',
        peakSubjectTitle: '峰谷计价规则',
        peakBackSave: '返回',
        peakSubjectHint: '为主体(模型集体价格，或 模型 × Provider ID)管理峰谷计价规则；更改先入草稿，点击「保存更改」或切换页面即统一保存。',
        subjectPeakEnabled: '对此主体启用峰谷计价',
        subjectPeakEnabledDesc: '启用后按规则列表取档;关闭后始终按基础价计费',
        ruleMultiplier: '峰时倍率',
        addRule: '添加规则',
        deleteRule: '删除',
        rulePriorityNote: '规则自上而下逐条判定,首个命中调用时刻的规则生效(工作日/每天/自定义按生效日判定,峰时价格按倍率或自定义价),无命中按基础价(类似条件格式的优先级)。',
        noRulesHint: '尚无规则:请至少添加一条,否则始终按基础价计费。',
        providerPeakNote: '该 Provider 的峰谷规则优先于集体规则,仅作用于该 Provider 对此模型的调用;专属价需在卡片上取消「使用集体价格」后编辑。',
        // 0.3.7:峰谷规则 v2(生效日 / 时区 / 峰时价格方式)+ 自定义倍率 + 显示名
        dayScopeLabel: '生效日',
        dayScopeWeekday: '工作日',
        dayScopeEveryday: '每天',
        dayScopeCustom: '自定义',
        peakTzLabel: '时区(UTC 偏移小时)',
        peakTzHint: '峰谷的时刻与星期按该时区判定,默认 8 = UTC+8(北京时间)。',
        peakModeLabel: '峰时价格',
        peakModeMultiplier: '倍率',
        peakModeCustom: '自定义',
        peakCustomHint: '峰时自定义价:仅填写需要覆盖的字段,留空字段按原价计费。',
        priceModeLabel: '自定义方式',
        priceModeCustom: '自定义',
        priceModeMultiplier: '倍率',
        multiplierLabel: '倍率',
        multiplierHint: '实际价 = 该模型默认价(官方价,未收录用全局默认价)× 倍率;下方为按当前倍率计算的实际单价(只读)。',
        provMultiplierLabel: '价格倍率',
        provMultiplierHint: '对该 Provider ID 使用此模型的价格整体 × 倍率(默认 1,与倍率模式叠加生效)。',
        ruleDayCustomHint: '勾选本条规则生效的星期(0 = 周日)。',
        // 使用分析页(0.3.1)
        analysisTab: '使用分析',
        // 0.3.14:其它合并 / 实际金额外圈 / 按次付费
        otherLabel: '其它',
        otherPieTitle: '「其它」内的模型占比',
        otherPieHint: '占比不足 10% 的小额模型合并为「其它」(合计不超过 25%,超出部分仍独立显示,只合并占比最小的几个);点击「其它」扇形查看其内部占比。',
        otherClose: '关闭',
        actualMoneyLabel: '实际金额',
        actualMoneyHint: '外圈以官方价格金额为100%:蓝色为实际消费,绿色为节省,超出部分标红。',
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
        // 设置页(0.3.1):顶部导航「设置」,含插件配置 + 清除记录数据
        settingsTab: '设置',
        settingsSectionTitle: '插件配置',
        settingsPageHint: '通知与显示偏好、订阅管理及账本数据。更改在离开或保存时写入。',
        // 0.3.2:设置页新增 Token Plan Key 管理 + Provider ID 管理
        tokenPlanKeyManageTitle: 'Token Plan Key 管理',
        tokenPlanKeyManageHint: 'Key 身份 = Provider ID(全局模型设置路由);环境变量名只作辅助展示。可管理所有 Key 的 Token Plan 设置,或删除该 Key 原有的 Token plan 属性。',
        tokenPlanKeyManageScope: '所有 Key(Provider 目录 + 消耗记录 + 已有计划)',
        noKeysHint: '暂无可管理的 Key:既没有已配置 Provider,也没有消耗记录。',
        planAttrDelete: '删除该 Key 的 Token plan 属性',
        planAttrDeleteConfirm: '确定删除「{key}」的 Token plan 属性?删除后该 Key 不再按订阅计费,但其消耗记录与金额保留。',
        planAttrDeleted: '已删除「{key}」的 Token plan 属性。',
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
        planBreakHint: '回本 = 当前计费周期内按模型价计算的消耗金额 ≥ 订阅费;性价比排名则按「累计订阅费 ÷ 累计消耗 tokens」计算(含全部历史周期)。「重置当前周期」会把当前周期归档为上一轮、从现在开始新的周期:之前的消耗不再计入现在的回本计算,不影响消耗总额统计。',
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
        noPlan: '暂无设置为 Token Plan 的 Key(可在「设置 → Token Plan Key 管理」配置)。',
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
        planChangedSummary: '已确认续费并重置周期。若本次套餐(订阅费 / Credit / 有效期 / 自动重置)有变化,请进入套餐订阅修改。',
        planChangedYes: '是,更改了套餐',
        planChangedNo: '否,没更改',
        planEditHint: '请在 设置 → Token Plan Key 管理 中修改套餐(已为你切换到此页)。',
        planResetNow: '重置 Token Plan',
        planLater: '稍后',
        planPendingBanner: '检测到 402/429(Token Plan 错误码),等待确认是否续费。临时账本(之后产生的消耗,回应后并入原周期):',
        planRenew: '已续费',
        planNotRenew: '没续费',
        planInactiveBadge: '未生效(没续费)',
        planInactiveHint: '该 Key 已按量计价;订阅信息与历史周期保留,恢复生效后继续按订阅口径统计。',
        planInactiveResume: '恢复生效',
        planHistory: '历史',
        planHistoryTitle: '历史周期(已归档窗口,金额按当前价格实时计算)',
        planHistEmpty: '暂无历史周期。',
        planHistRow: '{start} ~ {end} · 订阅费 {fee} · {tokens} tokens · {cost}',
        pendingBadge: '待确认',
        cyclePeriodLabel: '周期',
        // 0.3.14:连续订阅 / 套餐更改 / 周期编辑器 / 订阅合并 / 累计口径
        planAutoRenew: '连续订阅',
        planAutoRenewDesc: '到期后自动按当前订阅信息开启下一轮计费周期',
        planExpiredBadge: '已过期',
        planExpiredHint: '已过期:未开启新的计费周期。点击「续费」,或过期后继续使用该 Key 产生有效调用时会自动开启新周期。',
        planRenewNow: '续费',
        planRenewNowConfirm: '确认已续费并立即开启新的计费周期?',
        planRenewDone: '已为「{key}」续费并开启新的计费周期。',
        planRenewUnavailable: '宿主服务尚未加载「续费」功能(renewPlanCycle),请重启 DSH 后重试。',
        planChange: '套餐更改',
        planChangeHint: '重新输入本次订阅信息,保存时可选择立即覆盖本周期或下次续费生效。',
        planChangeSave: '保存更改',
        planChangeOverwriteConfirm: '是否覆盖本次周期的订阅信息?\n\n确定 = 本周期立即改为新信息(本周期订阅费按新金额计);\n取消 = 下次续费时生效。',
        planChangeNowDone: '已覆盖本周期订阅信息。',
        planChangeNextDone: '已保存,下次续费时生效。',
        planNextPlan: '下次续费生效:订阅费 {fee} / {days} 天',
        planCumulative: '累计',
        planCumulativeLine: '累计: {tokens} tokens / 订阅费 {fee}',
        planMerge: '合并订阅',
        planMergeHint: '同一个 Token Plan 换了 Key(Provider ID)时,把另一个 Key 的订阅与历史合并过来;订阅数据以「保留的 Key」为准,后续可在套餐更改里调整。',
        planMergeKeep: '保留的 Key',
        planMergeDrop: '合并掉的 Key',
        planMergeBtn: '合并',
        planMergeConfirm: '把「{drop}」的订阅与历史合并到「{keep}」?\n合并后「{drop}」的 Token Plan 属性会被删除,历史消耗计入「{keep}」的累计口径。',
        planMergeNeedBoth: '请选择两个都启用了 Token Plan 的 Key。',
        planMergeNeedPlan: '两个 Key 都需要启用 Token Plan 才能合并。',
        planMergeDone: '已合并订阅。',
        cycleEditor: '周期编辑器',
        cycleEditorHint: '调整每个周期的有效期(开始 / 结束时间)与订阅费；修改后点击「保存更改」统一写入，回本、累计金额与性价比立即按新数据实时计算(金额不落盘)。',
        cycleEditorBack: '返回',
        cycleDeleteConfirm: '确定删除这个周期?该周期的消耗不再计入累计 tokens 与累计订阅费;若删除的是当前周期,将从现在起重开一个新周期(旧窗口不归档)。',
        cycleEditorCurrent: '当前周期',
        cycleEditorArchived: '已归档周期',
        cycleEditorEmpty: '暂无 Token Plan 周期。',
        cycleStartLabel: '开始时间',
        cycleEndLabel: '结束时间',
        cycleFeeLabel: '订阅费',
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
        statTokens: 'Total tokens',
        disabledTitle: 'Plugin disabled',
        disabledReasons: 'Safe-start detected the following issues and cancelled the plugin (DSH keeps running):',
        healthOk: 'Safe-start passed, plugin running normally.',
        versionInfo: 'DSH {dsh} · plugin {plugin} · Node {node}',
        modelsTitle: 'Per-model breakdown',
        note: '"Cached input" = cache-hit input (cacheRead); "Uncached input" = cache-miss input; "Output" = generated output. Usage is captured per model call and attributed to the API key used by the request.',
        notifyTurn: 'Turn system notifications',
        notifyTurnDesc: 'Send a Windows system notification whenever a turn completes',
        notifyGoal: 'Goal system notifications',
        notifyGoalDesc: 'Send a Windows system notification whenever a goal completes',
        notifyApproval: 'Approval reminders',
        notifyApprovalDesc: 'Notify when the agent requests permission (e.g. running a command)',
        notifyQuestion: 'Question reminders',
        notifyQuestionDesc: 'Notify when the agent asks you to answer',
        approvalTitle: 'Permission required',
        approvalSummary: 'Tool "{toolName}" requests permission — approve or deny.',
        approvalGenericSummary: 'The agent requests permission for a restricted operation. Please approve or deny.',
        questionTitle: 'Answer needed',
        questionMore: '{count} questions in total',
        interactionRemind: 'Action reminders (approval / question)',
        storeDays: 'Retention days',
        pluginEnabled: 'Plugin enabled',
        pluginEnabledDesc: 'Disable stops notifications and accounting',
        unifiedVisuals: 'Unified visuals',
        unifiedVisualsDesc: 'Apply the Bauhaus workbench look from the task notice page across DSH: cream paper, ink borders, red/yellow/blue geometry and hard shadows. Turn off to restore the host theme.',
        visualsToolboxHint: 'On by default. Turning it off immediately restores the host theme; turn it back on here anytime.',
        close: 'Close',
        configHint: 'Notification toggles, retention days and other changes stay in a draft. Click Save changes at the lower left, or switch pages, to save.',
        goal: 'Goal',
        turn: 'Turn',
        webNotify: 'Windows system notifications',
        webNotifyDesc: 'Browser environment detected: Windows system notifications are sent through the Web Notifications API (desktop banner + Action Center). Grant permission below; clicking a notification returns to this page.',
        webNotifyDescDesktop: 'DSH Desktop detected: Windows system notifications are sent directly through Electron\'s native Notification API (desktop banner + Action Center), with no browser permission required. Clicking a notification returns to this page.',
        webNotifyHint: 'Once granted, Windows system notifications are sent whether this page is in the foreground or background.',
        permGranted: 'Granted',
        permDefault: 'Not granted yet — click “Grant & enable” and the browser will ask for permission.',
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
        exitPromptText: 'The window is closed, but there are unsaved changes. Choose whether to keep or discard them.',
        exitPromptKeep: 'Keep changes',
        exitPromptDiscard: 'Discard',
        planToggle: 'Token Plan subscription',
        planToggleDesc: 'This key uses a subscription plan; break-even is judged by comparing the consumed amount with the subscription fee',
        planFee: 'Subscription fee',
        planCredits: 'Credits in plan',
        breakevenTitle: 'Break-even',
        brokenEven: 'Broken even',
        notBrokenEven: 'Not yet',
        planProgress: 'Used {used} / fee {fee}',
        planConvert: 'Convert 1 Credit = ? Tokens',
        convertResult: '1 Credit ≈ {tokens} tokens',
        convertHint: 'Range total {tokens} tokens ÷ {credits} credits',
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
        pricePageHint: 'One price per model across keys; uncustomized models use official pricing. Saving applies and recomputes immediately.',
        priceModelRows: 'Model prices (merged across keys)',
        modelMergedNote: 'Models below come from the usage records of all keys; each model has a single row, and editing its price affects every key using it.',
        activateCustom: 'Customize',
        deactivateCustom: 'Use official',
        activeBadge: 'Custom',
        officialBadge: 'Official',
        addModel: 'Add model',
        addModelPlaceholder: 'Type a model name to add',
        modelExists: 'Model already exists',
        noOfficialPrice: 'No official price found; bills at the global default while not customized',
        officialColon: 'Official',
        legacyPriceNote: 'Usage recorded by v0.1/v0.2 defaults to the off-peak price (legacy entries carry no peak semantics); usage recorded since v0.3 bills by the peak/off-peak tier at each call\'s time.',
        priceSaveNow: 'Saving applies immediately: summary cards, per-key table, per-model table and completion-notification amounts are recomputed at the new prices.',
        modelUsageInKeys: 'Keys',
        planSectionTitle: 'Token Plan subscriptions (per key)',
        planMovedToSettings: 'Token Plan settings now live under Settings → Token Plan Key management (this page only saves prices; plans stay untouched).',
        // Price editor redesign (0.3.5): model cards + Provider ID sub-cards + subject peak rules page
        customPrice: 'Custom price',
        useCollective: 'Use collective price',
        collectiveLabel: 'Collective price',
        providerSubLabel: 'Provider ID',
        noProvidersHint: 'No Provider IDs for this model yet (from the provider directory and usage records).',
        peakSettings: 'Settings',
        peakOnBadge: 'Peak',
        rulesSummaryLabel: 'Peak rules',
        weekdaysShort: 'weekdays only',
        peakSubjectTitle: 'Peak/off-peak rules',
        peakBackSave: 'Back',
        peakSubjectHint: 'Manage peak/off-peak rules for a subject (model collective price, or model × Provider ID); changes stay in the draft and are saved by Save changes or when you switch pages.',
        subjectPeakEnabled: 'Enable peak/off-peak for this subject',
        subjectPeakEnabledDesc: 'When on, the rules below pick the tier; when off, everything bills at the base price',
        ruleMultiplier: 'Peak multiplier',
        addRule: 'Add rule',
        deleteRule: 'Delete',
        rulePriorityNote: 'Rules are evaluated top-down; the first rule matching the call time applies (active days picked per rule, peak price applied as a multiplier or custom prices), no match → base price (like conditional formatting priority).',
        noRulesHint: 'No rules yet: add at least one, otherwise everything bills at the base price.',
        providerPeakNote: 'This provider\'s rules take priority over the collective ones and apply only to this provider\'s calls of this model; uncheck “Use collective price” on the card to edit a dedicated price.',
        // 0.3.7: peak rule v2 (active days / timezone / peak price mode) + multiplier modes + display names
        dayScopeLabel: 'Active days',
        dayScopeWeekday: 'Weekdays',
        dayScopeEveryday: 'Every day',
        dayScopeCustom: 'Custom',
        peakTzLabel: 'Timezone (UTC offset hours)',
        peakTzHint: 'Peak hours and weekdays are judged in this timezone; default 8 = UTC+8 (Beijing).',
        peakModeLabel: 'Peak price',
        peakModeMultiplier: 'Multiplier',
        peakModeCustom: 'Custom',
        peakCustomHint: 'Custom peak prices: only fill the fields to override; empty fields bill at the base price.',
        priceModeLabel: 'Custom mode',
        priceModeCustom: 'Custom fields',
        priceModeMultiplier: 'Multiplier',
        multiplierLabel: 'Multiplier',
        multiplierHint: 'Actual price = the model\'s default (official, or global default when not listed) × multiplier; the read-only grid below shows the effective unit prices.',
        provMultiplierLabel: 'Price multiplier',
        provMultiplierHint: 'Scales this model\'s final price under this Provider ID (default 1; stacks with multiplier mode).',
        ruleDayCustomHint: 'Pick the weekdays this rule applies to (0 = Sunday).',
        // Usage analysis page (0.3.1)
        analysisTab: 'Analysis',
        // 0.3.14: other-bucket merge / actual-amount outer ring / per-call billing
        otherLabel: 'Other',
        otherPieTitle: 'Share inside “Other”',
        otherPieHint: 'Models below a 10% share are merged into “Other” (capped at 25%; anything above stays separate, only the smallest ones are merged). Click the “Other” slice to see its internal shares.',
        otherClose: 'Close',
        actualMoneyLabel: 'Actual amount',
        actualMoneyHint: 'The official-price amount is 100% of the outer ring: actual spend is blue, savings green, and any excess red.',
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
        settingsTab: 'Settings',
        settingsSectionTitle: 'Plugin settings',
        settingsPageHint: 'Notification and display preferences, plans, and ledger data. Changes are saved when you leave or save.',
        tokenPlanKeyManageTitle: 'Token Plan Key management',
        tokenPlanKeyManageHint: 'Key identity = Provider ID (route from global model settings); the env-var name is shown for reference only. Manage every Key\'s Token Plan here, or delete the original Token plan attribute of a Key.',
        tokenPlanKeyManageScope: 'All Keys (provider directory + usage records + existing plans)',
        noKeysHint: 'No manageable Keys yet: neither configured providers nor usage records.',
        planAttrDelete: 'Delete this Key\'s Token plan attribute',
        planAttrDeleteConfirm: 'Delete the Token plan attribute of “{key}”? The Key will no longer bill as a subscription, while its usage records and amounts stay.',
        planAttrDeleted: 'Deleted “{key}” Token plan attribute.',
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
        planBreakHint: 'Break-even = current billing-cycle cost (at model prices) ≥ subscription fee. Cost-performance rankings now use the cumulative model: cumulative tokens ÷ cumulative subscription fees (current + previous + all archived cycles). “Reset current cycle” archives the current cycle as the previous one and starts a new cycle now: past consumption no longer counts toward break-even, while total-cost statistics are unaffected.',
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
        noPlan: 'No key is set as Token Plan yet (configure it under Settings → Token Plan Key management).',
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
        planChangedSummary: 'Renewal confirmed and the cycle was reset. If the plan (fee / credits / validity / auto-reset) changed, edit the subscription now.',
        planChangedYes: 'Yes, changed',
        planChangedNo: 'No, same plan',
        planEditHint: 'Edit the plan under Settings → Token Plan Key management (switched there for you).',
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
        planChange: 'Change plan',
        planChangeHint: 'Enter the subscription info again; on save you can apply it to this cycle immediately or from the next renewal.',
        planChangeSave: 'Save changes',
        planChangeOverwriteConfirm: 'Apply the new subscription info to the current cycle?\n\nOK = the current cycle uses the new info immediately (its fee is recomputed);\nCancel = apply from the next renewal.',
        planChangeNowDone: 'Current-cycle subscription info updated.',
        planChangeNextDone: 'Saved — applies from the next renewal.',
        planNextPlan: 'Next renewal: fee {fee} / {days} days',
        planCumulative: 'Cumulative',
        planCumulativeLine: 'Cumulative: {tokens} tokens / fee {fee}',
        planMerge: 'Merge subscription',
        planMergeHint: 'When the same Token Plan moved to a new Key (Provider ID), merge the other Key\'s subscription and history here; subscription data follows the kept key and can be edited later via "Change plan".',
        planMergeKeep: 'Keep key',
        planMergeDrop: 'Merge key',
        planMergeBtn: 'Merge',
        planMergeConfirm: 'Merge "{drop}" into "{keep}"?\nThe Token Plan attribute of "{drop}" will be deleted and its usage counts toward "{keep}" cumulative totals.',
        planMergeNeedBoth: 'Select two keys.',
        planMergeNeedPlan: 'Both keys must have a Token Plan enabled.',
        planMergeDone: 'Subscription merged.',
        cycleEditor: 'Cycle editor',
        cycleEditorHint: 'Edit each cycle\'s validity window (start / end) and fee; Save changes writes the draft and break-even, cumulative amounts and cost-performance recompute immediately (amounts are never persisted).',
        cycleEditorBack: 'Back',
        cycleDeleteConfirm: 'Delete this cycle? Its usage will no longer count toward cumulative tokens and cumulative fees; deleting the current cycle starts a new one from now (the old window is not archived).',
        cycleEditorCurrent: 'Current cycle',
        cycleEditorArchived: 'Archived cycles',
        cycleEditorEmpty: 'No Token Plan cycles yet.',
        cycleStartLabel: 'Start',
        cycleEndLabel: 'End',
        cycleFeeLabel: 'Fee',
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

    // ── 退出设置页确认浮层(0.3.8)───────────────────────────────────────────
    // 带着未保存更改直接退出时弹出「是否保留更改」；不再倒计时自动保存，
    // 必须由用户明确选择保留或放弃。纯 DOM 浮层挂在 body 上，不依赖已卸载的 React 树。
    function confirmKeepChanges(onKeep) {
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
        try { veil.remove() } catch { /* ignore */ }
      }
      const keep = document.createElement('button')
      keep.className = 'tn-btn'
      keep.textContent = t('exitPromptKeep')
      keep.onclick = () => { close(); try { onKeep() } catch { /* ignore */ } }
      const discard = document.createElement('button')
      discard.className = 'tn-danger-btn'
      discard.textContent = t('exitPromptDiscard')
      discard.onclick = close
      actions.appendChild(discard)
      actions.appendChild(keep)
      card.appendChild(title)
      card.appendChild(text)
      card.appendChild(actions)
      veil.appendChild(card)
      document.body.appendChild(veil)
      try { keep.focus() } catch { /* ignore */ }
    }

    /**
     * 数据进制规则(0.3.2):0-99,999 无单位;≥100,000 用 4 位数字 + K/M/B/T
     * 单位(千/百万/十亿/千亿),超出部分四舍五入,优先小单位(9999K → 10.00M)。
     * 千位分隔符同时作用于无单位整数与带单位整数的整数部分(6138K → 6,138K)。
     * 仅显示层使用;后台计算仍是精确数据。
     */
    function fmt(n) {
      const v = typeof n === 'number' && Number.isFinite(n) ? n : 0
      if (Math.abs(v) < 1e5) return v.toLocaleString('en-US')
      const units = [['K', 1e3], ['M', 1e6], ['B', 1e9], ['T', 1e11]]
      let u = 0
      const a = Math.abs(v)
      while (u < units.length - 1 && a / units[u][1] >= 1e4) u++
      let r = sig4(a / units[u][1])
      if (r >= 1e4 && u < units.length - 1) { u++; r = sig4(a / units[u][1]) }
      const text = r >= 1000 ? Math.round(r).toLocaleString('en-US') : r >= 100 ? r.toFixed(1) : r >= 10 ? r.toFixed(2) : r.toFixed(3)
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
      return v.toLocaleString('en-US', { maximumFractionDigits: 6 })
    }

    /** 金额显示:币种 + (≥10 万按 K/M/B/T 规则,<10 万按 4 位有效数字)。 */
    function fmtMoney(value, currency) {
      const cur = currency === '$' ? '$' : '¥'
      const n = typeof value === 'number' && Number.isFinite(value) ? value : 0
      if (Math.abs(n) >= 1e5) return cur + fmt(n)
      try {
        return cur + new Intl.NumberFormat('en-US', { maximumSignificantDigits: 4 }).format(n)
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

    /** 系统通知文案:turn/fail/goal 带 token 明细;approval/question/switch/plan 只带摘要。 */
    function nativeNotifyBody(frame) {
      if (frame.type === 'approval' || frame.type === 'question') {
        return (frame.summary || '').replace(/\s+/g, ' ').trim()
      }
      if (frame.type === 'switch') return frame.summary || ''
      if (frame.type === 'plan') return [frame.summary || '', t('planNotifyHint')].filter(Boolean).join('\n')
      const b = frame.tokens || {}
      const parts = []
      parts.push(t('cacheIn') + ' ' + fmt(b.cacheIn))
      parts.push(t('cacheOut') + ' ' + fmt(b.cacheOut))
      parts.push(t('output') + ' ' + fmt(b.output))
      if (b.cacheWrite > 0) parts.push(t('cacheWrite') + ' ' + fmt(b.cacheWrite))
      if (b.reasoning > 0) parts.push(t('reasoning') + ' ' + fmt(b.reasoning))
      if (typeof frame.cost === 'number' && frame.cost > 0) parts.push(t('money') + ' ' + fmtMoney(frame.cost, frame.currency || '¥'))
      return (frame.summary || '') + '\n' + parts.join(' · ') + '\n' + t('total') + ' ' + fmt(frame.total)
    }

    // 0.3.11:fail = 任务失败通知帧(与 turn 共用 notifyOnTurn 开关)
    const NATIVE_TYPE_TITLE = { turn: 'popupTitle', goal: 'goalTitle', approval: 'approvalTitle', question: 'questionTitle', switch: 'switchTitle', fail: 'failTitle', plan: 'planResetTitle' }

    function sendSystemNotification(title, options) {
      if (RUNTIME === 'desktop') {
        // DSH Desktop: renderer's Notification is Electron's native OS notification API.
        return new window.Notification(title, { ...options, requireInteraction: true })
      }
      // Browser deployment: Web Notifications API backed by the browser.
      return new window.Notification(title, { ...options, requireInteraction: true })
    }

    /** 通知帧到达时只发 Windows 系统通知;任何失败静默,绝不影响主流程。 */
    function showNativeNotify(frame, cfg) {
      if (!NATIVE_NOTIFY) return false
      if (!frame || !Object.prototype.hasOwnProperty.call(NATIVE_TYPE_TITLE, frame.type)) return false
      if (!cfg) return false
      if (cfg.webNotify === false) return false
      if (frame.type === 'turn' && cfg.notifyOnTurn === false) return false
      if (frame.type === 'fail' && cfg.notifyOnTurn === false) return false
      if (frame.type === 'goal' && cfg.notifyOnGoal === false) return false
      if (frame.type === 'approval' && cfg.notifyOnApproval === false) return false
      if (frame.type === 'question' && cfg.notifyOnQuestion === false) return false
      if (frame.type === 'switch' && cfg.notifyOnSwitch === false) return false
      // Browser needs site permission; DSH Desktop's native Notification does not.
      if (RUNTIME !== 'desktop' && !notifyGranted()) return false
      // 跨标签页去重:hub 会向每个打开的标签页推送同一帧,避免操作中心重复。
      // 0.3.5:键取 frame.dedupeKey(操作提醒 = 跨标签页稳定的内容签名),
      // 无该字段的帧(turn/goal/plan,宿主广播、id 跨页一致)回退 frame.id。
      try {
        const key = 'dsh-task-notice:notified:' + String(frame.dedupeKey ?? frame.id ?? '')
        const last = Number(window.localStorage.getItem(key) || 0)
        const now = Date.now()
        if (now - last < 30000) return false
        window.localStorage.setItem(key, String(now))
      } catch { /* localStorage 不可用时跳过跨页去重 */ }
      // 0.3:turn/goal 帧的 title 已由宿主带上金额(如「任务完成 · ¥0.12」)
      const title = frame.title || t(NATIVE_TYPE_TITLE[frame.type])
      const body = nativeNotifyBody(frame)
      try {
        const notification = sendSystemNotification(title, {
          body,
          tag: 'dsh-task-notice-' + String(frame.id ?? Date.now()),
          silent: false,
        })
        // 点击系统通知 → 回到 DSH / 本页面
        notification.onclick = () => {
          try { window.focus() } catch { /* ignore */ }
          try { notification.close() } catch { /* ignore */ }
        }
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
      React.useEffect(() => store.subscribe(() => setSnap(store.get())), [store])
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

    /** 时间范围换算为毫秒边界；“全部”固定从 0 开始，自定义无效时沿用原来的回退规则。 */
    function rangeBounds(id, customFrom, customTo, end) {
      if (id === 'all') return { fromMs: 0, toMs: end }
      if (id === 'custom') {
        const from = new Date(customFrom).getTime()
        const to = new Date(customTo).getTime()
        return { fromMs: Number.isFinite(from) ? from : end - 30 * 24 * 60 * 60 * 1000, toMs: Number.isFinite(to) ? Math.max(to, from) : end }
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

    // ── 价格工具:价格编辑页与峰谷规则页共用 ────────────────────────────────
    const PRICE_KEY_LIST = ['cacheIn', 'cacheOut', 'output', 'cacheWrite', 'reasoning']

    /** 提取合法价格字段(输入框字符串可入;空/非法值丢弃)。 */
    function cleanPrice(p) {
      const o = {}
      for (const k of PRICE_KEY_LIST) {
        const v = p && p[k]
        if (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0) o[k] = Number(v)
      }
      return o
    }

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
    function lookupClientModel(model, cat) {
      if (!model || typeof model !== 'string' || !cat) return null
      const target = canonicalClientModel(model)
      for (const id of Object.keys(cat)) {
        const e = cat[id]
        if (canonicalClientModel(id) === target) return e
        if (Array.isArray(e.match) && e.match.some((a) => canonicalClientModel(a) === target)) return e
      }
      if (target.length >= 5) {
        const cands = Object.keys(cat).map((id) => [canonicalClientModel(id), cat[id]])
          .filter(([id]) => id.length >= 5 && target.includes(id))
          .sort((a, b) => b[0].length - a[0].length)
        if (cands.length > 0) return cands[0][1]
      }
      return null
    }

    /** 取目录项在指定币种下的基础价(cny / usd)。 */
    function officialBaseOf(catEntry, currency) {
      if (catEntry === null || catEntry === undefined) return null
      return currency === '$' ? catEntry.usd : catEntry.cny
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

    /** 已保存模型行查找(0.3.7 价格表不区分大小写):先精确键,再按小写匹配。 */
    function savedModelRow(pricing, model) {
      const models = (pricing !== null && pricing !== undefined && typeof pricing.models === 'object' && pricing.models !== null) ? pricing.models : null
      if (models === null || typeof model !== 'string' || model === '') return undefined
      if (models[model] !== undefined) return models[model]
      const target = canonicalClientModel(model)
      for (const k of Object.keys(models)) {
        if (typeof k === 'string' && canonicalClientModel(k) === target) return models[k]
      }
      return undefined
    }

    /** 价格输入网格:5 个价格字段(留空 = 继承上一层价格;disabled = 只读展示)。 */
    function PriceFields({ values, onChange, disabled }) {
      const el = React.createElement
      const FIELDS = [['cacheIn', 'cacheIn'], ['cacheOut', 'cacheOut'], ['output', 'output'], ['cacheWrite', 'cacheWrite'], ['reasoning', 'reasoning']]
      return el('div', { className: 'tn-price-grid' },
        FIELDS.map(([k, labelKey]) => el('label', { className: 'tn-price-field', key: k },
          el('span', null, t(labelKey)),
          el('input', {
            className: 'tn-input tn-num-input',
            type: 'number', min: 0, step: 'any',
            disabled: disabled === true,
            value: values && values[k] !== undefined && values[k] !== null ? String(values[k]) : '',
            placeholder: t('inheritPlaceholder'),
            onChange: (e) => onChange(k, e.target.value),
          }))))
    }

    function StatsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      // 弹窗态（侧栏入口打开）= 左导航工作台；无 onClose = 宿主设置页内嵌。
      const isModal = !!(props && typeof props.onClose === 'function')
      const [rangeId, setRangeId] = React.useState('1m')
      const now = new Date()
      const [customFrom, setCustomFrom] = React.useState(localInputValue(new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)))
      const [customTo, setCustomTo] = React.useState(localInputValue(now))
      const [data, setData] = React.useState({ status: 'idle', stats: null, error: null })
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
      const saveAllDrafts = () => {
        for (const s of saveCtl.current.values()) {
          if (!s.dirty || typeof s.save !== 'function') continue
          Promise.resolve().then(s.save).catch((err) =>
            console.error('[dsh-task-notice] 自动保存失败: ' + String(err && err.message ? err.message : err)))
        }
      }
      // 切换选项卡:自动保存本页做出的设置变更(子视图草稿保存成功后自行清除标记)
      const switchView = (next) => {
        if (hasDirtyDrafts()) {
          saveAllDrafts()
          saveCtl.current.clear()
          bumpDirtyTick()
        }
        try {
          const scroller = findScroller(sectionRef.current)
          if (scroller && typeof scroller.scrollTo === 'function') scroller.scrollTo({ top: 0, behavior: 'auto' })
        } catch { /* ignore */ }
        setView(next)
      }
      // 直接退出设置页(整节卸载):仍有未保存更改 → 询问是否保留,超时默认保留
      React.useEffect(() => {
        return () => {
          if (hasDirtyDrafts()) confirmKeepChanges(() => saveAllDrafts())
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [])
      React.useEffect(() => {
        const onOpen = (e) => {
          const detail = e && e.detail
          if (detail === null || typeof detail !== 'object' || typeof detail.view !== 'string') return
          switchView(detail.view)
          if (typeof detail.key === 'string' && detail.key !== '') setExternal({ key: detail.key, nonce: Date.now() })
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
      const [showTop, setShowTop] = React.useState(false)
      React.useEffect(() => {
        const root = sectionRef.current
        if (root === null) return
        const scroller = findScroller(root)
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
        }
      }, [isModal, view])
      // 0.3.8:悬浮保存按钮位置——贴着设置页内容区(卡片范围)左缘,随滚动/窗口变化跟随
      const [fabPos, setFabPos] = React.useState(null)
      React.useEffect(() => {
        if (isModal) return undefined
        const measure = () => {
          const root = sectionRef.current
          if (root === null || typeof root.getBoundingClientRect !== 'function') return
          try {
            const r = root.getBoundingClientRect()
            const vh = (typeof window !== 'undefined' && Number.isFinite(window.innerHeight)) ? window.innerHeight : 800
            setFabPos({
              left: Math.max(10, r.left - 66),
              top: Math.max(64, Math.min(r.top + 96, vh - 84)),
            })
          } catch { /* ignore */ }
        }
        measure()
        let fabScroller = null
        try { fabScroller = findScroller(sectionRef.current) } catch { fabScroller = null }
        if (fabScroller) fabScroller.addEventListener('scroll', measure, { passive: true })
        window.addEventListener('scroll', measure, { passive: true })
        window.addEventListener('resize', measure)
        return () => {
          if (fabScroller) fabScroller.removeEventListener('scroll', measure)
          window.removeEventListener('scroll', measure)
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
        setData({ status: 'loading', stats: null, error: null })
        try {
          const result = await api.getUsageStats(fromMs, toMs)
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          if (seq !== statsReq.current) return
          setData({ status: 'ready', stats: result.value, error: null })
        } catch (error) {
          if (seq !== statsReq.current) return
          setData({ status: 'error', stats: null, error: String(error && error.message ? error.message : error) })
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
      const rows = (stats && Array.isArray(stats.keys)) ? stats.keys : []
      const catalog = snap.catalog // 0.3.7:模型显示名来源(全局模型设置优先,官方目录兜底)
      const modelNames = modelNameIndexOf(snap.config && snap.config.providers)
      // 跨 Key 的按模型总览:把每个 Key 行内的 models 明细按「模型名」聚合为一行,
      // 与价格编辑页「同一模型只有一行价格」、使用分析饼图的口径保持一致:
      // 同一模型名无论出现在哪个 Key / 提供商下都合并展示,不同版本(不同模型名)
      // 各占一行(价格互不影响)。按 Key 表仍严格按 Key 归集该 Key 自己的模型明细。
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
      const modelRows = [...modelMap.values()].sort((a, b) =>
        (b.cacheIn + b.cacheOut + b.output + b.cacheWrite + b.reasoning) - (a.cacheIn + a.cacheOut + a.output + a.cacheWrite + a.reasoning))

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
            row = { sid, calls: 0, cacheIn: 0, cacheOut: 0, output: 0, cacheWrite: 0, reasoning: 0, cost: 0, first: 0, last: 0, records: [] }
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
        return map
      }, [entriesData.entries])
      let sessionRows = React.useMemo(() => [...sessionMap.values()].sort((a, b) => sessionTotalOf(b) - sessionTotalOf(a)), [sessionMap])
      {
        const q = sessionQApplied.trim().toLowerCase()
        if (q !== '') {
          sessionRows = sessionRows.filter((r) =>
            r.sid.toLowerCase().includes(q) ||
            String(sessionNameOfSafe(r.sid) || '').toLowerCase().includes(q) ||
            r.records.some((m) =>
              (typeof m.model === 'string' && m.model.toLowerCase().includes(q)) ||
              (typeof m.provider === 'string' && m.provider.toLowerCase().includes(q)) ||
              (typeof m.providerName === 'string' && m.providerName.toLowerCase().includes(q)) ||
              (typeof m.key === 'string' && m.key.toLowerCase().includes(q))))
        }
      }

      const currency = (snap.config && snap.config.pricing && snap.config.pricing.currency) === '$' ? '$' : '¥'

      // 0.3.9:单个会话窗口行(主行 = 窗口汇总;展开的二级 = 模型消耗占比饼图,
      // 三级 = 该窗口涉及的调用记录;0.3.9)
      const sessionRecordEl = (m, i) => el('div', { className: 'tn-model-row', key: i },
        fmtDateTime(m.at) + ' · ' + modelDisplayName(m.model, catalog, modelNames, m.provider) +
        ' (' + (m.providerName || m.provider || m.key || '—') + ') · ' +
        t('cacheIn') + ' ' + fmt(m.cacheIn) + ' · ' + t('cacheOut') + ' ' + fmt(m.cacheOut) + ' · ' +
        t('output') + ' ' + fmt(m.output) + ' · ' + fmtMoney(m.cost, currency))
      const sessionRowEl = (row) => {
        const cells = [
          el('td', null,
            el('div', { 'data-tn-tip': row.sid }, sessionNameOfSafe(row.sid) || sessionLabelOf(row.sid)),
            row.first > 0
              ? el('div', { className: 'tn-model-row' }, fmtDateTime(row.first) + ' ~ ' + fmtDateTime(row.last))
              : null,
            el('details', null,
              el('summary', null, t('sessionPieTitle') + ' · ' + fmtMoney(row.cost, currency)),
              el(SessionPie, { records: row.records, currency, catalog, names: modelNames }),
              el('details', { className: 'tn-records-l3' },
                el('summary', null, t('sessionRecords') + ' (' + fmt(row.calls) + ')'),
                row.records.slice().sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map(sessionRecordEl)))),
          el('td', { className: 'num', 'data-tn-tip': fmtExact(row.calls) }, fmt(row.calls)),
          el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cacheIn) }, fmt(row.cacheIn)),
          el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cacheOut) }, fmt(row.cacheOut)),
          el('td', { className: 'num', 'data-tn-tip': fmtExact(row.output) }, fmt(row.output)),
          el('td', { className: 'num', 'data-tn-tip': fmtExact(sessionTotalOf(row)) }, fmt(sessionTotalOf(row))),
          el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cost) }, fmtMoney(row.cost, currency)),
        ]
        return el('tr', { key: row.sid }, cells)
      }

      const pageDefs = [
        { id: 'today', titleKey: 'todayTab', descKey: 'todayHint', descVars: { date: fmtDateLocal(Date.now()) } },
        { id: 'stats', titleKey: 'usageStatsTab', descKey: 'statsPageHint' },
        { id: 'analysis', titleKey: 'analysisTab', descKey: 'analysisHint' },
        { id: 'pricing', titleKey: 'pricePageTitle', descKey: 'pricePageHint' },
        { id: 'tools', titleKey: 'toolboxTab', descKey: 'toolboxHint' },
        { id: 'settings', titleKey: 'settingsTab', descKey: 'settingsPageHint' },
      ]
      const pageIdx = Math.max(0, pageDefs.findIndex((p) => p.id === view))
      const activePage = pageDefs[pageIdx]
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
      const topButton = showTop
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
      const pageHead = el('header', { className: 'tn-page-head', ref: pageHeadRef },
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
        ? el(TodaySection, { hooks: props.hooks, api, clearVersion })
        : view === 'pricing'
          ? el(PricingSection, { hooks: props.hooks, api, clearVersion, onDirty: onChildDirty })
          : view === 'analysis'
            ? el(AnalysisSection, { hooks: props.hooks, api, clearVersion, externalReset: external })
            : view === 'tools'
              ? el(ToolboxSection, { hooks: props.hooks, api, onDirty: onChildDirty })
              : view === 'settings'
              ? el(SettingsSection, { hooks: props.hooks, api, onCleared: () => setClearVersion((v) => v + 1), onDirty: onChildDirty })
            : el('div', { className: 'tn-stats-body' },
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
                  el('p', { className: 'tn-card-label' }, t('statTokens')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('statCalls')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.calls) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('cacheIn')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheIn) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('cacheOut')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.cacheOut) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('output')),
                  el('div', { className: 'tn-card-value' }, stats ? num(stats.totals.output) : '—')),
                el('div', { className: 'tn-card' },
                  el('p', { className: 'tn-card-label' }, t('costChip')),
                  el('div', { className: 'tn-card-value' }, stats ? money(stats.totals.cost, currency) : '—'))),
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
                            el('td', { className: 'num', 'data-tn-tip': fmtExact(row.cost) }, fmtMoney(row.cost, currency)))
                        }),
                        el('tr', { className: 'tn-row-total' },
                          el('td', null, t('total')),
                          el('td', null, ''),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.calls) }, fmt(stats.calls)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheIn) }, fmt(stats.totals.cacheIn)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheOut) }, fmt(stats.totals.cacheOut)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.output) }, fmt(stats.totals.output)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning) }, fmt(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning)),
                          el('td', { className: 'num', 'data-tn-tip': fmtExact(stats.totals.cost) }, fmtMoney(stats.totals.cost, currency)))))))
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
                            modelRows.map((m) => el('tr', { key: m.label },
                              el('td', null, el('span', { 'data-tn-tip': m.model }, modelDisplayName(m.model, catalog, modelNames))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.calls) }, fmt(m.calls)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn) }, fmt(m.cacheIn)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheOut) }, fmt(m.cacheOut)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.output) }, fmt(m.output)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning) }, fmt(m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning)),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currency)))),
                            el('tr', { className: 'tn-row-total' },
                              el('td', null, t('total')),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.calls, 0)) }, fmt(modelRows.reduce((a, m) => a + m.calls, 0))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.cacheIn, 0)) }, fmt(modelRows.reduce((a, m) => a + m.cacheIn, 0))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.cacheOut, 0)) }, fmt(modelRows.reduce((a, m) => a + m.cacheOut, 0))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.output, 0)) }, fmt(modelRows.reduce((a, m) => a + m.output, 0))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning, 0)) }, fmt(modelRows.reduce((a, m) => a + m.cacheIn + m.cacheOut + m.output + m.cacheWrite + m.reasoning, 0))),
                              el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + (m.cost || 0), 0)) }, fmtMoney(modelRows.reduce((a, m) => a + (m.cost || 0), 0), currency))))))
                    ]
                    : [
                      // 按窗口消耗:搜索(窗口 ID / 模型 / 提供商)+ 主行=窗口汇总,次级=该窗口的调用记录
                      el('div', { className: 'tn-toolbar', style: { display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' } },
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
                                el('td', { className: 'num' }, fmt(sessionRows.reduce((a, r) => a + r.calls, 0))),
                                el('td', { className: 'num' }, fmt(sessionRows.reduce((a, r) => a + r.cacheIn, 0))),
                                el('td', { className: 'num' }, fmt(sessionRows.reduce((a, r) => a + r.cacheOut, 0))),
                                el('td', { className: 'num' }, fmt(sessionRows.reduce((a, r) => a + r.output, 0))),
                                el('td', { className: 'num' }, fmt(sessionRows.reduce((a, r) => a + sessionTotalOf(r), 0))),
                                el('td', { className: 'num' }, fmtMoney(sessionRows.reduce((a, r) => a + (r.cost || 0), 0), currency))))))
                        : null,
                    ])
                : null,
              helpEl(t('note')))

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
                type: 'button', className: 'tn-exit-btn', 'data-tn-tip': t('exitTitle'), 'aria-label': t('exitTitle'), onClick: props.onClose, autoFocus: true,
              },
                el('span', { className: 'tn-exit-label' }, t('exitButton')),
                el('kbd', { className: 'tn-exit-key', 'aria-hidden': 'true' }, 'ESC')))),
          el('main', { className: 'tn-main' },
            el('div', { className: 'tn-window-body' },
              el('div', { className: 'tn-content', ref: sectionRef },
                pageHead,
                healthAlert,
                content)),
            topButton))
      }

      // 宿主设置页内嵌模式：保留原横向标签和悬浮保存，避免破坏宿主自己的导航。
      return el('div', { className: 'tn-section tn-embed', ref: sectionRef },
        el('div', { className: 'tn-tabs' },
          pageDefs.map((p) => el('button', {
            className: 'tn-tab' + (view === p.id ? ' active' : ''),
            key: p.id,
            onClick: () => switchView(p.id),
          }, t(p.titleKey)))),
        healthAlert,
        (health && health.enabled !== false) ? el('div', { className: 'tn-hint' }, t('healthOk')) : null,
        embedFab,
        content,
        topButton)
    }

    // ── 工具箱(0.3.9):插件小工具的统一入口 ────────────────────────────────
    // 一级页 = 小工具卡片列表(名称 + 简介 + 开关,开关立即 updateConfig 生效);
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
      const [draft, setDraft] = React.useState(null) // 二级页草稿(null = 未改动)
      const [err, setErr] = React.useState(null)
      const cfg = snap.config || {}
      // 开关立即生效(一级页);数字项在二级页走草稿 + 统一保存(0.3.11)
      const patchNow = async (patch) => {
        setErr(null)
        if (typeof patch.unifiedVisuals === 'boolean') {
          writeUnifiedVisualsPref(patch.unifiedVisuals)
          try { window.dispatchEvent(new Event(UNIFIED_VISUALS_EVENT)) } catch { /* ignore */ }
        }
        try {
          await api.updateConfig(patch)
        } catch (error) {
          setErr(String(error && error.message ? error.message : error))
        }
      }
      const widget = (open !== null) ? TOOLBOX_WIDGETS.find((w) => w.id === open) : null
      const switchOn = cfg.notifyOnSwitch !== false
      const visualsOn = unifiedVisualsWanted(cfg.unifiedVisuals)
      const d = draft || {
        notifyOnSwitch: switchOn,
        switchCacheInTokens: typeof cfg.switchCacheInTokens === 'number' ? cfg.switchCacheInTokens : 200000,
        switchMinTurns: typeof cfg.switchMinTurns === 'number' ? cfg.switchMinTurns : 3,
      }
      const save = async () => {
        setErr(null)
        try {
          await api.updateConfig({
            notifyOnSwitch: d.notifyOnSwitch !== false,
            switchCacheInTokens: Number(d.switchCacheInTokens) || 200000,
            switchMinTurns: Number(d.switchMinTurns) || 3,
          })
          setDraft(null)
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
          return el('div', { className: 'tn-settings-section' },
            el('div', { className: 'tn-toolbar' },
              el('button', { className: 'tn-btn', onClick: () => { setOpen(null); setErr(null) } }, '← ' + t('backToWidgets')),
              el('span', { className: 'tn-widget-name' }, widget.icon + ' ' + t(widget.nameKey))),
            err ? el('div', { className: 'tn-err' }, t('error', { error: err })) : null,
            el('div', { className: 'tn-card' },
              el('label', { className: 'tn-check' },
                el('input', { type: 'checkbox', checked: visualsOn, onChange: (e) => { void patchNow({ unifiedVisuals: e.target.checked }) } }),
                t('unifiedVisualsDesc'))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '6px' } }, t('visualsToolboxHint')))
        }
        return el('div', { className: 'tn-settings-section' },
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
      return el('div', { className: 'tn-settings-section' },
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
                  if (w.id === 'switch') void patchNow({ notifyOnSwitch: !switchOn })
                  else if (w.id === 'visuals') void patchNow({ unifiedVisuals: !visualsOn })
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
    function providerDisplayOf(providers, key) {
      const list = Array.isArray(providers) ? providers : []
      const hit = list.find((p) => p && p.id === key && typeof p.displayName === 'string' && p.displayName !== '')
      return hit ? hit.displayName : (key || '')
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
        // 0.3.14:连续订阅 / 下次续费生效的套餐更改 / 合并进来的来源 Key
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
      const [dir, setDir] = React.useState(null) // Provider 目录
      const [convertResult, setConvertResult] = React.useState({})
      // 0.3.14:视图('list' 列表 / 'cycles' 周期编辑器)、套餐更改草稿、合并选择、提示
      const [view, setView] = React.useState('list')
      const [changeDraft, setChangeDraft] = React.useState(null) // { key, fee, credits, periodDays, resetMode }
      const [mergeKeep, setMergeKeep] = React.useState('')
      const [mergeDrop, setMergeDrop] = React.useState('')
      const [notice, setNotice] = React.useState(null)
      const [busy, setBusy] = React.useState(false)

      const load = React.useCallback(() => {
        let alive = true
        api.getUsageStats(0, Date.now()).then((res) => {
          if (!alive) return
          if (res && typeof res === 'object' && res.ok === true && res.value) setEnumData(res.value)
        }).catch(() => { /* 账目不可用仅影响进度显示 */ })
        if (typeof api.hasProviderDirectory === 'function' && api.hasProviderDirectory()) {
          api.getProviderDirectory().then((value) => {
            if (!alive) return
            if (value && Array.isArray(value.list)) setDir(value.list)
          }).catch(() => { /* 目录不可用时回退 config.providers */ })
        }
        return () => { alive = false }
      }, [api, props.refreshKey || 0])
      React.useEffect(load, [load])

      const cfgPlans = (snap.config && snap.config.plans) || {}
      const planDraft = draft ? draft.plans : cfgPlans
      const basePlans = snap.config && snap.config.plans
      const patchPlans = (mutate) => {
        setDraft((prev) => {
          const base = prev ? { plans: deepClone(prev.plans) } : { plans: deepClone(basePlans || {}) }
          mutate(base)
          return base
        })
      }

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
        try {
          await api.updateConfig({ plans: sanitizePlansWire(planDraft) })
          setDraft(null)
        } catch (err) {
          console.error('[dsh-task-notice] Token Plan 保存失败: ' + String(err && err.message ? err.message : err))
        }
      }
      // 0.3.8:向设置页容器登记 Token Plan 草稿(悬浮保存按钮 / 切换选项卡 / 退出确认共用)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('plans', draft !== null, onSavePlans)
      })
      const onDeletePlanAttr = async (key) => {
        const label = providerDisplayOf(dirList, key)
        if (!window.confirm(t('planAttrDeleteConfirm', { key: label }))) return
        try {
          const next = { ...cfgPlans }
          delete next[key]
          await api.updateConfig({ plans: sanitizePlansWire(next) })
          setDraft(null)
        } catch (err) {
          console.error('[dsh-task-notice] Token Plan 属性删除失败: ' + String(err && err.message ? err.message : err))
        }
      }
      const onConvert = (key) => {
        const plan = planDraft && planDraft[key]
        const credits = plan ? Number(plan.credits) : 0
        const row = usageRowOf.get(key)
        if (!row || !(credits > 0)) return
        const tokens = row.cacheIn + row.cacheOut + row.output + row.cacheWrite + row.reasoning
        setConvertResult((prev) => ({ ...prev, [key]: Math.round(tokens / credits) }))
      }

      // ── 0.3.14:连续订阅 / 套餐更改 / 手动续费 / 订阅合并 / 周期编辑 ──────────
      const planKeys = keys.filter((k) => { const p = planDraft[k]; return p && p.enabled === true })
      const nowMs = Date.now()
      const isExpiredPlan = (p) => !!(p && p.enabled === true && p.autoRenew !== true && Number(p.cycleEnd) > 0 && nowMs > Number(p.cycleEnd))
      const startChange = (key) => {
        const p = planDraft[key] || {}
        setChangeDraft({
          key,
          fee: String(p.fee ?? 0),
          credits: String(p.credits ?? 0),
          periodDays: String(p.periodDays ?? 31),
          resetMode: p.resetMode === 'monthly' ? 'monthly' : 'days',
        })
      }
      const saveChange = () => {
        const d = changeDraft
        if (d === null) return
        const fee = Number(d.fee) > 0 ? Number(d.fee) : 0
        const credits = Number(d.credits) > 0 ? Number(d.credits) : 0
        const days = Number(d.periodDays) > 0 ? Number(d.periodDays) : 31
        const resetMode = d.resetMode === 'monthly' ? 'monthly' : 'days'
        const overwrite = window.confirm(t('planChangeOverwriteConfirm'))
        patchPlans((b) => {
          const target = b.plans[d.key]
          if (!target) return
          if (overwrite) {
            target.fee = fee
            target.credits = credits
            target.periodDays = days
            target.resetMode = resetMode
            target.nextPlan = null
          } else {
            target.nextPlan = { fee, credits, periodDays: days, resetMode }
          }
        })
        setNotice(overwrite ? t('planChangeNowDone') : t('planChangeNextDone'))
        setChangeDraft(null)
      }
      const onRenew = async (key) => {
        if (!(typeof api.hasRenewPlanCycle === 'function' && api.hasRenewPlanCycle())) { setNotice(t('planRenewUnavailable')); return }
        if (!window.confirm(t('planRenewNowConfirm'))) return
        setBusy(true)
        try {
          await api.renewPlanCycle(key, false, 0, Date.now())
          if (typeof api.reload === 'function') await api.reload()
          setDraft(null)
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
          setDraft(null)
          setMergeDrop('')
          setNotice(t('planMergeDone'))
        } catch (err) {
          setNotice(t('error', { error: String(err && err.message ? err.message : err) }))
        } finally {
          setBusy(false)
        }
      }
      // 周期编辑器:改当前 / 已归档周期的窗口与订阅费(prevCycle 同窗口时同步)
      const setCycleField = (key, tid, field, value) => patchPlans((b) => {
        const p = b.plans[key]
        if (!p) return
        if (tid === 'current') {
          if (field === 'fee') p.fee = value
          else if (field === 'start') p.cycleStart = value
          else p.cycleEnd = value
          return
        }
        const c = p.cycles && p.cycles[tid]
        if (!c) return
        const oldStart = Number(c.start)
        const oldEnd = Number(c.end)
        c[field] = value
        if (p.prevCycle && Number(p.prevCycle.start) === oldStart && Number(p.prevCycle.end) === oldEnd) {
          p.prevCycle[field] = value
        }
      })
      // 周期编辑器:删除一个周期(归档或当前)。归档:直接删,prevCycle 同窗口时一并清空。
      // 当前:丢弃该窗口(不归档),cycleStart 置为现在、cycleEnd 留 0,由服务端
      // ensureCycle 按 resetMode/periodDays 推导新窗口——旧周期的消耗与订阅费不再计入累计。
      const deleteCycle = (key, tid) => {
        if (!window.confirm(t('cycleDeleteConfirm'))) return
        patchPlans((b) => {
          const p = b.plans[key]
          if (!p) return
          if (tid === 'current') {
            p.cycleStart = Date.now()
            p.cycleEnd = 0
            return
          }
          const c = p.cycles && p.cycles[tid]
          if (!c) return
          if (p.prevCycle && Number(p.prevCycle.start) === Number(c.start) && Number(p.prevCycle.end) === Number(c.end)) p.prevCycle = null
          delete p.cycles[tid]
        })
      }
      const cycleEditorTree = keys.filter((k) => { const p = planDraft[k]; return p && p.enabled === true }).length === 0
        ? el('p', { className: 'tn-empty' }, t('cycleEditorEmpty'))
        : el('div', { className: 'tn-cards', style: { marginTop: '12px' } },
          keys.map((key) => {
            const p = planDraft[key]
            if (!p || p.enabled !== true) return null
            const rows = [{ tid: 'current', label: t('cycleEditorCurrent'), start: Number(p.cycleStart) || 0, end: Number(p.cycleEnd) || 0, fee: Number(p.fee) || 0 }]
            if (p.cycles && typeof p.cycles === 'object') {
              for (const tid of Object.keys(p.cycles)) {
                const c = p.cycles[tid]
                if (!c || typeof c !== 'object') continue
                rows.push({ tid, label: t('cycleEditorArchived') + ' #' + (rows.length), start: Number(c.start) || 0, end: Number(c.end) || 0, fee: Number(c.fee) || 0 })
              }
            }
            return el('div', { className: 'tn-card', key },
              el('div', { className: 'tn-plan-head' },
                el('span', { className: 'tn-plan-key' }, providerDisplayOf(dirList, key)),
                el('span', { className: 'tn-plan-meta' }, t('cycleEditor') + ' · ' + rows.length)),
              rows.map((r) => el('div', { className: 'tn-cycle-row', key: r.tid },
                el('span', { className: 'tn-plan-meta' }, r.label),
                el('label', { className: 'tn-price-field', style: { flex: '1 1 150px' } },
                  el('span', null, t('cycleStartLabel')),
                  el('input', {
                    className: 'tn-input tn-num-input', type: 'datetime-local',
                    value: r.start > 0 ? localInputValue(new Date(r.start)) : '',
                    onChange: (e) => { const v = new Date(e.target.value).getTime(); if (Number.isFinite(v)) setCycleField(key, r.tid, 'start', v) },
                  })),
                el('label', { className: 'tn-price-field', style: { flex: '1 1 150px' } },
                  el('span', null, t('cycleEndLabel')),
                  el('input', {
                    className: 'tn-input tn-num-input', type: 'datetime-local',
                    value: r.end > 0 ? localInputValue(new Date(r.end)) : '',
                    onChange: (e) => { const v = new Date(e.target.value).getTime(); if (Number.isFinite(v)) setCycleField(key, r.tid, 'end', v) },
                  })),
                el('label', { className: 'tn-price-field', style: { flex: '0 1 90px' } },
                  el('span', null, t('cycleFeeLabel')),
                  el('input', {
                    className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any',
                    value: String(r.fee),
                    onChange: (e) => setCycleField(key, r.tid, 'fee', e.target.value),
                  })),
                el('button', { className: 'tn-btn', onClick: () => deleteCycle(key, r.tid) }, t('deleteRule')))))
          }))

      return el('div', { className: 'tn-settings-block' },
        el('div', { className: 'tn-subhead' }, t('tokenPlanKeyManageTitle')),
        el('p', { className: 'tn-price-note' }, t('tokenPlanKeyManageHint')),
        view === 'cycles'
          ? el('div', null,
            el('div', { className: 'tn-plan-row', style: { marginTop: '4px', flexWrap: 'wrap' } },
              el('button', { className: 'tn-btn', onClick: () => setView('list') }, t('cycleEditorBack')),
              el('span', { className: 'tn-price-hint' }, t('cycleEditorHint'))),
            cycleEditorTree)
          : el('div', null,
            el('div', { className: 'tn-plan-row', style: { marginTop: '4px', gap: '8px', flexWrap: 'wrap' } },
              el('button', { className: 'tn-btn', onClick: () => setView('cycles') }, t('cycleEditor')),
              planKeys.length > 0
                ? el('span', { className: 'tn-price-hint' }, t('planMergeHint'))
                : null),
            planKeys.length > 0
              ? el('div', { className: 'tn-plan-row', style: { marginTop: '4px', gap: '8px', flexWrap: 'wrap' } },
                el('span', { className: 'tn-price-hint' }, t('planMerge') + ':'),
                el('select', { className: 'tn-input', value: mergeKeep, onChange: (e) => setMergeKeep(e.target.value) },
                  el('option', { value: '' }, t('planMergeKeep')),
                  planKeys.map((k) => el('option', { value: k, key: k }, providerDisplayOf(dirList, k)))),
                el('select', { className: 'tn-input', value: mergeDrop, onChange: (e) => setMergeDrop(e.target.value) },
                  el('option', { value: '' }, t('planMergeDrop')),
                  planKeys.map((k) => el('option', { value: k, key: k }, providerDisplayOf(dirList, k)))),
                el('button', { className: 'tn-btn', disabled: busy, onClick: () => { void onMerge() } }, t('planMergeBtn')))
              : null,
            notice ? el('p', { className: 'tn-saved' }, notice) : null,
            keys.length === 0
              ? el('p', { className: 'tn-empty' }, t('noKeysHint'))
              : el('div', { className: 'tn-cards', style: { marginTop: '12px' } },
                keys.map((key) => {
              const plan = planDraft[key]
              const fee = plan ? Number(plan.fee) : 0
              const credits = plan ? Number(plan.credits) : 0
              const usage = usageRowOf.get(key)
              const cost = usage ? usage.cost : 0
              const brokenEven = !!(plan && plan.enabled && fee > 0 && cost >= fee)
              const pct = (plan && plan.enabled && fee > 0) ? Math.min(100, Math.max(0, (cost / fee) * 100)) : 0
              const dirHit = (Array.isArray(dirList) ? dirList : []).find((p) => p && p.id === key)
              const label = providerRowLabel({ key, provider: key, providerName: providerDisplayOf(dirList, key), keyEnv: dirHit && dirHit.keyEnv ? dirHit.keyEnv : '' }, dirList)
              return el('div', { className: 'tn-card', key },
                el('div', { className: 'tn-plan-head' },
                  el('span', { className: 'tn-plan-key' }, label.main),
                  label.sub ? el('span', { className: 'tn-plan-meta' }, label.sub) : null),
                el('div', { className: 'tn-plan-row', style: { marginTop: '4px' } },
                  el('label', { className: 'tn-check' },
                    el('input', { type: 'checkbox', checked: !!(plan && plan.enabled), onChange: (e) => patchPlans((b) => {
                      if (!b.plans[key]) b.plans[key] = { enabled: false, fee: 0, credits: 0, startAt: 0, periodDays: 31, resetMode: 'days' }
                      const target = b.plans[key]
                      target.enabled = e.target.checked
                      if (e.target.checked && !(target.startAt > 0)) target.startAt = Date.now()
                      if (e.target.checked && !(target.periodDays > 0)) target.periodDays = 31
                      if (e.target.checked && target.resetMode !== 'monthly') target.resetMode = 'days'
                    }) }),
                    el('span', null, t('planToggle') + ' — ' + t('planToggleDesc')))),
                // 未生效(没续费):订阅计价停用,信息保留,可一键恢复
                plan && plan.enabled !== true
                  ? el('div', { className: 'tn-pending' },
                    el('div', null, t('planInactiveBadge') + ' — ' + t('planInactiveHint')),
                    el('div', { className: 'tn-plan-row', style: { marginTop: '4px' } },
                      el('button', { className: 'tn-btn', onClick: () => patchPlans((b) => { if (b.plans[key]) b.plans[key].enabled = true }) }, t('planInactiveResume'))))
                  : null,
                plan && plan.enabled
                  ? el('div', null,
                    el('div', { className: 'tn-plan-row' },
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planFee')),
                        el('input', { className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any', value: plan.fee !== undefined && plan.fee !== null && plan.fee !== '' ? String(plan.fee) : '', placeholder: '0', onChange: (e) => patchPlans((b) => { b.plans[key].fee = e.target.value }) })),
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planCredits')),
                        el('input', { className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any', value: plan.credits !== undefined && plan.credits !== null && plan.credits !== '' ? String(plan.credits) : '', placeholder: '0', onChange: (e) => patchPlans((b) => { b.plans[key].credits = e.target.value }) }))),
                    el('div', { className: 'tn-plan-row', style: { marginTop: '6px' } },
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planStartAtLabel')),
                        el('input', {
                          className: 'tn-input tn-num-input',
                          type: 'datetime-local',
                          value: plan.startAt > 0 ? localInputValue(new Date(plan.startAt)) : localInputValue(new Date()),
                          onChange: (e) => patchPlans((b) => {
                            const v = new Date(e.target.value).getTime()
                            b.plans[key].startAt = Number.isFinite(v) ? v : Date.now()
                          }),
                        })),
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planValidityLabel')),
                        el('input', {
                          className: 'tn-input tn-num-input',
                          type: 'number', min: 1, max: 3650, step: 1,
                          value: plan.periodDays !== undefined && plan.periodDays !== null && plan.periodDays !== '' ? String(plan.periodDays) : '31',
                          disabled: plan.resetMode === 'monthly',
                          onChange: (e) => patchPlans((b) => { b.plans[key].periodDays = e.target.value }),
                        })),
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planResetModeLabel')),
                        el('select', {
                          className: 'tn-input',
                          value: plan.resetMode === 'monthly' ? 'monthly' : 'days',
                          onChange: (e) => patchPlans((b) => { b.plans[key].resetMode = e.target.value }),
                        },
                          el('option', { value: 'days' }, t('planResetModeDays')),
                          el('option', { value: 'monthly' }, t('planResetModeMonthly'))))))
                  : null,
                // 0.3.14:连续订阅开关
                plan && plan.enabled
                  ? el('div', { className: 'tn-plan-row', style: { marginTop: '6px', flexWrap: 'wrap' } },
                    el('label', { className: 'tn-check' },
                      el('input', {
                        type: 'checkbox',
                        checked: plan.autoRenew === true,
                        onChange: (e) => patchPlans((b) => { b.plans[key].autoRenew = e.target.checked }),
                      }),
                      el('span', null, t('planAutoRenew') + ' — ' + t('planAutoRenewDesc'))))
                  : null,
                // 0.3.14:待生效的套餐更改(下次续费生效)
                plan && plan.enabled && plan.nextPlan
                  ? el('div', { className: 'tn-plan-meta' }, t('planNextPlan', {
                    fee: fmtMoney(Number(plan.nextPlan.fee) || 0, currency),
                    days: fmt(Number(plan.nextPlan.periodDays) || 31),
                  }))
                  : null,
                // 0.3.14:非连续订阅过期 → 保留信息、不自动开新周期;可手动续费
                plan && plan.enabled && isExpiredPlan(plan)
                  ? el('div', { className: 'tn-pending' },
                    el('div', null, t('planExpiredBadge') + ' — ' + t('planExpiredHint')),
                    el('div', { className: 'tn-plan-row', style: { marginTop: '4px' } },
                      el('button', { className: 'tn-btn', disabled: busy, onClick: () => { void onRenew(key) } }, t('planRenewNow'))))
                  : null,
                // 0.3.14:套餐更改入口(重新输入订阅信息;保存时询问是否覆盖本周期)
                plan && plan.enabled
                  ? el('div', { className: 'tn-plan-actions', style: { marginTop: '4px' } },
                    el('button', {
                      className: 'tn-btn',
                      onClick: () => (changeDraft !== null && changeDraft.key === key ? setChangeDraft(null) : startChange(key)),
                    }, t('planChange')),
                    el('span', { className: 'tn-price-hint' }, t('planChangeHint')))
                  : null,
                plan && plan.enabled && changeDraft !== null && changeDraft.key === key
                  ? el('div', { className: 'tn-reset-flow' },
                    el('div', { className: 'tn-plan-row', style: { flexWrap: 'wrap' } },
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planFee')),
                        el('input', {
                          className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any', value: changeDraft.fee,
                          onChange: (e) => setChangeDraft((d) => (d === null ? d : { ...d, fee: e.target.value })),
                        })),
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planCredits')),
                        el('input', {
                          className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any', value: changeDraft.credits,
                          onChange: (e) => setChangeDraft((d) => (d === null ? d : { ...d, credits: e.target.value })),
                        })),
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planValidityLabel')),
                        el('input', {
                          className: 'tn-input tn-num-input', type: 'number', min: 1, max: 3650, step: 1, value: changeDraft.periodDays,
                          onChange: (e) => setChangeDraft((d) => (d === null ? d : { ...d, periodDays: e.target.value })),
                        })),
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('planResetModeLabel')),
                        el('select', {
                          className: 'tn-input', value: changeDraft.resetMode,
                          onChange: (e) => setChangeDraft((d) => (d === null ? d : { ...d, resetMode: e.target.value })),
                        },
                          el('option', { value: 'days' }, t('planResetModeDays')),
                          el('option', { value: 'monthly' }, t('planResetModeMonthly'))))),
                    el('div', { className: 'tn-plan-row' },
                      el('button', { className: 'tn-btn', onClick: () => saveChange() }, t('planChangeSave')),
                      el('button', { className: 'tn-btn', onClick: () => setChangeDraft(null) }, t('cancel'))))
                  : null,
                plan && plan.enabled && fee > 0
                  ? el('div', { className: 'tn-plan-row', style: { marginTop: '4px' } },
                    el('span', { className: 'tn-card-label', style: { margin: 0 } }, t('breakevenTitle')),
                    el('span', { className: 'tn-plan-badge ' + (brokenEven ? 'ok' : 'warn') }, brokenEven ? t('brokenEven') : t('notBrokenEven')),
                    el('span', { className: 'tn-plan-bar' },
                      el('div', { className: 'tn-plan-fill' + (pct >= 100 ? ' over' : ''), style: { width: pct + '%' } })),
                    el('span', { className: 'tn-price-hint' }, t('planProgress', { used: fmtMoney(cost, currency), fee: fmtMoney(fee, currency) })))
                  : null,
                plan && plan.enabled && credits > 0
                  ? el('div', { className: 'tn-plan-row', style: { marginTop: '4px' } },
                    el('button', { className: 'tn-btn', onClick: () => onConvert(key) }, t('planConvert')),
                    convertResult[key] !== undefined
                      ? el('span', { className: 'tn-saved' }, t('convertResult', { tokens: fmt(convertResult[key]) }))
                      : null,
                    el('span', { className: 'tn-price-hint' }, t('convertHint', { tokens: fmt(usage ? usage.cacheIn + usage.cacheOut + usage.output + usage.cacheWrite + usage.reasoning : 0), credits: fmt(credits) })))
                  : null,
                plan
                  ? el('div', { className: 'tn-plan-actions', style: { marginTop: '4px' } },
                    el('button', { className: 'tn-danger-btn', onClick: () => { void onDeletePlanAttr(key) } }, t('planAttrDelete')))
                  : null)
            }))))
        // 0.3.11:内联「保存 Token Plan 设置」按钮已删除——草稿统一由悬浮保存按钮 /
        // 切换选项卡自动保存(0.3.8 机制),悬浮按钮会随未保存草稿自动浮现。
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

    function SettingsSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [perm, setPerm] = React.useState(notifyState)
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

      // 授权并开启浏览器系统通知(必须由点击按钮这一用户手势触发)
      const onGrantNotify = React.useCallback(async () => {
        const state = await requestNotifyPermission()
        setPerm(state)
        if (state === 'granted') {
          // 0.3.8:随草稿统一保存(与设置页其他更改一致的保存机制)
          patchCfg('webNotify', true)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [api])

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
        const payload = cfgDraft
        try {
          if (typeof payload.unifiedVisuals === 'boolean') writeUnifiedVisualsPref(payload.unifiedVisuals)
          await api.updateConfig(payload)
          setCfgDraft(null)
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
            el('p', { className: 'tn-card-label' }, t('notifyTurn')),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: cfg ? cfg.notifyOnTurn : true, onChange: (e) => patchCfg('notifyOnTurn', e.target.checked) }),
              t('notifyTurnDesc'))),
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('notifyGoal')),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: cfg ? cfg.notifyOnGoal : true, onChange: (e) => patchCfg('notifyOnGoal', e.target.checked) }),
              t('notifyGoalDesc'))),
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('interactionRemind')),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: cfg ? cfg.notifyOnApproval : true, onChange: (e) => patchCfg('notifyOnApproval', e.target.checked) }),
              el('span', null, t('notifyApproval') + ' — ' + t('notifyApprovalDesc'))),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: cfg ? cfg.notifyOnQuestion : true, onChange: (e) => patchCfg('notifyOnQuestion', e.target.checked) }),
              el('span', null, t('notifyQuestion') + ' — ' + t('notifyQuestionDesc')))),
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('webNotify')),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: cfg ? cfg.webNotify !== false : true, disabled: perm === 'unsupported' || perm === 'denied', onChange: (e) => patchCfg('webNotify', e.target.checked) }),
              RUNTIME === 'desktop' ? t('webNotifyDescDesktop') : t('webNotifyDesc')),
            perm === 'unsupported'
              ? el('p', { className: 'tn-err' }, RUNTIME === 'desktop' ? t('permUnsupportedDesktop') : t('permUnsupported'))
              : null,
            RUNTIME === 'web' && perm === 'denied'
              ? el('p', { className: 'tn-err' }, t('permDenied'))
              : null,
            RUNTIME === 'web' && perm === 'default'
              ? el('div', { className: 'tn-custom' },
                el('span', { className: 'tn-hint' }, t('permDefault')),
                el('button', { className: 'tn-btn', onClick: () => { void onGrantNotify() } }, t('grantAction')))
              : null,
            RUNTIME === 'web' && perm === 'granted'
              ? el('p', { className: 'tn-hint' }, t('permGranted') + ' · ' + t('webNotifyHint'))
              : null),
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

        // Token Plan Key 管理(0.3.2):取代原「价格编辑-Token订阅」
        el(TokenPlanKeyManageSection, { hooks: props.hooks, api, onDirty: props.onDirty }),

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

    // ── 价格编辑视图(0.3.5 重设)─────────────────────────────────────────────
    // 卡片列表:一张卡片 = 一个模型(名字 + 集体价格;未自定义时显示官方价)。
    // 点击卡片非价格区域展开 → 列出包含该模型的 Provider ID 子卡片(「使用集体
    // 价格」默认勾选;取消勾选展开专属价编辑);卡片 / 子卡片右下角 保存 + 设置
    // 按钮。「设置」进入该主体的峰谷计价临时页(规则列表,条件格式式,退出即保存)。

    function PricingSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
      const [draft, setDraft] = React.useState(null)
      const [addName, setAddName] = React.useState('')
      // 展开的模型卡片(显示 Provider ID 子卡片);峰谷计价临时页:{ model, provider } | null
      const [expanded, setExpanded] = React.useState([])
      const [subject, setSubject] = React.useState(null)
      // 全量账目(用于枚举模型与 Provider;从 0 到当前)
      const [enumData, setEnumData] = React.useState(null)
      // 官方价目录(0.3.7:apply 全局加载一次,经 store 快照下发)
      const catalog = snap.catalog
      // 模型显示名索引(0.3.7 修复):来自全局模型设置的 Provider → 模型显示名
      // (本页 modelNames 已是模型清单,故索引另起名)
      const dirNames = modelNameIndexOf(snap.config && snap.config.providers)

      React.useEffect(() => {
        let alive = true
        api.getUsageStats(0, Date.now()).then((res) => {
          if (!alive) return
          if (res && typeof res === 'object' && res.ok === true && res.value) setEnumData(res.value)
        }).catch(() => { /* 账目不可用时仅展示已保存的模型 */ })
        return () => { alive = false }
        // 清除账本后(设置页)重新枚举模型(消耗记录已清空)
      }, [api, props.clearVersion || 0])

      const DEFAULT_PEAK_CLIENT = { enabled: true, windows: [{ start: 1, end: 4 }, { start: 6, end: 10 }], weekdaysOnly: true, boundaryMs: Date.parse('2026-08-16T16:00:00Z') }
      const basePricing = (snap.config && snap.config.pricing) || { currency: '¥', default: {}, models: {} }
      const pricing = draft ? draft.pricing : basePricing
      const plans = draft ? draft.plans : ((snap.config && snap.config.plans) || {})
      const peakCfg = draft ? draft.peak : ((snap.config && snap.config.peak) || DEFAULT_PEAK_CLIENT)
      const currency = pricing.currency === '$' ? '$' : '¥'

      const patchDraft = (mutate) => {
        setDraft((prev) => {
          const deep = (v) => JSON.parse(JSON.stringify(v === undefined ? null : v))
          const base = prev
            ? { pricing: deep(prev.pricing), plans: deep(prev.plans), peak: deep(prev.peak) }
            : {
              pricing: deep(basePricing),
              plans: deep((snap.config && snap.config.plans) || {}),
              peak: deep((snap.config && snap.config.peak) || DEFAULT_PEAK_CLIENT),
            }
          mutate(base)
          return base
        })
      }

      // PRICE_KEY_LIST / cleanPrice / lookupClientModel / officialBaseOf 已提升为
      // 模块级共用。
      const cleanPriceEntry = (p) => {
        const base = cleanPrice(p)
        const pk = p && p.peak
        if (pk && ((pk.peak && Object.keys(cleanPrice(pk.peak)).length > 0) || (pk.offPeak && Object.keys(cleanPrice(pk.offPeak)).length > 0))) {
          base.peak = {}
          if (pk.offPeak) base.peak.offPeak = cleanPrice(pk.offPeak)
          if (pk.peak) base.peak.peak = cleanPrice(pk.peak)
        }
        return base
      }
      // 0.3.7 生效日 / 倍率工具
      const DAY_SCOPE_VALUES = ['weekday', 'everyday', 'custom']
      const dayScopeOf = (r) => (r && DAY_SCOPE_VALUES.includes(r.dayScope)) ? r.dayScope : (r && r.weekdaysOnly === false ? 'everyday' : 'weekday')
      const daysOfScope = (r, scope) => {
        if (scope === 'everyday') return [0, 1, 2, 3, 4, 5, 6]
        if (scope === 'custom') {
          return [...new Set((Array.isArray(r && r.days) ? r.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
        }
        return [1, 2, 3, 4, 5]
      }
      const cleanMult = (v, fallback) => {
        const n = Number(v)
        return Number.isFinite(n) && n > 0 ? Math.min(1000, n) : fallback
      }
      // 主体峰谷规则 → 可保存形态(0.3.7 v2:生效日 + 峰时价格方式;无规则返回 null)
      const cleanSubjectPeak = (pk) => {
        if (!pk || typeof pk !== 'object' || !Array.isArray(pk.rules) || pk.rules.length === 0) return null
        const rules = []
        for (const r of pk.rules) {
          if (!r || typeof r !== 'object') continue
          const windows = (Array.isArray(r.windows) ? r.windows : [])
            .filter((w) => w && Number.isFinite(Number(w.start)) && Number.isFinite(Number(w.end)) && Number(w.start) >= 0 && Number(w.end) <= 24)
            .map((w) => ({ start: Number(w.start), end: Number(w.end) }))
          const scope = dayScopeOf(r)
          const rule = {
            dayScope: scope,
            days: daysOfScope(r, scope),
            windows,
            mode: r.mode === 'custom' ? 'custom' : 'multiplier',
            multiplier: cleanMult(r.multiplier, 2),
          }
          // mode='custom':峰时自定义价(留空字段按原价);无任何合法字段时退回倍率方式
          if (rule.mode === 'custom') {
            const pp = cleanPrice(r.peakPrice)
            if (Object.keys(pp).length > 0) rule.peakPrice = pp
          }
          rules.push(rule)
        }
        const tz = Number(pk.tz)
        return rules.length > 0
          ? { enabled: pk.enabled === true, tz: Number.isFinite(tz) && tz >= -12 && tz <= 14 ? tz : 8, rules }
          : null
      }
      const sanitizeProviders = (provSrc) => {
        const providers = {}
        if (!provSrc || typeof provSrc !== 'object') return providers
        for (const pid of Object.keys(provSrc)) {
          const pv = provSrc[pid]
          if (!pv || typeof pv !== 'object') continue
          const useC = pv.useCollective !== false
          const ownPrice = useC ? {} : cleanPriceEntry(pv.price)
          const pPeak = cleanSubjectPeak(pv.peak)
          const pMult = cleanMult(pv.multiplier, 1)
          if (useC && pMult === 1 && Object.keys(ownPrice).length === 0 && pPeak === null) continue
          const prow = { useCollective: useC, price: ownPrice, multiplier: pMult }
          if (pPeak !== null) prow.peak = pPeak
          providers[pid] = prow
        }
        return providers
      }
      const sanitizePeak = (pk) => {
        const windows = Array.isArray(pk && pk.windows)
          ? pk.windows.filter((w) => w && Number.isFinite(Number(w.start)) && Number.isFinite(Number(w.end)) && Number(w.start) >= 0 && Number(w.end) <= 24)
            .map((w) => ({ start: Number(w.start), end: Number(w.end) }))
          : []
        return {
          enabled: !!(pk && pk.enabled),
          windows,
          weekdaysOnly: !(pk && pk.weekdaysOnly === false),
          boundaryMs: Number(pk && pk.boundaryMs) > 0 ? Number(pk.boundaryMs) : 0,
        }
      }
      const onSave = async () => {
        try {
          const models = {}
          for (const name of Object.keys(pricing.models || {})) {
            const row = pricing.models[name]
            if (!row || typeof row !== 'object') continue
            const price = row.enabled === true ? cleanPriceEntry(row.price) : {}
            const mPeak = cleanSubjectPeak(row.peak)
            const providers = sanitizeProviders(row.providers)
            // 0.3.7:倍率模式下价格字段可全空(实际价 = 默认价 × 倍率),也算有效内容
            const isMult = row.mode === 'multiplier'
             const isPerCall = row.billing === 'perCall'
            const hasContent = (row.enabled === true && (Object.keys(price).length > 0 || isMult || isPerCall)) || mPeak !== null || Object.keys(providers).length > 0
            if (!hasContent) continue
            const outRow = {
              enabled: row.enabled === true && (Object.keys(price).length > 0 || isMult || isPerCall),
               billing: isPerCall ? 'perCall' : 'token',
               callPrice: Number(row.callPrice) >= 0 ? Number(row.callPrice) : 0,
              price,
              mode: isMult ? 'multiplier' : 'custom',
              multiplier: cleanMult(row.multiplier, 1),
            }
            if (mPeak !== null) outRow.peak = mPeak
            if (Object.keys(providers).length > 0) outRow.providers = providers
            models[name] = outRow
          }
          const sanitizedPricing = { currency, default: cleanPriceEntry(pricing.default), models }
          const sanitizedPlans = {}
          for (const k of Object.keys(plans || {})) {
            const v = plans[k]
            if (!v || typeof v !== 'object') continue
            // 0.3.1:保留计费周期字段(startAt / periodDays / resetMode / 服务端维护的
            // cycleStart / cycleEnd / prevCycle 窗口),保存价格时不得覆盖周期状态;
            // 0.3.12:周期不含 tokens/cost(金额读取时实时算,不落盘)
            const prev = (v.prevCycle && typeof v.prevCycle === 'object')
              ? {
                start: Number(v.prevCycle.start) > 0 ? Number(v.prevCycle.start) : 0,
                end: Number(v.prevCycle.end) > 0 ? Number(v.prevCycle.end) : 0,
                fee: Number(v.prevCycle.fee) > 0 ? Number(v.prevCycle.fee) : 0,
              }
              : null
            const periodDays = Number(v.periodDays)
            sanitizedPlans[k] = {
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
            // 0.3.4:TID / 归档历史窗口 / 待确认 / 撤回快照原样保留(内部身份不显示)
            if (typeof v.tid === 'string' && v.tid !== '') sanitizedPlans[k].tid = v.tid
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
              if (Object.keys(cycles).length > 0) sanitizedPlans[k].cycles = cycles
            }
            if (v.pending && typeof v.pending === 'object' && Number(v.pending.at) > 0) sanitizedPlans[k].pending = { at: Number(v.pending.at) }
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
              sanitizedPlans[k]._undo = undo
            }
          }
          await api.updateConfig({ pricing: sanitizedPricing, plans: sanitizedPlans, peak: sanitizePeak(peakCfg) })
          setDraft(null)
        } catch (err) {
          console.error('[dsh-task-notice] 保存价格失败: ' + String(err && err.message ? err.message : err))
        }
      }
      // 0.3.8:向设置页容器登记价格编辑草稿(悬浮保存按钮 / 切换选项卡 / 退出确认共用)
      React.useEffect(() => {
        if (typeof props.onDirty === 'function') props.onDirty('pricing', draft !== null, onSave)
      })

      // 官方价目录查询:lookupClientModel / officialBaseOf 已提升为模块级共用(0.3.6)

      // 峰时段文本 ⇄ 窗口数组
      const windowsToText = (windows) => (Array.isArray(windows) ? windows.map((w) => w.start + '-' + w.end).join(',') : '')
      const textToWindows = (text) => String(text || '').split(',').map((s) => s.trim()).filter(Boolean).map((seg) => {
        const parts = seg.split('-')
        const start = Number(parts[0])
        const end = Number(parts[1])
        return (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= 24) ? { start, end } : null
      }).filter((w) => w !== null)

      // Provider 目录(显示名 + 所含模型)
      const dirProviders = (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : []
      const providerName = (pid) => {
        const hit = dirProviders.find((p) => p && p.id === pid)
        return hit && hit.displayName ? hit.displayName : pid
      }

      // 模型枚举:全部 Key 的消耗记录 ∪ 已保存模型 ∪ 本次草稿新增
      const enumKeys = (enumData && Array.isArray(enumData.keys)) ? enumData.keys : []
      const providerOfModel = new Map()
      const modelSet = new Set()
      const modelKeyOf = (model) => model.toLowerCase()
      const addPriceModel = (model, provider) => {
        const key = modelKeyOf(model)
        // ponytail: price lists are small; linear case-folded lookup avoids another index.
        const canonical = [...modelSet].find((name) => modelKeyOf(name) === key) || model
        modelSet.add(canonical)
        if (!providerOfModel.has(canonical)) providerOfModel.set(canonical, new Set())
        if (provider) providerOfModel.get(canonical).add(provider)
      }
      for (const row of enumKeys) {
        for (const m of (Array.isArray(row.models) ? row.models : [])) {
          if (!m || typeof m.model !== 'string' || m.model === '') continue
          addPriceModel(m.model, m.provider)
        }
      }
      for (const name of Object.keys(basePricing.models || {})) addPriceModel(name)
      for (const name of Object.keys((draft && draft.pricing.models) || {})) addPriceModel(name)
      // 0.3.2 首次启动 / 无数据:把 Provider 目录所含模型也列出来(可提前定价)
      // 0.3.7 修复:目录条目 models = [{ id, name }](兼容旧字符串数组)
      for (const p of dirProviders) {
        if (!p || !Array.isArray(p.models)) continue
        for (const item of p.models) {
          const id = typeof item === 'string' ? item : (item !== null && typeof item === 'object' && typeof item.id === 'string' ? item.id : '')
          if (id === '') continue
          addPriceModel(id, p.id || '')
        }
      }
      const modelNames = [...modelSet].sort((a, b) => a.localeCompare(b))

      // ── 行数据读取 / 修改(0.3.7:模型名不区分大小写查找)──────────────────
      const rowOf = (model) => {
        const dr = (draft && draft.pricing && draft.pricing.models) ? savedModelRow(draft.pricing, model) : undefined
        return dr || savedModelRow(basePricing, model) || { enabled: false, price: {} }
      }
      // 卡片显示价:已自定义 → 集体价;未自定义 → 官方价(目录收录)或留空(继承全局默认)
      const displayPrice = (model) => {
        const row = savedModelRow(pricing, model)
        if (row && row.enabled === true && row.mode !== 'multiplier') return row.price || {}
        const catEntry = lookupClientModel(model, catalog)
        return officialBaseOf(catEntry, currency) || {}
      }
      // 0.3.7 倍率模式实际价预览:默认价(官方价,未收录回退全局默认价)× 倍率
      // (字段级,与宿主 priceFor 的合并口径一致),只读展示
      const multiplierPreview = (model, row) => {
        const official = officialBaseOf(lookupClientModel(model, catalog), currency) || {}
        const def = pricing && pricing.default && typeof pricing.default === 'object' ? pricing.default : {}
        const mult = cleanMult(row && row.multiplier, 1)
        const out = {}
        for (const k of PRICE_KEY_LIST) {
          const baseV = official[k] !== undefined && official[k] !== null ? Number(official[k]) : Number(def[k] !== undefined && def[k] !== null ? def[k] : 0)
          out[k] = Math.round((Number.isFinite(baseV) ? baseV : 0) * mult * 1e6) / 1e6
        }
        return out
      }
      const baseKeysOf = (p) => {
        const o = {}
        for (const k of PRICE_KEY_LIST) { if (p && p[k] !== undefined && p[k] !== null) o[k] = p[k] }
        return o
      }
      const setCustom = (model, on) => patchDraft((b) => {
        const row = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        row.enabled = on === true
        // 激活自定义:若价格尚未填写则用官方价预填(含峰谷子档)
        if (row.enabled) {
          const catEntry = lookupClientModel(model, catalog)
          const base = officialBaseOf(catEntry, currency)
          if (base && Object.keys(cleanPrice(row.price)).length === 0) {
            row.price = {}
            for (const k of Object.keys(base)) row.price[k] = base[k]
            if (catEntry && catEntry.peak) {
              const side = currency === '$' ? 'usd' : 'cny'
              row.price.peak = {}
              if (catEntry.peak.offPeak && catEntry.peak.offPeak[side]) row.price.peak.offPeak = { ...catEntry.peak.offPeak[side] }
              if (catEntry.peak.peak && catEntry.peak.peak[side]) row.price.peak.peak = { ...catEntry.peak.peak[side] }
            }
          }
        }
      })
      const setModelPrice = (model, k, v, tier) => patchDraft((b) => {
        const row = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        if (tier === 'base') {
          row.price[k] = v
        } else {
          if (!row.price.peak) row.price.peak = {}
          if (!row.price.peak[tier]) row.price.peak[tier] = {}
          row.price.peak[tier][k] = v
        }
      })
      // 0.3.7:自定义方式(逐字段价 / 倍率)与倍率值(实际价 = 默认价 × 倍率)
      const setModelMode = (model, mode) => patchDraft((b) => {
        const row = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        row.mode = mode === 'multiplier' ? 'multiplier' : 'custom'
        if (row.mode === 'multiplier') {
          const n = Number(row.multiplier)
          if (!(Number.isFinite(n) && n > 0)) row.multiplier = 1
        }
      })
      const setModelMultiplier = (model, v) => patchDraft((b) => {
        const row = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        // 保留原文(可含小数点):onChange 立即 Number 化会把 "1." 抹成 "1",小数输不进去;
        // 保存时 cleanMult 统一数值化
        row.multiplier = v
      })
      // 0.3.14:计价方式(按量 / 按次)与按次单价;按次模型仍保留按量价格用于回本判断
      const setModelBilling = (model, v) => patchDraft((b) => {
        const row = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        row.billing = v === 'perCall' ? 'perCall' : 'token'
      })
      const setModelCallPrice = (model, v) => patchDraft((b) => {
        const row = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        // 原文保留(小数可输入),保存时统一数值化
        row.callPrice = v
      })
      const addModel = () => {
        const name = String(addName || '').trim()
        if (name === '') return
        if (savedModelRow(pricing, name) !== undefined) {
          setAddName('')
          return
        }
        patchDraft((b) => { b.pricing.models[name] = { enabled: false, price: {} } })
        setAddName('')
      }
      const provRowOf = (model, pid) => {
        const row = savedModelRow(pricing, model) || null
        const providers = row && row.providers && typeof row.providers === 'object' ? row.providers : {}
        return providers[pid] || null
      }
      // 取消「使用集体价格」→ 建立专属价行并预填当前生效基础价;重新勾选 → 回到集体价
      const setProvCollective = (model, pid, useC) => {
        const prefill = useC ? null : baseKeysOf(displayPrice(model))
        patchDraft((b) => {
          const mrow = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
          mrow.providers = mrow.providers && typeof mrow.providers === 'object' ? mrow.providers : {}
          const prow = mrow.providers[pid] = mrow.providers[pid] || { useCollective: true, price: {} }
          // useC = 勾选框的新状态(checked);取消勾选 → useCollective=false 并预填专属价
          prow.useCollective = useC
          if (prefill !== null && Object.keys(cleanPrice(prow.price)).length === 0) prow.price = { ...prefill }
        })
      }
      const setProvPrice = (model, pid, k, v) => patchDraft((b) => {
        const mrow = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        mrow.providers = mrow.providers && typeof mrow.providers === 'object' ? mrow.providers : {}
        const prow = mrow.providers[pid] = mrow.providers[pid] || { useCollective: false, price: {} }
        prow.useCollective = false
        prow.price[k] = v
      })
      // 0.3.7:Provider ID 价格倍率(默认 1,对该 Provider 的最终价整体缩放)
      const setProvMultiplier = (model, pid, v) => patchDraft((b) => {
        const mrow = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        mrow.providers = mrow.providers && typeof mrow.providers === 'object' ? mrow.providers : {}
        const prow = mrow.providers[pid] = mrow.providers[pid] || { useCollective: true, price: {} }
        prow.multiplier = v // 原文保留,小数可输入;保存时 cleanMult 数值化
      })
      // 主体峰谷规则读取 / 修改(主体 = 模型集体 或 模型 × Provider)
      const subjectPeakOf = (model, pid) => {
        const row = savedModelRow(pricing, model) || null
        const subj = pid ? ((row && row.providers && row.providers[pid]) || null) : row
        const peak = subj && subj.peak && typeof subj.peak === 'object' ? subj.peak : null
        return peak && Array.isArray(peak.rules) ? peak : { enabled: false, tz: 8, rules: [] }
      }
      const patchSubjectPeak = (model, pid, mutate) => patchDraft((b) => {
        const mrow = b.pricing.models[model] = b.pricing.models[model] || { enabled: false, price: {} }
        let target
        if (pid) {
          mrow.providers = mrow.providers && typeof mrow.providers === 'object' ? mrow.providers : {}
          mrow.providers[pid] = mrow.providers[pid] || { useCollective: true, price: {} }
          target = mrow.providers[pid]
        } else {
          target = mrow
        }
        target.peak = target.peak && typeof target.peak === 'object' ? target.peak : { enabled: false, rules: [] }
        if (!Array.isArray(target.peak.rules)) target.peak.rules = []
        mutate(target.peak)
      })
      const toggleExpand = (model) => setExpanded((prev) => (prev.includes(model) ? prev.filter((m) => m !== model) : prev.concat(model)))
      // 0.3.7 修复:模型归属的 Provider ID 以全局模型设置声明的模型清单为准
      // (目录条目 models 现为 [{ id, name }];账本观测只作补集)。
      const providersFor = (model, row) => {
        const set = new Set()
        const fromUse = providerOfModel.get(model)
        if (fromUse) for (const p of fromUse) { if (p && p !== '' && p !== 'unknown') set.add(p) }
        for (const p of dirProviders) {
          if (!p || !p.id || !Array.isArray(p.models)) continue
          if (p.models.some((m) => (typeof m === 'string' ? m : (m !== null && typeof m === 'object' ? m.id : '')) === model)) set.add(p.id)
        }
        if (row && row.providers && typeof row.providers === 'object') { for (const pid of Object.keys(row.providers)) set.add(pid) }
        return [...set].sort((a, b) => a.localeCompare(b))
      }
      // 规则摘要(0.3.7 v2):生效日 + 高峰时段 + 峰时价格(倍率 / 自定义价)
      const ruleDayText = (r) => {
        const scope = dayScopeOf(r)
        if (scope === 'everyday') return t('dayScopeEveryday')
        if (scope === 'custom') {
          const labels = t('dayOfWeekHeaders') // 周一..周日 = 1..6,0
          const valToLabel = (d) => labels[d === 0 ? 6 : d - 1]
          return t('dayScopeCustom') + '(' + (daysOfScope(r, 'custom').map(valToLabel).join(',') || '—') + ')'
        }
        return t('dayScopeWeekday')
      }
      const rulesSummary = (peak) => {
        if (!peak || peak.enabled !== true || !Array.isArray(peak.rules) || peak.rules.length === 0) return null
        return peak.rules.map((r) => {
          const price = r.mode === 'custom'
            ? t('peakModeCustom') + '(' + PRICE_KEY_LIST.filter((k) => r.peakPrice && r.peakPrice[k] !== undefined).map((k) => k + '=' + r.peakPrice[k]).join(',') + ')'
            : '×' + String(cleanMult(r.multiplier, '?'))
          return ruleDayText(r) + ' ' + windowsToText(r.windows) + ' ' + price
        }).join(' / ')
      }
      const peakOnOf = (peak) => !!(peak && peak.enabled === true && Array.isArray(peak.rules) && peak.rules.length > 0)

      // ── 峰谷计价临时页(设置按钮进入;0.3.11 起返回只返回,草稿由悬浮按钮统一保存)────
      if (subject !== null) {
        const peak = subjectPeakOf(subject.model, subject.provider)
        const provRow = subject.provider ? provRowOf(subject.model, subject.provider) : null
        const subjDisplay = modelDisplayName(subject.model, catalog, dirNames, subject.provider)
        const title = t('peakSubjectTitle') + ' — ' + subjDisplay
          + (subjDisplay !== subject.model ? ' (' + subject.model + ')' : '')
          + (subject.provider ? ' · ' + providerName(subject.provider) + '(' + subject.provider + ')' : ' · ' + t('collectiveLabel'))
        const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0] // 周一..周日
        return el('div', { className: 'tn-price-page' },
          el('div', { className: 'tn-peak-topbar' },
            el('button', {
              className: 'tn-btn',
              // 0.3.11:返回不再顺手保存——草稿保留,由悬浮保存按钮 / 切换选项卡自动保存
              onClick: () => setSubject(null),
            }, '← ' + t('peakBackSave')),
            el('span', { className: 'tn-model-name' }, title)),
          el('p', { className: 'tn-price-note' }, t('peakSubjectHint')),
          subject.provider !== null && provRow !== null && provRow.useCollective !== false
            ? el('p', { className: 'tn-price-hint' }, t('providerPeakNote'))
            : null,
          el('div', { className: 'tn-card' },
            el('label', { className: 'tn-check' },
              el('input', {
                type: 'checkbox',
                checked: peak.enabled === true,
                onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.enabled = e.target.checked }),
              }),
              el('span', null, t('subjectPeakEnabled') + ' — ' + t('subjectPeakEnabledDesc'))),
            el('div', { className: 'tn-plan-row', style: { marginTop: '6px' } },
              el('label', { className: 'tn-price-field', style: { maxWidth: '160px' } },
                el('span', null, t('peakTzLabel')),
                el('input', {
                  className: 'tn-input tn-num-input', type: 'number', min: -12, max: 14, step: 0.5,
                  value: peak.tz !== undefined && peak.tz !== null ? String(peak.tz) : '8',
                  onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.tz = e.target.value === '' ? '' : Number(e.target.value) }),
                })),
              el('span', { className: 'tn-hint' }, t('peakTzHint'))),
            peak.rules.length === 0
              ? el('p', { className: 'tn-price-hint', style: { marginTop: '4px' } }, t('noRulesHint'))
              : null,
            peak.rules.map((rule, i) => el('div', { className: 'tn-rule-row', key: i },
              el('span', { className: 'tn-rule-idx' }, String(i + 1) + '.'),
              // 生效日:工作日 / 自定义 / 每天(0.3.7)
              el('label', { className: 'tn-price-field' },
                el('span', null, t('dayScopeLabel')),
                el('select', {
                  className: 'tn-input',
                  value: dayScopeOf(rule),
                  onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => {
                    const scope = e.target.value
                    pk.rules[i] = { ...rule, dayScope: scope, days: daysOfScope({ ...rule, dayScope: scope }, scope) }
                  }),
                },
                  el('option', { value: 'weekday' }, t('dayScopeWeekday')),
                  el('option', { value: 'custom' }, t('dayScopeCustom')),
                  el('option', { value: 'everyday' }, t('dayScopeEveryday')))),
              // 高峰时段(按主体时区的小时)
              el('label', { className: 'tn-price-field' },
                el('span', null, t('peakWindows')),
                el('input', {
                  className: 'tn-input tn-num-input', type: 'text',
                  placeholder: t('peakWindowsPlaceholder'),
                  value: windowsToText(rule.windows),
                  onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.rules[i] = { ...rule, windows: textToWindows(e.target.value) } }),
                })),
              // 峰时价格方式:倍率 / 自定义(0.3.7)
              el('label', { className: 'tn-price-field' },
                el('span', null, t('peakModeLabel')),
                el('select', {
                  className: 'tn-input',
                  value: rule.mode === 'custom' ? 'custom' : 'multiplier',
                  onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.rules[i] = { ...rule, mode: e.target.value } }),
                },
                  el('option', { value: 'multiplier' }, t('peakModeMultiplier')),
                  el('option', { value: 'custom' }, t('peakModeCustom')))),
              rule.mode !== 'custom'
                ? el('label', { className: 'tn-price-field tn-rule-mult' },
                  el('span', null, t('ruleMultiplier')),
                  el('input', {
                    className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any',
                    value: rule.multiplier !== undefined && rule.multiplier !== null ? String(rule.multiplier) : '',
                    onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.rules[i] = { ...rule, multiplier: e.target.value } }), // 原文保留,小数可输入;保存时 cleanMult 数值化
                  }))
                : null,
              el('button', {
                className: 'tn-btn',
                onClick: () => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.rules.splice(i, 1) }),
              }, t('deleteRule')),
              // 自定义生效日:勾选星期(0 = 周日)
              dayScopeOf(rule) === 'custom'
                ? el('div', { style: { flexBasis: '100%', display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' } },
                  el('span', { className: 'tn-hint' }, t('ruleDayCustomHint')),
                  DAY_ORDER.map((d) => el('label', { className: 'tn-check', key: d, style: { flex: 'none' } },
                    el('input', {
                      type: 'checkbox',
                      checked: daysOfScope(rule, 'custom').includes(d),
                      onChange: (e) => patchSubjectPeak(subject.model, subject.provider, (pk) => {
                        const cur = daysOfScope(pk.rules[i], 'custom')
                        const next = e.target.checked ? [...new Set([...cur, d])].sort() : cur.filter((x) => x !== d)
                        pk.rules[i] = { ...rule, days: next }
                      }),
                    }),
                    el('span', null, t('dayOfWeekHeaders')[d === 0 ? 6 : d - 1]))))
                : null,
              // 峰时自定义价(0.3.7):留空字段按原价
              rule.mode === 'custom'
                ? el('div', { style: { flexBasis: '100%', display: 'flex', flexDirection: 'column', gap: '4px' } },
                  el('span', { className: 'tn-hint' }, t('peakCustomHint')),
                  PriceFields({ values: rule.peakPrice || {}, onChange: (k, v) => patchSubjectPeak(subject.model, subject.provider, (pk) => {
                    if (!pk.rules[i].peakPrice) pk.rules[i].peakPrice = {}
                    pk.rules[i].peakPrice[k] = v
                  }) }))
                : null)),
            el('div', { className: 'tn-add-row', style: { marginTop: '8px' } },
              el('button', {
                className: 'tn-btn',
                onClick: () => patchSubjectPeak(subject.model, subject.provider, (pk) => { pk.rules.push({ dayScope: 'weekday', days: [1, 2, 3, 4, 5], windows: [{ start: 1, end: 4 }, { start: 6, end: 10 }], mode: 'multiplier', multiplier: 2 }) }),
              }, t('addRule'))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '6px' } }, t('rulePriorityNote'))))
      }

      const addModelForm = el('div', { className: 'tn-add-inline' },
        el('input', {
          className: 'tn-input',
          type: 'text',
          placeholder: t('addModelPlaceholder'),
          value: addName,
          onChange: (e) => setAddName(e.target.value),
          onKeyDown: (e) => { if (e.key === 'Enter') addModel() },
        }),
        el('button', { className: 'tn-btn', onClick: () => addModel() }, t('addModel')))

      // ── 卡片列表 ─────────────────────────────────────────────────────────
      return el('div', { className: 'tn-price-page' },
        helpEl(t('legacyPriceNote')),

        // 币种 + 全局默认价 + 全局峰谷
        el('div', { className: 'tn-cards' },
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('currencyLabel')),
            el('select', {
              className: 'tn-input',
              value: currency,
              onChange: (e) => patchDraft((b) => { b.pricing.currency = e.target.value }),
            },
              el('option', { value: '¥' }, '¥ CNY'),
              el('option', { value: '$' }, '$ USD')),
            el('p', { className: 'tn-card-label', style: { marginTop: '8px' } }, t('priceGlobal')),
            PriceFields({ values: pricing.default, onChange: (k, v) => patchDraft((b) => { b.pricing.default[k] = v }) })),
          el('div', { className: 'tn-card' },
            el('p', { className: 'tn-card-label' }, t('peakTitle')),
            el('p', { className: 'tn-price-hint' }, t('peakTitleDesc')),
            el('label', { className: 'tn-check' },
              el('input', { type: 'checkbox', checked: !!(peakCfg && peakCfg.enabled), onChange: (e) => patchDraft((b) => { b.peak.enabled = e.target.checked }) }),
              el('span', null, t('peakEnabled') + ' — ' + t('peakEnabledDesc'))),
            el('div', { className: 'tn-plan-row', style: { marginTop: '6px' } },
              el('label', { className: 'tn-price-field' },
                el('span', null, t('peakWindows')),
                el('input', { className: 'tn-input tn-num-input', type: 'text', placeholder: t('peakWindowsPlaceholder'), value: windowsToText(peakCfg && peakCfg.windows), onChange: (e) => patchDraft((b) => { b.peak.windows = textToWindows(e.target.value) }) })),
              el('label', { className: 'tn-check' },
                el('input', { type: 'checkbox', checked: !!(peakCfg && peakCfg.weekdaysOnly !== false), onChange: (e) => patchDraft((b) => { b.peak.weekdaysOnly = e.target.checked }) }),
                el('span', null, t('peakWeekdaysOnly')))),
            el('p', { className: 'tn-price-hint', style: { marginTop: '4px' } }, t('peakNote')))),

        // 模型卡片(集体价格；点标题行展开价格表单与 Provider ID 子卡片)
        el('div', { className: 'tn-block-head' },
          el('h3', { className: 'tn-block-title' }, t('priceModelRows')),
          addModelForm),
        modelNames.length === 0
          ? el('p', { className: 'tn-empty' }, t('empty'))
          : el('div', { style: { display: 'flex', flexDirection: 'column', gap: '10px' } },
            modelNames.map((model) => {
              const row = rowOf(model)
              const enabled = row.enabled === true
              const catEntry = lookupClientModel(model, catalog)
              const provs = providersFor(model, row)
              const isExp = expanded.includes(model)
              const summary = rulesSummary(row.peak)
              const isMult = enabled && row.mode === 'multiplier'
              const display = modelDisplayName(model, catalog, dirNames, provs.length === 1 ? provs[0] : '')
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
                  el('span', { className: 'tn-expand-mark' }, isExp ? '▾' : '▸'),
                  // 0.3.7:显示层用模型显示名,悬停显示原始模型 ID
                  el('span', { className: 'tn-model-name', 'data-tn-tip': model }, display),
                  enabled
                    ? el('span', { className: 'tn-badge custom' }, t('activeBadge') + (isMult ? ' · ' + t('priceModeMultiplier') : '') + (row.billing === 'perCall' ? ' · ' + t('perCallBadge') : ''))
                    : (catEntry ? el('span', { className: 'tn-badge official' }, t('officialBadge')) : null),
                  peakOnOf(row.peak) ? el('span', { className: 'tn-badge peakv' }, t('peakOnBadge')) : null,
                  provs.length > 0 ? el('span', { className: 'tn-model-meta' }, t('providerSubLabel') + ' × ' + String(provs.length)) : null),
                el('div', { className: 'tn-card-body', onClick: (e) => e.stopPropagation() },
                  el('label', { className: 'tn-check' },
                    el('input', { type: 'checkbox', checked: enabled, onChange: (e) => setCustom(model, e.target.checked) }),
                    el('span', null, t('customPrice'))),
                  // 0.3.7:勾选自定义价格后选择 自定义(逐字段价)/ 倍率(默认价 × 倍率)
                  enabled
                    ? el('div', { className: 'tn-plan-row', style: { marginTop: '2px' } },
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('priceModeLabel')),
                        el('select', {
                          className: 'tn-input',
                          value: row.mode === 'multiplier' ? 'multiplier' : 'custom',
                          onChange: (e) => setModelMode(model, e.target.value),
                        },
                          el('option', { value: 'custom' }, t('priceModeCustom')),
                          el('option', { value: 'multiplier' }, t('priceModeMultiplier')))),
                      isMult
                        ? el('label', { className: 'tn-price-field tn-rule-mult' },
                          el('span', null, t('multiplierLabel')),
                          el('input', {
                            className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any',
                            value: row.multiplier !== undefined && row.multiplier !== null && row.multiplier !== '' ? String(row.multiplier) : '1',
                            onChange: (e) => setModelMultiplier(model, e.target.value),
                          }))
                        : null)
                    : null,
                  // 0.3.14:计价方式(按量 / 按次)+ 按次单价;按次仍保留按量价格供回本判断
                  enabled
                    ? el('div', { className: 'tn-plan-row', style: { marginTop: '2px' } },
                      el('label', { className: 'tn-price-field' },
                        el('span', null, t('billingLabel')),
                        el('select', {
                          className: 'tn-input',
                          value: row.billing === 'perCall' ? 'perCall' : 'token',
                          onChange: (e) => setModelBilling(model, e.target.value),
                        },
                          el('option', { value: 'token' }, t('billingToken')),
                          el('option', { value: 'perCall' }, t('billingPerCall')))),
                      row.billing === 'perCall'
                        ? el('label', { className: 'tn-price-field tn-rule-mult' },
                          el('span', null, t('callPriceLabel')),
                          el('input', {
                            className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any',
                            value: row.callPrice !== undefined && row.callPrice !== null && row.callPrice !== '' ? String(row.callPrice) : '',
                            onChange: (e) => setModelCallPrice(model, e.target.value),
                          }))
                        : null)
                    : null,
                  row.billing === 'perCall'
                    ? el('p', { className: 'tn-price-hint' }, t('callPriceHint'))
                    : null,
                  isMult
                    ? el('div', null,
                      el('p', { className: 'tn-price-hint' }, t('multiplierHint')),
                      PriceFields({ values: multiplierPreview(model, row), disabled: true }))
                    : PriceFields({ values: displayPrice(model), disabled: !enabled, onChange: (k, v) => setModelPrice(model, k, v, 'base') }),
                  summary !== null ? el('p', { className: 'tn-official-summary' }, t('rulesSummaryLabel') + ': ' + summary) : null,
                  el('p', { className: 'tn-price-hint' }, t('priceUnitNote'))),
                // 0.3.11:卡片内联「保存」按钮已删除(悬浮保存按钮统一保存),仅留峰谷设置入口
                el('div', { className: 'tn-card-actions', onClick: (e) => e.stopPropagation() },
                  el('button', { className: 'tn-btn', onClick: () => setSubject({ model, provider: null }) }, t('peakSettings'))),
                isExp
                  ? el('div', { className: 'tn-prov-list', onClick: (e) => e.stopPropagation() },
                    provs.length === 0 ? el('p', { className: 'tn-empty' }, t('noProvidersHint')) : null,
                    provs.map((pid) => {
                      const prow = provRowOf(model, pid)
                      const useC = !prow || prow.useCollective !== false
                      const pSummary = rulesSummary(prow && prow.peak)
                      return el('div', { className: 'tn-prov-card', key: pid },
                        el('div', { className: 'tn-prov-head' },
                          el('label', { className: 'tn-check' },
                            el('input', { type: 'checkbox', checked: useC, onChange: (e) => setProvCollective(model, pid, e.target.checked) }),
                            el('span', null, t('useCollective'))),
                          el('span', { className: 'tn-model-meta' }, providerName(pid) + '(' + pid + ')'),
                          el('div', { className: 'tn-prov-actions' },
                            el('button', { className: 'tn-btn', onClick: () => setSubject({ model, provider: pid }) }, t('peakSettings')))),
                        // 0.3.7:该 Provider ID 的价格倍率(默认 1)
                        el('div', { className: 'tn-plan-row', style: { marginTop: '4px' } },
                          el('label', { className: 'tn-price-field tn-rule-mult' },
                            el('span', null, t('provMultiplierLabel')),
                            el('input', {
                              className: 'tn-input tn-num-input', type: 'number', min: 0, step: 'any',
                              value: prow && prow.multiplier !== undefined && prow.multiplier !== null && prow.multiplier !== '' ? String(prow.multiplier) : '1',
                              onChange: (e) => setProvMultiplier(model, pid, e.target.value),
                            })),
                          el('span', { className: 'tn-hint' }, t('provMultiplierHint'))),
                        !useC
                          ? el('div', { className: 'tn-prov-body' },
                            PriceFields({ values: (prow && prow.price) || {}, onChange: (k, v) => setProvPrice(model, pid, k, v) }),
                            pSummary !== null ? el('p', { className: 'tn-official-summary' }, t('rulesSummaryLabel') + ': ' + pSummary) : null)
                          : null)
                    }))
                  : null)
            })),

        // Token Plan 管理已移至 设置 → Token Plan Key 管理(0.3.2):
        // 本页只编辑模型价格;套餐仍按现状保存,不会被清空。
        helpEl(t('planSectionTitle') + ': ' + t('planMovedToSettings') + ' ' + t('priceSaveNow')))
        // 0.3.11:内联「保存价格与套餐」按钮已删除——价格草稿统一由悬浮保存按钮 /
        // 切换选项卡自动保存(0.3.8 机制,见 props.onDirty('pricing', …) 登记)。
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
      const [data, setData] = React.useState({ status: 'idle', stats: null, entries: [], error: null, entriesError: null })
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
        setData({ status: 'loading', stats: null, entries: [], error: null, entriesError: null })
        try {
          const result = await api.getUsageStats(todayStart(), Date.now())
          if (result === null || typeof result !== 'object' || result.ok !== true) {
            throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed')
          }
          // 单次消耗明细(0.3.3):旧宿主无 getUsageEntries 时不影响统计;真实请求失败单独提示并可重试。
          let entries = []
          let entriesError = null
          try {
            const er = await api.getUsageEntries(todayStart(), Date.now())
            if (er !== null && typeof er === 'object' && er.ok === false) {
              throw new Error((er.error && er.error.message) ? er.error.message : 'RPC failed: getUsageEntries')
            }
            if (er !== null && typeof er === 'object' && er.ok === true && er.value && Array.isArray(er.value.entries)) {
              entries = er.value.entries
            }
          } catch (error) {
            entriesError = String(error && error.message ? error.message : error)
          }
          if (seq !== todayReq.current) return
          setData({ status: 'ready', stats: result.value, entries, error: null, entriesError })
        } catch (error) {
          if (seq !== todayReq.current) return
          setData({ status: 'error', stats: null, entries: [], error: String(error && error.message ? error.message : error), entriesError: null })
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
      const modelNames = modelNameIndexOf(snap.config && snap.config.providers)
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
        return { modelRows, colorOf, providerColorOf, legendItems, legendTrackPx, pieModels, slices, totalCost }
        // rows 只在统计刷新时变化;snap.config 变化会带来新的显示名/币种
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [rows, snap.config])
      const { modelRows, colorOf, providerColorOf, legendItems, legendTrackPx, pieModels, slices, totalCost } = derived
      // 悬停索引在数据刷新(切片变少/清空)后可能越界,越界时不渲染气泡
      const hovered = (hover !== null && slices[hover.idx] !== undefined) ? slices[hover.idx] : null

      return el('div', { className: 'tn-analysis' },
        (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
        data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load() } }, t('retry'))) : null,
        data.status === 'ready' && modelRows.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
        data.status === 'ready' && modelRows.length > 0
          ? el('div', { className: 'tn-analysis-body tn-today-body' },
            // 今日三项核心数字合为一条指标带：总消耗黄、花费蓝。
            el('div', { className: 'tn-metrics tn-metrics-3' },
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('statTokens')),
                el('div', { className: 'tn-card-value' }, num(stats.totals.cacheIn + stats.totals.cacheOut + stats.totals.output + stats.totals.cacheWrite + stats.totals.reasoning))),
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('statCalls')),
                el('div', { className: 'tn-card-value' }, num(stats.calls))),
              el('div', { className: 'tn-card' },
                el('p', { className: 'tn-card-label' }, t('costChip')),
                el('div', { className: 'tn-card-value' }, money(stats.totals.cost, currency)))),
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
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(m.cost) }, fmtMoney(m.cost, currency)))),
                    el('tr', { className: 'tn-row-total' },
                      el('td', null, t('total')),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.calls, 0)) }, fmt(modelRows.reduce((a, m) => a + m.calls, 0))),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.cacheIn, 0)) }, fmt(modelRows.reduce((a, m) => a + m.cacheIn, 0))),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.cacheOut, 0)) }, fmt(modelRows.reduce((a, m) => a + m.cacheOut, 0))),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.output, 0)) }, fmt(modelRows.reduce((a, m) => a + m.output, 0))),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + m.tokens, 0)) }, fmt(modelRows.reduce((a, m) => a + m.tokens, 0))),
                      el('td', { className: 'num', 'data-tn-tip': fmtExact(modelRows.reduce((a, m) => a + (m.cost || 0), 0)) }, fmtMoney(modelRows.reduce((a, m) => a + (m.cost || 0), 0), currency)))))),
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
                : el('div', { className: 'tn-table-wrap' },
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

    function AnalysisSection(props) {
      const store = props.hooks.taskNotice
      const api = props.api
      const snap = useStore(store)
      const el = React.createElement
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
      const [queryNonce, setQueryNonce] = React.useState(0)
      // 清除账本后(设置页)自动重查分析
      const clearVersion = props.clearVersion || 0

      const computeRange = (id) => {
        return rangeBounds(id, customFrom, customTo, Date.now())
      }

      const analysisReq = React.useRef(0)
      const load = React.useCallback(async (id) => {
        const seq = ++analysisReq.current
        const { fromMs, toMs } = computeRange(id)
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

      // 价格 / 套餐 / 峰谷变化后(价格编辑页保存)立即重算分析
      const priceSignature = snap.config
        ? JSON.stringify([snap.config.pricing, snap.config.plans, snap.config.peak])
        : ''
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
        if (mode === 'undo' && !(api.hasUndoPlanCycle ? api.hasUndoPlanCycle() : false)) {
          setData({ status: 'error', analysis: data.analysis, error: String(t('undoHostUnavailable')) })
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
        if (flow === null || flow.stage !== 1) return
        const key = flow.key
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
              if (flow.mode === 'renew') openPluginView('settings', key)
            }
          }
        } catch (error) {
          setData({ status: 'error', analysis: data.analysis, error: String(error && error.message ? error.message : error) })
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
      const focusDay = hoverDay !== null ? hoverDay : (daily.length > 0 ? daily[0].date : null)
      const focusInfo = focusDay !== null ? dailyMap.get(focusDay) : null


      const planKeys = keys.filter((k) => k.plan !== null)
      const ready = data.status === 'ready' && analysis !== null

      return el('div', { className: 'tn-analysis' },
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
        (data.status === 'loading' || data.status === 'idle') ? el('div', { className: 'tn-empty' }, t('loading')) : null,
        data.status === 'error' ? el('div', { className: 'tn-toolbar' }, el('span', { className: 'tn-err' }, t('error', { error: data.error })), el('button', { className: 'tn-btn', onClick: () => { void load(rangeId) } }, t('retry'))) : null,
        ready && models.length === 0 ? el('div', { className: 'tn-empty' }, t('empty')) : null,
        ready
          ? el('div', { className: 'tn-analysis-body' },
            // ── 第一部分:消耗金额展示(内圈 = 消耗金额,外圈 = 实际金额)──
            el('section', { className: 'tn-spotlight' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('pieTitle')),
                  helpEl(t('pieHint') + ' ' + t('actualMoneyHint') + ' ' + t('otherPieHint')))),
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
                ? el('div', { className: 'tn-pie-box', onMouseLeave: () => setHoverOther(null) },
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
                  el('span', { className: 'tn-legend-val', 'data-tn-tip': fmtExact(totalCost) }, fmtMoney(totalCost, currencySymbol) + ' → ' + fmtMoney(actualTotal, currencySymbol)))))),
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
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keys.reduce((a, r) => a + r.calls, 0)) }, fmt(keys.reduce((a, r) => a + r.calls, 0))),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keys.reduce((a, r) => a + r.tokens, 0)) }, fmt(keys.reduce((a, r) => a + r.tokens, 0))),
                    el('td', { className: 'num', 'data-tn-tip': fmtExact(keys.reduce((a, r) => a + r.cost, 0)) }, fmtMoney(keys.reduce((a, r) => a + r.cost, 0), currencySymbol))))))),

            // ── 第二部分:Token Plan 回本提示 ──
            el('section', { className: 'tn-block' },
              el('div', { className: 'tn-block-head' },
                el('div', { className: 'tn-block-heading' },
                  el('h3', { className: 'tn-block-title' }, t('planBreakTitle')),
                  helpEl(t('planBreakHint')))),
              planKeys.length === 0
              ? el('p', { className: 'tn-empty' }, t('noPlan'))
              : el('div', { className: 'tn-plan-cards' },
                planKeys.map((row) => {
                  const p = row.plan
                  const pct = p.fee > 0 ? Math.min(100, Math.max(0, (p.cycleCost / p.fee) * 100)) : 0
                  const lbl = providerRowLabel(row, (snap.config && Array.isArray(snap.config.providers)) ? snap.config.providers : [])
                  return el('div', { className: 'tn-plan-card', key: row.key },
                    el('div', { className: 'tn-plan-head' },
                      el('span', { className: 'tn-plan-key' }, lbl.main),
                      el('span', { className: 'tn-plan-badge ' + (p.brokenEven ? 'ok' : 'warn') }, p.brokenEven ? t('brokenEven') : t('notBrokenEven'))),
                    lbl.sub ? el('div', { className: 'tn-plan-meta' }, lbl.sub) : null,
                    // 0.3.14:过期 / 连续订阅 / 合并来源状态
                    el('div', { className: 'tn-plan-meta' },
                      (p.expired ? '⚠ ' + t('planExpiredBadge') + (p.autoRenew ? ' · ' : '') : '')
                      + (p.autoRenew ? t('planAutoRenew') : '')
                      + (Array.isArray(p.mergedKeys) && p.mergedKeys.length > 0
                        ? ((p.expired || p.autoRenew) ? ' · ' : '') + t('planMerge') + ' ×' + p.mergedKeys.length
                        : '')),
                    el('div', { className: 'tn-plan-meta' },
                      t('cycleRange') + ': ' + fmtDateTime(p.cycleStart) + ' ~ ' + fmtDateTime(p.cycleEnd)),
                    p.expired ? el('div', { className: 'tn-plan-meta' }, t('planExpiredHint')) : null,
                    el('div', { className: 'tn-plan-meta' },
                      t('planResetModeLabel') + ': ' + (p.resetMode === 'monthly' ? t('resetModeMonthly') : t('resetModeDays', { days: fmt(p.periodDays) }))),
                    // 0.3.14:累计口径(与性价比一致)+ 下次续费生效的套餐更改
                    el('div', { className: 'tn-plan-meta' },
                      t('planCumulativeLine', { tokens: fmt(p.cumulativeTokens), fee: fmtMoney(p.cumulativeFee, currencySymbol) })),
                    p.nextPlan !== null && p.nextPlan !== undefined
                      ? el('div', { className: 'tn-plan-meta' },
                        t('planNextPlan', { fee: fmtMoney(p.nextPlan.fee, currencySymbol), days: fmt(p.nextPlan.periodDays) }))
                      : null,
                    el('div', { className: 'tn-plan-row', style: { marginTop: '2px' } },
                      el('span', { className: 'tn-card-label', style: { margin: 0 } }, t('breakevenTitle')),
                      el('span', { className: 'tn-plan-bar' },
                        el('div', { className: 'tn-plan-fill' + (pct >= 100 ? ' over' : ''), style: { width: pct + '%' } })),
                      el('span', { className: 'tn-price-hint' }, t('planProgress', { used: fmtMoney(p.cycleCost, currencySymbol), fee: fmtMoney(p.fee, currencySymbol) }))),
                    el('div', { className: 'tn-plan-meta' }, t('planModelCostTitle')),
                    row.models.length === 0
                      ? el('div', { className: 'tn-plan-meta' }, t('empty'))
                      : el('div', { className: 'tn-plan-model' },
                        row.models.map((m) => el('span', { key: m.model, 'data-tn-tip': m.model },
                          modelDisplayName(m.model, catalog, modelNames, m.provider || row.key) + ': ' + fmtMoney(m.cost, currencySymbol) + ' · ' + fmt(m.tokens) + ' ' + t('tokensUnit')))),
                    el('div', { className: 'tn-plan-meta' },
                      t('tokensPerCreditLabel') + ' ' + (p.tokensPerCredit !== null ? fmt(Math.round(p.tokensPerCredit)) : '—') + ' ' + t('tokensUnit')),
                    p.prevCycle !== null
                      ? el('div', { className: 'tn-plan-meta' },
                        t('prevCycleLabel') + ': ' + fmt(p.prevCycle.tokens) + ' ' + t('tokensUnit') + ' / ' + fmtMoney(p.prevCycle.cost, currencySymbol) + ' / ' + t('planFee') + ' ' + fmtMoney(p.prevCycle.fee, currencySymbol))
                      : null,
                    // 0.3.4:429/402 待确认横幅(临时账本 + 续费/未续费入口)
                    p.pending !== null && p.pending !== undefined
                      ? el('div', { className: 'tn-pending' },
                        el('div', null, t('planPendingBanner')),
                        el('div', { className: 'tn-plan-meta' },
                          t('total') + ': ' + fmt(p.pending.tokens) + ' ' + t('tokensUnit') + ' · ' + t('money') + ' ' + fmtMoney(p.pending.cost, currencySymbol)),
                        el('div', { className: 'tn-pending-flow' },
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'renew') } }, t('planRenew')),
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'dismiss') } }, t('planNotRenew'))))
                      : null,
                    // 0.3.4:历史周期按钮(旧 TID 数据已冻结,点击展开查阅)
                    Array.isArray(p.cycles) && p.cycles.length > 0
                      ? el('div', { className: 'tn-plan-meta' },
                        el('details', { className: 'tn-details' },
                          el('summary', { className: 'tn-hist-toggle' }, t('planHistory') + ' (' + t('planHistoryTitle') + ')'),
                          el('div', { className: 'tn-hist-list' },
                            p.cycles.map((c, i) => el('div', { className: 'tn-hist-row', key: i },
                              t('planHistRow', {
                                start: fmtDateTime(c.start),
                                end: fmtDateTime(c.end),
                                fee: fmtMoney(c.fee, currencySymbol),
                                tokens: fmt(c.tokens),
                                cost: fmtMoney(c.cost, currencySymbol),
                              }))))))
                      : null,
                    el('div', { className: 'tn-plan-actions' },
                      resetFlow !== null && resetFlow.key === row.key
                        ? (resetFlow.mode === 'renew' || resetFlow.mode === 'dismiss')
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
                                ? el('button', {
                                  className: 'tn-btn',
                                  disabled: resetFlow.input !== resetFlow.code,
                                  onClick: () => confirmResetStep(),
                                }, t('resetConfirmA'))
                                : el('button', {
                                  className: 'tn-danger-btn',
                                  onClick: () => { void executeReset() },
                                }, resetFlow.mode === 'undo' ? t('undoConfirmB') : t('resetConfirmB'))),
                            resetFlow.stage === 0
                              ? el('button', { className: 'tn-btn tn-reset-cancel', onClick: () => cancelResetFlow() }, t('resetCancel'))
                              : null)
                        : [
                          el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'reset') } },
                            resetting === row.key ? t('resetting') : t('resetCycle')),
                          (undoKeys.has(row.key) && (api.hasUndoPlanCycle ? api.hasUndoPlanCycle() : false))
                            ? el('button', { className: 'tn-btn', disabled: resetting === row.key, onClick: () => { void startResetFlow(row.key, 'undo') } },
                              resetting === row.key ? t('undoing') : t('undoCycle'))
                            : null,
                        ]))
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
      '--bh-font-body': '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
      '--bh-font-display': '"Bahnschrift", "Microsoft YaHei UI", "Segoe UI", sans-serif',
      '--bh-shadow-1': '2px 2px 0 #161513',
      '--bh-shadow-2': '4px 4px 0 #161513',
      '--bh-shadow-red': '5px 5px 0 #d6382a',

      // Typography and geometry.
      '--dsw-font-family': '"Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
      '--dsw-font-family-brand': '"Bahnschrift", "Microsoft YaHei UI", "Segoe UI", sans-serif',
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
html[data-dsh-unified-visuals] body h1,
html[data-dsh-unified-visuals] body h2,
html[data-dsh-unified-visuals] body h3,
html[data-dsh-unified-visuals] body h4,
html[data-dsh-unified-visuals] body [role="heading"] {
  font-family: var(--bh-font-display);
  font-weight: 800;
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
  font-weight: 800;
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
      const DEFAULT_CFG = { unifiedVisuals: true, webNotify: true, notifyOnTurn: true, notifyOnGoal: true, notifyOnApproval: true, notifyOnQuestion: true, notifyOnSwitch: true, switchCacheInTokens: 200000, switchMinTurns: 3, pricing: { currency: '¥', default: {}, models: {} }, plans: {}, peak: { enabled: true, windows: [{ start: 1, end: 4 }, { start: 6, end: 10 }], weekdaysOnly: true, boundaryMs: Date.parse('2026-08-16T16:00:00Z') }, providers: [] }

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

      // 统一入口:只调用当前运行环境的 Windows 系统通知,不再入队页内通知。
      const pushFrame = (frame) => {
        showNativeNotify(frame, store.get().config || DEFAULT_CFG)
      }

      const call = async (method, args) => {
        const result = await taskNotice[method](...(args || []))
        if (result === null || typeof result !== 'object' || result.ok !== true) {
          throw new Error((result && result.error && result.error.message) ? result.error.message : 'RPC failed: ' + method)
        }
        return result.value
      }

      let reloading = false
      const reload = async () => {
        if (reloading) return
        reloading = true
        const prev = store.get()
        try {
          const [health, config] = await Promise.all([call('getHealth'), call('getConfig')])
          store.set({ status: 'ready', health, config, error: null })
        } catch (error) {
          store.set({ status: 'error', health: prev.health, config: prev.config, error: String(error && error.message ? error.message : error) })
        } finally {
          reloading = false
        }
      }
      void reload()

      // 0.3.7:官方价目录全局加载一次(模型显示名 / 价格编辑共用),
      // 各视图不再各自拉取目录
      void (async () => {
        try {
          const res = await taskNotice.getPriceCatalog()
          if (res !== null && typeof res === 'object' && res.ok === true && res.value && typeof res.value === 'object') {
            store.set({ ...store.get(), catalog: res.value })
          }
        } catch { /* 目录不可用时显示名回退模型 ID */ }
      })()

      // 通知流:任务完成帧经 showNativeNotify 只发 Windows 系统通知。pumping 守卫防止并发双订阅。
      // 0.3.10 修复:流是单次消费的——宿主插件热重载 / 网关抖动等任何原因导致的
      // 流结束(无 connection/reset 事件)都会让通知静默失效直到刷新页面;
      // 改为自愈循环:流结束后 5 秒重连,页面卸载(controller.abort)才停止。
      const controller = new AbortController()
      let pumping = false
      const pump = async () => {
        if (pumping) return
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
      ctx.effect(() => ctx.on('connection/reset', () => { void reload(); void pump() }), 'dsh-task-notice: reconnect reload')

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
          return { type: 'question', key, frame: { id: key, dedupeKey: sig, type: 'question', atMs: Date.now(), title: t('questionTitle'), summary: clipText(summary, 170), tokens: {}, total: 0, key: null } }
        }
        const toolName = typeof interaction.toolName === 'string' ? interaction.toolName : ''
        const reason = (typeof interaction.reason === 'string' && interaction.reason.trim() !== '')
          ? interaction.reason
          : (toolName !== '' ? t('approvalSummary', { toolName }) : t('approvalGenericSummary'))
        const sid = typeof interaction.sessionId === 'string' && interaction.sessionId !== '' ? interaction.sessionId : ''
        const sig = 'pend:a:' + sid + ':' + ((typeof interaction.callId === 'string' && interaction.callId !== '') ? interaction.callId : (toolName + ':' + reason))
        const key = ownKey !== null ? 'pend:' + ownKey : sig
        return { type: 'approval', key, frame: { id: key, dedupeKey: sig, type: 'approval', atMs: Date.now(), title: t('approvalTitle'), summary: clipText(reason, 150), tokens: {}, total: 0, key: null } }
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
      const pendingValuesOf = (ui, status) => {
        // DSH 0.3: sessionStatus is an independent storage service.
        if (status !== undefined && status !== null && typeof status.getSnapshot === 'function') {
          const snap = status.getSnapshot()
          if (snap !== undefined && snap !== null && typeof snap.values === 'function') {
            return [...snap.values()].map((entry) => entry && entry.pendingInteraction).filter(Boolean)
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
      const bindPendingWatch = (scope, ui, status) => {
        if (pendingBound) return true
        if (status === undefined || status === null || typeof status.getSnapshot !== 'function' || typeof status.subscribe !== 'function') return false
        pendingBound = true
        const onChange = () => { try { notifyPending(pendingValuesOf(ui, status)) } catch { /* ignore */ } }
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
      if (!bindPendingWatch(ctx, pendingWatch, directStatus)) {
        try {
          ctx.inject(['uiSession.sessionStatus'], (subctx) => {
            let status = null
            try { status = subctx.get('uiSession.sessionStatus') } catch { status = null }
            if (status === null || status === undefined) {
              try { status = pendingWatch !== undefined && pendingWatch !== null ? pendingWatch.sessionStatus : null } catch { status = null }
            }
            bindPendingWatch(subctx, pendingWatch, status)
          })
        } catch (error) {
          console.warn('[dsh-task-notice] 订阅会话状态失败: ' + String(error && error.message ? error.message : error))
        }
      }
      let legacyPending = null
      try { legacyPending = pendingWatch !== undefined && pendingWatch !== null ? pendingWatch.pendingInteractions : null } catch { legacyPending = null }
      if (legacyPending !== undefined && legacyPending !== null) bindPendingWatch(ctx, pendingWatch, legacyPending)

      const api = {
        reload,
        // 0.3.9:窗口显示名(按窗口消耗的主行名称)
        sessionNameOf,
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
      const withRuntime = (Component) => (props) => {
        try {
          return React.createElement(Component, Object.assign({}, props || {}, { hooks: { taskNotice: store }, api }))
        } catch (error) {
          console.error('[dsh-task-notice] 组件渲染失败: ' + String(error && error.message ? error.message : error))
          return React.createElement('div', { className: 'tn-boundary' },
            React.createElement('p', { className: 'tn-boundary-title' }, 'dsh-task-notice'),
            React.createElement('p', { className: 'tn-boundary-msg' }, t('error', { error: String(error && error.message ? error.message : error) })))
        }
      }

      const slots = ctx.get('slots')
      if (slots === undefined) return

      // 0.3.10:整页浮层承载原本的插件页面(StatsSection)。包装组件只建一次,
      // 避免每次渲染生成新组件类型导致页面反复重挂载。
      const statsPage = withRuntime(StatsSection)
      const pageOverlay = (onClose) => React.createElement('div', { className: 'tn-page-overlay' },
        React.createElement('div', { className: 'tn-window', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sectionLabel') },
          React.createElement(statsPage, { onClose })))
      const useEscClose = (open, setOpen) => {
        React.useEffect(() => {
          if (!open) return undefined
          const onKey = (e) => { if (e && e.key === 'Escape') setOpen(false) }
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
      // 0.3.10 保底入口:设置 → 通用 里的「任务通知与消耗」按钮,点击打开同一
      // 整页浮层——侧边栏入口因宿主布局变化不可见时,这里始终可达。
      function LaunchItem() {
        const el = React.createElement
        const [open, setOpen] = React.useState(false)
        useEscClose(open, setOpen)
        return el('div', { className: 'tn-launch-row' },
          el('button', { type: 'button', className: 'tn-btn', onClick: () => setOpen(true) }, t('sectionLabel')),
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

      // 0.3.10:设置页保底入口(settings.general.item = 设置 → 通用 的追加行,
      // 官方语言/主题/快捷键设置同款槽位),点击打开插件整页浮层。
      try {
        slots.inject('settings.general.item', () => {
          const dispose = slots.register(
            { name: 'settings.general.item', id: 'task-notice-launch', order: 90 },
            LaunchItem,
          )
          return dispose
        })
      } catch (error) {
        console.warn('[dsh-task-notice] 设置页保底入口注册失败: ' + String(error && error.message ? error.message : error))
      }

      // 设置页分节:消耗统计 + 价格编辑(0.3.1 独立页面)
      const registerSection = (id, order, label, Component) => {
        try {
          slots.inject('settings.section', () => {
            const dispose = slots.register(
              { name: 'settings.section', id, order, label },
              withRuntime(Component),
            )
            return dispose
          })
        } catch (error) {
          console.warn('[dsh-task-notice] 设置分节注册失败: ' + String(error && error.message ? error.message : error))
        }
      }
      // 价格编辑为页内顶部导航切换(0.3.1),不另开设置分节
      registerSection('task-notice', 40, t('sectionLabel'), StatsSection)
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
