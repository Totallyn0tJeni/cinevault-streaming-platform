import { Link } from 'react-router'
import { usePageTitle } from '../lib/hooks'

export default function NotFound() {
  usePageTitle('Page not found')
  return (
    <main className="gutter flex min-h-[80dvh] flex-col items-start justify-center">
      <h1 className="display text-5xl sm:text-7xl">This reel is missing</h1>
      <p className="mt-5 max-w-md text-muted">
        Error 404. The page or title you asked for does not exist, or it has moved.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/" className="btn-light">
          Go to the homepage
        </Link>
        <Link to="/search" className="btn-quiet">
          Search for a title
        </Link>
      </div>
    </main>
  )
}
