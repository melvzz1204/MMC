import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, LoaderCircle, LockKeyhole } from 'lucide-react'
import { ROLE_LABELS, type Role } from '@mmc/shared'
import { ApiError, apiFetch } from '../lib/api'
import { safeNextPath, useAuth } from '../lib/auth'
import { Button, Field, Notice, cn } from '../components/ui'

const logoUrl = `${import.meta.env.BASE_URL}favicon.png`

function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div className="grid min-h-svh bg-canvas lg:grid-cols-[0.9fr_1.1fr]">
      <aside className="relative hidden overflow-hidden bg-ink px-10 py-10 text-white lg:flex lg:flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgb(255 255 255 / 0.055) 1px, transparent 1px), linear-gradient(to bottom, rgb(255 255 255 / 0.055) 1px, transparent 1px)',
            backgroundSize: '76px 76px',
          }}
        />
        <div className="relative flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center overflow-hidden rounded-full bg-white">
            <img src={logoUrl} alt="" className="h-full w-full object-contain" />
          </span>
          <div>
            <p className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide">M.M. Carpio</p>
            <p className="mt-1 text-[0.6rem] font-semibold uppercase tracking-[0.24em] text-white/60">
              Construction Services
            </p>
          </div>
        </div>

        <div className="relative mt-auto">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-gold">Operations Dashboard</p>
          <h1 className="mt-4 max-w-lg font-display text-6xl font-extrabold uppercase leading-[0.9]">
            Leads in. <span className="text-gold">Projects moving.</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-mist/70">
            One internal workspace for quote requests, client follow-ups, project delivery, and the numbers that
            tell you what needs attention next.
          </p>
          <div className="mt-8 flex flex-wrap gap-3 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-white/65">
            <span className="rounded-full border border-white/15 px-3 py-2">Leads and follow-ups</span>
            <span className="rounded-full border border-white/15 px-3 py-2">Live project health</span>
            <span className="rounded-full border border-white/15 px-3 py-2">Role-based access</span>
          </div>
        </div>
        <p className="relative mt-10 text-xs text-white/45">Staff access only. Activity is logged for accountability.</p>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10 sm:py-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-3 lg:hidden">
            <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-white shadow-card">
              <img src={logoUrl} alt="M.M. Carpio Construction Services" className="h-full w-full object-contain" />
            </span>
            <span className="font-display text-xl font-extrabold uppercase leading-none">MMC Ops</span>
          </Link>
          <a
            href="/"
            className="ml-auto inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-xs font-bold uppercase tracking-[0.12em] text-steel transition hover:text-blue"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to website
          </a>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div className="mb-7">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-ink text-gold">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-5xl">
              {title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-steel">{subtitle}</p>
          </div>
          {children}
        </div>
        <p className="text-center text-xs text-steel">
          M.M. Carpio Construction Services · Internal dashboard
        </p>
      </main>
    </div>
  )
}

export function LoginPage() {
  const { user, status, login } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const next = safeNextPath(searchParams.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (status !== 'loading' && user) return <Navigate to={next} replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (submitting) return
    setError('')
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setSubmitting(true)
    try {
      await login(email.trim(), password)
      navigate(next, { replace: true })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Unable to sign in. Try again.')
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Welcome back."
      subtitle="Sign in with your staff account to open the operations dashboard."
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {error && <Notice tone="red">{error}</Notice>}
        <Field id="login-email" label="Email address" required>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            className="dash-input"
            placeholder="you@mmc.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field id="login-password" label="Password" required>
          <div className="relative">
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className="dash-input pr-12"
              placeholder="Enter your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-steel hover:bg-mist hover:text-ink"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </Field>
        <div className="flex justify-end">
          <Link
            to="/admin/forgot-password"
            className="text-xs font-semibold text-blue underline-offset-4 hover:underline"
          >
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" disabled={submitting} className="min-h-12 w-full">
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {submitting ? 'Signing in...' : 'Sign in'}
        </Button>
        <p className="pt-1 text-center text-xs leading-relaxed text-steel">
          Accounts are created by invitation from an Admin. Need access? Contact the MMC office.
        </p>
      </form>
    </AuthShell>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!email.trim()) {
      setError('Enter your email address.')
      return
    }
    setSubmitting(true)
    try {
      await apiFetch('/auth/forgot-password', { method: 'POST', body: { email: email.trim() } })
      setSent(true)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not send the reset request.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Reset password."
      subtitle="Enter your account email. If an active account matches, we will send a single-use reset link that expires in 30 minutes."
    >
      {sent ? (
        <div className="space-y-4">
          <Notice tone="green">
            If an active account matches that email, a password reset link has been sent. Check the inbox and spam
            folder.
          </Notice>
          <Link to="/admin/login" className="inline-flex text-sm font-semibold text-blue underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && <Notice tone="red">{error}</Notice>}
          <Field id="forgot-email" label="Email address" required>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              className="dash-input"
              placeholder="you@mmc.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={submitting} className="min-h-12 w-full">
            {submitting ? 'Sending...' : 'Send reset link'}
          </Button>
          <Link
            to="/admin/login"
            className="flex items-center justify-center gap-2 text-xs font-semibold text-steel hover:text-blue"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to sign in
          </Link>
        </form>
      )}
    </AuthShell>
  )
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (!token) {
      setError('This reset link is missing its token. Request a new link from the sign-in page.')
      return
    }
    if (password.length < 12) {
      setError('Use at least 12 characters for your new password.')
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await apiFetch('/auth/reset-password', { method: 'POST', body: { token, password } })
      setDone(true)
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not reset your password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Choose a new password."
      subtitle="Use at least 12 characters. Resetting your password signs out every existing session."
    >
      {done ? (
        <div className="space-y-4">
          <Notice tone="green">Your password has been reset. You can now sign in with your new password.</Notice>
          <Link
            to="/admin/login"
            className="inline-flex min-h-11 items-center rounded-lg bg-gold px-4 text-sm font-bold uppercase tracking-[0.1em] text-ink"
          >
            Go to sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && <Notice tone="red">{error}</Notice>}
          <Field id="reset-password" label="New password" hint="At least 12 characters." required>
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              className="dash-input"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field id="reset-confirm" label="Confirm new password" required>
            <input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              className="dash-input"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={submitting} className="min-h-12 w-full">
            {submitting ? 'Resetting...' : 'Reset password'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

interface InviteInfo {
  email: string
  fullName: string
  role: Role
}

export function AcceptInvitePage() {
  const { acceptInvite, user, status } = useAuth()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const navigate = useNavigate()
  const [invite, setInvite] = useState<InviteInfo | null>(null)
  const [loadError, setLoadError] = useState(token ? '' : 'This invitation link is missing its token.')
  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!token) return undefined
    apiFetch<InviteInfo>(`/auth/invite?token=${encodeURIComponent(token)}`)
      .then((data) => {
        if (cancelled) return
        setInvite(data)
        setFullName(data.fullName)
      })
      .catch((caught) => {
        if (cancelled) return
        setLoadError(caught instanceof ApiError ? caught.message : 'This invitation is invalid or has expired.')
      })
    return () => {
      cancelled = true
    }
  }, [token])

  if (status !== 'loading' && user) return <Navigate to="/admin" replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (fullName.trim().length < 2) {
      setError('Enter your full name.')
      return
    }
    if (password.length < 12) {
      setError('Use at least 12 characters for your password.')
      return
    }
    if (password !== confirm) {
      setError('The passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      await acceptInvite({ token, fullName: fullName.trim(), password })
      navigate('/admin', { replace: true })
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Could not activate your account.')
      setSubmitting(false)
    }
  }

  return (
    <AuthShell
      title="Activate your account."
      subtitle="You were invited to the MMC operations dashboard. Confirm your name and set a password to continue."
    >
      {loadError ? (
        <div className="space-y-4">
          <Notice tone="red">{loadError}</Notice>
          <Link to="/admin/login" className="inline-flex text-sm font-semibold text-blue underline-offset-4 hover:underline">
            Back to sign in
          </Link>
        </div>
      ) : !invite ? (
        <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-6 text-sm text-steel">
          <LoaderCircle className="h-5 w-5 animate-spin text-blue" aria-hidden="true" />
          Checking your invitation...
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {error && <Notice tone="red">{error}</Notice>}
          <Notice tone="blue">
            Account: <strong>{invite.email}</strong> · Role: <strong>{ROLE_LABELS[invite.role]}</strong>
          </Notice>
          <Field id="invite-name" label="Full name" required>
            <input
              id="invite-name"
              type="text"
              autoComplete="name"
              className="dash-input"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
            />
          </Field>
          <Field id="invite-password" label="Password" hint="At least 12 characters." required>
            <input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              className={cn('dash-input')}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field id="invite-confirm" label="Confirm password" required>
            <input
              id="invite-confirm"
              type="password"
              autoComplete="new-password"
              className="dash-input"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={submitting} className="min-h-12 w-full">
            {submitting ? 'Activating account...' : 'Activate account'}
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
