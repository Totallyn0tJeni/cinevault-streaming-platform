import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { titlePath } from '../components/titles'
import { LoadError, Message, Skeleton } from '../components/ui'
import { formatWatchTime, plural } from '../lib/format'
import { usePageTitle, useTitles } from '../lib/hooks'
import { buildInsights, type Insights as InsightData } from '../lib/insights'
import { recentlyViewed, refKey } from '../lib/library'
import { useLibrary } from '../state/library'

const weekLabel = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

function WeekChart({ weeks }: { weeks: InsightData['weeks'] }) {
  const peak = Math.max(...weeks.map((w) => w.seconds), 1)
  const peakIndex = weeks.findIndex((w) => w.seconds === peak)
  return (
    <section aria-label="Viewing by week" className="mt-14 max-w-4xl">
      <h2 className="text-xl font-bold">Viewing by week</h2>
      <ol className="mt-8 flex h-56 items-end gap-2 border-b border-line sm:gap-4">
        {weeks.map(({ start, seconds }, index) => (
          <li key={start.getTime()} className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
            <button
              type="button"
              aria-label={`Week of ${weekLabel(start)}: ${formatWatchTime(seconds)}`}
              className="flex h-full w-full cursor-default flex-col items-center justify-end"
            >
              <span
                className={`mb-1.5 flex w-0 justify-center text-sm font-semibold whitespace-nowrap ${index === peakIndex ? '' : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'}`}
              >
                {formatWatchTime(seconds)}
              </span>
              <span
                className="w-full max-w-10 rounded-t bg-accent group-hover:bg-accent-bright"
                style={{ height: `${(seconds / peak) * 82}%`, minHeight: seconds ? 3 : 0 }}
              />
            </button>
          </li>
        ))}
      </ol>
      <div aria-hidden className="mt-2 flex gap-2 text-center text-xs text-muted sm:gap-4">
        {weeks.map(({ start }, index) => (
          <span key={start.getTime()} className={`flex-1 ${index % 2 ? '' : 'max-sm:invisible'}`}>
            {weekLabel(start)}
          </span>
        ))}
      </div>
      <details className="mt-5 text-sm">
        <summary className="w-fit cursor-pointer py-2 text-muted hover:text-text">Show as a table</summary>
        <table className="mt-2 w-full max-w-xs text-left">
          <thead className="text-muted">
            <tr>
              <th className="py-1.5 font-medium">Week starting</th>
              <th className="py-1.5 text-right font-medium">Watched</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {weeks.map(({ start, seconds }) => (
              <tr key={start.getTime()}>
                <td className="py-1.5">{weekLabel(start)}</td>
                <td className="py-1.5 text-right">{formatWatchTime(seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}

function Ranking({ heading, items }: { heading: string; items: { key: string; label: ReactNode; seconds: number }[] }) {
  const most = items[0]?.seconds || 1
  return (
    <section aria-label={heading}>
      <h2 className="mb-5 text-xl font-bold">{heading}</h2>
      <ol className="space-y-4">
        {items.map(({ key, label, seconds }) => (
          <li key={key}>
            <div className="flex justify-between gap-4 text-sm">
              <span className="truncate font-medium">{label}</span>
              <span className="shrink-0 text-muted tabular-nums">{formatWatchTime(seconds)}</span>
            </div>
            <div className="mt-1.5 h-1.5" aria-hidden>
              <div className="h-full min-w-1 rounded-r bg-accent" style={{ width: `${(seconds / most) * 100}%` }} />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}

export default function Insights() {
  usePageTitle('Viewing insights')
  const { history, ready } = useLibrary()
  const refs = useMemo(() => recentlyViewed(history, 100), [history])
  const { data: details, error, loading, retry } = useTitles(refs)
  const insights = useMemo(
    () => buildInsights(history, new Map([...(details ?? [])].map(([key, title]) => [key, title.genres]))),
    [history, details],
  )

  let body: ReactNode
  if (!ready || loading) {
    body = (
      <div role="status" aria-label="Loading insights" className="space-y-8">
        <Skeleton className="h-24 max-w-md" />
        <Skeleton className="h-56 max-w-4xl" />
      </div>
    )
  } else if (!history.length) {
    body = (
      <Message
        heading="Nothing watched yet"
        action={
          <Link to="/" className="btn-light">
            Find something to watch
          </Link>
        }
      >
        Your watch time, genres and most-watched titles will appear here.
      </Message>
    )
  } else {
    body = (
      <>
        <p className="display text-6xl sm:text-8xl">{formatWatchTime(insights.totalSeconds)}</p>
        <p className="mt-3 text-muted">watched across {plural(insights.titleCount, 'title')}</p>
        <WeekChart weeks={insights.weeks} />
        {error ? (
          <LoadError error={error} onRetry={retry} />
        ) : (
          <div className="mt-14 grid max-w-4xl gap-12 md:grid-cols-2">
            <Ranking
              heading="Favourite genres"
              items={insights.genres.map(({ name, seconds }) => ({ key: name, label: name, seconds }))}
            />
            <Ranking
              heading="Most watched"
              items={insights.titles.map(({ ref, seconds }) => ({
                key: refKey(ref),
                label: (
                  <Link to={titlePath(ref)} className="hover:underline">
                    {details?.get(refKey(ref))?.name ?? 'Unavailable title'}
                  </Link>
                ),
                seconds,
              }))}
            />
          </div>
        )}
      </>
    )
  }
  return (
    <main className="gutter pt-28">
      <h1 className="display mb-8 text-4xl sm:text-5xl">Viewing insights</h1>
      {body}
    </main>
  )
}
