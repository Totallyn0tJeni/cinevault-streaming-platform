import { Menu, Search, X } from 'lucide-react'
import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { hasSupabase } from '../lib/config'
import { useAccount } from '../state/account'
import { Avatar } from './Avatar'
import { ErrorBoundary, Message, Spinner } from './ui'

const LINKS = [
  { to: '/', label: 'Home' },
  { to: '/browse/movie', label: 'Films' },
  { to: '/browse/tv', label: 'Series' },
  { to: '/my-list', label: 'My List' },
]
const ACCOUNT_LINKS = [
  { to: '/profiles', label: 'Switch profile' },
  { to: '/account/insights', label: 'Viewing insights' },
  { to: '/settings', label: 'Settings' },
]

export const Wordmark = () => (
  <Link to="/" className="display text-xl tracking-tight" aria-label="CineVault home">
    Cine<span className="text-accent-bright">Vault</span>
  </Link>
)

function NavBar() {
  const { session, profile, signOut } = useAccount()
  const [open, setOpen] = useState<'menu' | 'account' | null>(null)
  const [scrolled, setScrolled] = useState(false)
  const header = useRef<HTMLElement>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(null)
    const onPointer = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setOpen(null)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  const close = () => setOpen(null)
  const logOut = async () => {
    close()
    await signOut()
    void navigate('/')
  }

  const accountItems = (
    <>
      {ACCOUNT_LINKS.map(({ to, label }) => (
        <Link key={to} to={to} onClick={close} className="flex min-h-11 items-center rounded px-3 hover:bg-white/10">
          {label}
        </Link>
      ))}
      <button
        type="button"
        onClick={() => void logOut()}
        className="flex min-h-11 w-full items-center rounded px-3 text-left hover:bg-white/10"
      >
        Log out
      </button>
    </>
  )

  return (
    <header
      ref={header}
      className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${scrolled || open ? 'bg-ink' : 'bg-linear-to-b from-ink/90 to-transparent'}`}
    >
      <div className="gutter flex h-16 items-center gap-8">
        <Wordmark />
        <nav aria-label="Main" className="hidden gap-6 text-sm font-medium md:flex">
          {LINKS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `py-2 ${isActive ? 'text-text' : 'text-muted hover:text-text'}`}
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/search" onClick={close} aria-label="Search" className="grid size-11 place-items-center rounded-md hover:bg-white/10">
            <Search className="size-5" aria-hidden />
          </Link>
          {session ? (
            <div className="relative hidden md:block">
              <button
                type="button"
                aria-expanded={open === 'account'}
                aria-label={`Account menu for ${profile?.name ?? 'your account'}`}
                onClick={() => setOpen(open === 'account' ? null : 'account')}
                className="grid size-11 place-items-center rounded-md"
              >
                <Avatar avatar={profile?.avatar ?? 'slate'} />
              </button>
              {open === 'account' && (
                <div className="absolute top-full right-0 mt-2 w-56 rounded-md bg-raised p-1.5 text-sm shadow-xl shadow-black/60">
                  <p className="truncate px-3 py-2 font-semibold">{profile?.name ?? 'No profile chosen'}</p>
                  {accountItems}
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" onClick={close} className="btn-primary max-sm:px-4">
              Log in
            </Link>
          )}
          <button
            type="button"
            aria-expanded={open === 'menu'}
            aria-label={open === 'menu' ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen(open === 'menu' ? null : 'menu')}
            className="-mr-2 grid size-11 place-items-center md:hidden"
          >
            {open === 'menu' ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
      </div>
      {open === 'menu' && (
        <nav aria-label="Mobile" className="gutter h-[calc(100dvh-4rem)] overflow-y-auto bg-ink pt-4 pb-10 md:hidden">
          <ul>
            {LINKS.map(({ to, label }) => (
              <li key={to}>
                <NavLink to={to} onClick={close} className="display block px-3 py-3 text-3xl">
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
          {session && (
            <div className="mt-8">
              <p className="flex items-center gap-3 px-3 pb-3 font-semibold">
                <Avatar avatar={profile?.avatar ?? 'slate'} /> {profile?.name}
              </p>
              {accountItems}
            </div>
          )}
        </nav>
      )}
    </header>
  )
}

/** Signed-in people need a profile before anything can be saved for them. */
export function ProfileGate() {
  const { ready, session, profile, profilesReady, profilesError, reloadProfiles } = useAccount()
  const location = useLocation()
  if (!ready || (session && !profilesReady)) return <Spinner />
  if (session && profilesError) {
    return (
      <main className="gutter pt-28">
        <Message
          heading="Your profiles could not be loaded"
          action={
            <button type="button" className="btn-light" onClick={reloadProfiles}>
              Try again
            </button>
          }
        >
          {profilesError}
        </Message>
      </main>
    )
  }
  if (session && !profile) return <Navigate to="/profiles" replace state={{ from: location }} />
  return <Outlet />
}

export function RequireAuth() {
  const { ready, session } = useAccount()
  const location = useLocation()
  if (!ready) return <Spinner />
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

export function PageFrame() {
  const { pathname } = useLocation()
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React would treat as a cleanup function.
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <ErrorBoundary key={pathname}>
      <Suspense fallback={<Spinner />}>
        <Outlet />
      </Suspense>
    </ErrorBoundary>
  )
}

export function Layout() {
  return (
    <>
      <a href="#content" className="btn-light fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">
        Skip to content
      </a>
      <NavBar />
      <div id="content" className="min-h-[80dvh]">
        <PageFrame />
      </div>
      <footer className="gutter mt-16 space-y-2 py-10 text-sm text-muted">
        <p>
          CineVault is a portfolio project. Every title plays an open film from the Blender Foundation.
          {!hasSupabase && ' Accounts are off because no Supabase project is configured.'}
        </p>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </footer>
    </>
  )
}
