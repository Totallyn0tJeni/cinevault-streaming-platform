import type { HistoryRow } from './library'
import { refKey, refOf } from './library'
import type { Genre, TitleRef } from './tmdb'

export interface Insights {
  totalSeconds: number
  titleCount: number
  genres: { name: string; seconds: number }[]
  titles: { ref: TitleRef; seconds: number }[]
  weeks: { start: Date; seconds: number }[]
}

/** Midnight, local time, on the Monday of the given date's week. */
export function weekStart(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
  return start
}

export function buildInsights(
  history: HistoryRow[],
  genresByTitle: Map<string, Genre[]>,
  now = new Date(),
  weekCount = 8,
): Insights {
  const titles = new Map<string, { ref: TitleRef; seconds: number }>()
  const genres = new Map<string, number>()
  const weeks = Array.from({ length: weekCount }, (_, i) => {
    const start = weekStart(now)
    start.setDate(start.getDate() - 7 * (weekCount - 1 - i))
    return { start, seconds: 0 }
  })

  let totalSeconds = 0
  for (const row of history) {
    const ref = refOf(row)
    const key = refKey(ref)
    totalSeconds += row.duration_seconds
    const entry = titles.get(key) ?? { ref, seconds: 0 }
    entry.seconds += row.duration_seconds
    titles.set(key, entry)
    // A title's time counts in full towards each of its genres.
    for (const genre of genresByTitle.get(key) ?? []) {
      genres.set(genre.name, (genres.get(genre.name) ?? 0) + row.duration_seconds)
    }
    const start = weekStart(new Date(row.watched_at)).getTime()
    const week = weeks.find((w) => w.start.getTime() === start)
    if (week) week.seconds += row.duration_seconds
  }

  const bySeconds = (a: { seconds: number }, b: { seconds: number }) => b.seconds - a.seconds
  return {
    totalSeconds,
    titleCount: titles.size,
    genres: [...genres].map(([name, seconds]) => ({ name, seconds })).sort(bySeconds).slice(0, 5),
    titles: [...titles.values()].sort(bySeconds).slice(0, 5),
    weeks,
  }
}
