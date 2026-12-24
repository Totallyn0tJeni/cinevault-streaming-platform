import { RequestCache } from './cache'
import { config } from './config'

export type MediaType = 'movie' | 'tv'

export interface TitleRef {
  id: number
  mediaType: MediaType
}

export interface Title extends TitleRef {
  name: string
  overview: string
  posterPath: string | null
  backdropPath: string | null
  releaseDate: string
  rating: number
  genreIds: number[]
}

export interface Genre {
  id: number
  name: string
}

export interface CastMember {
  id: number
  name: string
  character: string
  photoPath: string | null
}

export interface Season {
  number: number
  name: string
  episodeCount: number
}

export interface Episode {
  number: number
  name: string
  overview: string
  runtime: number | null
  stillPath: string | null
}

export interface TitleDetails extends Title {
  tagline: string
  genres: Genre[]
  runtime: number | null
  episodeCount: number | null
  seasons: Season[]
  cast: CastMember[]
  similar: Title[]
}

export interface Page {
  titles: Title[]
  page: number
  totalPages: number
}

export class TmdbError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'TmdbError'
    this.status = status
  }
}

// Raw response shapes, limited to the fields CineVault uses.
interface RawTitle {
  id: number
  media_type?: string
  title?: string
  name?: string
  overview?: string
  poster_path?: string | null
  backdrop_path?: string | null
  release_date?: string
  first_air_date?: string
  vote_average?: number
  genre_ids?: number[]
}
interface RawPage {
  page: number
  total_pages: number
  results: RawTitle[]
}
interface RawDetails extends RawTitle {
  tagline?: string
  genres?: Genre[]
  runtime?: number | null
  number_of_episodes?: number
  seasons?: { season_number: number; name: string; episode_count: number }[]
  credits?: { cast?: { id: number; name: string; character?: string; profile_path?: string | null }[] }
  similar?: { results?: RawTitle[] }
}
interface RawSeason {
  episodes?: {
    episode_number: number
    name: string
    overview?: string
    runtime?: number | null
    still_path?: string | null
  }[]
}

const cache = new RequestCache(10 * 60 * 1000)
export const clearTmdbCache = () => cache.clear()

type Params = Record<string, string | number>

async function send<T>(url: string, retry = true): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${config.tmdbToken}`, Accept: 'application/json' },
    })
  } catch {
    throw new TmdbError(0, 'The Movie Database could not be reached. Check your connection.')
  }
  if (response.status === 429 && retry) {
    const wait = Math.min(Number(response.headers.get('Retry-After')) || 1, 5)
    await new Promise((resolve) => setTimeout(resolve, wait * 1000))
    return send<T>(url, false)
  }
  if (response.status === 401) {
    throw new TmdbError(401, 'The Movie Database rejected the access token. Check VITE_TMDB_READ_TOKEN.')
  }
  if (response.status === 404) throw new TmdbError(404, 'That title could not be found.')
  if (!response.ok) throw new TmdbError(response.status, 'The Movie Database returned an error. Try again shortly.')
  return (await response.json()) as T
}

function request<T>(path: string, params: Params = {}): Promise<T> {
  if (!config.tmdbToken) {
    return Promise.reject(
      new TmdbError(401, 'Add VITE_TMDB_READ_TOKEN to .env.local and restart the app to load titles.'),
    )
  }
  const query = new URLSearchParams({ language: 'en-US' })
  for (const [key, value] of Object.entries(params)) query.set(key, String(value))
  const url = `${config.tmdbBaseUrl}${path}?${query}`
  return cache.get(url, () => send<T>(url))
}

/** Movies and series use different field names; everything downstream sees one shape. */
export function toTitle(raw: RawTitle, fallback: MediaType): Title {
  return {
    id: raw.id,
    mediaType: raw.media_type === 'movie' || raw.media_type === 'tv' ? raw.media_type : fallback,
    name: raw.title ?? raw.name ?? 'Untitled',
    overview: raw.overview ?? '',
    posterPath: raw.poster_path ?? null,
    backdropPath: raw.backdrop_path ?? null,
    releaseDate: raw.release_date ?? raw.first_air_date ?? '',
    rating: raw.vote_average ?? 0,
    genreIds: raw.genre_ids ?? [],
  }
}

function toPage(raw: RawPage, fallback: MediaType): Page {
  return {
    page: raw.page,
    totalPages: Math.min(raw.total_pages, 500),
    titles: raw.results.filter((r) => r.media_type !== 'person').map((r) => toTitle(r, fallback)),
  }
}

async function page(path: string, fallback: MediaType, params?: Params) {
  return toPage(await request<RawPage>(path, params), fallback)
}

export const ROWS = [
  { id: 'trending', heading: 'Trending Now', load: () => page('/trending/all/week', 'movie') },
  { id: 'popular-movies', heading: 'Popular Movies', load: () => page('/movie/popular', 'movie') },
  { id: 'popular-tv', heading: 'Popular TV Shows', load: () => page('/tv/popular', 'tv') },
  { id: 'top-rated', heading: 'Top Rated', load: () => page('/movie/top_rated', 'movie') },
  { id: 'recent', heading: 'Recently Added', load: () => page('/movie/now_playing', 'movie') },
  { id: 'action', heading: 'Action and Adventure', load: () => discover('movie', { genres: '28|12' }) },
  { id: 'comedy', heading: 'Comedy', load: () => discover('movie', { genres: '35' }) },
  { id: 'sci-fi', heading: 'Science Fiction', load: () => discover('movie', { genres: '878' }) },
] as const

export function discover(mediaType: MediaType, options: { genres?: string; page?: number } = {}) {
  const params: Params = {
    sort_by: 'popularity.desc',
    include_adult: 'false',
    'vote_count.gte': 50,
    page: options.page ?? 1,
  }
  if (options.genres) params.with_genres = options.genres
  return page(`/discover/${mediaType}`, mediaType, params)
}

export function searchTitles(query: string, pageNumber = 1) {
  return page('/search/multi', 'movie', { query, page: pageNumber, include_adult: 'false' })
}

export async function getGenres(mediaType: MediaType) {
  return (await request<{ genres: Genre[] }>(`/genre/${mediaType}/list`)).genres
}

export async function getDetails({ id, mediaType }: TitleRef): Promise<TitleDetails> {
  const raw = await request<RawDetails>(`/${mediaType}/${id}`, { append_to_response: 'credits,similar' })
  const genres = raw.genres ?? []
  return {
    ...toTitle(raw, mediaType),
    mediaType,
    genreIds: genres.map((g) => g.id),
    tagline: raw.tagline ?? '',
    genres,
    runtime: raw.runtime || null,
    episodeCount: raw.number_of_episodes ?? null,
    seasons: (raw.seasons ?? [])
      .filter((s) => s.season_number > 0 && s.episode_count > 0)
      .map((s) => ({ number: s.season_number, name: s.name, episodeCount: s.episode_count })),
    cast: (raw.credits?.cast ?? []).slice(0, 12).map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character ?? '',
      photoPath: c.profile_path ?? null,
    })),
    similar: (raw.similar?.results ?? []).map((r) => toTitle(r, mediaType)),
  }
}

export async function getEpisodes(id: number, season: number): Promise<Episode[]> {
  const raw = await request<RawSeason>(`/tv/${id}/season/${season}`)
  return (raw.episodes ?? []).map((e) => ({
    number: e.episode_number,
    name: e.name,
    overview: e.overview ?? '',
    runtime: e.runtime ?? null,
    stillPath: e.still_path ?? null,
  }))
}

export type ImageSize = 'w185' | 'w300' | 'w342' | 'w500' | 'w780' | 'w1280'

export const imageUrl = (path: string, size: ImageSize) => `${config.tmdbImageUrl}/${size}${path}`

/** Lets the browser pick the smallest file that still looks sharp. */
export const imageSrcSet = (path: string, sizes: ImageSize[]) =>
  sizes.map((size) => `${imageUrl(path, size)} ${size.slice(1)}w`).join(', ')
