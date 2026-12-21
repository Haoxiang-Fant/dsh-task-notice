/**
 * Durable per-key token-usage ledger for the task-notice plugin.
 *
 * Storage: $DSH_HOME/storages/task-notice/usage.json
 *   { version: 1, clearedAt?: number, entries: [ { id, at, key, keySource,
 *     provider, model, sessionId, purpose, cacheIn, cacheOut, output,
 *     cacheWrite, reasoning } ] }
 *
 * Writes are batched in memory and flushed on a debounce timer plus on close;
 * the file write is atomic (unique tmp + rename). A failed flush keeps the
 * ledger dirty and retries instead of silently dropping the latest batch.
 * Concurrent plugin instances merge by entry id under a small lock and a
 * persistent `clearedAt` marker prevents a stale instance from resurrecting a
 * cleared ledger. Entries older than the retention window are pruned on open,
 * periodically, and again while merging.
 */
import fs from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { acquireLock, writeFileAtomic } from './fs-safe.js'

export const STORE_VERSION = 1

const FLUSH_DELAY_MS = 5000
const RETRY_DELAY_MS = 1500
const TOKEN_KEYS = ['cacheIn', 'cacheOut', 'output', 'cacheWrite', 'reasoning']

function nonNegativeNumber(value) {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n) || n <= 0) return 0
  return Math.min(n, Number.MAX_SAFE_INTEGER)
}

function normalizeEntry(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const at = typeof raw.at === 'number' ? raw.at : Number(raw.at)
  if (!Number.isFinite(at)) return null
  const out = { ...raw, at }
  for (const key of TOKEN_KEYS) out[key] = nonNegativeNumber(raw[key])
  return out
}

function entryKey(entry) {
  if (typeof entry.id === 'string' && entry.id !== '') return 'id:' + entry.id
  if (typeof entry.id === 'number' && Number.isFinite(entry.id)) return 'id:' + String(entry.id)
  // Legacy entries written before ids existed: keep a stable content key so
  // concurrent reads do not duplicate the same record.
  return 'sig:' + [entry.at, entry.key, entry.provider, entry.model, entry.sessionId, entry.cacheIn, entry.cacheOut, entry.output, entry.cacheWrite, entry.reasoning].join('|')
}

function parseStoreFile(path) {
  let text
  try {
    text = fs.readFileSync(path, 'utf8')
  } catch (error) {
    return { ok: false, missing: error?.code === 'ENOENT' }
  }
  try {
    const raw = JSON.parse(text)
    if (raw === null || typeof raw !== 'object' || !Array.isArray(raw.entries)) return { ok: false, corrupt: true }
    const entries = []
    for (const item of raw.entries) {
      const e = normalizeEntry(item)
      if (e !== null) entries.push(e)
    }
    const clearedAt = nonNegativeNumber(raw.clearedAt)
    return { ok: true, entries, clearedAt }
  } catch {
    return { ok: false, corrupt: true }
  }
}

function backupCorrupt(path) {
  try {
    if (!fs.existsSync(path)) return ''
    const stamp = new Date().toISOString().replace(/[:.]/g, '-')
    let backup = `${path}.corrupt-${stamp}.json`
    if (fs.existsSync(backup)) backup += '.' + Math.random().toString(36).slice(2, 6)
    fs.renameSync(path, backup)
    return backup
  } catch {
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, '-')
      const backup = `${path}.corrupt-${stamp}.json`
      fs.copyFileSync(path, backup)
      return backup
    } catch {
      return ''
    }
  }
}

function findRecoveryFile(path) {
  try {
    const dir = dirname(path)
    const base = basename(path)
    const candidates = fs.readdirSync(dir)
      .filter((name) => name === base + '.tmp' || (name.startsWith(base + '.') && name.endsWith('.tmp')))
      .map((name) => {
        const file = join(dir, name)
        try { return { file, mtime: fs.statSync(file).mtimeMs } } catch { return null }
      })
      .filter(Boolean)
      .sort((a, b) => b.mtime - a.mtime)
    for (const candidate of candidates) {
      const parsed = parseStoreFile(candidate.file)
      if (parsed.ok) return { ...parsed, file: candidate.file }
    }
  } catch { /* directory unavailable — nothing to recover */ }
  return null
}

function loadStoreState(path) {
  const main = parseStoreFile(path)
  if (main.ok) return { entries: main.entries, clearedAt: main.clearedAt, recovered: false, backup: '' }
  const recovery = findRecoveryFile(path)
  if (recovery !== null) {
    let backup = ''
    if (!main.missing) backup = backupCorrupt(path)
    try { fs.renameSync(recovery.file, path) } catch { /* keep recovered data in memory */ }
    return { entries: recovery.entries, clearedAt: recovery.clearedAt, recovered: true, backup }
  }
  if (!main.missing) {
    const backup = backupCorrupt(path)
    return { entries: [], clearedAt: 0, recovered: false, backup, corrupt: true }
  }
  return { entries: [], clearedAt: 0, recovered: false, backup: '' }
}

export function openStore(retentionMs, dshHome) {
  const dir = join(dshHome, 'storages', 'task-notice')
  const path = join(dir, 'usage.json')
  const lockPath = path + '.lock'
  const loaded = loadStoreState(path)
  let entries = loaded.entries
  let clearedAt = loaded.clearedAt
  let pruneCut = 0
  let dirty = false
  let timer = null
  let lastWarn = ''
  const retention = typeof retentionMs === 'number' && Number.isFinite(retentionMs) && retentionMs > 0 ? retentionMs : 0

  if (loaded.corrupt) {
    console.warn('[dsh-task-notice] 账本文件损坏,已隔离备份' + (loaded.backup ? '至 ' + loaded.backup : ';本次从空账本开始') + '。')
  } else if (loaded.recovered) {
    console.warn('[dsh-task-notice] 账本主文件缺失或损坏,已从未完成的写入临时文件恢复' + (loaded.backup ? ';损坏文件备份至 ' + loaded.backup : '') + '。')
  }

  const replaceEntries = (next) => {
    entries.length = 0
    for (const entry of next) entries.push(entry)
  }

  const warnOnce = (message) => {
    if (message === lastWarn) return
    lastWarn = message
    console.warn(message)
  }

  const effectiveCut = (now) => {
    const expiryCut = retention > 0 ? now - retention : 0
    return Math.max(pruneCut, expiryCut)
  }

  let flush

  const schedule = (delay = FLUSH_DELAY_MS) => {
    if (timer !== null) return
    timer = setTimeout(() => {
      timer = null
      flush()
    }, delay)
    if (timer && typeof timer.unref === 'function') timer.unref()
  }

  flush = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
    if (!dirty) return true
    let release = null
    try {
      fs.mkdirSync(dir, { recursive: true })
      release = acquireLock(lockPath)
      if (release === null) {
        schedule(RETRY_DELAY_MS)
        return false
      }
      let disk = parseStoreFile(path)
      if (!disk.ok) {
        if (!disk.missing) {
          const backup = backupCorrupt(path)
          if (backup) console.warn('[dsh-task-notice] 合并落盘时发现损坏账本,已备份至 ' + backup + '。')
        }
        disk = { ok: true, entries: [], clearedAt: 0 }
      }
      // A newer clear marker from another instance wins over entries this
      // instance loaded before that clear; entries appended after it survive.
      if (disk.clearedAt > clearedAt) {
        clearedAt = disk.clearedAt
        replaceEntries(entries.filter((e) => nonNegativeNumber(e.at) >= clearedAt))
      }
      const base = clearedAt > disk.clearedAt ? [] : disk.entries
      const mergedMap = new Map()
      for (const entry of base) mergedMap.set(entryKey(entry), entry)
      for (const entry of entries) mergedMap.set(entryKey(entry), entry)
      const cut = effectiveCut(Date.now())
      let merged = [...mergedMap.values()]
      if (cut > 0) merged = merged.filter((e) => nonNegativeNumber(e.at) >= cut)
      const payload = { version: STORE_VERSION, entries: merged }
      if (clearedAt > 0) payload.clearedAt = clearedAt
      if (!writeFileAtomic(path, JSON.stringify(payload))) throw new Error('atomic write failed')
      replaceEntries(merged)
      dirty = false
      lastWarn = ''
      return true
    } catch (error) {
      dirty = true
      warnOnce('[dsh-task-notice] 账本落盘失败,将自动重试: ' + String(error?.message ?? error))
      schedule(RETRY_DELAY_MS)
      return false
    } finally {
      if (release !== null) release()
    }
  }

  const prune = (ms) => {
    if (!(ms > 0)) return
    const cut = Date.now() - ms
    if (cut > pruneCut) pruneCut = cut
    const before = entries.length
    const kept = entries.filter((e) => nonNegativeNumber(e.at) >= cut)
    if (kept.length !== before) {
      replaceEntries(kept)
      dirty = true
      schedule()
    }
  }

  const store = {
    path,
    dir,
    get count() {
      return entries.length
    },
    append(entry) {
      const normalized = normalizeEntry(entry)
      if (normalized === null) return false
      entries.push(normalized)
      dirty = true
      schedule()
      return true
    },
    prune,
    query(fromMs, toMs) {
      return entries.filter((e) => e.at >= fromMs && e.at <= toMs)
    },
    /** 全量账本(内部数组,只读使用):全量分析/Provider 重扫避免再复制一遍。 */
    all() {
      return entries
    },
    /** 清空全部消耗账目(立即落盘)。写盘失败时回滚内存状态并返回 0。 */
    clear() {
      const before = entries.length
      const previous = entries.slice()
      const previousClearedAt = clearedAt
      const previousPruneCut = pruneCut
      entries = []
      clearedAt = Date.now()
      dirty = true
      if (!flush()) {
        entries = previous
        clearedAt = previousClearedAt
        pruneCut = previousPruneCut
        dirty = true
        schedule(RETRY_DELAY_MS)
        return 0
      }
      return before
    },
    /**
     * 账本归因修正:按 provider 用回调重算 key 标签(如 scnet → SCNET_API_KEY),
     * 改动后立即落盘。返回被重归因的条数。回调返回 null/'' 时保留原值。
     */
    remapKeys(fn) {
      let changed = 0
      for (const e of entries) {
        const next = typeof fn === 'function' ? fn(e.provider ?? '', e) : null
        if (typeof next === 'string' && next !== '' && e.key !== next) {
          e.key = next
          changed++
        }
      }
      if (changed > 0) {
        dirty = true
        if (!flush()) schedule(RETRY_DELAY_MS)
      }
      return changed
    },
    flush,
    close() {
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
      if (dirty) flush()
    },
  }

  // Retention on open keeps the file bounded even if the plugin was away.
  prune(retention)
  if (dirty) schedule()

  return store
}
