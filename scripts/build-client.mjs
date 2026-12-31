/**
 * 把 src/client/ 下按顺序排列的源码片段拼成 DSH 需要的单文件客户端 bundle。
 * 不引入额外依赖；只做顺序拼接，不改写代码。
 *
 *   pnpm build                 生成 lib/client.js
 *   node scripts/build-client.mjs --check   只校验生成物是否为最新
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = path.join(root, 'src', 'client')
const target = path.join(root, 'lib', 'client.js')
const modules = [
  '00-header.js',
  '01-styles.js',
  '02-i18n.js',
  '03-ui-helpers.js',
  '04-notifications.js',
  '05-transport.js',
  '06-stats-utils.js',
  '07-stats-section.js',
  '08-toolbox.js',
  '09-plan-utils.js',
  '10-token-plan-card.js',
  '11-provider-management.js',
  '12-token-plan-timeline.js',
  '13-notifications-section.js',
  '14-token-plan-page.js',
  '15-settings-section.js',
  '15b-update-panel.js',
  '16-pricing.js',
  '17-analysis-charts.js',
  '18-today-section.js',
  '19-analysis-utils.js',
  '20-analysis-section.js',
  '21-visual-theme.js',
  '22-apply.js',
  '99-footer.js',
]

const missing = modules.filter((name) => !fs.existsSync(path.join(srcDir, name)))
if (missing.length > 0) throw new Error('缺少客户端源码模块: ' + missing.join(', '))
const unlisted = fs.readdirSync(srcDir, { withFileTypes: true })
  .filter((entry) => entry.name !== 'README.md' && entry.name !== '.DS_Store' && !modules.includes(entry.name))
  .map((entry) => entry.name)
if (unlisted.length > 0) throw new Error('src/client 下有未加入构建清单的模块: ' + unlisted.join(', '))

const output = modules.map((name) => fs.readFileSync(path.join(srcDir, name), 'utf8')).join('')
const checkOnly = process.argv.includes('--check')
if (checkOnly) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : ''
  if (current !== output) throw new Error('lib/client.js 不是最新生成物；请运行 pnpm build')
  console.log('OK: lib/client.js 与 src/client/ 模块一致')
} else {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, output)
  console.log(`OK: 已由 ${modules.length} 个模块生成 lib/client.js（${Buffer.byteLength(output)} B）`)
}
