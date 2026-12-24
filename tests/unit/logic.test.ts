import { describe, expect, it, vi } from 'vitest'
import { RequestCache } from '../../src/lib/cache'
import { formatClock, formatRuntime, formatWatchTime } from '../../src/lib/format'
import { buildInsights, weekStart } from '../../src/lib/insights'
import { continueWatching, EMPTY_LIBRARY, recentlyViewed, type HistoryRow, type ProgressRow } from '../../src/lib/library'
import { recommend, tasteFrom, topGenres } from '../../src/lib/recommendations'
import type { Title } from '../../src/lib/tmdb'

const NOW = Date.parse('2026-12-23T12:00:00Z')
const history = (id: number, watched_at: string, duration_seconds = 60): HistoryRow => ({
  id: `${id}-${watched_at}`,
  tmdb_id: id,
  media_type: 'movie',
  watched_at,
  duration_seconds,
})
const title = (id: number, genreIds: number[], rating = 7, mediaType: Title['mediaType'] = 'movie'): Title => ({
  id, genreIds, rating, mediaType, name: `Title ${id}`, overview: '', posterPath: null, backdropPath: null, releaseDate: '',
})

describe('RequestCache', () => {
  it('shares one request between simultaneous callers and expires it', async () => {
    vi.useFakeTimers()
    const cache = new RequestCache(1000)
    const load = vi.fn(async () => 'data')
    await Promise.all([cache.get('a', load), cache.get('a', load)])
    expect(load).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1001)
    await cache.get('a', load)
    expect(load).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('does not remember failures', async () => {
    const cache = new RequestCache(1000)
    await expect(cache.get('a', () => Promise.reject(new Error('down')))).rejects.toThrow('down')
    await expect(cache.get('a', async () => 'back')).resolves.toBe('back')
  })

  it('drops the oldest entry when full', async () => {
    const cache = new RequestCache(1000, 1)
    const load = vi.fn(async () => 1)
    await cache.get('a', load)
    await cache.get('b', load)
    await cache.get('a', load)
    expect(load).toHaveBeenCalledTimes(3)
  })
})

describe('formatting', () => {
  it('formats clocks, runtimes and watch time', () => {
    expect([formatClock(0), formatClock(65.9), formatClock(3725), formatClock(NaN)]).toEqual(['0:00', '1:05', '1:02:05', '0:00'])
    expect([formatRuntime(45), formatRuntime(120), formatRuntime(134)]).toEqual(['45m', '2h', '2h 14m'])
    expect([formatWatchTime(0), formatWatchTime(20), formatWatchTime(3700)]).toEqual(['0m', 'Under 1m', '1h 1m'])
  })
})

describe('library selectors', () => {
  const progress = (id: number, position: number, updated: string, episode = 0): ProgressRow => ({
    tmdb_id: id,
    media_type: episode ? 'tv' : 'movie',
    season: episode ? 1 : 0,
    episode,
    position_seconds: position,
    duration_seconds: 100,
    updated_at: updated,
  })

  it('lists unfinished titles once, newest first', () => {
    const rows = continueWatching([
      progress(1, 50, '2026-01-01'),
      progress(2, 96, '2026-01-05'),
      progress(3, 10, '2026-01-02', 1),
      progress(3, 20, '2026-01-04', 2),
      progress(4, 0, '2026-01-06'),
    ])
    expect(rows.map((r) => [r.tmdb_id, r.episode])).toEqual([[3, 2], [1, 0]])
  })

  it('removes repeats from recently viewed', () => {
    const refs = recentlyViewed([history(1, '2026-01-01'), history(2, '2026-01-02'), history(1, '2026-01-03')])
    expect(refs.map((r) => r.id)).toEqual([1, 2])
  })
})

describe('recommendations', () => {
  const key = (id: number) => `movie-${id}`
  const row = (id: number) => ({ tmdb_id: id, media_type: 'movie' as const })

  it('weighs likes over watchlist entries over views, and dislikes against', () => {
    const taste = tasteFrom(
      {
        ...EMPTY_LIBRARY,
        history: [history(1, new Date(NOW).toISOString())],
        watchlist: [{ ...row(2), created_at: '' }],
        ratings: [{ ...row(3), rating: 1 }, { ...row(4), rating: -1 }],
      },
      new Map([[key(1), [28]], [key(2), [35]], [key(3), [878]], [key(4), [18]]]),
      NOW,
    )
    expect(topGenres(taste, 5)).toEqual([878, 35, 28])
    expect(taste.get(18)).toBe(-3)
  })

  it('fades old viewing and counts repeat viewing once', () => {
    const recent = new Date(NOW).toISOString()
    const old = new Date(NOW - 45 * 86_400_000).toISOString()
    const taste = tasteFrom(
      { ...EMPTY_LIBRARY, history: [history(1, recent), history(1, recent, 5), history(2, old)] },
      new Map([[key(1), [28]], [key(2), [35]]]),
      NOW,
    )
    expect(taste.get(28)).toBeCloseTo(1)
    expect(taste.get(35)).toBeCloseTo(0.5)
  })

  it('ranks by fit, leaves out known titles, and matches series genres to films', () => {
    const taste = new Map([[878, 3], [18, -2], [35, 0.5]])
    const picks = recommend(
      [title(1, [35], 9.9), title(2, [878]), title(3, [18], 10), title(4, [878]), title(5, [10765], 5, 'tv')],
      taste,
      new Set([key(4)]),
    )
    expect(picks.map((t) => t.id)).toEqual([2, 5, 1])
  })

  it('returns nothing without a positive signal', () => {
    expect(recommend([title(1, [28])], new Map(), new Set())).toEqual([])
    expect(recommend([title(1, [28])], new Map([[28, -1]]), new Set())).toEqual([])
  })
})

describe('insights', () => {
  it('starts weeks on Monday', () => {
    expect(weekStart(new Date(2026, 11, 27, 23)).getDate()).toBe(21) // Sunday
    expect(weekStart(new Date(2026, 11, 21, 0)).getDate()).toBe(21) // Monday
  })

  it('totals time by title, genre and week', () => {
    const now = new Date(2026, 11, 23, 12)
    const result = buildInsights(
      [
        history(1, now.toISOString(), 100),
        history(1, new Date(2026, 11, 16, 12).toISOString(), 50),
        history(2, now.toISOString(), 200),
        history(2, new Date(2026, 0, 1).toISOString(), 7),
      ],
      new Map([['movie-1', [{ id: 1, name: 'Drama' }, { id: 2, name: 'Comedy' }]], ['movie-2', [{ id: 1, name: 'Drama' }]]]),
      now,
      3,
    )
    expect(result.totalSeconds).toBe(357)
    expect(result.titles.map((t) => [t.ref.id, t.seconds])).toEqual([[2, 207], [1, 150]])
    expect(result.genres).toEqual([{ name: 'Drama', seconds: 357 }, { name: 'Comedy', seconds: 150 }])
    expect(result.weeks.map((w) => w.seconds)).toEqual([0, 50, 300])
  })
})
