/**
 * Small synchronous persistence helpers shared by the ledger and config files.
 *
 * Only Node built-ins are used. Lock files use exclusive create (`wx`) with a
 * short wait and stale-lock recovery; writes go to a unique temporary file in
 * the same directory and are renamed over the target, so readers never observe
 * a half-written JSON document.
 */
import fs from 'node:fs'
import { dirname } from 'node:path'

function pause(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
  } catch {
    /* Atomics.wait unavailable — retry immediately */
  }
}

/**
 * Acquire a best-effort cross-process lock. Returns a release function or null.
 * A crashed process leaves no usable lock after `staleMs`, so startup never
 * deadlocks on a stale file.
 */
export function acquireLock(lockPath, { retries = 4, waitMs = 15, staleMs = 10000 } = {}) {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const fd = fs.openSync(lockPath, 'wx')
      try { fs.writeSync(fd, String(process.pid)) } catch { /* best effort */ }
      try { fs.closeSync(fd) } catch { /* ignore */ }
      let released = false
      return () => {
        if (released) return
        released = true
        try { fs.unlinkSync(lockPath) } catch { /* already gone */ }
      }
    } catch (error) {
      if (error?.code !== 'EEXIST') return null
      try {
        const stat = fs.statSync(lockPath)
        if (Date.now() - stat.mtimeMs > staleMs) {
          try { fs.unlinkSync(lockPath) } catch { /* raced with another recoverer */ }
          continue
        }
      } catch { /* lock vanished; retry immediately */ }
      if (attempt < retries) pause(waitMs)
    }
  }
  return null
}

/** Read a JSON file that may be absent or temporarily invalid; never throws. */
export function readJsonObject(path) {
  try {
    const raw = JSON.parse(fs.readFileSync(path, 'utf8'))
    return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : null
  } catch {
    return null
  }
}

/**
 * Write UTF-8 bytes atomically. Returns true on success; on failure the target
 * is left untouched and any temporary file is removed.
 */
export function writeFileAtomic(path, text) {
  const tmp = `${path}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`
  try {
    fs.mkdirSync(dirname(path), { recursive: true })
    fs.writeFileSync(tmp, text, 'utf8')
    fs.renameSync(tmp, path)
    return true
  } catch {
    try { fs.unlinkSync(tmp) } catch { /* ignore */ }
    return false
  }
}
