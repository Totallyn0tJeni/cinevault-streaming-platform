import { useCallback, useEffect, useRef, useState } from 'react'
import { refKey } from './library'
import { getDetails, type TitleDetails, type TitleRef } from './tmdb'

interface QueryState<T> {
  key: string | null
  data?: T
  error?: Error
}

/**
 * Loads data whenever `key` changes and ignores answers that arrive late.
 * `stale` keeps the previous result so lists can grow without flashing.
 */
export function useQuery<T>(key: string | null, load: () => Promise<T>) {
  const [state, setState] = useState<QueryState<T>>({ key: null })
  const [attempt, setAttempt] = useState(0)
  const loader = useRef(load)
  useEffect(() => {
    loader.current = load
  })

  useEffect(() => {
    if (key === null) return
    let live = true
    loader.current().then(
      (data) => live && setState({ key, data }),
      (error: unknown) =>
        live && setState({ key, error: error instanceof Error ? error : new Error(String(error)) }),
    )
    return () => {
      live = false
    }
  }, [key, attempt])

  const retry = useCallback(() => {
    setState({ key: null })
    setAttempt((n) => n + 1)
  }, [])

  const current = state.key === key
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: key !== null && !current,
    stale: state.data,
    retry,
  }
}

export function useDebounced<T>(value: T, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | CineVault` : 'CineVault'
  }, [title])
}

/** Resolves saved ids to full titles. One missing title does not lose the rest. */
export function useTitles(refs: TitleRef[]) {
  const key = refs.length ? refs.map(refKey).join() : null
  return useQuery(key, async () => {
    const results = await Promise.allSettled(refs.map(getDetails))
    const titles = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []))
    const failure = results.find((r) => r.status === 'rejected')
    if (!titles.length && failure) throw failure.reason
    return new Map<string, TitleDetails>(titles.map((t) => [refKey(t), t]))
  })
}
