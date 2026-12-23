import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  ExternalLink,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react'
import { ROLE_LABELS, type Permission } from '@mmc/shared'
import { useAuth } from '../lib/auth'
import { NotificationsProvider, useNotifications } from '../lib/notifications'
import { NotificationBell, NotificationToasts } from './NotificationCenter'
import { cn } from './ui'

const logoUrl = `${import.meta.env.BASE_URL}favicon.png`

const NAV_ITEMS: Array<{ to: string; label: string; icon: any; permission?: Permission; end?: boolean }> = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, permission: 'reports.view', end: true },
  { to: '/admin/leads', label: 'Leads', icon: Inbox, permission: 'leads.view' },
  { to: '/admin/clients', label: 'Clients', icon: Users, permission: 'clients.view' },
  { to: '/admin/projects', label: 'Projects', icon: FolderKanban, permission: 'projects.view' },
  { to: '/admin/tasks', label: 'Tasks', icon: ListChecks, permission: 'tasks.view' },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell, end: true },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3, permission: 'reports.view' },
  { to: '/admin/settings', label: 'Settings', icon: Settings, permission: 'settings.view' },
]

export default function AdminLayout() {
  return (
    <NotificationsProvider>
      <AdminLayoutContent />
    </NotificationsProvider>
  )
}

function AdminLayoutContent() {
  const { user, can, logout } = useAuth()
  const { unreadCount } = useNotifications()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen])

  if (!user) return null
  const navItems = NAV_ITEMS.filter((item) => !item.permission || can(item.permission))

  async function handleLogout() {
    setSigningOut(true)
    await logout()
    setSigningOut(false)
    navigate('/admin/login', { replace: true })
  }

  const nav = (
    <nav aria-label="Dashboard navigation" className="flex flex-1 flex-col gap-1">
      {navItems.map((item) => {
        const Icon = item.icon
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-lg px-3.5 text-sm font-semibold transition-colors',
                isActive
                  ? 'bg-gold text-ink'
                  : 'text-mist/75 hover:bg-white/[0.07] hover:text-white',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {item.to === '/admin/notifications' && unreadCount > 0 && (
                  <span
                    className={cn(
                      'ml-auto inline-grid min-h-5 min-w-5 place-items-center rounded-full px-1.5 text-[0.62rem] font-extrabold leading-none',
                      isActive ? 'bg-ink text-white' : 'bg-gold text-ink',
                    )}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </>
            )}
          </NavLink>
        )
      })}
    </nav>
  )

  const sidebarFooter = (
    <div className="border-t border-white/10 pt-4">
      <div className="flex items-center gap-3 px-1">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gold font-display text-lg font-extrabold text-ink">
          {user.fullName.trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-gold">
            {ROLE_LABELS[user.role]}
            {user.role === 'staff' && user.canViewFinancials ? ' · Financials' : ''}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-col gap-1">
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex min-h-10 items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-mist/70 transition hover:bg-white/[0.07] hover:text-white"
        >
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          View website
        </a>
        <button
          type="button"
          onClick={handleLogout}
          disabled={signingOut}
          className="flex min-h-10 items-center gap-3 rounded-lg px-3.5 text-left text-sm font-medium text-mist/70 transition hover:bg-white/[0.07] hover:text-white disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {signingOut ? 'Signing out...' : 'Sign out'}
        </button>
      </div>
    </div>
  )

  return (
    <div className="min-h-svh bg-canvas">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-ink px-4 py-6 text-white lg:flex">
        <Link to="/admin" className="mb-8 flex items-center gap-3 rounded-lg px-1.5">
          <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white">
            <img src={logoUrl} alt="" className="h-full w-full object-contain" />
          </span>
          <span className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide">
            MMC <span className="text-gold">Ops</span>
          </span>
        </Link>
        {nav}
        <div className="mt-6">{sidebarFooter}</div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open dashboard menu"
              aria-expanded={menuOpen}
              className="grid h-10 w-10 place-items-center rounded-lg border border-line text-ink lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.2em] text-blue">
                M.M. Carpio Construction Services
              </p>
              <p className="text-sm font-semibold text-ink">Operations dashboard</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="hidden items-center gap-2 text-xs text-steel sm:flex">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
              Internal workspace
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[92rem] px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Outlet />
        </main>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/60 backdrop-blur-sm" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <div className="absolute inset-y-0 left-0 flex w-[min(19rem,86vw)] flex-col bg-ink px-4 py-5 text-white shadow-lift">
            <div className="mb-5 flex items-center justify-between">
              <Link to="/admin" onClick={() => setMenuOpen(false)} className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-white">
                  <img src={logoUrl} alt="" className="h-full w-full object-contain" />
                </span>
                <span className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide">
                  MMC <span className="text-gold">Ops</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close dashboard menu"
                className="grid h-10 w-10 place-items-center rounded-lg border border-white/20 text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            {nav}
            <div className="mt-6">{sidebarFooter}</div>
          </div>
        </div>
      )}

      <NotificationToasts />
    </div>
  )
}
