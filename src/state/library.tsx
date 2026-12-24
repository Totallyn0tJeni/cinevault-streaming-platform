import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  addToWatchlist,
  EMPTY_LIBRARY,
  fetchLibrary,
  removeFrom,
  sameTitle,
  setRating,
  writeHistory,
  writeProgress,
  type Library,
} from '../lib/library'
import { supabase } from '../lib/supabase'
import type { TitleRef } from '../lib/tmdb'
import { useAccount } from './account'
import { useToast } from './toast'

export interface PlaybackSave {
  sessionId: string
  startedAt: string
  season: number
  episode: number
  position: number
  duration: number
  watched: number
}

interface LibraryState extends Library {
  ready: boolean
  /** False for visitors, whose actions prompt them to log in instead of saving. */
  canSave: boolean
  toggleWatchlist: (ref: TitleRef, name: string) => Promise<void>
  rate: (ref: TitleRef, rating: 1 | -1) => Promise<void>
  removeProgress: (ref: TitleRef, name: string) => Promise<void>
  savePlayback: (ref: TitleRef, save: PlaybackSave) => void
}

const LibraryContext = createContext<LibraryState | null>(null)

export function useLibrary() {
  const value = use(LibraryContext)
  if (!value) throw new Error('useLibrary must be used inside LibraryProvider')
  return value
}

const rowKey = (ref: TitleRef) => ({ tmdb_id: ref.id, media_type: ref.mediaType })

export function LibraryProvider({ children }: { children: ReactNode }) {
  const { profile } = useAccount()
  const toast = useToast()
  const profileId = profile?.id ?? null
  const [loaded, setLoaded] = useState<{ profileId: string; library: Library } | null>(null)
  const saveQueue = useRef<Promise<void>>(Promise.resolve())

  const read = useCallback(
    async (id: string) => {
      if (!supabase) return EMPTY_LIBRARY
      try {
        return await fetchLibrary(supabase, id)
      } catch {
        toast('Your list and history could not be loaded. Reload the page to try again.', 'error')
        return EMPTY_LIBRARY
      }
    },
    [toast],
  )

  useEffect(() => {
    if (!profileId) return
    let live = true
    void read(profileId).then((library) => live && setLoaded({ profileId, library }))
    return () => {
      live = false
    }
  }, [profileId, read])

  const library = loaded && loaded.profileId === profileId ? loaded.library : null

  const patch = useCallback(
    (id: string, change: (library: Library) => Partial<Library>) =>
      setLoaded((state) =>
        state?.profileId === id
          ? { ...state, library: { ...state.library, ...change(state.library) } }
          : state,
      ),
    [],
  )

  /** Shows a change at once, then reloads the truth if the server refuses it. */
  const optimistic = useCallback(
    async (change: (library: Library) => Partial<Library>, write: (id: string) => Promise<void>, done?: string) => {
      if (!profileId) return
      patch(profileId, change)
      try {
        await write(profileId)
        if (done) toast(done)
      } catch {
        toast('That change could not be saved. Try again.', 'error')
        const library = await read(profileId)
        setLoaded((state) => (state?.profileId === profileId ? { profileId, library } : state))
      }
    },
    [profileId, patch, read, toast],
  )

  const toggleWatchlist = useCallback(
    async (ref: TitleRef, name: string) => {
      const db = supabase
      if (!db || !profileId) {
        toast('Log in to save titles to My List.')
        return
      }
      if (library?.watchlist.some((row) => sameTitle(row, ref))) {
        await optimistic(
          (l) => ({ watchlist: l.watchlist.filter((row) => !sameTitle(row, ref)) }),
          (id) => removeFrom(db, 'watchlists', id, ref),
          `Removed ${name} from My List`,
        )
      } else {
        await optimistic(
          (l) => ({ watchlist: [{ ...rowKey(ref), created_at: new Date().toISOString() }, ...l.watchlist] }),
          (id) => addToWatchlist(db, id, ref),
          `Added ${name} to My List`,
        )
      }
    },
    [library, optimistic, profileId, toast],
  )

  const rate = useCallback(
    async (ref: TitleRef, rating: 1 | -1) => {
      const db = supabase
      if (!db || !profileId) {
        toast('Log in to rate titles.')
        return
      }
      const others = (l: Library) => l.ratings.filter((row) => !sameTitle(row, ref))
      const clearing = library?.ratings.some((row) => sameTitle(row, ref) && row.rating === rating)
      if (clearing) {
        await optimistic((l) => ({ ratings: others(l) }), (id) => removeFrom(db, 'ratings', id, ref))
      } else {
        await optimistic(
          (l) => ({ ratings: [{ ...rowKey(ref), rating }, ...others(l)] }),
          (id) => setRating(db, id, ref, rating),
        )
      }
    },
    [library, optimistic, profileId, toast],
  )

  const removeProgress = useCallback(
    async (ref: TitleRef, name: string) => {
      const db = supabase
      if (!db) return
      await optimistic(
        (l) => ({ progress: l.progress.filter((row) => !sameTitle(row, ref)) }),
        (id) => removeFrom(db, 'playback_progress', id, ref),
        `Removed ${name} from Continue Watching`,
      )
    },
    [optimistic],
  )

  const savePlayback = useCallback(
    (ref: TitleRef, save: PlaybackSave) => {
      const db = supabase
      if (!db || !profileId) return
      const now = new Date().toISOString()
      const progress = {
        ...rowKey(ref),
        season: save.season,
        episode: save.episode,
        position_seconds: Math.floor(save.position),
        duration_seconds: Math.floor(save.duration),
        updated_at: now,
      }
      const history = {
        ...rowKey(ref),
        id: save.sessionId,
        watched_at: save.startedAt,
        duration_seconds: Math.round(save.watched),
      }
      patch(profileId, (l) => ({
        progress: [
          progress,
          ...l.progress.filter(
            (row) => !(sameTitle(row, ref) && row.season === save.season && row.episode === save.episode),
          ),
        ],
        history:
          history.duration_seconds > 0
            ? [history, ...l.history.filter((row) => row.id !== history.id)]
            : l.history,
      }))
      // One at a time, so a slow early save can never overwrite a later one.
      saveQueue.current = saveQueue.current
        .then(async () => {
          await Promise.all([
            writeProgress(db, profileId, ref, progress),
            history.duration_seconds > 0 ? writeHistory(db, profileId, history) : null,
          ])
        })
        .catch(() => toast('Your place could not be saved. CineVault will keep trying.', 'error'))
    },
    [profileId, patch, toast],
  )

  const value = useMemo<LibraryState>(
    () => ({
      ...(library ?? EMPTY_LIBRARY),
      ready: library !== null,
      canSave: profileId !== null,
      toggleWatchlist,
      rate,
      removeProgress,
      savePlayback,
    }),
    [library, profileId, toggleWatchlist, rate, removeProgress, savePlayback],
  )
  return <LibraryContext value={value}>{children}</LibraryContext>
}
