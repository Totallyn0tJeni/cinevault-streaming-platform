import { SkipForward } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Player, type Snapshot } from '../components/Player'
import { titlePath, watchPath } from '../components/titles'
import { LoadError, Spinner } from '../components/ui'
import { usePageTitle, useQuery } from '../lib/hooks'
import { isFinished, sameTitle } from '../lib/library'
import { getDetails, getEpisodes, TmdbError, type MediaType, type TitleDetails } from '../lib/tmdb'
import { sampleFilmFor } from '../lib/video'
import { useLibrary } from '../state/library'
import NotFound from './NotFound'

function nextEpisode(title: TitleDetails, season: number, episode: number) {
  const current = title.seasons.find((s) => s.number === season)
  if (current && episode < current.episodeCount) return { season, episode: episode + 1 }
  const following = title.seasons.find((s) => s.number > season)
  return following ? { season: following.number, episode: 1 } : null
}

function Theatre({ title, season, episode }: { title: TitleDetails; season: number; episode: number }) {
  const { progress, savePlayback, canSave } = useLibrary()
  const isSeries = title.mediaType === 'tv'
  // Read once: later saves must not move the starting point.
  const [startAt] = useState(() => {
    const row = progress.find((p) => sameTitle(p, title) && p.season === season && p.episode === episode)
    return row && !isFinished(row) ? row.position_seconds : 0
  })
  const [viewing] = useState(() => ({ sessionId: crypto.randomUUID(), startedAt: new Date().toISOString() }))

  const { data: episodes } = useQuery(isSeries ? `episodes:${title.id}:${season}` : null, () =>
    getEpisodes(title.id, season),
  )
  const episodeName = episodes?.find((e) => e.number === episode)?.name
  const onSave = useCallback(
    (snapshot: Snapshot) => savePlayback(title, { ...viewing, ...snapshot, season, episode }),
    [savePlayback, title, viewing, season, episode],
  )
  const following = isSeries ? nextEpisode(title, season, episode) : null

  return (
    <Player
      heading={title.name}
      detail={[
        isSeries ? `Season ${season}, episode ${episode}${episodeName ? `: ${episodeName}` : ''}` : '',
        canSave ? '' : 'Log in to save your place.',
      ]
        .filter(Boolean)
        .join('. ')}
      film={sampleFilmFor(title.id)}
      startAt={startAt}
      backTo={titlePath(title)}
      onSave={onSave}
      next={
        following ? (
          <Link to={watchPath(title, following.season, following.episode)} className="btn-quiet">
            <SkipForward className="size-4" aria-hidden /> Next episode
          </Link>
        ) : (
          <Link to={titlePath(title)} className="btn-quiet">
            Back to details
          </Link>
        )
      }
    />
  )
}

export default function Watch({ mediaType }: { mediaType: MediaType }) {
  const params = useParams()
  const id = Number(params.id)
  const season = mediaType === 'tv' ? Number(params.season) : 0
  const episode = mediaType === 'tv' ? Number(params.episode) : 0
  const valid = [id, season, episode].every((n) => Number.isInteger(n) && n >= 0) && id > 0
  const { ready, canSave } = useLibrary()
  const { data, error, retry } = useQuery(valid ? `${mediaType}:${id}` : null, () => getDetails({ id, mediaType }))
  usePageTitle(data ? `Watching ${data.name}` : '')

  if (!valid || (error instanceof TmdbError && error.status === 404)) return <NotFound />
  if (error) {
    return (
      <main className="gutter pt-28">
        <LoadError error={error} onRetry={retry} />
      </main>
    )
  }
  if (!data || (canSave && !ready)) return <Spinner label="Loading video" />
  return (
    <main>
      <Theatre key={`${id}-${season}-${episode}`} title={data} season={season} episode={episode} />
    </main>
  )
}
