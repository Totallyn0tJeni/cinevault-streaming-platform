import { m } from 'framer-motion'
import { Info, Play } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router'
import { ContinueCard, LazyRow, PosterCard, resumePath, Row, titlePath } from '../components/titles'
import { LoadError, Skeleton } from '../components/ui'
import { yearOf } from '../lib/format'
import { usePageTitle, useQuery, useTitles } from '../lib/hooks'
import { continueWatching, recentlyViewed, refKey, refOf } from '../lib/library'
import { recommend, tasteFrom, topGenres } from '../lib/recommendations'
import { discover, imageSrcSet, imageUrl, ROWS, type Title, type TitleRef } from '../lib/tmdb'
import { useLibrary } from '../state/library'

function Hero() {
  const { progress } = useLibrary()
  const { data, error, retry } = useQuery('trending', ROWS[0].load)
  const title = data?.titles.find((t) => t.backdropPath && t.overview) ?? data?.titles[0]

  if (error) {
    return (
      <div className="gutter pt-28 pb-6">
        <h1 className="display text-4xl">Titles are not loading</h1>
        <LoadError error={error} onRetry={retry} />
      </div>
    )
  }
  if (!title) {
    return (
      <div className="gutter flex h-[72dvh] min-h-110 flex-col justify-end gap-4 pb-12" role="status" aria-label="Loading featured title">
        <Skeleton className="h-14 w-full max-w-xl" />
        <Skeleton className="h-20 w-full max-w-lg" />
        <Skeleton className="h-11 w-64" />
      </div>
    )
  }
  return (
    <section aria-label="Featured title" className="relative flex h-[78dvh] max-h-[860px] min-h-110 items-end">
      {title.backdropPath && (
        <img
          src={imageUrl(title.backdropPath, 'w1280')}
          srcSet={imageSrcSet(title.backdropPath, ['w780', 'w1280'])}
          sizes="100vw"
          alt=""
          fetchPriority="high"
          className="absolute inset-0 size-full object-cover object-top"
        />
      )}
      {/* Scrims keep the text readable over any backdrop. */}
      <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/45 to-ink/10" />
      <m.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="gutter relative w-full pb-8 sm:pb-12"
      >
        <h1 className="display max-w-4xl text-4xl sm:text-6xl lg:text-7xl">{title.name}</h1>
        <p className="mt-4 line-clamp-3 max-w-xl text-base leading-relaxed text-text/85">{title.overview}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link to={resumePath(title, progress)} className="btn-light">
            <Play className="size-5 fill-current" aria-hidden /> Play
          </Link>
          <Link to={titlePath(title)} className="btn-quiet">
            <Info className="size-5" aria-hidden /> More Info
          </Link>
          <span className="text-sm text-text/85">
            {[yearOf(title.releaseDate), title.rating ? `${title.rating.toFixed(1)} out of 10` : ''].filter(Boolean).join(', ')}
          </span>
        </div>
      </m.div>
    </section>
  )
}

function ContinueRow() {
  const { progress } = useLibrary()
  const rows = useMemo(() => continueWatching(progress).slice(0, 12), [progress])
  const { data, stale } = useTitles(rows.map(refOf))
  const titles = data ?? stale
  const cards = rows.flatMap((row) => {
    const title = titles?.get(refKey(refOf(row)))
    return title ? [<ContinueCard key={refKey(title)} title={title} row={row} />] : []
  })
  return cards.length ? (
    <Row heading="Continue Watching" shape="wide">
      {cards}
    </Row>
  ) : null
}

function RecentRow() {
  const { history } = useLibrary()
  const refs = useMemo(() => recentlyViewed(history, 12), [history])
  const { data } = useTitles(refs)
  const titles = refs.flatMap((ref) => data?.get(refKey(ref)) ?? [])
  return titles.length ? (
    <Row heading="Recently Viewed">
      {titles.map((title) => (
        <PosterCard key={refKey(title)} title={title} />
      ))}
    </Row>
  ) : null
}

/** Science fiction and fantasy, and action, are combined genres for series. */
const TV_GENRE: Record<number, number> = { 28: 10759, 12: 10759, 878: 10765, 14: 10765, 10752: 10768 }

function RecommendedRow() {
  const library = useLibrary()
  const { history, watchlist, ratings } = library
  const refs = useMemo(() => {
    const all = new Map<string, TitleRef>()
    for (const row of [...ratings, ...watchlist, ...history]) all.set(refKey(refOf(row)), refOf(row))
    return [...all.values()].slice(0, 40)
  }, [history, watchlist, ratings])
  const { data: details } = useTitles(refs)

  const taste = useMemo(() => {
    if (!details) return null
    const genres = new Map([...details].map(([key, title]) => [key, title.genreIds]))
    return tasteFrom({ history, watchlist, ratings, progress: [] }, genres)
  }, [details, history, watchlist, ratings])

  const genres = taste ? topGenres(taste, 2) : []
  const { data: pages } = useQuery(genres.length ? genres.join() : null, () =>
    Promise.all(
      genres.flatMap((id) => [
        discover('movie', { genres: String(id) }),
        discover('tv', { genres: String(TV_GENRE[id] ?? id) }),
      ]),
    ),
  )
  const picks: Title[] =
    taste && pages
      ? recommend(pages.flatMap((page) => page.titles), taste, new Set(refs.map(refKey)))
      : []
  return picks.length ? (
    <Row heading="Recommended for You">
      {picks.map((title) => (
        <PosterCard key={refKey(title)} title={title} />
      ))}
    </Row>
  ) : null
}

export default function Home() {
  usePageTitle('')
  return (
    <main>
      <Hero />
      <div className="relative">
        <ContinueRow />
        <LazyRow {...ROWS[0]} />
        <RecommendedRow />
        {ROWS.slice(1, 4).map((row) => (
          <LazyRow key={row.id} {...row} />
        ))}
        <RecentRow />
        {ROWS.slice(4).map((row) => (
          <LazyRow key={row.id} {...row} />
        ))}
      </div>
    </main>
  )
}
