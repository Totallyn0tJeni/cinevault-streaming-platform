export const BACKEND_PORT = 54390
const origin = `http://127.0.0.1:${BACKEND_PORT}`

/** Points the app at the local backend. These are placeholders, not secrets. */
export const localEnv = {
  VITE_TMDB_READ_TOKEN: 'local-token',
  VITE_TMDB_BASE_URL: `${origin}/tmdb`,
  VITE_TMDB_IMAGE_URL: `${origin}/images`,
  VITE_SUPABASE_URL: origin,
  VITE_SUPABASE_ANON_KEY: 'local-anon-key',
  VITE_SAMPLE_VIDEO_URL: `${origin}/video.webm`,
}
