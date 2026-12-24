/** Invented titles served in TMDB's response format, with artwork drawn on request. */

type Kind = 'movie' | 'tv'
interface Entry {
  id: number
  kind: Kind
  name: string
  genres: number[]
  date: string
  rating: number
  overview: string
}

const MOVIE_GENRES = [
  { id: 28, name: 'Action' },
  { id: 12, name: 'Adventure' },
  { id: 35, name: 'Comedy' },
  { id: 18, name: 'Drama' },
  { id: 9648, name: 'Mystery' },
  { id: 878, name: 'Science Fiction' },
]
const TV_GENRES = [
  { id: 10759, name: 'Action & Adventure' },
  { id: 35, name: 'Comedy' },
  { id: 18, name: 'Drama' },
  { id: 9648, name: 'Mystery' },
  { id: 10765, name: 'Sci-Fi & Fantasy' },
]

const movie = (id: number, name: string, genres: number[], date: string, rating: number, overview: string): Entry => ({
  id, kind: 'movie', name, genres, date, rating, overview,
})
const tv = (id: number, name: string, genres: number[], date: string, rating: number, overview: string): Entry => ({
  id, kind: 'tv', name, genres, date, rating, overview,
})

const ENTRIES: Entry[] = [
  movie(101, 'The Salt Meridian', [12, 18], '2026-09-18', 8.4, 'A retired chart-maker crosses a drained inland sea to prove that the coastline she drew forty years ago was right, and that the town left off her map was no mistake.'),
  movie(102, 'Low Orbit', [878, 28], '2026-07-03', 7.6, 'Two salvage pilots have nine hours to strip a dying station before it falls, and one of them has not mentioned who is still aboard.'),
  movie(103, 'Second Breakfast Club', [35], '2026-05-22', 6.9, 'Five night-shift bakers accidentally win a national television contest and must keep up the lie that they can cook anything besides bread.'),
  movie(104, 'Glasshouse Row', [9648, 18], '2025-11-14', 7.9, 'Every greenhouse on the street is lit at midnight. Only one of them has anyone inside.'),
  movie(105, 'Ironwake', [28, 12], '2026-10-02', 7.1, 'A tugboat crew takes the one job nobody else in the harbour would touch.'),
  movie(106, 'The Quiet Engine', [878, 18], '2024-03-08', 8.1, 'An engineer builds a machine that removes one sound from the world, then has to choose which.'),
  movie(107, 'Plus One', [35, 18], '2025-02-14', 6.7, 'A professional wedding guest is hired for the one wedding she was meant to be in.'),
  movie(108, 'North of Nothing', [12], '2023-12-01', 7.4, 'Three siblings follow their late father’s terrible directions to a lake that may not exist.'),
  movie(109, 'Kestrel Down', [28], '2026-08-21', 6.8, 'A mountain rescue pilot has to be rescued by the trainee she failed that morning.'),
  movie(110, 'Paper Moons of Titan', [878, 12], '2026-04-10', 7.8, 'The first mail carrier on Titan discovers that somebody has been answering the letters.'),
  movie(111, 'Mind the Gap Year', [35, 12], '2025-06-20', 6.4, 'At sixty-eight, Harold takes the year off he was promised at eighteen.'),
  movie(112, 'The Ninth Witness', [9648], '2024-10-25', 7.7, 'Eight people saw it happen. The ninth sold tickets.'),
  movie(113, 'Cold Harbour Lights', [18], '2022-01-28', 8.6, 'The last keeper of a lighthouse trains the software that will replace him.'),
  movie(114, 'Static Bloom', [878, 9648], '2026-10-30', 7.2, 'Flowers start growing through every radio in the city, always on the same frequency.'),
  movie(115, 'Runaway Ledger', [28, 35], '2025-08-15', 6.6, 'An accountant with perfect recall goes on the run with the only copy of the books: himself.'),
  tv(201, 'Harbour & Vine', [18, 9648], '2024-09-12', 8.3, 'A disbarred solicitor and a florist solve the cases their coastal town would rather leave alone.'),
  tv(202, 'Deep Field', [10765, 18], '2025-01-17', 8.7, 'The crew of a generation ship learns that the ship behind them has gone dark, and the one ahead has turned around.'),
  tv(203, 'Office Hours', [35], '2023-10-03', 7.5, 'Four lecturers share one desk, one kettle and no budget.'),
  tv(204, 'The Long Relay', [10759], '2026-03-06', 7.3, 'Couriers race a sealed case across nine borders, one runner at a time.'),
  tv(205, 'Moth Season', [9648], '2025-10-24', 7.9, 'Every seventeen years the moths return, and somebody in Alder Creek remembers something new.'),
  tv(206, 'Tiny Kingdoms', [35, 10765], '2024-05-31', 7.0, 'A parish council discovers that its village is technically a sovereign state, with a dragon.'),
]

const summary = (e: Entry) => ({
  id: e.id,
  media_type: e.kind,
  overview: e.overview,
  poster_path: `/poster-${e.id}.jpg`,
  backdrop_path: `/backdrop-${e.id}.jpg`,
  vote_average: e.rating,
  genre_ids: e.genres,
  ...(e.kind === 'movie' ? { title: e.name, release_date: e.date } : { name: e.name, first_air_date: e.date }),
})

const PAGE_SIZE = 12
function paged(entries: Entry[], page = 1) {
  return {
    page,
    total_pages: Math.ceil(entries.length / PAGE_SIZE),
    total_results: entries.length,
    results: entries.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(summary),
  }
}

const CAST = ['Ines Okafor', 'Tomas Reyl', 'Maud Ferrant', 'Dev Halloran', 'Priya Lund', 'Oskar Whitlock']
const ROLES = ['Wren', 'The Captain', 'Judith', 'Samuel Pike', 'Dr Amara', 'The Stranger']
const EPISODES = ['A Door Left Open', 'What the Tide Kept', 'Nobody’s Tuesday', 'Small Repairs']

export function tmdb(url: URL): { status: number; body: unknown } {
  const path = url.pathname.replace('/tmdb', '')
  const query = url.searchParams
  const ok = (body: unknown) => ({ status: 200, body })
  const of = (kind: Kind) => ENTRIES.filter((e) => e.kind === kind)
  const page = Number(query.get('page')) || 1

  if (path === '/trending/all/week') return ok(paged([...ENTRIES].filter((e) => e.id % 2 || e.kind === 'tv'), page))
  if (path === '/movie/popular') return ok(paged(of('movie').toReversed(), page))
  if (path === '/tv/popular') return ok(paged(of('tv'), page))
  if (path === '/movie/top_rated') return ok(paged(of('movie').toSorted((a, b) => b.rating - a.rating), page))
  if (path === '/movie/now_playing') return ok(paged(of('movie').toSorted((a, b) => b.date.localeCompare(a.date)), page))
  if (path === '/search/multi') {
    const text = (query.get('query') ?? '').toLowerCase()
    return ok(paged(ENTRIES.filter((e) => e.name.toLowerCase().includes(text)), page))
  }
  if (path === '/genre/movie/list') return ok({ genres: MOVIE_GENRES })
  if (path === '/genre/tv/list') return ok({ genres: TV_GENRES })

  const discover = /^\/discover\/(movie|tv)$/.exec(path)
  if (discover) {
    const genres = query.get('with_genres')?.split('|').map(Number)
    return ok(paged(of(discover[1] as Kind).filter((e) => !genres || e.genres.some((g) => genres.includes(g))), page))
  }

  const season = /^\/tv\/(\d+)\/season\/(\d+)$/.exec(path)
  if (season) {
    return ok({
      episodes: EPISODES.map((name, i) => ({
        episode_number: i + 1,
        name,
        overview: 'An unexpected visitor brings an old question back to town.',
        runtime: 48 + i,
        still_path: `/backdrop-${Number(season[1]) + (i + 1) * 7}.jpg`,
      })),
    })
  }

  const detail = /^\/(movie|tv)\/(\d+)$/.exec(path)
  const entry = detail && ENTRIES.find((e) => e.kind === detail[1] && e.id === Number(detail[2]))
  if (!entry) return { status: 404, body: { status_message: 'The resource you requested could not be found.' } }
  const genres = entry.kind === 'movie' ? MOVIE_GENRES : TV_GENRES
  return ok({
    ...summary(entry),
    tagline: '',
    genres: genres.filter((g) => entry.genres.includes(g.id)),
    ...(entry.kind === 'movie'
      ? { runtime: 94 + (entry.id % 40) }
      : {
          number_of_episodes: 8,
          seasons: [1, 2].map((n) => ({ season_number: n, name: `Season ${n}`, episode_count: 4 })),
        }),
    credits: { cast: CAST.map((name, i) => ({ id: i + 1, name, character: ROLES[i], profile_path: null })) },
    similar: paged(ENTRIES.filter((e) => e.kind === entry.kind && e.id !== entry.id && e.genres.some((g) => entry.genres.includes(g)))),
  })
}

/** A small repeatable random sequence, so each title always gets the same picture. */
function sequence(seed: number) {
  let state = seed * 2654435761
  return () => {
    state = (Math.imul(state ^ (state >>> 15), 2246822507) + 0x9e3779b9) | 0
    return ((state ^ (state >>> 13)) >>> 0) / 2 ** 32
  }
}

export function artwork(path: string): string | null {
  const match = /(poster|backdrop)-(\d+)\.jpg$/.exec(path)
  if (!match) return null
  const id = Number(match[2])
  const poster = match[1] === 'poster'
  const [w, h] = poster ? [342, 513] : [1280, 720]
  const random = sequence(id)
  const hue = Math.floor(random() * 360)
  const accent = (hue + 150 + random() * 60) % 360
  const colour = (l: number, s = 38, tone = hue) => `hsl(${tone.toFixed()} ${s}% ${l}%)`

  const ridge = (base: number, height: number, fill: string) => {
    const points = Array.from({ length: 9 }, (_, i) => `${(i / 8) * w},${(base - random() * height).toFixed()}`)
    return `<path d="M0 ${h}L${points.join('L')}L${w} ${h}Z" fill="${fill}"/>`
  }
  const stars = Array.from({ length: 46 }, () => `<circle cx="${(random() * w).toFixed()}" cy="${(random() * h * 0.55).toFixed()}" r="${(random() * 1.6 + 0.3).toFixed(1)}"/>`).join('')
  const sunX = w * (0.25 + random() * 0.5)
  const sunR = h * (0.1 + random() * 0.09)

  const words = (ENTRIES.find((e) => e.id === id)?.name ?? '').toUpperCase().split(' ')
  const lines = words.reduce<string[]>((all, word) => {
    const last = all.at(-1)
    if (last !== undefined && `${last} ${word}`.length <= 11) all[all.length - 1] = `${last} ${word}`
    else all.push(word)
    return all
  }, [])
  const lettering = poster
    ? `<g fill="#f6f1e7" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="36" letter-spacing="-1">${lines
        .map((line, i) => `<text x="24" y="${h - 32 - (lines.length - 1 - i) * 38}">${line.replace('&', '&amp;')}</text>`)
        .join('')}</g>`
    : ''

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
    <defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${colour(13)}"/><stop offset="1" stop-color="${colour(52, 46)}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#s)"/><g fill="#fff" opacity=".7">${stars}</g>
    <circle cx="${sunX}" cy="${h * 0.4}" r="${sunR}" fill="${colour(70, 72, accent)}"/>
    ${ridge(h * 0.62, h * 0.18, colour(34))}${ridge(h * 0.74, h * 0.16, colour(22))}${ridge(h * 0.86, h * 0.14, colour(11))}${lettering}</svg>`
}
