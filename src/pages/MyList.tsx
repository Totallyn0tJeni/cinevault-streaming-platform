import { useMemo } from 'react'
import { Link } from 'react-router'
import { GridSkeleton, TitleGrid } from '../components/titles'
import { LoadError, Message } from '../components/ui'
import { usePageTitle, useTitles } from '../lib/hooks'
import { refKey, refOf } from '../lib/library'
import { useLibrary } from '../state/library'

export default function MyList() {
  usePageTitle('My List')
  const { watchlist, ready } = useLibrary()
  const refs = useMemo(() => watchlist.map(refOf), [watchlist])
  const { data, stale, error, retry } = useTitles(refs)
  const loaded = data ?? stale

  return (
    <main className="gutter pt-28">
      <h1 className="display mb-8 text-4xl sm:text-5xl">My List</h1>
      {ready && !refs.length ? (
        <Message
          heading="Nothing saved yet"
          action={
            <Link to="/browse/movie" className="btn-light">
              Browse films
            </Link>
          }
        >
          Choose “Add to My List” on any film or series to keep it here.
        </Message>
      ) : error ? (
        <LoadError error={error} onRetry={retry} />
      ) : !ready || !loaded ? (
        <GridSkeleton />
      ) : (
        <TitleGrid titles={refs.flatMap((ref) => loaded.get(refKey(ref)) ?? [])} />
      )}
    </main>
  )
}
