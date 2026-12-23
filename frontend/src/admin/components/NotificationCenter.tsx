import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  FolderKanban,
  Inbox,
  ListChecks,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useNotifications, type AdminNotification } from '../lib/notifications'
import { formatDateTime } from '../lib/format'
import { cn } from './ui'

const notificationIcons: Record<string, any> = {
  'lead.created': Inbox,
  'lead.assigned': UserPlus,
  'lead.converted': FolderKanban,
  'project.assigned': FolderKanban,
  'project.member_added': Users,
  'project.stage': FolderKanban,
  'task.assigned': ListChecks,
  'team.joined': Users,
}

const notificationTones: Record<string, string> = {
  'lead.created': 'bg-blue/10 text-blue',
  'lead.assigned': 'bg-gold/30 text-ink',
  'lead.converted': 'bg-emerald-50 text-emerald-700',
  'project.assigned': 'bg-blue/10 text-blue',
  'project.member_added': 'bg-blue/10 text-blue',
  'project.stage': 'bg-gold/30 text-ink',
  'task.assigned': 'bg-gold/30 text-ink',
  'team.joined': 'bg-emerald-50 text-emerald-700',
}

function relativeTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const diff = Date.now() - date.getTime()
  if (diff < 45_000) return 'Just now'
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return formatDateTime(value)
}

export function NotificationRow({
  notification,
  onOpen,
  onRemove,
}: {
  notification: AdminNotification
  onOpen?: (notification: AdminNotification) => void
  onRemove?: (notification: AdminNotification) => void
}) {
  const Icon = notificationIcons[notification.type] ?? Bell
  const tone = notificationTones[notification.type] ?? 'bg-canvas text-steel'
  const unread = !notification.readAt

  const body = (
    <>
      <span
        className={cn(
          'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg',
          tone,
        )}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-2">
          <span
            className={cn(
              'block text-sm leading-snug',
              unread ? 'font-semibold text-ink' : 'font-medium text-steel',
            )}
          >
            {notification.title}
          </span>
          {unread && (
            <span
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue"
              aria-label="Unread"
            />
          )}
        </span>
        {notification.body && (
          <span className="mt-0.5 block text-xs leading-relaxed text-steel">
            {notification.body}
          </span>
        )}
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.64rem] font-bold uppercase tracking-[0.08em] text-steel/80">
          {notification.importance === 'high' && (
            <span className="rounded-full bg-gold/30 px-1.5 py-0.5 text-[0.58rem] text-ink">
              Important
            </span>
          )}
          <span title={formatDateTime(notification.createdAt)}>
            {relativeTime(notification.createdAt)}
          </span>
          {notification.actorName && <span>· {notification.actorName}</span>}
        </span>
      </span>
    </>
  )

  return (
    <div
      className={cn(
        'flex items-start gap-1 rounded-lg border transition-colors',
        unread ? 'border-blue/15 bg-blue/[0.04]' : 'border-transparent hover:bg-canvas',
      )}
    >
      {notification.link ? (
        <Link
          to={notification.link}
          onClick={() => onOpen?.(notification)}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-lg px-3 py-2.5"
        >
          {body}
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => onOpen?.(notification)}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-lg px-3 py-2.5 text-left"
        >
          {body}
        </button>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(notification)}
          aria-label={`Dismiss notification: ${notification.title}`}
          className="mr-1 mt-2 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-steel/70 transition hover:bg-white hover:text-red-700"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

export function NotificationBell() {
  const {
    notifications,
    unreadCount,
    connected,
    loading,
    markRead,
    markAllRead,
  } = useNotifications()
  const [openPath, setOpenPath] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const open = openPath === location.pathname
  const setOpen = (next: boolean) => setOpenPath(next ? location.pathname : null)

  useEffect(() => {
    if (!open) return undefined
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenPath(null)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenPath(null)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('touchstart', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('touchstart', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const recent = notifications.slice(0, 8)
  const badge = unreadCount > 99 ? '99+' : String(unreadCount)

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="true"
        className="relative grid h-10 w-10 place-items-center rounded-lg border border-line bg-white text-ink transition hover:border-blue/40 hover:text-blue"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 grid min-h-5 min-w-5 place-items-center rounded-full bg-gold px-1 text-[0.62rem] font-extrabold leading-none text-ink shadow-sm ring-2 ring-white">
            {badge}
          </span>
        )}
        <span
          className={cn(
            'absolute bottom-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-white',
            connected ? 'bg-emerald-500' : 'bg-amber-400',
          )}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-line bg-white shadow-lift">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-blue">
                Live inbox
              </p>
              <p className="font-display text-xl font-extrabold uppercase leading-none text-ink">
                Notifications
              </p>
            </div>
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={unreadCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-[0.64rem] font-bold uppercase tracking-[0.08em] text-steel transition hover:border-blue/40 hover:text-blue disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Mark all read
            </button>
          </div>
          <div className="max-h-[24rem] space-y-1 overflow-y-auto p-2">
            {loading ? (
              <p className="px-3 py-6 text-center text-sm text-steel">
                Loading notifications...
              </p>
            ) : recent.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm leading-relaxed text-steel">
                You are all caught up. New leads, assignments, and updates will appear
                here live.
              </p>
            ) : (
              recent.map((item) => (
                <NotificationRow
                  key={item.id}
                  notification={item}
                  onOpen={(notification) => {
                    if (!notification.readAt) void markRead(notification.id)
                    setOpen(false)
                  }}
                />
              ))
            )}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-line bg-canvas/60 px-4 py-2.5">
            <Link
              to="/admin/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-bold uppercase tracking-[0.1em] text-blue hover:text-blue-deep"
            >
              View all notifications
            </Link>
            <span
              className={cn(
                'text-[0.62rem] font-bold uppercase tracking-[0.1em]',
                connected ? 'text-emerald-700' : 'text-amber-700',
              )}
            >
              {connected ? 'Live' : 'Reconnecting'}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

export function NotificationToasts() {
  const { toasts, dismissToast, markRead } = useNotifications()
  const navigate = useNavigate()
  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed right-4 top-20 z-[80] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2 sm:right-6"
    >
      {toasts.map((toast) => {
        const notification = toast.notification
        const Icon = notificationIcons[notification.type] ?? Bell
        const tone = notificationTones[notification.type] ?? 'bg-canvas text-steel'
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-white p-3 shadow-lift"
          >
            <span
              className={cn(
                'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg',
                tone,
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                if (!notification.readAt) void markRead(notification.id)
                dismissToast(toast.id)
                if (notification.link) navigate(notification.link)
              }}
            >
              <span className="block text-[0.62rem] font-bold uppercase tracking-[0.16em] text-blue">
                Live update
              </span>
              <span className="mt-0.5 block text-sm font-semibold leading-snug text-ink">
                {notification.title}
              </span>
              {notification.body && (
                <span className="mt-0.5 block text-xs leading-relaxed text-steel">
                  {notification.body}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-steel transition hover:bg-canvas hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
