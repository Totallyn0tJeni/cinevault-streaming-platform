import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, type Location } from 'react-router'
import { Wordmark } from '../components/Layout'
import { Spinner } from '../components/ui'
import { usePageTitle } from '../lib/hooks'
import { supabase } from '../lib/supabase'
import { useAccount } from '../state/account'
import { useToast } from '../state/toast'

export const MIN_PASSWORD = 8

export function Field({ label, hint, ...input }: { label: string; hint?: string } & React.ComponentProps<'input'>) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <input className="field mt-1.5" required {...input} />
      {hint && <span className="mt-1.5 block font-normal text-muted">{hint}</span>}
    </label>
  )
}

/** Runs a submit handler with pending and error state. */
export function useSubmit(action: (form: FormData) => Promise<void>) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError('')
    try {
      await action(form)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again.')
    } finally {
      setPending(false)
    }
  }
  return { pending, error, onSubmit: (event: FormEvent<HTMLFormElement>) => void onSubmit(event) }
}

export const FormError = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="text-sm font-medium text-accent-bright">
      {children}
    </p>
  ) : null

function AuthPage({ heading, children }: { heading: string; children: ReactNode }) {
  usePageTitle(heading)
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="gutter flex h-16 items-center">
        <Wordmark />
      </header>
      <main className="mx-auto w-full max-w-md grow px-5 pt-[8dvh] pb-16">
        <h1 className="display mb-8 text-4xl">{heading}</h1>
        {supabase ? (
          children
        ) : (
          <div className="space-y-5 text-muted">
            <p>
              Accounts need a Supabase project. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local, then
              restart the app.
            </p>
            <Link to="/" className="btn-light">
              Browse without an account
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}

const link = 'font-medium text-text underline underline-offset-4'

function useReturnPath() {
  const from = (useLocation().state as { from?: Location } | null)?.from
  return from ? `${from.pathname}${from.search}` : '/'
}

export function Login() {
  const { session } = useAccount()
  const returnTo = useReturnPath()
  const location = useLocation()
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const { error: failure } = await supabase!.auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    if (failure) throw new Error(failure.message)
  })
  if (session) return <Navigate to={returnTo} replace />
  return (
    <AuthPage heading="Log in">
      <form onSubmit={onSubmit} className="space-y-5">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <FormError>{error}</FormError>
        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? 'Logging in' : 'Log in'}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        <Link to="/forgot-password" className={link}>
          Forgot your password?
        </Link>
      </p>
      <p className="mt-3 text-sm text-muted">
        New to CineVault?{' '}
        <Link to="/signup" state={location.state} className={link}>
          Create an account
        </Link>
      </p>
    </AuthPage>
  )
}

export function Signup() {
  const { session } = useAccount()
  const returnTo = useReturnPath()
  const location = useLocation()
  const [sentTo, setSentTo] = useState('')
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const email = String(form.get('email'))
    const { data, error: failure } = await supabase!.auth.signUp({
      email,
      password: String(form.get('password')),
      options: { emailRedirectTo: window.location.origin },
    })
    if (failure) throw new Error(failure.message)
    // No session means the project requires the address to be confirmed first.
    if (!data.session) setSentTo(email)
  })
  if (session) return <Navigate to={returnTo} replace />
  if (sentTo) {
    return (
      <AuthPage heading="Check your email">
        <p className="text-muted">We sent a confirmation link to {sentTo}. Open it to finish creating your account.</p>
      </AuthPage>
    )
  }
  return (
    <AuthPage heading="Create an account">
      <form onSubmit={onSubmit} className="space-y-5">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PASSWORD}
          hint={`At least ${MIN_PASSWORD} characters`}
        />
        <FormError>{error}</FormError>
        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? 'Creating account' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" state={location.state} className={link}>
          Log in
        </Link>
      </p>
    </AuthPage>
  )
}

export function ForgotPassword() {
  const [sent, setSent] = useState(false)
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const { error: failure } = await supabase!.auth.resetPasswordForEmail(String(form.get('email')), {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (failure) throw new Error(failure.message)
    setSent(true)
  })
  return (
    <AuthPage heading="Reset your password">
      {sent ? (
        // Worded so it never reveals whether an address has an account.
        <p role="status" className="text-muted">
          If that address has an account, a reset link is on its way. Check your inbox and spam folder.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="space-y-5">
          <Field label="Email" name="email" type="email" autoComplete="email" />
          <FormError>{error}</FormError>
          <button type="submit" className="btn-primary w-full" disabled={pending}>
            {pending ? 'Sending link' : 'Send reset link'}
          </button>
        </form>
      )}
      <p className="mt-6 text-sm">
        <Link to="/login" className={link}>
          Back to log in
        </Link>
      </p>
    </AuthPage>
  )
}

export function ResetPassword() {
  const { ready, session } = useAccount()
  const navigate = useNavigate()
  const toast = useToast()
  const { pending, error, onSubmit } = useSubmit(async (form) => {
    const { error: failure } = await supabase!.auth.updateUser({ password: String(form.get('password')) })
    if (failure) throw new Error(failure.message)
    toast('Your password has been changed')
    void navigate('/')
  })
  if (!ready) return <Spinner />
  return (
    <AuthPage heading="Choose a new password">
      {session ? (
        <form onSubmit={onSubmit} className="space-y-5">
          <Field
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            hint={`At least ${MIN_PASSWORD} characters`}
          />
          <FormError>{error}</FormError>
          <button type="submit" className="btn-primary w-full" disabled={pending}>
            {pending ? 'Saving' : 'Save new password'}
          </button>
        </form>
      ) : (
        <div className="space-y-5 text-muted">
          <p>This reset link has expired or was already used.</p>
          <Link to="/forgot-password" className="btn-light">
            Send a new link
          </Link>
        </div>
      )}
    </AuthPage>
  )
}
