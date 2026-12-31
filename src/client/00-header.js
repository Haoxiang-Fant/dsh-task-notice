/**
 * dsh-task-notice 浏览器端 bundle(单文件,经 __ModuleLoader__ 加载)。
 * 生成物:由 scripts/build-client.mjs 按文件名顺序拼接 src/client/*.js 得到。
 * 改代码请编辑 src/client/ 下的模块,不要直接改 lib/client.js。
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

