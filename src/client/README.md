# 客户端源码维护说明

本目录是 dsh-task-notice 浏览器端客户端的源码。当前版本：`0.5.0_preview.1`。

`lib/client.js` 由这里的 25 个片段按顺序拼接生成，已经写进 `.gitignore`。改客户端代码，动这个目录；生成物交给构建脚本处理。

## 先记住这几条

- 只改 `src/client/NN-*.js`，不要直接改 `lib/client.js`。
- 改完运行 `pnpm build`；`pnpm test` 开头也会自动构建。
- 新增、删除或重命名模块，都要同步 `scripts/build-client.mjs` 里的 `modules` 数组，数组顺序就是拼接顺序。
- 25 个片段共用 `00-header.js` 打开的 factory 作用域，没有各自的 `import` / `export`。
- 提交或交付前运行 `node scripts/build-client.mjs --check`，确认生成物和源码一致。

## 构建、校验与测试

| 命令 | 作用 |
| --- | --- |
| `pnpm build` | 执行 `node scripts/build-client.mjs`，按 `modules` 拼接并写入 `lib/client.js`。成功时输出模块数量和字节数。 |
| `node scripts/build-client.mjs` | 同 `pnpm build`，不经包管理器。 |
| `node scripts/build-client.mjs --check` | 只做校验，不写文件。`lib/client.js` 不存在或与当前源码拼接结果不一致时抛错，提示运行 `pnpm build`。 |
| `pnpm test` | 第一条命令就是 `node scripts/build-client.mjs`，构建完成后运行 `test/` 下的 selfcheck 和 `render-repro.mjs`。 |
| `pnpm pack` / 发布 | `prepack` 会再执行一次构建，保证包里的 `lib/client.js` 是最新的。 |

几点实际情况：

- `lib/client.js` 被 `.gitignore` 排除，干净检出时通常不存在。先 `pnpm build`，再运行 `--check`。
- `scripts/build-client.mjs` 做的是纯文本拼接，不做转译、压缩、tree-shaking，也不会改写代码。
- 构建前会检查两类问题：清单里列了但磁盘上缺文件；`src/client/` 下有文件却没加进 `modules`。任一情况都会直接报错。
- 未入清单的检查只看文件是否在 `modules` 中，不依赖命名格式；除本文件 `README.md` 和系统生成的 `.DS_Store` 外，多放任何文件都会让构建失败，不会静默漏掉。新模块仍建议沿用 `NN-名称.js` 命名。

## 为什么不能直接改 `lib/client.js`

1. 它是生成物。任何一次 `pnpm build`、`pnpm test` 或 `prepack` 都会按源码重新覆盖它，手改内容留不住。
2. 它被 `.gitignore` 忽略。手改不会进入提交，别人拉代码、打包或重新构建时看到的仍是旧源码生成的结果。
3. 直接改生成物会让它和 `src/client/` 脱节，`--check` 随即失败，后续排查也分不清哪边才是真正改动。
4. 代码评审、问题定位和版本对比都基于 `src/client/` 下的片段。生成物里改得再对，源码里没有，下一次构建就丢了。

DSH 加载的是 `package.json` 的 `exports["./client"]` 指向的 `lib/client.js`，它由 `files` 里的 `lib` 随包发布，并在 `prepack` 时重建；源码不会直接进安装包。

调试时可以临时观察生成物，真正要保留的改动仍然要写回本目录，再重新构建。

## 拼接方式与共享闭包

`00-header.js` 调用 `window.__ModuleLoader__.load` 注册客户端模块，`factory` 里先准备 `module` / `exports`，再 `require('react')` 得到 `React`。`99-footer.js` 交出 `exports.apply` 和 `exports.inject`，返回 `module.exports` 并收尾。25 个文件拼在一起，结构大致是：

```js
window.__ModuleLoader__.load({
  id: 'dsh-task-notice',
  factory: (require) => {
    // 00-header.js：module / exports / React
    // 01-styles.js ... 22-apply.js：全部声明和实现
    // 99-footer.js：exports.apply / exports.inject / return / 收尾
  },
})
```

由此带来几条约束：

- 每个 `.js` 文件都是 factory 内部的一段代码，缩进保持 4 个空格。文件里不写 `import`，也不写 `export`；模块之间没有独立的导入导出边界。
- `React` 只在 `00-header.js` 里取一次，后续所有片段直接用。`t`、`fmt`、`money`、`createStore`、`useStore`、`modalCloseGuard` 等公共名字也都来自同一个作用域。
- 顶层声明按文件顺序执行。函数声明会在整个 factory 作用域内提升，运行时回调可以引用后面文件里定义的函数；但 `const` / `let` 不会提升，顶层初始化和模块加载期执行的代码不能依赖排在后面的 `const`。需要改顺序时先看依赖。
- 拼接时不插入分隔符，文件末尾请保留换行，免得两个片段首尾粘成一行。
- 有些状态会跨文件共用，例如 `05-transport.js` 的 store、`06-stats-utils.js` 的 `modalCloseGuard`、`04-notifications.js` 的 `inAppNotifications`、以及 `07-stats-section.js` 安装的待保存草稿登记。改这些共享状态时，要连同使用它们的文件一起看。
- `99-footer.js` 必须留在最后，`00-header.js` 必须留在最前；其他模块的先后顺序也按 `modules` 清单固定，不要只靠文件名“看起来对”。

## 24 个模块

| 文件 | 职责 | 修改入口 / 注意 |
| --- | --- | --- |
| `00-header.js` | 注册 `dsh-task-notice` 的客户端模块，建立 `module` / `exports`，引入 `React`，打开共享 factory 作用域；顶部是功能与数据通道说明。 | 一般不改。改模块 id、额外 `require` 或作用域起点时才动这里。顶部注释叠了多个历史版本，个别描述（如通知通道）已经落后于实现，以代码为准。 |
| `01-styles.js` | 字体与插件样式：OPPOSans 的 `@font-face`（指向 `assets/` 里的哈希文件名）、本机 Bahnschrift 的拉丁字符规则、全部 `.tn-*` 样式、动画与减少动效规则，以及末尾仅用 CSS 选择器提供的 `dsh-better-sidebar` 任务详情弹窗可选兼容覆盖。页面加载时向 `document.head` 注入并覆盖单例 `<style data-plugin-css="dsh-task-notice/client.css">`。 | 调插件自己的页面、工作台、通知卡片、时间轴等外观时看这里。换字体文件要同步 `assets/` 里的实际文件名和本文件顶部的映射。全局皮肤在 `21-visual-theme.js`，不在本文件。末尾的兼容覆盖不得加入对 `dsh-better-sidebar` 的 JS 依赖；没有该插件时选择器不命中即可。 |
| `02-i18n.js` | 中英文文案表 `MESSAGES`；`detectLang` 按 `navigator.language` 选 `zh` / `en`；`LANG`；`t(key, vars)` 查表、回退英文、再做 `{变量}` 替换；`NAV_ICON_SHAPES` 保存八个导航图标的路径。 | 改文案、加文案 key 时中英文都要补。新增页面时在这里补标题、说明和图标，并在 `07-stats-section.js` 的 `pageDefs` 登记。 |
| `03-ui-helpers.js` | 通用 UI 小件：`navGlyph`；`HelpTip` / `helpEl`；`ChartTip` / `chartTipPosition`；`tipPlacement`；给 `[data-tn-tip]` 用的单例浮层 `createDataTipLayer`；未保存草稿离开确认 `confirmDiscardUnsaved` / `closeDiscardUnsaved`（按钮为「放弃更改」与主按钮「保留更改」，保留更改只回到编辑、不保存）；数字与金额显示 `fmt` / `sig4` / `fmtExact` / `fmtMoney` / `num` / `money`；Key 行标签 `providerRowLabel`。 | 改悬停说明、图表气泡、离开确认弹层、数字格式、Provider 行显示名时看这里。改完注意 `01-styles.js` 里对应的 `.tn-tip` / `.tn-exit-*` 样式。 |
| `04-notifications.js` | 通知展示：识别 desktop / web 运行环境；查询和申请通知授权；按帧类型拼系统通知标题与正文；发送并持有通知对象；前台应用内通知的队列、`InAppToastHost` / `InAppToastItem` 和提示音；`showNativeNotify` 按前后台选路，处理开关、30 秒跨标签页去重、点击切会话与唤起桌面窗口。 | 改通知长什么样、正文怎么拼、前台卡片行为、提示音、去重和点击动作时看这里；对应样式在 `01-styles.js`。设置界面在 `13-notifications-section.js`，触发帧在宿主和 `22-apply.js` 的待处理监听。 |
| `05-transport.js` | 客户端 RPC 清单 `CONTRIBUTION`：声明健康与配置、用量统计 / 明细 / 分析、通知订阅流、官方价格目录、Token Plan 周期动作（重置、撤回、续费、清除待确认）、清空账本、检查更新 / 安装更新、桌面唤醒、Provider 目录读取 / 刷新 / 删除等方法的参数和结果 codec；另含微型 `createStore` / `useStore`、`gen4` 和 `openPluginView` 事件。 | 新增或修改 RPC 时从这里的描述改起，同时核对宿主 `lib/typert.host.js`、`lib/service.js` 的清单和实现，以及 `22-apply.js` 里的 `api` 包装。store 和跨页打开事件也在这里。 |
| `06-stats-utils.js` | 统计与计价公共工具：`RANGES`、`rangeBounds`、`localInputValue`、`cycleEditBoundaryMs`；滚动容器查找 `findScroller` / `nearestScrollHost`；基准价、峰谷价、自动匹配和倍率缩放；模型名规范化与目录查询；基准价候选搜索 `baselineCandidates`；模型显示名 `modelNameIndexOf` / `modelDisplayName`；跨页保留草稿的 `useClientDraft` 与 `CLIENT_DRAFT_CACHE`；供弹窗关闭确认使用的共享变量 `modalCloseGuard`。 | 改时间范围、模型名匹配规则、内置基准价候选搜索、金额单价格式（`fmtPriceUnit`）、设置草稿跨页保留和显示名回退时看这里。实际计价口径在宿主 `lib/pricing.js`。 |
| `07-stats-section.js` | 工作台外壳 `StatsSection`：八个页面（今日消耗、消耗统计、使用分析、价格编辑、工具箱、通知、Token Plan、设置）、左侧导航与内嵌标签两种形态、页头、健康告警、滚动吸顶；登记子页面的草稿与保存函数、统一保存、离开确认、安装 `modalCloseGuard`、监听 `open-view` 跨页跳转。切选项卡只换视图，设置草稿留在模块级缓存；只有退出 / Esc 才询问。本文件还实现“消耗统计”页本身：范围选择、总览、按 Key / 模型 / 会话窗口展示、窗口搜索、调用明细加载和表格。 | 改页面增删与顺序、导航、页头、草稿跨页保留、保存与退出确认、消耗统计页时看这里。子页面组件在 `content` 分支里分发；新页面要同时改 `pageDefs`、`02-i18n.js` 和 `modules` 清单。 |
| `08-toolbox.js` | 工具箱 `TOOLBOX_WIDGETS` 与 `ToolboxSection`。一级页是两张小工具卡片：统一视觉效果、窗口切换提醒；二级页放各自设置。开关和数字先进入工具箱草稿，通过 `onDirty('tools', ...)` 交给统一保存。 | 新增或调整小工具、改“窗口切换提醒”的开关与阈值时看这里。保存后还要看 `21-visual-theme.js` / `22-apply.js` 的视觉开关联动。 |
| `09-plan-utils.js` | Token Plan 数据工具：`providerDisplayOf` 取 Provider 显示名；`sanitizePlansWire` 把 plans 归一化成可保存结构；`deepClone`；`mergePlanForKeep` 把被合并 Key 的订阅、周期和历史窗口并入保留 Key。 | 改 Token Plan 字段归一化、订阅合并规则、Provider 显示名兜底时看这里。文件顶部“设置视图”的注释是早期说明，实际内容以这几个函数为准。 |
| `10-token-plan-card.js` | `TokenPlanKeyManageSection`：列出所有可管理的 Key；每张计划卡片的启停、订阅费、Credit、开始时间、有效期、重置方式、自动续费；过期与立即续费；回本卡片及上一周期 / 下一周期切换；Credit 换算；订阅合并面板；删除计划属性的确认弹窗（含焦点管理）；进入周期编辑器；读取全量用量、使用分析和 Provider 目录。草稿以 `plans` 登记到统一保存。 | 改 Token Plan 卡片、回本展示、续费、合并、删除属性、Key 启停时看这里。时间轴在 `12-token-plan-timeline.js`，页面组合在 `14-token-plan-page.js`，数据格式化在 `09-plan-utils.js`。 |
| `11-provider-management.js` | `ProviderIdManageSection`：以响应式目录行展示 Provider（ID、显示名、环境变量名、所含模型），支持重新抓取目录和删除失效 Provider ID（同时删除其 Token Plan）；目录不可用时回退 `config.providers`。 | 改 Provider ID 管理、刷新 / 删除确认、目录行与模型标签时看这里。挂载点在 `15-settings-section.js`；目录来源在宿主 `lib/providers.js`。 |
| `12-token-plan-timeline.js` | Token Plan 生效时间轴的工具与渲染：溢出时拖动平移；周期结束时间与按月偏移计算；`cycleTimelineOf` 汇总每个 Key 的当前 / 归档周期卡片；`planCycleViewsOf` 给卡片和回本卡提供周期视图；窗口 token 数归属；`renderCycleTimeline`、周期编辑面板 `renderCycleTimelineEdit`、热力图数据 `cycleTimelineHeatDays` / `cycleTimelineHeatOf` 及 `renderCycleTimelineHeat`。 | 改时间轴布局、周期计算、卡片状态、编辑面板、热力图时看这里。数据拉取和开关状态在 `14-token-plan-page.js`。 |
| `13-notifications-section.js` | `NotificationsSection`：通知通道当前状态与授权按钮、`webNotify` 开关、事件开关（任务完成、目标完成、权限请求、等待回答）、任务完成通知的内容项开关（摘要、费用、合计、缓存输入、缓外输入、输出、缓存写入、推理）、应用内卡片与 Windows 10 / 11 系统通知预览。草稿以 `notifycfg` 登记到统一保存。 | 改通知设置界面、状态提示、预览样式和可选项时看这里。文案在 `02-i18n.js`，实际通知行为在 `04-notifications.js`，默认值见 `22-apply.js` 的 `DEFAULT_CFG` 和宿主 `lib/index.js` 的 `CONFIG_DEFAULTS`。 |
| `14-token-plan-page.js` | `TokenPlanPage`：组合 Token Plan Key 管理与时间轴；进入周期编辑器时保留 Key 管理组件挂载并隐藏它，避免草稿丢失；从草稿镜像或已保存 plans 生成时间轴；按时间轴范围请求使用分析，计算各周期已用 tokens；按待编辑周期请求每日数据生成热力图；用 `planDraftBridge` 把周期编辑结果写回草稿。 | 改 Token Plan 标签页的组合方式、周期编辑器开关、时间轴所需数据加载时看这里。真正的周期编辑面板在 `12-token-plan-timeline.js`，保存仍走 `07-stats-section.js` 的统一保存。 |
| `15-settings-section.js` | `SettingsSection`：以偏好卡片展示插件启用开关与 `storeDays` 保留天数；嵌入 `UpdatePanel` 与 `ProviderIdManageSection`；以两栏危险操作区承载清除记录数据流程（滑块拖到底、显示 8 位验证码、输入匹配、两次确认、调用 `clearUsage`，成功后通知外部刷新）。草稿以 `cfg` 登记到统一保存。 | 改基础设置、偏好卡片、更新面板挂载、清除数据流程和提示时看这里。清除后的各页重查由 `07-stats-section.js` 的 `clearVersion` 传递。 |
| `15b-update-panel.js` | `UpdatePanel`：检查 GitHub 最新正式版的按钮状态机（检查更新 → 立即更新 → 更新中 → 已安装，请重启），显示当前 / 最新版本、检查结果、错误提示与发行版链接；状态经 `useClientDraft('update:state', …)` 跨页保留。 | 改更新按钮文案、状态切换、错误码到双语文案的映射时看这里。宿主实现见 `lib/updater.js` / `lib/service.js`，RPC 在 `05-transport.js` 与 `22-apply.js`，样式在 `01-styles.js` 的 `.tn-settings-update` / `.tn-update-*`。 |
| `16-pricing.js` | `PricingSection` 价格编辑：模型列表来自 Provider 目录与账本出现过的模型；展开模型后只列包含它的 Provider ID；每个 Provider 行可选基准价（候选第一项是自定义价格，其余内置目录项可搜索）或填 5 项自定义单价，并设置供应商倍率；展示基准价与实际价（含峰谷子档）；下方按 Key 选择币种、填批量倍率。草稿 `baselines` / `customs` / `multipliers` / `currencies` 统一保存到 `priceBaselines` / `priceCustoms` / `priceMultipliers` / `providerCurrencies`。 | 改价格编辑界面、基准价候选搜索交互、自定义价与倍率校验、草稿保存时看这里。辅助计算在 `06-stats-utils.js`，实际计价在宿主 `lib/pricing.js`，配置结构校验在 `lib/typert.host.js`。按本文件注释，Key 币种选择只保存，不参与金额计算。 |
| `17-analysis-charts.js` | 使用分析用到的图表基础：调色板与 `colorAt` / `colorMapOf` / `chartIdOf`（按 Key · 模型分配不重复颜色）；`pieArc` / `buildSlices`（整圆拆两个半环）；日期时间格式化、会话标签 `sessionLabelOf`；会话窗口的二级饼图 `SessionPie`。 | 改饼图配色、圆弧生成、整圆处理、会话窗口饼图时看这里。文件头注释描述的是使用分析整页，整页实现却在 `20-analysis-section.js`；本文件只提供图表和工具。 |
| `18-today-section.js` | `TodaySection` 今日消耗页：从当天 00:00 到现在，同时请求统计、分析、调用明细；展示总 tokens、调用次数、金额（含真实消费）、模型占比饼图、各模型 tokens 表、单次调用明细和分页（每页最多 20 条）；价格 / 套餐 / 峰谷配置变化和清除账本后重新查询；支持粘性指标。 | 改今日消耗页的数据请求、指标、饼图、表格、明细分页时看这里。图表基础在 `17-analysis-charts.js`，显示辅助在 `03-ui-helpers.js` / `19-analysis-utils.js`。 |
| `19-analysis-utils.js` | 使用分析的纯函数：`actualTotalOfAnalysis` 汇总真实消费；`actualSpendMapsOf` 按 Key · 模型 / Key / 模型汇总；`actualAmountDiffers`、`amountCell` 判断并展示统计金额与真实消费的差异；`tokenMetricLabel`；`analysisViewOf` 生成饼图、把占比不足 10% 的小额模型合并为“其它”（合计不超过 25%）、外圈实际消费与省下 / 亏损分段、颜色映射、模型名列表；`wheelSnapTarget` 计算滚轮停稳后的吸附位置。 | 改使用分析的金额口径、真实消费对比、“其它”合并阈值、外圈分段、每日图例颜色和滚动吸附时看这里。 |
| `20-analysis-section.js` | `AnalysisSection` 使用分析整页：时间范围查询；内圈模型金额占比与“其它”下钻、外圈实际消费 / 官方价对照、滚动时圆环收成横条；各 Key 消耗额度表；Token Plan 回本卡片，以及重置 / 撤回 / 续费 / 清除待确认的确认流程；按次调用回本；性价比排名；每日费用日历、每日模型堆叠条和明细。 | 改使用分析整页布局、交互、周期动作确认和日历时看这里。派生数据在 `19-analysis-utils.js`，饼图与颜色在 `17-analysis-charts.js`，数据计算在宿主 `lib/analysis.js`。 |
| `21-visual-theme.js` | “统一视觉效果”皮肤的数据与样式：本地偏好读写 `readUnifiedVisualsPref` / `writeUnifiedVisualsPref` / `unifiedVisualsWanted`，`UNIFIED_VISUALS_*` 常量，`UNIFIED_VISUAL_TOKENS`（亮暗都映射到同一套包豪斯配色）、`UNIFIED_VISUAL_MODES` 和全局样式 `UNIFIED_VISUAL_CSS`。 | 改全局皮肤的颜色、字体、方角、硬阴影、对宿主组件和表单的覆盖规则时看这里。开关读取、安装和卸载在 `22-apply.js`；设置入口在 `15-settings-section.js` 和 `08-toolbox.js`。 |
| `22-apply.js` | 客户端装配：`installUnifiedVisuals`；`inject` 声明；`apply` 中挂载 RPC 贡献、统一 tooltip 浮层、store、统一视觉效果同步、默认配置 `DEFAULT_CFG`、会话显示名、通知点击跳转与桌面唤醒、RPC 调用封装、价格目录加载、`reload` / `refreshHealth`、通知流（含断线重连）、待处理的授权 / 提问监听，以及 `api` 对象、错误边界、槽位注册（`shell.overlay` 应用内通知、`sidebar.footer.action` 侧栏入口）、`modalCloseGuard` 调用。 | 改客户端入口、槽位注册、默认配置、RPC 适配、通知流、待处理交互监听和错误边界时看这里。当前客户端只注册侧栏底部入口，不再向宿主设置页注册分节。普通界面改动通常先看对应页面模块，不必从这里下手。 |
| `99-footer.js` | 把 `apply` 和 `inject` 挂到 `exports`，返回 `module.exports`，闭合 factory 和 `__ModuleLoader__.load`。 | 一般不改，必须保持为最后一个片段。导出契约变化时和 `00-header.js` 一起核对。 |

## 常见修改先看哪几个文件

| 要改什么 | 先看 | 通常还要联动 |
| --- | --- | --- |
| 改按钮、标题、提示等界面文案 | `02-i18n.js` 和对应组件 | 新 key 中英文都补；通知预览由 `13-notifications-section.js` 调用 `04-notifications.js` 的组装函数生成 |
| 新增页面、调整八页顺序 | `07-stats-section.js` 的 `pageDefs` 和导航、`02-i18n.js` 的标题 / 说明 / 图标 | 新页面模块、`scripts/build-client.mjs` 的 `modules`、`01-styles.js` 样式 |
| 改插件页面外观、字体、动效 | `01-styles.js` | 字体资源名与 `assets/`；全局皮肤另看 `21-visual-theme.js` |
| 改通知的发送时机、正文格式、前台卡片、提示音、去重或点击动作 | `04-notifications.js` | `01-styles.js` 样式；`13-notifications-section.js` 设置和预览；`22-apply.js` 的监听与 API；宿主推进来的帧看 `lib/index.js` / `lib/notify.js` |
| 增加通知开关或通知内容选项 | `13-notifications-section.js`、`04-notifications.js`、`02-i18n.js` | `22-apply.js` 的 `DEFAULT_CFG`；宿主 `lib/index.js` 的 `CONFIG_DEFAULTS`；`lib/typert.host.js` 的配置 schema |
| 改今日消耗页 | `18-today-section.js` | `17-analysis-charts.js`、`19-analysis-utils.js`、`03-ui-helpers.js`、`01-styles.js` |
| 改消耗统计页（按 Key / 模型 / 窗口） | `07-stats-section.js` | `06-stats-utils.js`、`03-ui-helpers.js`、`17-analysis-charts.js`、`01-styles.js` |
| 改使用分析的指标、图表、回本卡片、日历 | `20-analysis-section.js` | `19-analysis-utils.js`、`17-analysis-charts.js`、`06-stats-utils.js`、`03-ui-helpers.js`、`01-styles.js`；数据口径看宿主 `lib/analysis.js` |
| 改价格编辑界面或价目候选 | `16-pricing.js` | `06-stats-utils.js`、`01-styles.js`；保存结构看宿主 `lib/index.js` / `lib/pricing.js` / `lib/typert.host.js` |
| 改实际计价、峰谷、倍率、官方目录 | 宿主 `lib/pricing.js`、`lib/pricing-catalog.js`、`lib/analysis.js` | 客户端显示与候选在 `16-pricing.js`、`06-stats-utils.js`、`19-analysis-utils.js`；相关 selfcheck 在 `test/selfcheck-pricing.mjs`、`selfcheck-currencies.mjs`、`selfcheck-actualcost.mjs` |
| 改 Token Plan 设置、回本、周期、合并、时间轴 | `10-token-plan-card.js`、`12-token-plan-timeline.js`、`14-token-plan-page.js`、`09-plan-utils.js` | `05-transport.js` 的 RPC、`22-apply.js` 的 `api`、`01-styles.js`；周期计算在宿主 `lib/analysis.js` / `lib/service.js`；对应 `test/selfcheck-plans.mjs` |
| 改 Provider 目录、显示名、删除逻辑 | `11-provider-management.js`、`15-settings-section.js`、`06-stats-utils.js` | `03-ui-helpers.js` 的 `providerRowLabel`；宿主 `lib/providers.js`、`lib/typert.host.js`、`lib/service.js` 的目录 RPC |
| 改全局皮肤（统一视觉效果） | `21-visual-theme.js` | `22-apply.js` 的安装 / 卸载，`15-settings-section.js` 与 `08-toolbox.js` 的开关和草稿，`01-styles.js` 里插件自身样式 |
| 改工作台外壳、页头、导航、统一保存和离开确认 | `07-stats-section.js`、`03-ui-helpers.js`、`22-apply.js` | 各子页面的 `onDirty` 登记；`01-styles.js` 的 `.tn-workbench` / `.tn-exit-*` 等样式 |
| 改客户端入口、槽位、通知流、待处理提醒监听 | `22-apply.js`、`00-header.js`、`99-footer.js` | `05-transport.js` 的 RPC 清单、宿主 `lib/index.js` / `lib/typert.host.js`；`01-styles.js` 的入口样式 |

宿主侧文件不在客户端拆分范围内，但 RPC、配置默认值、通知帧格式和实际计价经常需要两边一起改。只改客户端时，先确认宿主返回的字段和结构已经存在。

## 新增一个模块

1. 在 `src/client/` 新建 `NN-名称.js`，沿用两位数字前缀和 4 空格缩进，文件内容是 factory 内的一段代码，不写 `import` / `export`，也不另起 factory 或 `__ModuleLoader__.load`。
2. 打开 `scripts/build-client.mjs`，把文件名加进 `modules` 数组。位置按依赖和阅读顺序放；`00-header.js` 保持在最前，`99-footer.js` 保持在最后。
3. 如果新代码依赖其他片段里的 `const` / `let` 初始化结果，用到的声明必须排在它前面；如果只是函数体里运行时调用，可以引用后面文件里的函数声明。
4. 样式放 `01-styles.js`，文案放 `02-i18n.js`（中英文都补），导航图标放 `02-i18n.js` 的 `NAV_ICON_SHAPES`。
5. 运行 `pnpm build`；再运行 `pnpm test` 或至少执行 `node scripts/build-client.mjs --check`。脚本会拦住缺文件和未入清单的文件。

删除或重命名模块同样要改 `modules` 清单。只删文件不改清单会报“缺少客户端源码模块”；只加文件不入清单会报“未加入构建清单的模块”。

## 容易踩到的点

- **文件头注释有历史层。** 这些文件是多次版本迭代叠起来的，顶部说明不总是当前状态。例如 `00-header.js` 仍写“通知只走系统通道”，实际 `04-notifications.js` 已经有前台应用内通知；`17-analysis-charts.js` 顶部列的是整页功能，整页在 `20-analysis-section.js`；`21-visual-theme.js` 顶部提到 `inject`，真正的 `inject` 在 `22-apply.js`。判断功能是否存在、行为是什么，以对应实现和 `package.json` / 根目录 `README.md` 的当前版本说明为准。
- **默认配置有两份。** 客户端 `22-apply.js` 的 `DEFAULT_CFG` 用于配置尚未加载时的兜底；宿主 `lib/index.js` 的 `CONFIG_DEFAULTS` 是另一份。加配置项时两处都要核对，配置 schema 在 `lib/typert.host.js`。
- **文案和样式要成对改。** 新增 i18n key 只补中文，英文界面会回退到英文表或直接显示 key；新 `.tn-*` 类只写组件不写 `01-styles.js`，界面上看不到预期样式。
- **显示名和模型 ID 是两套。** 展示层用 `modelDisplayName`（全局模型设置里的显示名优先，官方目录兜底），悬停和匹配用模型 ID。改模型匹配时看 `06-stats-utils.js`，别在组件里另写一套。
- **生成物不要提交。** `lib/client.js` 在 `.gitignore` 里，由构建生成。拆分迁移的提交里可能看到 `lib/client.js` 的删除记录，作用是把生成物移出版本控制；日常开发只要保证 `--check` 通过，不要再把它加回提交。
- **改完至少跑一次构建。** 只改 `src/client/` 不构建，运行时加载的仍是旧 `lib/client.js`，页面看起来不会变。
