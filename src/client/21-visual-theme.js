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
/* 宿主进行中加载指示器: 方角主题下保留方形轨道, 把旋转圆弧改成沿方框边缘
   移动的黑色线段。用 conic-gradient 做环形遮罩, 线段始终贴在轨道上, 不会甩出方框。 */
@property --tn-spinner-angle {
  syntax: '<angle>';
  inherits: false;
  initial-value: 0deg;
}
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
html[data-dsh-unified-visuals] body [class*="spinner"][data-state="ongoing"] {
  position: relative !important;
  display: inline-block !important;
}
html[data-dsh-unified-visuals] body [class*="spinner"][data-state="ongoing"] [class*="spinnerTrack"] {
  position: absolute !important;
  inset: var(--dsh-state-dot-inset) !important;
  box-sizing: border-box !important;
  border: var(--dsh-state-dot-stroke) solid currentColor !important;
  border-radius: 0 !important;
  background: transparent !important;
  opacity: 0.25 !important;
}
html[data-dsh-unified-visuals] body [class*="spinner"][data-state="ongoing"] [class*="spinnerRotor"] {
  position: absolute !important;
  inset: var(--dsh-state-dot-inset) !important;
  box-sizing: border-box !important;
  padding: var(--dsh-state-dot-stroke) !important;
  background: conic-gradient(from var(--tn-spinner-angle, 0deg), transparent 0deg 55deg, var(--bh-ink, currentColor) 55deg 125deg, transparent 125deg 360deg) !important;
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
  -webkit-mask-composite: xor !important;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0) !important;
  mask-composite: exclude !important;
  animation: tn-square-spinner-angle 1.5s linear infinite !important;
  animation-delay: var(--dsh-state-dot-phase, 0ms) !important;
  will-change: auto !important;
}
html[data-dsh-unified-visuals] body [class*="spinner"][data-state="ongoing"] [class*="spinnerClip"] {
  display: none !important;
}
@keyframes tn-square-spinner-angle {
  from { --tn-spinner-angle: 0deg; }
  to { --tn-spinner-angle: 360deg; }
}
@media (prefers-reduced-motion: reduce) {
  html[data-dsh-unified-visuals] body [class*="spinner"][data-state="ongoing"] [class*="spinnerRotor"] {
    animation: none !important;
  }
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
