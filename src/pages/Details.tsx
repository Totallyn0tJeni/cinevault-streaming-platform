import { Play, Star, ThumbsDown, ThumbsUp, User } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ListButton, Poster, PosterCard, resumePath, Row, watchPath } from '../components/titles'
import { LoadError, Skeleton } from '../components/ui'
import { formatDate, formatRuntime, plural } from '../lib/format'
import { usePageTitle, useQuery } from '../lib/hooks'
import { isFinished, refKey, sameTitle } from '../lib/library'
import { getDetails, getEpisodes, imageSrcSet, imageUrl, TmdbError, type MediaType, type TitleDetails } from '../lib/tmdb'
import { useLibrary } from '../state/library'
import NotFound from './NotFound'

function RateButtons({ title }: { title: TitleDetails }) {
  const { ratings, rate } = useLibrary()
  const mine = ratings.find((row) => sameTitle(row, title))?.rating
  return (
    <div className="flex gap-2">
      {([1, -1] as const).map((value) => {
        const Icon = value === 1 ? ThumbsUp : ThumbsDown
        return (
          <button
            key={value}
            type="button"
            aria-pressed={mine === value}
            aria-label={value === 1 ? 'I like this' : 'Not for me'}
            onClick={() => void rate(title, value)}
            className={`grid size-11 place-items-center rounded-md ${mine === value ? 'bg-text text-ink' : 'bg-white/12 hover:bg-white/20'}`}
          >
            <Icon className="size-5" aria-hidden />
          </button>
        )
      })}
    </div>
  )
}

function Episodes({ title }: { title: TitleDetails }) {
  const [season, setSeason] = useState(title.seasons[0].number)
  const { progress } = useLibrary()
  const { data, error, retry } = useQuery(`episodes:${title.id}:${season}`, () => getEpisodes(title.id, season))
  return (
    <section aria-label="Episodes" className="gutter py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-xl font-bold">Episodes</h2>
        <select
          aria-label="Season"
          className="field w-52"
          value={season}
          onChange={(event) => setSeason(Number(event.target.value))}
        >
          {title.seasons.map((s) => (
            <option key={s.number} value={s.number}>
              {s.name} ({s.episodeCount})
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !data ? (
        <Skeleton className="h-72" />
      ) : (
        <ol className="grid gap-x-10 lg:grid-cols-2">
          {data.map((episode) => {
            const row = progress.find(
              (p) => sameTitle(p, title) && p.season === season && p.episode === episode.number,
            )
            const percent = row?.duration_seconds ? (row.position_seconds / row.duration_seconds) * 100 : 0
            return (
              <li key={episode.number}>
                <Link
                  to={watchPath(title, season, episode.number)}
                  className="group flex gap-4 rounded-md py-3.5 hover:bg-surface sm:-mx-3 sm:px-3"
                >
                  <div className="relative aspect-video w-32 shrink-0 self-start overflow-hidden rounded bg-raised sm:w-40">
                    {episode.stillPath && (
                      <img src={imageUrl(episode.stillPath, 'w300')} alt="" loading="lazy" className="size-full object-cover" />
                    )}
                    {percent > 0 && (
                      <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                        <div className="h-full bg-accent-bright" style={{ width: `${Math.min(100, percent)}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {episode.number}. {episode.name}
                    </h3>
                    <p className="text-sm text-muted">
                      {[episode.runtime ? formatRuntime(episode.runtime) : '', row && isFinished(row) ? 'Watched' : '']
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">{episode.overview}</p>
                  </div>
                </Link>
              </li>
            )
          })}
        </ol>
      )}
    </section>
  )
}

function DetailView({ title }: { title: TitleDetails }) {
  const { progress } = useLibrary()
  const started = progress.some((row) => sameTitle(row, title) && row.position_seconds > 0)
  const facts = [
    formatDate(title.releaseDate),
    title.runtime ? formatRuntime(title.runtime) : '',
    title.mediaType === 'tv' && title.episodeCount ? plural(title.episodeCount, 'episode') : '',
  ].filter(Boolean)

  return (
    <main>
      <div className="relative">
        <div className="relative h-[46dvh] min-h-72 sm:h-[62dvh]">
          {title.backdropPath && (
            <img
              src={imageUrl(title.backdropPath, 'w1280')}
              srcSet={imageSrcSet(title.backdropPath, ['w780', 'w1280'])}
              sizes="100vw"
              alt=""
              fetchPriority="high"
              className="size-full object-cover object-top"
            />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-ink via-ink/40 to-ink/20" />
        </div>
        <div className="gutter relative -mt-28 flex gap-10 sm:-mt-48">
          <div className="hidden aspect-2/3 w-56 shrink-0 self-start overflow-hidden rounded-md shadow-2xl shadow-black/60 md:block lg:w-64">
            <Poster title={title} sizes="256px" />
          </div>
          <div className="min-w-0 max-w-3xl">
            <h1 className="display text-4xl sm:text-6xl">{title.name}</h1>
            {title.tagline && <p className="mt-3 text-lg text-text/85">{title.tagline}</p>}
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text/85">
              {title.rating > 0 && (
                <span className="flex items-center gap-1.5 font-semibold text-text">
                  <Star className="size-4 fill-current" aria-hidden />
                  <span aria-label={`Rated ${title.rating.toFixed(1)} out of 10`}>{title.rating.toFixed(1)}</span>
                </span>
              )}
              {facts.map((fact) => (
                <span key={fact}>{fact}</span>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to={resumePath(title, progress)} className="btn-light">
                <Play className="size-5 fill-current" aria-hidden /> {started ? 'Resume' : 'Play'}
              </Link>
              <ListButton title={title} />
              <RateButtons title={title} />
            </div>
            {title.overview && <p className="mt-6 max-w-[65ch] leading-relaxed">{title.overview}</p>}
            <ul aria-label="Genres" className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              {title.genres.map((genre) => (
                <li key={genre.id}>
                  <Link
                    to={`/browse/${title.mediaType}?genre=${genre.id}`}
                    className="inline-flex min-h-9 items-center text-muted underline decoration-line underline-offset-4 hover:text-text"
                  >
                    {genre.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {title.mediaType === 'tv' && title.seasons.length > 0 && <Episodes title={title} />}

      {title.cast.length > 0 && (
        <section aria-label="Cast" className="gutter py-8">
          <h2 className="mb-5 text-xl font-bold">Cast</h2>
          <ul className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
            {title.cast.map((person) => (
              <li key={`${person.id}-${person.character}`} className="flex items-center gap-3">
                <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-raised text-muted">
                  {person.photoPath ? (
                    <img src={imageUrl(person.photoPath, 'w185')} alt="" loading="lazy" className="size-full object-cover" />
                  ) : (
                    <User className="size-5" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-semibold">{person.name}</span>
                  <span className="block truncate text-muted">{person.character}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {title.similar.length > 0 && (
        <Row heading="Similar Titles">
          {title.similar.map((similar) => (
            <PosterCard key={refKey(similar)} title={similar} />
          ))}
        </Row>
      )}
    </main>
  )
}

export default function Details({ mediaType }: { mediaType: MediaType }) {
  const id = Number(useParams().id)
  const valid = Number.isInteger(id) && id > 0
  const { data, error, retry } = useQuery(valid ? `${mediaType}:${id}` : null, () => getDetails({ id, mediaType }))
  usePageTitle(data?.name ?? '')

  if (!valid || (error instanceof TmdbError && error.status === 404)) return <NotFound />
  if (error) {
    return (
      <main className="gutter pt-28">
        <h1 className="display text-4xl">This title is not loading</h1>
        <LoadError error={error} onRetry={retry} />
      </main>
    )
  }
  if (!data) {
    return (
      <main role="status" aria-label="Loading title">
        <Skeleton className="h-[46dvh] rounded-none sm:h-[62dvh]" />
        <div className="gutter space-y-4 pt-8">
          <Skeleton className="h-14 max-w-xl" />
          <Skeleton className="h-24 max-w-2xl" />
        </div>
      </main>
    )
  }
  return <DetailView key={refKey(data)} title={data} />
}
