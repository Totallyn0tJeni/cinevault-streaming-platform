import { config } from './config'

export interface SampleFilm {
  name: string
  credit: string
  /** Tried in order; the player moves on when one fails to load. */
  sources: string[]
}

const FILMS: SampleFilm[] = [
  {
    name: 'Big Buck Bunny',
    credit: 'Blender Foundation, CC BY 3.0',
    sources: [
      'https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c0/Big_Buck_Bunny_4K.webm/Big_Buck_Bunny_4K.webm.720p.vp9.webm',
      'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
    ],
  },
  {
    name: 'Sintel',
    credit: 'Blender Foundation, CC BY 3.0',
    sources: [
      'https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f1/Sintel_movie_4K.webm/Sintel_movie_4K.webm.720p.vp9.webm',
      'https://media.w3.org/2010/05/sintel/trailer.mp4',
    ],
  },
]

/** TMDB has metadata only, so every title plays one of these open films. */
export function sampleFilmFor(tmdbId: number): SampleFilm {
  const film = FILMS[tmdbId % FILMS.length]
  return config.sampleVideoUrl ? { ...film, sources: [config.sampleVideoUrl] } : film
}
