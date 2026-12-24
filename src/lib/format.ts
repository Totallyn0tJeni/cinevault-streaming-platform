export const yearOf = (date: string) => date.slice(0, 4)

export function formatDate(date: string) {
  if (!date) return ''
  // TMDB dates have no time zone; noon keeps them on the right day everywhere.
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function formatRuntime(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const rest = Math.round(minutes % 60)
  return hours ? `${hours}h${rest ? ` ${rest}m` : ''}` : `${rest}m`
}

export function formatWatchTime(seconds: number) {
  if (seconds < 60) return seconds > 0 ? 'Under 1m' : '0m'
  return formatRuntime(Math.floor(seconds / 60))
}

export function formatClock(seconds: number) {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = String(total % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
