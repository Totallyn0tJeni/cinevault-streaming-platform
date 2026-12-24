import type { Library } from './library'
import { refKey, refOf } from './library'
import type { Title } from './tmdb'

/** TMDB gives series their own combined genres. Split them so films and series compare. */
const TV_GENRES: Record<number, number[]> = {
  10759: [28, 12], // Action & Adventure
  10765: [878, 14], // Sci-Fi & Fantasy
  10768: [10752], // War & Politics
}

export const normaliseGenres = (ids: number[]) => [...new Set(ids.flatMap((id) => TV_GENRES[id] ?? [id]))]

const WEIGHTS = { watched: 1, listed: 1.5, liked: 3, disliked: -3 }
const HALF_LIFE_DAYS = 45

/** How much a profile leans towards each genre, from what it watched, saved and rated. */
export function tasteFrom(
  library: Library,
  genresByTitle: Map<string, number[]>,
  now = Date.now(),
): Map<number, number> {
  const taste = new Map<number, number>()
  const add = (key: string, weight: number) => {
    const genres = normaliseGenres(genresByTitle.get(key) ?? [])
    // Share the weight out, so a title with six genres counts no more than one with two.
    for (const id of genres) taste.set(id, (taste.get(id) ?? 0) + weight / genres.length)
  }

  // Count each title once, at its most recent viewing.
  const lastWatched = new Map<string, number>()
  for (const row of library.history) {
    const key = refKey(refOf(row))
    lastWatched.set(key, Math.max(lastWatched.get(key) ?? 0, Date.parse(row.watched_at)))
  }
  for (const [key, time] of lastWatched) {
    const days = Math.max(0, (now - time) / 86_400_000)
    add(key, WEIGHTS.watched * 0.5 ** (days / HALF_LIFE_DAYS))
  }
  for (const row of library.watchlist) add(refKey(refOf(row)), WEIGHTS.listed)
  for (const row of library.ratings) {
    add(refKey(refOf(row)), row.rating > 0 ? WEIGHTS.liked : WEIGHTS.disliked)
  }
  return taste
}

export const topGenres = (taste: Map<number, number>, count: number) =>
  [...taste]
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, count)
    .map(([id]) => id)

/** Ranks candidates by genre fit, using the audience score only to separate close calls. */
export function recommend(
  candidates: Title[],
  taste: Map<number, number>,
  exclude: Set<string>,
  limit = 20,
): Title[] {
  const strongest = Math.max(0, ...taste.values())
  if (strongest === 0) return []

  const unique = new Map<string, Title>()
  for (const title of candidates) {
    if (!exclude.has(refKey(title))) unique.set(refKey(title), title)
  }
  return [...unique.values()]
    .map((title) => {
      const genres = normaliseGenres(title.genreIds)
      const fit = genres.reduce((sum, id) => sum + (taste.get(id) ?? 0), 0)
      return { title, fit: genres.length ? fit / strongest / Math.sqrt(genres.length) : 0 }
    })
    .filter(({ fit }) => fit > 0)
    .sort((a, b) => b.fit + b.title.rating / 50 - (a.fit + a.title.rating / 50))
    .slice(0, limit)
    .map(({ title }) => title)
}
