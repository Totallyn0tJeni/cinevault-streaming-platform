import { Search as SearchIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { GridSkeleton, TitleGrid } from '../components/titles'
import { LoadError, Message } from '../components/ui'
import { useDebounced, usePageTitle, useQuery } from '../lib/hooks'
import { ROWS, searchTitles, type Title } from '../lib/tmdb'

/** Distinct names that extend what was typed, for one-tap completion. */
export function suggestionsFor(query: string, titles: Title[], limit = 6) {
  const typed = query.trim().toLowerCase()
  const names = new Map(titles.map((t) => [t.name.toLowerCase(), t.name]))
  names.delete(typed)
  return [...names.values()].slice(0, limit)
}

export default function Search() {
  const [params, setParams] = useSearchParams()
  const [text, setText] = useState(params.get('q') ?? '')
  const query = useDebounced(text.trim(), 300)
  const input = useRef<HTMLInputElement>(null)
  usePageTitle(query ? `Search: ${query}` : 'Search')

  useEffect(() => input.current?.focus(), [])
  useEffect(() => {
    setParams(query ? { q: query } : {}, { replace: true })
  }, [query, setParams])

  const results = useQuery(query ? `search:${query}` : null, () => searchTitles(query))
  const popular = useQuery('trending', ROWS[0].load)
  const pending = results.loading || text.trim() !== query
  const suggestions = suggestionsFor(text, (text.trim() ? results.data : popular.data)?.titles ?? [])

  return (
    <main className="gutter pt-28">
      <h1 className="display mb-6 text-4xl sm:text-5xl">Search</h1>
      <div className="relative max-w-2xl">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={input}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Search films and series"
          placeholder="Film or series title"
          autoComplete="off"
          className="field h-14 px-12 text-lg [&::-webkit-search-cancel-button]:hidden"
        />
        {text && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => {
              setText('')
              input.current?.focus()
            }}
            className="absolute top-1/2 right-1.5 grid size-11 -translate-y-1/2 place-items-center text-muted hover:text-text"
          >
            <X className="size-5" aria-hidden />
          </button>
        )}
      </div>

      {suggestions.length > 0 && (
        <section aria-label="Suggestions" className="mt-5 flex flex-wrap items-center gap-2">
          <h2 className="mr-1 text-sm text-muted">{text.trim() ? 'Suggestions' : 'Popular now'}</h2>
          {suggestions.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setText(name)}
              className="min-h-9 rounded-md bg-surface px-3 text-sm hover:bg-raised"
            >
              {name}
            </button>
          ))}
        </section>
      )}

      <div className="mt-10" aria-live="polite">
        {!text.trim() ? null : results.error && !pending ? (
          <LoadError error={results.error} onRetry={results.retry} />
        ) : pending || !results.data ? (
          <GridSkeleton />
        ) : results.data.titles.length ? (
          <TitleGrid titles={results.data.titles} />
        ) : (
          <Message heading={`No matches for “${query}”`}>
            Check the spelling, or try a shorter part of the title.
          </Message>
        )}
      </div>
    </main>
  )
}
