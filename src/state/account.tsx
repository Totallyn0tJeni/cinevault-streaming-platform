import type { Session } from '@supabase/supabase-js'
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Profile } from '../lib/library'
import { supabase } from '../lib/supabase'

interface AccountState {
  /** False until the stored session has been read, so pages do not redirect too early. */
  ready: boolean
  session: Session | null
  profiles: Profile[]
  profilesReady: boolean
  profilesError: string | null
  profile: Profile | null
  selectProfile: (id: string | null) => void
  saveProfile: (details: { id?: string; name: string; avatar: string }) => Promise<Profile>
  deleteProfile: (id: string) => Promise<void>
  reloadProfiles: () => void
  signOut: () => Promise<void>
}

const AccountContext = createContext<AccountState | null>(null)

export function useAccount() {
  const value = use(AccountContext)
  if (!value) throw new Error('useAccount must be used inside AccountProvider')
  return value
}

const storageKey = (userId: string) => `cinevault.profile.${userId}`

export function AccountProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(!supabase)
  const [loaded, setLoaded] = useState<{ userId: string; profiles: Profile[]; error: string | null } | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!supabase) return
    // Fires once immediately with the stored session, then on every change.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setReady(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const userId = session?.user.id ?? null

  useEffect(() => {
    if (!supabase || !userId) return
    let live = true
    void supabase
      .from('profiles')
      .select('id, name, avatar, created_at')
      .order('created_at')
      .then(({ data, error }) => {
        if (!live) return
        setSelectedId(localStorage.getItem(storageKey(userId)))
        setLoaded({ userId, profiles: (data as Profile[] | null) ?? [], error: error?.message ?? null })
      })
    return () => {
      live = false
    }
  }, [userId, attempt])

  const current = loaded && loaded.userId === userId ? loaded : null

  const selectProfile = useCallback(
    (id: string | null) => {
      if (!userId) return
      if (id) localStorage.setItem(storageKey(userId), id)
      else localStorage.removeItem(storageKey(userId))
      setSelectedId(id)
    },
    [userId],
  )

  const saveProfile = useCallback(
    async ({ id, name, avatar }: { id?: string; name: string; avatar: string }) => {
      if (!supabase) throw new Error('Accounts are not configured.')
      const table = supabase.from('profiles')
      const query = id ? table.update({ name, avatar }).eq('id', id) : table.insert({ name, avatar })
      const { data, error } = await query.select('id, name, avatar, created_at').single()
      if (error) throw new Error(error.message)
      const saved = data as Profile
      setLoaded(
        (state) =>
          state && {
            ...state,
            profiles: id
              ? state.profiles.map((p) => (p.id === id ? saved : p))
              : [...state.profiles, saved],
          },
      )
      return saved
    },
    [],
  )

  const deleteProfile = useCallback(async (id: string) => {
    if (!supabase) return
    const { error } = await supabase.from('profiles').delete().eq('id', id)
    if (error) throw new Error(error.message)
    setLoaded((state) => state && { ...state, profiles: state.profiles.filter((p) => p.id !== id) })
  }, [])

  const reloadProfiles = useCallback(() => {
    setLoaded(null)
    setAttempt((n) => n + 1)
  }, [])

  const signOut = useCallback(async () => {
    // Local scope: logging out here should not log the person out of other devices.
    await supabase?.auth.signOut({ scope: 'local' })
  }, [])

  const value = useMemo<AccountState>(() => {
    const profiles = current?.profiles ?? []
    return {
      ready,
      session,
      profiles,
      profilesReady: current !== null,
      profilesError: current?.error ?? null,
      profile: profiles.find((p) => p.id === selectedId) ?? null,
      selectProfile,
      saveProfile,
      deleteProfile,
      reloadProfiles,
      signOut,
    }
  }, [ready, session, current, selectedId, selectProfile, saveProfile, deleteProfile, reloadProfiles, signOut])

  return <AccountContext value={value}>{children}</AccountContext>
}
