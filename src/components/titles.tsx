import { m, useInView } from 'framer-motion'
import { Check, ChevronLeft, ChevronRight, Film, Play, Plus, X } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { yearOf } from '../lib/format'
import { useQuery } from '../lib/hooks'
import { refKey, sameTitle, type ProgressRow } from '../lib/library'
import { imageSrcSet, imageUrl, type Page, type Title, type TitleRef } from '../lib/tmdb'
import { useLibrary } from '../state/library'
import { LoadError, Skeleton } from './ui'

export const titlePath = (ref: TitleRef) => `/${ref.mediaType}/${ref.id}`

export const watchPath = (ref: TitleRef, season = 1, episode = 1) =>
  ref.mediaType === 'tv' ? `/watch/tv/${ref.id}/${season}/${episode}` : `/watch/movie/${ref.id}`

/** Where Play should go: the episode in progress, or the beginning. */
export function resumePath(ref: TitleRef, progress: ProgressRow[]) {
  const last = progress
    .filter((row) => sameTitle(row, ref))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0]
  return watchPath(ref, last?.season || 1, last?.episode || 1)
}

export function Poster({ title, sizes }: { title: Pick<Title, 'name' | 'posterPath'>; sizes: string }) {
  if (!title.posterPath) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-3 bg-raised p-3 text-center text-sm text-muted">
        <Film className="size-6" aria-hidden />
        {title.name}
      </div>
    )
  }
  return (
    <img
      src={imageUrl(title.posterPath, 'w342')}
      srcSet={imageSrcSet(title.posterPath, ['w185', 'w342', 'w500'])}
      sizes={sizes}
      alt=""
      width={342}
      height={513}
      loading="lazy"
      decoding="async"
      className="size-full bg-raised object-cover"
    />
  )
}

export function ListButton({ title, compact = false }: { title: Title; compact?: boolean }) {
  const { watchlist, toggleWatchlist } = useLibrary()
  const listed = watchlist.some((row) => sameTitle(row, title))
  const Icon = listed ? Check : Plus
  const label = listed ? 'Remove from My List' : 'Add to My List'
  return (
    <button
      type="button"
      aria-label={compact ? `${label}: ${title.name}` : undefined}
      onClick={() => void toggleWatchlist(title, title.name)}
      className={
        compact
          ? 'grid size-10 place-items-center rounded-full bg-ink/85 text-text hover:bg-text hover:text-ink'
          : 'btn-quiet'
      }
    >
      <Icon className="size-5" aria-hidden />
      {!compact && label}
    </button>
  )
}

export function PosterCard({ title }: { title: Title }) {
  const year = yearOf(title.releaseDate)
  return (
    <m.article
      className="group relative"
      initial="rest"
      whileHover="hover"
      animate="rest"
      variants={{ rest: { y: 0 }, hover: { y: -6 } }}
      transition={{ type: 'spring', stiffness: 400, damping: 28 }}
    >
      <Link to={titlePath(title)} className="block rounded-md">
        <div className="aspect-2/3 overflow-hidden rounded-md">
          <m.div className="size-full" variants={{ rest: { scale: 1 }, hover: { scale: 1.05 } }}>
            <Poster title={title} sizes="(min-width: 1024px) 200px, (min-width: 640px) 170px, 40vw" />
          </m.div>
        </div>
        <h3 className="mt-2.5 truncate text-sm font-semibold">{title.name}</h3>
        <p className="text-sm text-muted">
          {[year, title.mediaType === 'tv' ? 'Series' : 'Film'].filter(Boolean).join(', ')}
        </p>
      </Link>
      {/* Touch screens have no hover; there the same control is on the detail page. */}
      <div className="absolute top-2 right-2 hidden opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 pointer-fine:block">
        <ListButton title={title} compact />
      </div>
    </m.article>
  )
}

export function ContinueCard({ title, row }: { title: Title; row: ProgressRow }) {
  const { removeProgress } = useLibrary()
  const image = title.backdropPath ?? title.posterPath
  const percent = Math.round((row.position_seconds / row.duration_seconds) * 100)
  return (
    <article className="group relative">
      <Link to={watchPath(title, row.season, row.episode)} className="block rounded-md">
        <div className="relative aspect-video overflow-hidden rounded-md bg-raised">
          {image && (
            <img
              src={imageUrl(image, 'w500')}
              alt=""
              loading="lazy"
              decoding="async"
              className="size-full object-cover transition-opacity group-hover:opacity-70"
            />
          )}
          <span className="absolute inset-0 grid place-items-center">
            <span className="grid size-12 place-items-center rounded-full bg-ink/80">
              <Play className="size-5 fill-current" aria-hidden />
            </span>
          </span>
          <div
            role="progressbar"
            aria-label={`Watched ${title.name}`}
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="absolute inset-x-0 bottom-0 h-1 bg-white/25"
          >
            <div className="h-full bg-accent-bright" style={{ width: `${percent}%` }} />
          </div>
        </div>
        <h3 className="mt-2.5 truncate text-sm font-semibold">{title.name}</h3>
        <p className="text-sm text-muted">
          {title.mediaType === 'tv' ? `Season ${row.season}, episode ${row.episode}` : `${percent}% watched`}
        </p>
      </Link>
      <button
        type="button"
        onClick={() => void removeProgress(title, title.name)}
        aria-label={`Remove ${title.name} from Continue Watching`}
        className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-ink/85 hover:bg-text hover:text-ink"
      >
        <X className="size-4" aria-hidden />
      </button>
    </article>
  )
}

const CARD_WIDTH = {
  poster: 'w-[38vw] max-w-44 sm:w-40 lg:w-48',
  wide: 'w-[70vw] max-w-72 sm:w-72',
}

export function Row({
  heading,
  children,
  shape = 'poster',
}: {
  heading: string
  children: ReactNode[]
  shape?: keyof typeof CARD_WIDTH
}) {
  const track = useRef<HTMLUListElement>(null)
  const scroll = (direction: 1 | -1) =>
    track.current?.scrollBy({ left: direction * track.current.clientWidth * 0.85, behavior: 'smooth' })
  return (
    <section aria-label={heading} className="py-5">
      <div className="gutter flex items-end justify-between">
        <h2 className="text-lg font-bold sm:text-xl">{heading}</h2>
        <div className="hidden gap-1 pointer-fine:flex">
          <button type="button" className="scroll-button" onClick={() => scroll(-1)} aria-label={`Scroll ${heading} back`}>
            <ChevronLeft aria-hidden />
          </button>
          <button type="button" className="scroll-button" onClick={() => scroll(1)} aria-label={`Scroll ${heading} forward`}>
            <ChevronRight aria-hidden />
          </button>
        </div>
      </div>
      <ul
        ref={track}
        className="gutter no-scrollbar flex snap-x scroll-px-[clamp(1rem,4vw,3.5rem)] gap-3 overflow-x-auto pt-3 pb-2 sm:gap-4"
      >
        {children.map((child, index) => (
          // Children carry their own keys; the wrapper only sets the width.
          <li key={(child as { key?: string } | null)?.key ?? index} className={`shrink-0 snap-start ${CARD_WIDTH[shape]}`}>
            {child}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function RowSkeleton({ heading }: { heading: string }) {
  return (
    <section aria-label={heading} aria-busy="true" className="py-5">
      <h2 className="gutter text-lg font-bold sm:text-xl">{heading}</h2>
      <div className="gutter flex gap-3 overflow-hidden pt-3 pb-2 sm:gap-4">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className={`shrink-0 ${CARD_WIDTH.poster}`}>
            <Skeleton className="aspect-2/3" />
            <Skeleton className="mt-2.5 h-4 w-3/4" />
            <Skeleton className="mt-1.5 h-4 w-1/3" />
          </div>
        ))}
      </div>
    </section>
  )
}

/** Requests its titles only when it is about to scroll into view. */
export function LazyRow({ id, heading, load }: { id: string; heading: string; load: () => Promise<Page> }) {
  const holder = useRef<HTMLDivElement>(null)
  const near = useInView(holder, { once: true, margin: '400px 0px' })
  const { data, error, retry } = useQuery(near ? id : null, load)
  return (
    <div ref={holder}>
      {error ? (
        <section aria-label={heading} className="gutter py-5">
          <h2 className="text-lg font-bold sm:text-xl">{heading}</h2>
          <LoadError error={error} onRetry={retry} />
        </section>
      ) : !data ? (
        <RowSkeleton heading={heading} />
      ) : data.titles.length ? (
        <Row heading={heading}>
          {data.titles.map((title) => (
            <PosterCard key={refKey(title)} title={title} />
          ))}
        </Row>
      ) : null}
    </div>
  )
}

export const GRID = 'grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] sm:gap-x-4'

export const TitleGrid = ({ titles }: { titles: Title[] }) => (
  <ul className={GRID}>
    {titles.map((title) => (
      <li key={refKey(title)}>
        <PosterCard title={title} />
      </li>
    ))}
  </ul>
)

export const GridSkeleton = () => (
  <div className={GRID} role="status" aria-label="Loading titles">
    {Array.from({ length: 12 }, (_, i) => (
      <div key={i}>
        <Skeleton className="aspect-2/3" />
        <Skeleton className="mt-2.5 h-4 w-3/4" />
      </div>
    ))}
  </div>
)
