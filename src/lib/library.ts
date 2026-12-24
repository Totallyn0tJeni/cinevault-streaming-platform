import type { SupabaseClient } from '@supabase/supabase-js'
import type { MediaType, TitleRef } from './tmdb'

export interface Profile {
  id: string
  name: string
  avatar: string
  created_at: string
}

interface TitleRow {
  tmdb_id: number
  media_type: MediaType
}
export interface WatchlistRow extends TitleRow {
  created_at: string
}
export interface HistoryRow extends TitleRow {
  id: string
  watched_at: string
  duration_seconds: number
}
export interface ProgressRow extends TitleRow {
  season: number
  episode: number
  position_seconds: number
  duration_seconds: number
  updated_at: string
}
export interface RatingRow extends TitleRow {
  rating: number
}

export interface Library {
  watchlist: WatchlistRow[]
  history: HistoryRow[]
  progress: ProgressRow[]
  ratings: RatingRow[]
}

export const EMPTY_LIBRARY: Library = { watchlist: [], history: [], progress: [], ratings: [] }

export const sameTitle = (row: TitleRow, ref: TitleRef) =>
  row.tmdb_id === ref.id && row.media_type === ref.mediaType

export const refOf = (row: TitleRow): TitleRef => ({ id: row.tmdb_id, mediaType: row.media_type })

export const refKey = (ref: TitleRef) => `${ref.mediaType}-${ref.id}`

/** The last few percent are credits; treat them as finished. */
export const isFinished = (row: Pick<ProgressRow, 'position_seconds' | 'duration_seconds'>) =>
  row.duration_seconds > 0 && row.position_seconds >= row.duration_seconds * 0.95

/** One entry per title, newest first, skipping anything already finished. */
export function continueWatching(progress: ProgressRow[]): ProgressRow[] {
  const newest = new Map<string, ProgressRow>()
  for (const row of [...progress].sort((a, b) => b.updated_at.localeCompare(a.updated_at))) {
    const key = refKey(refOf(row))
    if (!newest.has(key)) newest.set(key, row)
  }
  return [...newest.values()].filter((row) => row.position_seconds > 0 && !isFinished(row))
}

/** Titles in the order they were last watched, without repeats. */
export function recentlyViewed(history: HistoryRow[], limit = 20): TitleRef[] {
  const seen = new Map<string, TitleRef>()
  for (const row of [...history].sort((a, b) => b.watched_at.localeCompare(a.watched_at))) {
    const ref = refOf(row)
    if (!seen.has(refKey(ref))) seen.set(refKey(ref), ref)
  }
  return [...seen.values()].slice(0, limit)
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

export async function fetchLibrary(db: SupabaseClient, profileId: string): Promise<Library> {
  const from = (table: string) => db.from(table).select('*').eq('profile_id', profileId)
  const [watchlist, history, progress, ratings] = await Promise.all([
    from('watchlists').order('created_at', { ascending: false }),
    from('watch_history').order('watched_at', { ascending: false }).limit(1000),
    from('playback_progress').order('updated_at', { ascending: false }).limit(500),
    from('ratings').order('created_at', { ascending: false }),
  ])
  return {
    watchlist: unwrap(watchlist),
    history: unwrap(history),
    progress: unwrap(progress),
    ratings: unwrap(ratings),
  }
}

const key = (profileId: string, ref: TitleRef) => ({
  profile_id: profileId,
  tmdb_id: ref.id,
  media_type: ref.mediaType,
})

export async function addToWatchlist(db: SupabaseClient, profileId: string, ref: TitleRef) {
  unwrap(
    await db
      .from('watchlists')
      .upsert(key(profileId, ref), { onConflict: 'profile_id,tmdb_id,media_type', ignoreDuplicates: true }),
  )
}

export async function removeFrom(
  db: SupabaseClient,
  table: 'watchlists' | 'playback_progress' | 'ratings',
  profileId: string,
  ref: TitleRef,
) {
  unwrap(await db.from(table).delete().match(key(profileId, ref)))
}

export async function setRating(db: SupabaseClient, profileId: string, ref: TitleRef, rating: number) {
  unwrap(
    await db
      .from('ratings')
      .upsert({ ...key(profileId, ref), rating }, { onConflict: 'profile_id,tmdb_id,media_type' }),
  )
}

export async function writeProgress(
  db: SupabaseClient,
  profileId: string,
  ref: TitleRef,
  row: ProgressRow,
) {
  unwrap(
    await db.from('playback_progress').upsert(
      {
        ...key(profileId, ref),
        season: row.season,
        episode: row.episode,
        position_seconds: row.position_seconds,
        duration_seconds: row.duration_seconds,
        updated_at: row.updated_at,
      },
      { onConflict: 'profile_id,tmdb_id,media_type,season,episode' },
    ),
  )
}

/** The viewing session's id is made in the browser, so repeat saves update one row. */
export async function writeHistory(db: SupabaseClient, profileId: string, row: HistoryRow) {
  unwrap(
    await db.from('watch_history').upsert({
      id: row.id,
      ...key(profileId, refOf(row)),
      watched_at: row.watched_at,
      duration_seconds: row.duration_seconds,
    }),
  )
}
