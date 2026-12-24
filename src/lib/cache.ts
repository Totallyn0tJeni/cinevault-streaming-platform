interface Entry {
  value: Promise<unknown>
  expires: number
}

/**
 * Small in-memory cache. Storing the promise rather than the result means
 * components that ask for the same thing at the same time share one request.
 */
export class RequestCache {
  private entries = new Map<string, Entry>()
  private ttlMs: number
  private maxEntries: number

  constructor(ttlMs: number, maxEntries = 300) {
    this.ttlMs = ttlMs
    this.maxEntries = maxEntries
  }

  get<T>(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.entries.get(key)
    if (hit && hit.expires > Date.now()) return hit.value as Promise<T>

    const value = load()
    this.entries.delete(key)
    this.entries.set(key, { value, expires: Date.now() + this.ttlMs })
    // Failures are never cached, so a retry really retries.
    value.catch(() => {
      if (this.entries.get(key)?.value === value) this.entries.delete(key)
    })
    if (this.entries.size > this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest !== undefined) this.entries.delete(oldest)
    }
    return value
  }

  clear() {
    this.entries.clear()
  }
}
