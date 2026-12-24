/** The only place environment variables are read. */
export const config = {
  tmdbToken: import.meta.env.VITE_TMDB_READ_TOKEN ?? '',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? '',
  supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY ?? '',
  // The overrides below exist for the local test backend; leave them unset otherwise.
  tmdbBaseUrl: import.meta.env.VITE_TMDB_BASE_URL || 'https://api.themoviedb.org/3',
  tmdbImageUrl: import.meta.env.VITE_TMDB_IMAGE_URL || 'https://image.tmdb.org/t/p',
  sampleVideoUrl: import.meta.env.VITE_SAMPLE_VIDEO_URL ?? '',
}

export const hasSupabase = Boolean(config.supabaseUrl && config.supabaseAnonKey)
