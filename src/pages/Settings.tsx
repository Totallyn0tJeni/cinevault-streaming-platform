import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ProfileForm } from '../components/ProfileForm'
import { usePageTitle } from '../lib/hooks'
import { supabase } from '../lib/supabase'
import { useAccount } from '../state/account'
import { useToast } from '../state/toast'
import { Field, FormError, MIN_PASSWORD, useSubmit } from './auth'

function Section({ heading, note, children }: { heading: string; note: string; children: ReactNode }) {
  return (
    <section aria-label={heading} className="grid gap-6 py-10 md:grid-cols-[16rem_minmax(0,26rem)] md:gap-14">
      <div>
        <h2 className="text-xl font-bold">{heading}</h2>
        <p className="mt-2 text-sm text-muted">{note}</p>
      </div>
      <div>{children}</div>
    </section>
  )
}

export default function Settings() {
  usePageTitle('Settings')
  const { session, profile, signOut } = useAccount()
  const toast = useToast()
  const navigate = useNavigate()

  const email = useSubmit(async (form) => {
    const next = String(form.get('email'))
    if (next === session?.user.email) throw new Error('That is already your email address.')
    const { error } = await supabase!.auth.updateUser({ email: next })
    if (error) throw new Error(error.message)
    toast('Check your inbox to confirm the new address')
  })
  const password = useSubmit(async (form) => {
    const { error } = await supabase!.auth.updateUser({ password: String(form.get('password')) })
    if (error) throw new Error(error.message)
    toast('Your password has been changed')
  })

  return (
    <main className="gutter pt-28">
      <h1 className="display mb-4 text-4xl sm:text-5xl">Settings</h1>
      <Section heading="Profile" note="The name and picture for the profile you are using now.">
        {profile && (
          <ProfileForm key={profile.id} profile={profile} onSaved={() => toast('Profile saved')}>
            <button type="button" className="btn-quiet" onClick={() => void navigate('/profiles')}>
              All profiles
            </button>
          </ProfileForm>
        )}
      </Section>
      <Section heading="Email" note="Used to log in. A change takes effect once you confirm it by email.">
        <form onSubmit={email.onSubmit} className="space-y-4">
          <Field label="Email address" name="email" type="email" autoComplete="email" defaultValue={session?.user.email} />
          <FormError>{email.error}</FormError>
          <button type="submit" className="btn-light" disabled={email.pending}>
            Change email
          </button>
        </form>
      </Section>
      <Section heading="Password" note="Applies to every profile on this account.">
        <form onSubmit={password.onSubmit} className="space-y-4">
          <Field
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            hint={`At least ${MIN_PASSWORD} characters`}
          />
          <FormError>{password.error}</FormError>
          <button type="submit" className="btn-light" disabled={password.pending}>
            Change password
          </button>
        </form>
      </Section>
      <Section heading="Log out" note="Only logs out of this device.">
        <button type="button" className="btn-quiet" onClick={() => void signOut().then(() => navigate('/'))}>
          Log out
        </button>
      </Section>
    </main>
  )
}
