import { ArrowLeft, LoaderCircle, Maximize, Minimize, Pause, Play, RotateCcw, Volume1, Volume2, VolumeX } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { formatClock } from '../lib/format'
import type { SampleFilm } from '../lib/video'

export interface Snapshot {
  position: number
  duration: number
  /** Seconds really played, so seeking ahead does not count as watching. */
  watched: number
}

interface PlayerProps {
  heading: string
  detail: string
  film: SampleFilm
  startAt: number
  backTo: string
  onSave: (snapshot: Snapshot) => void
  /** Shown beside Replay when the film ends. */
  next?: ReactNode
}

const SAVE_EVERY_MS = 5000
const HIDE_CONTROLS_MS = 3000
const SEEK_STEP = 10

export function Player({ heading, detail, film, startAt, backTo, onSave, next }: PlayerProps) {
  const root = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const hideTimer = useRef<number>(undefined)
  const snapshot = useRef<Snapshot>({ position: 0, duration: 0, watched: 0 })
  const lastTick = useRef<number | null>(null)
  const unsaved = useRef(false)

  const [source, setSource] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [playing, setPlaying] = useState(false)
  const [ended, setEnded] = useState(false)
  const [time, setTime] = useState(startAt)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [muted, setMuted] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [active, setActive] = useState(true)

  const saver = useRef(onSave)
  useEffect(() => {
    saver.current = onSave
  })
  const save = useCallback(() => {
    if (!unsaved.current || snapshot.current.duration === 0) return
    unsaved.current = false
    saver.current({ ...snapshot.current })
  }, [])

  // Save on a timer, when the tab is hidden or closed, and on leaving the page.
  useEffect(() => {
    const timer = setInterval(save, SAVE_EVERY_MS)
    const onHide = () => document.visibilityState === 'hidden' && save()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [save])

  const wake = useCallback(() => {
    setActive(true)
    clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setActive(false), HIDE_CONTROLS_MS)
  }, [])
  useEffect(() => () => clearTimeout(hideTimer.current), [])

  const togglePlay = useCallback(() => {
    const v = video.current
    if (!v) return
    // A blocked play() is not a failure: the Play button simply stays visible.
    if (v.paused) v.play().catch(() => {})
    else v.pause()
  }, [])

  const seek = useCallback((to: number) => {
    const v = video.current
    if (!v || !Number.isFinite(v.duration)) return
    const target = Math.min(Math.max(to, 0), v.duration)
    v.currentTime = target
    lastTick.current = null
    snapshot.current.position = target
    unsaved.current = true
    setTime(target)
    setEnded(false)
  }, [])

  const changeVolume = useCallback((value: number) => {
    const v = video.current
    if (!v) return
    v.volume = Math.min(Math.max(value, 0), 1)
    v.muted = v.volume === 0
  }, [])

  const toggleMute = useCallback(() => {
    const v = video.current
    if (!v) return
    if (v.volume === 0) v.volume = 0.5
    v.muted = !v.muted
  }, [])

  const toggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    if (root.current?.requestFullscreen) {
      root.current.requestFullscreen().catch(() => {})
      return
    }
    // iPhones only allow the video element itself to go fullscreen.
    const v = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null
    v?.webkitEnterFullscreen?.()
  }, [])

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const v = video.current
      if (!v) return
      // Space on a focused button or link already activates it.
      const onControl = event.target instanceof Element && event.target.closest('button, a')
      const actions: Record<string, () => void> = {
        ' ': togglePlay,
        ArrowLeft: () => seek(v.currentTime - SEEK_STEP),
        ArrowRight: () => seek(v.currentTime + SEEK_STEP),
        ArrowUp: () => changeVolume(v.volume + 0.05),
        ArrowDown: () => changeVolume(v.volume - 0.05),
        f: toggleFullscreen,
        m: toggleMute,
      }
      const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key]
      if (event.key === 'Tab') wake()
      if (!action || (event.key === ' ' && onControl)) return
      event.preventDefault()
      action()
      wake()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [togglePlay, seek, changeVolume, toggleFullscreen, toggleMute, wake])

  const onTimeUpdate = () => {
    const v = video.current
    if (!v || !Number.isFinite(v.duration)) return
    const previous = lastTick.current
    const step = previous === null ? 0 : v.currentTime - previous
    if (step > 0 && step < 2 && !v.seeking) snapshot.current.watched += step
    lastTick.current = v.currentTime
    if (v.currentTime !== snapshot.current.position) unsaved.current = true
    snapshot.current.position = v.currentTime
    snapshot.current.duration = v.duration
    setTime(v.currentTime)
  }

  const onError = () => {
    if (source + 1 < film.sources.length) setSource(source + 1)
    else setStatus('error')
  }

  const showControls = active || !playing || status !== 'ready'
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const iconButton = 'grid size-11 shrink-0 place-items-center rounded-md hover:bg-white/15'
  // Keeps mouse clicks from moving focus onto a button, so space still means play.
  const keepFocus = (event: React.MouseEvent) => event.preventDefault()

  return (
    <div
      ref={root}
      onPointerMove={wake}
      className={`relative h-dvh overflow-hidden bg-black ${showControls ? '' : 'cursor-none'}`}
    >
      {/* No caption files exist for these open sample films. */}
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={video}
        data-testid="video"
        src={film.sources[source]}
        autoPlay
        playsInline
        className="size-full"
        onClick={togglePlay}
        onLoadedMetadata={(event) => {
          const v = event.currentTarget
          setDuration(v.duration)
          snapshot.current.duration = v.duration
          if (time > 0 && time < v.duration) v.currentTime = time
        }}
        onCanPlay={() => setStatus('ready')}
        onPlaying={() => setStatus('ready')}
        onWaiting={() => setStatus('loading')}
        onPlay={() => {
          setPlaying(true)
          setEnded(false)
          wake()
        }}
        onPause={() => {
          setPlaying(false)
          onTimeUpdate()
          save()
        }}
        onSeeking={() => {
          lastTick.current = null
        }}
        onTimeUpdate={onTimeUpdate}
        onEnded={() => {
          setEnded(true)
          onTimeUpdate()
          save()
        }}
        onVolumeChange={(event) => {
          setVolume(event.currentTarget.volume)
          setMuted(event.currentTarget.muted)
        }}
        onError={onError}
      />

      {status === 'loading' && !ended && (
        <div role="status" className="pointer-events-none absolute inset-0 grid place-items-center">
          <LoaderCircle className="size-12 animate-spin" aria-hidden />
          <span className="sr-only">Loading video</span>
        </div>
      )}

      {status === 'error' && (
        <div role="alert" className="absolute inset-0 grid place-items-center bg-ink p-6">
          <div className="flex max-w-md flex-col items-start gap-4">
            <h2 className="display text-2xl">The video could not be loaded</h2>
            <p className="text-muted">Check your connection, then try again. Your place has been kept.</p>
            <button
              type="button"
              className="btn-light"
              onClick={() => {
                setStatus('loading')
                setSource(0)
                video.current?.load()
              }}
            >
              <RotateCcw className="size-4" aria-hidden /> Try again
            </button>
          </div>
        </div>
      )}

      {ended && (
        <div className="absolute inset-0 grid place-items-center bg-ink/80">
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              className="btn-light"
              onClick={() => {
                seek(0)
                togglePlay()
              }}
            >
              <RotateCcw className="size-4" aria-hidden /> Play again
            </button>
            {next}
          </div>
        </div>
      )}

      <div className={`transition-opacity duration-300 focus-within:opacity-100 ${showControls ? '' : 'opacity-0'}`}>
        <div className="absolute inset-x-0 top-0 flex items-start gap-3 bg-linear-to-b from-black/80 to-transparent p-4 pb-12 sm:p-6 sm:pb-16">
          <Link to={backTo} aria-label="Back to details" className={iconButton}>
            <ArrowLeft aria-hidden />
          </Link>
          <div className="min-w-0 pt-1.5">
            <h1 className="truncate text-lg font-bold">{heading}</h1>
            <p className="text-sm text-text/80">{detail}</p>
          </div>
        </div>

        {status !== 'error' && (
          <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/85 to-transparent p-4 pt-16 sm:p-6 sm:pt-20">
            <input
              type="range"
              aria-label="Seek"
              aria-valuetext={`${formatClock(time)} of ${formatClock(duration)}`}
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(time, duration || 1)}
              onChange={(event) => seek(Number(event.target.value))}
              className="slider h-6 w-full"
              style={{ '--fill': `${duration ? (time / duration) * 100 : 0}%` } as React.CSSProperties}
            />
            <div className="mt-1 flex items-center gap-1 sm:gap-2">
              <button type="button" onMouseDown={keepFocus} onClick={togglePlay} aria-label={playing ? 'Pause' : 'Play'} className={iconButton}>
                {playing ? <Pause className="fill-current" aria-hidden /> : <Play className="fill-current" aria-hidden />}
              </button>
              <button type="button" onMouseDown={keepFocus} onClick={toggleMute} aria-label={muted ? 'Unmute' : 'Mute'} className={iconButton}>
                <VolumeIcon aria-hidden />
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(event) => changeVolume(Number(event.target.value))}
                className="slider hidden h-6 w-24 sm:block"
                style={{ '--fill': `${muted ? 0 : volume * 100}%` } as React.CSSProperties}
              />
              <p className="px-2 text-sm tabular-nums" data-testid="clock">
                {formatClock(time)} / {formatClock(duration)}
              </p>
              <p className="ml-auto hidden truncate text-sm text-text/80 md:block">
                Sample film: {film.name} ({film.credit})
              </p>
              <button
                type="button"
                onMouseDown={keepFocus}
                onClick={toggleFullscreen}
                aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                className={`${iconButton} max-md:ml-auto`}
              >
                {fullscreen ? <Minimize aria-hidden /> : <Maximize aria-hidden />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
