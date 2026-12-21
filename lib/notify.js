/**
 * Notification hub: fan-out queue that feeds every active
 * `taskNotice.subscribeNotifications` stream (one per browser tab).
 * No history replay — a subscriber only sees frames pushed after it
 * subscribed, which keeps reconnects quiet.
 */

export function createNotificationHub() {
  const subscribers = new Set()
  // Slow/background subscribers must not grow the queue without bound. Keep the
  // newest frames; older reminders are less useful than the latest state.
  const MAX_QUEUE = 1000

  return {
    push(frame) {
      for (const q of [...subscribers]) {
        if (q.signal !== null && q.signal.aborted) {
          subscribers.delete(q)
          if (q.waiter !== null) { const w = q.waiter; q.waiter = null; w() }
          continue
        }
        q.items.push(frame)
        if (q.items.length - q.head > MAX_QUEUE) q.head += 1
        if (q.head > MAX_QUEUE) {
          q.items = q.items.slice(q.head)
          q.head = 0
        }
        if (q.waiter !== null) {
          const w = q.waiter
          q.waiter = null
          w()
        }
      }
    },
    async *subscribe(signal) {
      if (signal !== undefined && signal !== null && signal.aborted) return
      const q = { items: [], head: 0, waiter: null, signal: signal ?? null }
      subscribers.add(q)
      const wake = () => {
        if (q.waiter !== null) {
          const w = q.waiter
          q.waiter = null
          w()
        }
      }
      const abortListener = () => {
        subscribers.delete(q)
        wake()
      }
      if (signal !== undefined && signal !== null && typeof signal.addEventListener === 'function') {
        signal.addEventListener('abort', abortListener, { once: true })
      }
      try {
        for (;;) {
          if (signal !== undefined && signal !== null && signal.aborted) return
          if (q.head < q.items.length) {
            const frame = q.items[q.head]
            q.items[q.head] = undefined
            q.head += 1
            if (q.head > 256 && q.head * 2 >= q.items.length) {
              q.items = q.items.slice(q.head)
              q.head = 0
            }
            yield frame
            continue
          }
          await new Promise((resolve) => {
            q.waiter = resolve
          })
          q.waiter = null
        }
      } finally {
        if (signal !== undefined && signal !== null && typeof signal.removeEventListener === 'function') {
          signal.removeEventListener('abort', abortListener)
        }
        subscribers.delete(q)
        q.items = []
        q.head = 0
      }
    },
  }
}

/** Generate a short unique id for a notification frame. */
export function frameId() {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
}
