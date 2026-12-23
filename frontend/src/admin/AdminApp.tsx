import { useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import AdminLayout from './components/AdminLayout'
import { buttonClass } from './components/ui'
import { AuthProvider, useAuth } from './lib/auth'
import { AcceptInvitePage, ForgotPasswordPage, LoginPage, ResetPasswordPage } from './pages/AuthPages'
import { ClientDetailPage, ClientsPage } from './pages/ClientsPages'
import LeadDetailPage from './pages/LeadDetailPage'
import LeadsPage from './pages/LeadsPage'
import NotificationsPage from './pages/NotificationsPage'
import { OverviewPage } from './pages/OverviewPage'
import { ProjectDetailPage, ProjectsPage } from './pages/ProjectsPages'
import ReportsPage from './pages/ReportsPage'
import SettingsPage from './pages/SettingsPage'
import TasksPage from './pages/TasksPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
})

function ProtectedRoute() {
  const { status } = useAuth()
  const location = useLocation()

  if (status === 'loading') {
    return (
      <div className="flex min-h-svh items-center justify-center gap-3 bg-canvas text-sm text-steel">
        <LoaderCircle className="h-5 w-5 animate-spin text-blue" aria-hidden="true" />
        Checking your session...
      </div>
    )
  }

  if (status === 'anonymous') {
    const next = `${location.pathname}${location.search}`
    return <Navigate to={`/admin/login?next=${encodeURIComponent(next)}`} replace />
  }

  return <Outlet />
}

function ForbiddenPage() {
  return (
    <div className="rounded-xl border border-line bg-white p-8 text-center shadow-card">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-blue">403 · Forbidden</p>
      <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none text-ink">You do not have access.</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-steel">
        Your role does not include this page or action. If you need access, ask an Admin to review your team role.
      </p>
      <Link to="/admin" className={buttonClass('navy', 'mt-5')}>Back to overview</Link>
    </div>
  )
}

function DashboardNotFound() {
  return (
    <div className="rounded-xl border border-line bg-white p-8 text-center shadow-card">
      <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-blue">404 · Not found</p>
      <h1 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none text-ink">That dashboard page does not exist.</h1>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-steel">
        Check the address or return to the overview to continue working.
      </p>
      <Link to="/admin" className={buttonClass('navy', 'mt-5')}>Back to overview</Link>
    </div>
  )
}

export default function AdminApp() {
  useEffect(() => {
    const previousTitle = document.title
    const robotsMeta = document.head.querySelector('meta[name="robots"]')
    const previousRobots = robotsMeta?.getAttribute('content') ?? null
    document.title = 'MMC Operations Dashboard'
    if (robotsMeta) robotsMeta.setAttribute('content', 'noindex, nofollow')
    return () => {
      document.title = previousTitle
      if (robotsMeta && previousRobots !== null) robotsMeta.setAttribute('content', previousRobots)
    }
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Routes>
          <Route path="login" element={<LoginPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="accept-invite" element={<AcceptInvitePage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AdminLayout />}>
              <Route index element={<OverviewPage />} />
              <Route path="leads" element={<LeadsPage />} />
              <Route path="leads/:id" element={<LeadDetailPage />} />
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:id" element={<ClientDetailPage />} />
              <Route path="projects" element={<ProjectsPage />} />
              <Route path="projects/:id" element={<ProjectDetailPage />} />
              <Route path="tasks" element={<TasksPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="forbidden" element={<ForbiddenPage />} />
              <Route path="*" element={<DashboardNotFound />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </QueryClientProvider>
  )
}
