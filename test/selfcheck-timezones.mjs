/**
 * 跨时区回归:实际金额自检在 UTC±14 的本地日界下也必须通过。
 *   node test/selfcheck-timezones.mjs
 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./selfcheck-actualcost.mjs', import.meta.url))
const zones = ['UTC', 'Asia/Shanghai', 'America/Los_Angeles', 'America/New_York', 'Pacific/Honolulu', 'Pacific/Kiritimati']
for (const tz of zones) {
  try {
    execFileSync(process.execPath, [script], { env: { ...process.env, TZ: tz }, stdio: 'pipe', encoding: 'utf8' })
  } catch (error) {
    console.error('TZ=' + tz + ' 失败:\n' + String(error.stdout || '') + String(error.stderr || ''))
    process.exit(1)
  }
}
console.log('OK: 实际金额自检在 ' + zones.length + ' 个时区(UTC-10 ~ UTC+14)全部通过')
