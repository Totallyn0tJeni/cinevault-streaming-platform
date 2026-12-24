import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../src/App'
import { Player } from '../../src/components/Player'
import { ErrorBoundary } from '../../src/components/ui'
import { clearTmdbCache, getDetails, searchTitles, TmdbError } from '../../src/lib/tmdb'
import { tmdb } from '../backend/catalogue'

const respond = (status: number, body: unknown, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers })

const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>()

beforeEach(() => {
  clearTmdbCache()
  fetchMock.mockReset().mockImplementation(async (url) => {
    const result = tmdb(new URL(url.replace('/3/', '/')))
    return respond(result.status, result.body)
  })
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('scrollTo', () => {})
})

const open = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

describe('TMDB client', () => {
  it('sends the token, skips people and gives films and series one shape', async () => {
    fetchMock.mockResolvedValue(
      respond(200, {
        page: 1,
        total_pages: 900,
        results: [
          { id: 1, media_type: 'movie', title: 'Film', release_date: '2020-01-01' },
          { id: 2, media_type: 'person', name: 'Actor' },
          { id: 3, media_type: 'tv', name: 'Show', first_air_date: '2021-01-01' },
        ],
      }),
    )
    const page = await searchTitles('a b&c')
    expect(page.titles.map((t) => [t.name, t.mediaType, t.releaseDate])).toEqual([
      ['Film', 'movie', '2020-01-01'],
      ['Show', 'tv', '2021-01-01'],
    ])
    expect(page.totalPages).toBe(500)
    const [url, init] = fetchMock.mock.calls[0]
    expect(new URL(url).searchParams.get('query')).toBe('a b&c')
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer unit-test-token' })
  })

  it('retries once when rate limited and reports other failures', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 200 })
    fetchMock.mockResolvedValueOnce(respond(429, {}, { 'Retry-After': '1' }))
    await expect(getDetails({ id: 101, mediaType: 'movie' })).resolves.toMatchObject({ name: 'The Salt Meridian' })
    vi.useRealTimers()
    fetchMock.mockResolvedValueOnce(respond(401, {}))
    await expect(getDetails({ id: 102, mediaType: 'movie' })).rejects.toMatchObject({ status: 401 })
    fetchMock.mockRejectedValueOnce(new TypeError('offline'))
    await expect(getDetails({ id: 102, mediaType: 'movie' })).rejects.toBeInstanceOf(TmdbError)
  })
})

describe('pages for visitors', () => {
  it('shows the featured title and every catalogue row', async () => {
    open('/')
    expect(await screen.findByRole('link', { name: 'More Info' })).toHaveAttribute('href', '/movie/101')
    for (const name of ['Trending Now', 'Popular Movies', 'Popular TV Shows', 'Top Rated', 'Recently Added', 'Action and Adventure', 'Comedy', 'Science Fiction']) {
      // Look the row up each time: the loading placeholder is replaced, not updated.
      await waitFor(() =>
        expect(within(screen.getByRole('region', { name })).getAllByRole('article').length).toBeGreaterThan(0),
      )
    }
  })

  it('offers a retry when a request fails', async () => {
    fetchMock.mockResolvedValue(respond(500, {}))
    open('/browse/movie')
    const alert = await screen.findByRole('alert')
    fetchMock.mockImplementation(async (url) => respond(200, tmdb(new URL(url.replace('/3/', '/'))).body))
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Low Orbit' })).toBeInTheDocument()
  })

  it('debounces search and shows the empty state', async () => {
    open('/search')
    const box = await screen.findByRole('searchbox')
    await userEvent.type(box, 'orbit')
    expect(await screen.findByRole('heading', { name: 'Low Orbit' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.filter(([url]) => url.includes('/search/multi'))).toHaveLength(1)
    await userEvent.type(box, 'zzz')
    expect(await screen.findByRole('heading', { name: /No matches for/ })).toBeInTheDocument()
  })

  it('shows the 404 page for unknown routes and titles', async () => {
    const { unmount } = open('/nowhere')
    expect(await screen.findByRole('heading', { name: 'This reel is missing' })).toBeInTheDocument()
    unmount()
    open('/movie/999')
    expect(await screen.findByRole('heading', { name: 'This reel is missing' })).toBeInTheDocument()
  })

  it('sends visitors to log in, and explains when accounts are not configured', async () => {
    open('/my-list')
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(screen.getByText(/Accounts need a Supabase project/)).toBeInTheDocument()
  })
})

describe('ErrorBoundary', () => {
  it('replaces a crashed page with a way to recover', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const Broken = () => {
      throw new Error('boom')
    }
    render(
      <ErrorBoundary>
        <Broken />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('button', { name: 'Reload the page' })).toBeInTheDocument()
    vi.restoreAllMocks()
  })
})

describe('Player', () => {
  const film = { name: 'Film', credit: 'Credit', sources: ['a.webm', 'b.mp4'] }

  function setup() {
    const onSave = vi.fn()
    // jsdom has no media engine, so give the element the few behaviours used here.
    let paused = true
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
    vi.spyOn(HTMLMediaElement.prototype, 'duration', 'get').mockReturnValue(100)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async () => {
      paused = false
    })
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {
      paused = true
    })
    const view = render(
      <MemoryRouter>
        <Player heading="Title" detail="" film={film} startAt={40} backTo="/" onSave={onSave} />
      </MemoryRouter>,
    )
    const video = screen.getByTestId<HTMLVideoElement>('video')
    fireEvent.loadedMetadata(video)
    return { onSave, video, view }
  }

  it('resumes, then responds to every keyboard shortcut', () => {
    const { video } = setup()
    expect(video.currentTime).toBe(40)
    fireEvent.keyDown(window, { key: ' ' })
    expect(video.paused).toBe(false)
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(video.currentTime).toBe(50)
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(video.currentTime).toBe(40)
    fireEvent.keyDown(window, { key: 'ArrowDown' })
    expect(video.volume).toBeCloseTo(0.95)
    fireEvent.keyDown(window, { key: 'M' })
    expect(video.muted).toBe(true)
    const request = vi.fn().mockResolvedValue(undefined)
    video.parentElement!.requestFullscreen = request
    fireEvent.keyDown(window, { key: 'f' })
    expect(request).toHaveBeenCalled()
  })

  it('saves on pause and on leaving, counting only time really watched', () => {
    const { onSave, video, view } = setup()
    fireEvent.timeUpdate(video)
    video.currentTime = 41
    fireEvent.timeUpdate(video)
    fireEvent.pause(video)
    expect(onSave).toHaveBeenLastCalledWith({ position: 41, duration: 100, watched: 1 })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    view.unmount()
    expect(onSave).toHaveBeenLastCalledWith({ position: 51, duration: 100, watched: 1 })
  })

  it('tries the next source before showing an error', async () => {
    const { video } = setup()
    fireEvent.error(video)
    expect(video).toHaveAttribute('src', 'b.mp4')
    fireEvent.error(video)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('could not be loaded'))
  })
})
