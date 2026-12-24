import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { config, hasSupabase } from './config'

/** Null when no Supabase project is configured; browsing still works without one. */
export const supabase: SupabaseClient | null = hasSupabase
  ? createClient(config.supabaseUrl, config.supabaseAnonKey, {
      global: {
        // keepalive lets the last playback save finish after the tab closes.
        fetch: (input, init) =>
          fetch(input, { ...init, keepalive: init?.method !== undefined && init.method !== 'GET' }),
      },
    })
  : null
