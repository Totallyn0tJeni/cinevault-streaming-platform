import { Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, type Location } from 'react-router'
import { Avatar } from '../components/Avatar'
import { Wordmark } from '../components/Layout'
import { ProfileForm } from '../components/ProfileForm'
import { LoadError, Spinner } from '../components/ui'
import { usePageTitle } from '../lib/hooks'
import type { Profile } from '../lib/library'
import { useAccount } from '../state/account'
import { useToast } from '../state/toast'

const MAX_PROFILES = 5

function DeleteButton({ profile, onDeleted }: { profile: Profile; onDeleted: () => void }) {
  const { deleteProfile } = useAccount()
  const toast = useToast()
  const [confirming, setConfirming] = useState(false)
  const remove = async () => {
    try {
      await deleteProfile(profile.id)
      toast(`Deleted ${profile.name}`)
      onDeleted()
    } catch {
      toast('The profile could not be deleted. Try again.', 'error')
    }
  }
  if (!confirming) {
    return (
      <button type="button" className="btn-quiet" onClick={() => setConfirming(true)}>
        Delete profile
      </button>
    )
  }
  return (
    <div className="basis-full space-y-3 pt-3">
      <p className="text-sm text-muted">
        This also deletes the list, history and progress saved for {profile.name}. It cannot be undone.
      </p>
      <button type="button" className="btn-primary" onClick={() => void remove()}>
        Delete {profile.name}
      </button>
    </div>
  )
}

export default function Profiles() {
  const { profiles, profilesReady, profilesError, reloadProfiles, selectProfile, signOut } = useAccount()
  const [editing, setEditing] = useState<Profile | 'new' | null>(null)
  const [managing, setManaging] = useState(false)
  const from = (useLocation().state as { from?: Location } | null)?.from
  const navigate = useNavigate()

  const firstRun = profilesReady && !profilesError && profiles.length === 0
  const form = firstRun ? 'new' : editing
  const heading = firstRun
    ? 'Create your first profile'
    : form === 'new'
      ? 'New profile'
      : form
        ? `Edit ${form.name}`
        : managing
          ? 'Manage profiles'
          : 'Who’s watching?'
  usePageTitle(heading)

  if (!profilesReady) return <Spinner />

  const choose = (profile: Profile) => {
    selectProfile(profile.id)
    void navigate(from ? `${from.pathname}${from.search}` : '/', { replace: true })
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="gutter flex h-16 items-center justify-between">
        <Wordmark />
        <button type="button" className="btn-quiet" onClick={() => void signOut()}>
          Log out
        </button>
      </header>
      <main className={`mx-auto w-full grow px-5 pt-[8dvh] pb-16 ${form ? 'max-w-md' : 'max-w-4xl'}`}>
        <h1 className="display mb-10 text-4xl sm:text-5xl">{heading}</h1>
        {profilesError ? (
          <LoadError error={new Error(profilesError)} onRetry={reloadProfiles} />
        ) : form ? (
          <ProfileForm
            key={form === 'new' ? 'new' : form.id}
            profile={form === 'new' ? undefined : form}
            onSaved={(saved) => (firstRun ? choose(saved) : setEditing(null))}
          >
            {!firstRun && (
              <button type="button" className="btn-quiet" onClick={() => setEditing(null)}>
                Cancel
              </button>
            )}
            {form !== 'new' && <DeleteButton profile={form} onDeleted={() => setEditing(null)} />}
          </ProfileForm>
        ) : (
          <>
            <ul className="flex flex-wrap gap-6 sm:gap-8">
              {profiles.map((profile) => (
                <li key={profile.id}>
                  <button
                    type="button"
                    aria-label={managing ? `Edit ${profile.name}` : `Watch as ${profile.name}`}
                    onClick={() => (managing ? setEditing(profile) : choose(profile))}
                    className="group w-28 rounded-md sm:w-32"
                  >
                    <span className="relative block">
                      <Avatar avatar={profile.avatar} className="aspect-square w-full transition-transform group-hover:scale-105" />
                      {managing && (
                        <span className="absolute inset-0 grid place-items-center rounded-md bg-ink/60">
                          <Pencil className="size-6" aria-hidden />
                        </span>
                      )}
                    </span>
                    <span className="mt-3 block truncate text-center font-medium">{profile.name}</span>
                  </button>
                </li>
              ))}
              {profiles.length < MAX_PROFILES && (
                <li>
                  <button type="button" onClick={() => setEditing('new')} className="group w-28 rounded-md sm:w-32">
                    <span className="grid aspect-square w-full place-items-center rounded-md bg-surface text-muted group-hover:bg-raised">
                      <Plus className="size-9" aria-hidden />
                    </span>
                    <span className="mt-3 block text-center font-medium text-muted">Add profile</span>
                  </button>
                </li>
              )}
            </ul>
            <button type="button" className="btn-quiet mt-12" onClick={() => setManaging(!managing)}>
              {managing ? 'Done' : 'Manage profiles'}
            </button>
          </>
        )}
      </main>
    </div>
  )
}
