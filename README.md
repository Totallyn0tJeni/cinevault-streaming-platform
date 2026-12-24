# CineVault

## Project overview

CineVault is a full-stack streaming platform inspired by Netflix, built as a portfolio project. Visitors can browse and search films and series from The Movie Database (TMDB). People with an account get up to five profiles, each with its own list, viewing history, resume points, recommendations and insights.

TMDB supplies information about titles, not the films themselves, so every title plays an open film from the Blender Foundation. CineVault is not affiliated with Netflix.

## Features

- **Discover:** a featured title, eight catalogue rows, a genre filter, and debounced search with suggestions
- **Title pages:** backdrop, poster, description, release date, genres, runtime or episode count, rating, cast, similar titles, and a season and episode picker for series
- **Accounts:** sign up, log in, log out, password recovery, sessions that survive a reload, and protected pages
- **Profiles:** create, edit, switch and delete, with a choice of avatars
- **My List and ratings:** saved per profile, with instant updates that roll back if the server refuses them
- **Player:** custom controls, keyboard shortcuts, loading and error states, and a next-episode prompt
- **Continue Watching:** resume points saved every five seconds, on pause and on exit
- **Recommendations:** ranked from viewing history, ratings and My List
- **Viewing insights:** total watch time, favourite genres, most-watched titles and viewing by week

| Key | Player action |
| --- | --- |
| Space | Play or pause |
| Left, Right | Seek 10 seconds |
| Up, Down | Volume |
| M | Mute |
| F | Fullscreen |

## Technology stack

| Area | Tools |
| --- | --- |
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4, Framer Motion, Lucide, React Router 8 |
| Backend | Supabase: Postgres, Auth and Row Level Security |
| Content | TMDB API |
| Testing | Vitest, React Testing Library, Playwright, PGlite (Postgres in WebAssembly) |

## Architecture overview

```
src/
  lib/          API clients and pure logic: TMDB, caching, library queries, recommendations, insights
  state/        React providers for the account, the active profile's library, and notifications
  components/   Shared interface: navigation, title cards and rows, the player
  pages/        One file per route, loaded on demand
supabase/
  migrations/   Tables, constraints and security policies
tests/
  unit/         Logic, component and Row Level Security tests
  e2e/          Browser journeys
  backend/      Local stand-in for TMDB and Supabase, used by the browser tests
```

The browser talks directly to TMDB and Supabase; there is no server of our own. Postgres enforces who can read and write each row, so the security does not depend on the interface behaving correctly.

## Screenshots

These use the local test backend, so the titles and artwork are invented. With a TMDB token the same pages show real titles.

| | |
| --- | --- |
| ![Homepage](docs/screenshots/home.jpg) | ![Catalogue rows](docs/screenshots/home-rows.jpg) |
| ![Series page](docs/screenshots/series.jpg) | ![Search](docs/screenshots/search.jpg) |
| ![Viewing insights](docs/screenshots/insights.jpg) | ![Player showing Sintel, © Blender Foundation, CC BY 3.0](docs/screenshots/player.jpg) |

<p>
  <img src="docs/screenshots/mobile-home.jpg" width="24%" alt="Homepage on a phone" />
  <img src="docs/screenshots/mobile-series.jpg" width="24%" alt="Series page on a phone" />
  <img src="docs/screenshots/mobile-insights.jpg" width="24%" alt="Insights on a phone" />
  <img src="docs/screenshots/mobile-menu.jpg" width="24%" alt="Navigation menu on a phone" />
</p>

## Database structure

| Table | Purpose | Unique on |
| --- | --- | --- |
| `profiles` | Viewers within an account (`account_id` references `auth.users`) | |
| `watchlists` | My List | profile, title |
| `watch_history` | One row per viewing session, with seconds really watched | |
| `playback_progress` | Resume points | profile, title, season, episode |
| `ratings` | Likes and dislikes, used by recommendations | profile, title |

Deleting an account deletes its profiles, and deleting a profile deletes everything saved under it. A title is identified by `tmdb_id` and `media_type` together, because TMDB numbers films and series separately. Films store season and episode as 0, since `NULL` values would slip past the unique constraint.

## Installation

You need Node.js 24 or newer.

```bash
npm install
```

**Try it without any accounts.** This runs the app at http://localhost:5173 with invented titles and a temporary database that is cleared when you stop it:

```bash
npm run dev:local
```

**Run it with real services.** Fill in `.env.local` as described below, then:

```bash
npm run dev
```

## Environment variables

Copy `.env.example` to `.env.local`, which Git ignores.

| Variable | Where to find it |
| --- | --- |
| `VITE_TMDB_READ_TOKEN` | TMDB: Settings, API, "API Read Access Token" |
| `VITE_SUPABASE_URL` | Supabase: project settings, API |
| `VITE_SUPABASE_ANON_KEY` | Supabase: project settings, API, anon public key |

Never use the Supabase `service_role` key here: it bypasses Row Level Security, and every `VITE_` value is visible to visitors.

## API configuration

**TMDB:** create a free account, request an API key, and copy the read access token.

**Supabase:**

1. Create a project.
2. Run the files in `supabase/migrations/` in order, either in the SQL editor or with `npx supabase link` followed by `npx supabase db push`.
3. Under Authentication, URL Configuration, set the site URL and add `http://localhost:5173/**` and your deployed address to the redirect URLs. Password recovery needs this.
4. Email confirmation is on by default. CineVault supports it either way.

## Testing instructions

```bash
npx playwright install chromium   # first time only

npm run typecheck
npm run lint
npm run test        # logic, components and Row Level Security
npm run build
npm run test:e2e    # browser journeys, desktop and mobile
```

No credentials are needed. The browser tests run a production build against `tests/backend`, which:

- applies the real migrations to a real Postgres engine (PGlite), so constraints and security policies are exercised rather than imitated
- implements only the Supabase Auth and REST calls that CineVault makes
- serves invented titles in TMDB's response format

Any browser console error fails the test that caused it. To refresh the screenshots, run `npm run dev:local` and then `node scripts/screenshots.ts`.

## Deployment instructions

CineVault builds to static files in `dist`, so any static host works. On Vercel:

1. Import the repository. Vercel detects Vite, and `vercel.json` sends every path to the app.
2. Add the three environment variables.
3. Deploy, then add the new address to the Supabase redirect URLs.

On another host, use `npm run build`, publish `dist`, and serve `index.html` for unknown paths.

## Known limitations

- Every title plays one of two open films, because TMDB does not provide video.
- The TMDB token is included in the browser bundle. It is read-only, but others could use up its rate limit. A small server-side proxy would hide it.
- The automated tests use the local backend described above, not live TMDB or Supabase projects.
- The sample films have no captions.
- Playback relies on Wikimedia Commons and the Internet Archive being available.
- Insights look up genres for the 100 most recently watched titles. Total time uses the latest 1,000 viewing sessions.

## Engineering Highlights

**Technical decisions.** Data loading is a 40-line hook over a small cache, because the app does not need a full query library. Recommendations and insights are pure functions, which makes the ranking rules easy to test. One lint rule, `prefer-tag-over-role`, is off because `role="status"` suits loading messages better than the `<output>` element it suggests.

**Architecture.** Films and series arrive from TMDB with different field names and are converted to one type as they arrive, so cards, rows and lists handle both the same way. List and rating changes appear immediately and reload from the database if saving fails. Playback saves go through a queue, so a slow early save cannot overwrite a later one.

**Security.** Row Level Security is on for every table, and each policy traces a row back to the signed-in account through its profile. Policies check both existing and new values, so a row cannot be written into someone else's account. Tests confirm that another account cannot read, change, delete or insert rows, and that visitors have no access. The five-profile limit is enforced in the database.

**API integration.** Simultaneous requests for the same data share one call, results are cached for ten minutes, and failures are never cached. Rate-limited requests wait as long as TMDB asks and retry once. Each homepage row fails and retries independently.

**Performance.** Pages load on demand, and homepage rows fetch only as they approach the screen. Images offer several sizes so phones download smaller files, and libraries are bundled separately so they stay cached between releases.

---

This product uses the TMDB API but is not endorsed or certified by TMDB. Big Buck Bunny and Sintel are © Blender Foundation, licensed under CC BY 3.0.
