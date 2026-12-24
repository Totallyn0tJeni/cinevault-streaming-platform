import { useState, type ReactNode } from 'react'
import type { Profile } from '../lib/library'
import { Field, FormError, useSubmit } from '../pages/auth'
import { useAccount } from '../state/account'
import { Avatar, AVATARS } from './Avatar'

export function ProfileForm({
  profile,
  onSaved,
  children,
}: {
  profile?: Profile
  onSaved: (profile: Profile) => void
  children?: ReactNode
}) {
  const { saveProfile } = useAccount()
  const [avatar, setAvatar] = useState(profile?.avatar ?? 'ember')
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const name = String(form.get('name')).trim()
    if (!name) throw new Error('Enter a name for this profile.')
    onSaved(await saveProfile({ id: profile?.id, name, avatar }))
  })
  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <Field label="Name" name="name" maxLength={30} defaultValue={profile?.name} autoComplete="off" />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Avatar</legend>
        <div className="flex flex-wrap gap-2.5">
          {Object.entries(AVATARS).map(([id, { label }]) => (
            <label key={id} className="cursor-pointer rounded-md p-1 has-checked:bg-text has-focus-visible:outline-2">
              <input
                type="radio"
                name="avatar"
                value={id}
                checked={avatar === id}
                onChange={() => setAvatar(id)}
                className="sr-only"
                aria-label={label}
              />
              <Avatar avatar={id} className="size-14" />
            </label>
          ))}
        </div>
      </fieldset>
      <FormError>{error}</FormError>
      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn-light" disabled={pending}>
          {pending ? 'Saving' : 'Save profile'}
        </button>
        {children}
      </div>
    </form>
  )
}
