import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { GridSkeleton, TitleGrid } from '../components/titles'
import { LoadError, Message } from '../components/ui'
import { usePageTitle, useQuery } from '../lib/hooks'
import { refKey } from '../lib/library'
import { discover, getGenres, type MediaType } from '../lib/tmdb'

function Results({ mediaType, genre }: { mediaType: MediaType; genre: string }) {
  const [pages, setPages] = useState(1)
  // Earlier pages come straight from the request cache.
  const { data, stale, error, loading, retry } = useQuery(`${mediaType}:${genre}:${pages}`, () =>
    Promise.all(Array.from({ length: pages }, (_, i) => discover(mediaType, { genres: genre, page: i + 1 }))),
  )
  const loaded = data ?? stale
  if (error) return <LoadError error={error} onRetry={retry} />
  if (!loaded) return <GridSkeleton />

  // Popularity shifts between requests, so one title can appear on two pages.
  const titles = [...new Map(loaded.flatMap((p) => p.titles).map((t) => [refKey(t), t])).values()]
  if (!titles.length) return <Message heading="Nothing here yet">Try another genre.</Message>
  return (
    <>
      <TitleGrid titles={titles} />
      {pages < loaded[0].totalPages && (
        <div className="mt-10 flex justify-center">
          <button type="button" className="btn-quiet" disabled={loading} onClick={() => setPages(pages + 1)}>
            {loading ? 'Loading more' : 'Show more'}
          </button>
        </div>
      )}
    </>
  )
}

export default function Browse({ mediaType }: { mediaType: MediaType }) {
  const [params, setParams] = useSearchParams()
  const genre = params.get('genre') ?? ''
  const { data: genres } = useQuery(`genres:${mediaType}`, () => getGenres(mediaType))
  const heading = mediaType === 'movie' ? 'Films' : 'Series'
  const genreName = genres?.find((g) => String(g.id) === genre)?.name
  usePageTitle(genreName ? `${genreName} ${heading.toLowerCase()}` : heading)

  return (
    <main className="gutter pt-28">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="display text-4xl sm:text-5xl">{heading}</h1>
        <label className="flex items-center gap-3 text-sm text-muted">
          Genre
          <select
            className="field w-52"
            value={genre}
            onChange={(event) => setParams(event.target.value ? { genre: event.target.value } : {})}
          >
            <option value="">All genres</option>
            {genres?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Results key={genre} mediaType={mediaType} genre={genre} />
    </main>
  )
}
