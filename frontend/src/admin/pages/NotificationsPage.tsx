import { useState } from 'react'
import { BellRing, CheckCheck, RefreshCw, Wifi, WifiOff } from 'lucide-react'
import { useNotifications } from '../lib/notifications'
import { NotificationRow } from '../components/NotificationCenter'
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageHeader,
  cn,
} from '../components/ui'

type Filter = 'all' | 'unread'

export default function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    connected,
    loading,
    error,
    markRead,
    markAllRead,
    removeNotification,
    refresh,
  } = useNotifications()
  const [filter, setFilter] = useState<Filter>('all')

  const visible =
    filter === 'unread' ? notifications.filter((item) => !item.readAt) : notifications

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Team inbox"
        title="Notifications."
        description="Live updates about new quote requests, assignments, projects, and tasks. New activity arrives instantly while your dashboard is open."
        actions={
          <>
            <span
              className={cn(
                'inline-flex min-h-10 items-center gap-2 rounded-lg border px-3.5 text-[0.68rem] font-bold uppercase tracking-[0.1em]',
                connected
                  ? 'border-emerald-600/20 bg-emerald-50 text-emerald-800'
                  : 'border-amber-500/30 bg-amber-50 text-amber-800',
              )}
            >
              {connected ? (
                <Wifi className="h-4 w-4" aria-hidden="true" />
              ) : (
                <WifiOff className="h-4 w-4" aria-hidden="true" />
              )}
              {connected ? 'Live updates on' : 'Reconnecting...'}
            </span>
            <Button variant="outline" onClick={() => void refresh()} disabled={loading}>
              <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} aria-hidden="true" />
              Refresh
            </Button>
            <Button variant="navy" onClick={() => void markAllRead()} disabled={unreadCount === 0}>
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              Mark all read
            </Button>
          </>
        }
      />

      {loading && notifications.length === 0 ? (
        <LoadingState label="Loading notifications..." />
      ) : error && notifications.length === 0 ? (
        <ErrorState message={error} onRetry={() => void refresh()} />
      ) : (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={filter === 'all'}
                onClick={() => setFilter('all')}
                className={cn(
                  'min-h-9 rounded-lg border px-3.5 text-xs font-bold uppercase tracking-[0.1em] transition',
                  filter === 'all'
                    ? 'border-gold bg-gold text-ink'
                    : 'border-line bg-white text-steel hover:border-blue/30 hover:text-ink',
                )}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={filter === 'unread'}
                onClick={() => setFilter('unread')}
                className={cn(
                  'min-h-9 rounded-lg border px-3.5 text-xs font-bold uppercase tracking-[0.1em] transition',
                  filter === 'unread'
                    ? 'border-gold bg-gold text-ink'
                    : 'border-line bg-white text-steel hover:border-blue/30 hover:text-ink',
                )}
              >
                Unread {unreadCount > 0 ? `(${unreadCount})` : ''}
              </button>
            </div>
            <p className="text-xs text-steel">
              Showing the latest {notifications.length} notification
              {notifications.length === 1 ? '' : 's'}
              {notifications.length > 0 ? ` · ${unreadCount} unread` : ''}
            </p>
          </div>

          {visible.length === 0 ? (
            <div className="p-5">
              <EmptyState
                title={filter === 'unread' ? 'Nothing unread' : 'No notifications yet'}
                description={
                  filter === 'unread'
                    ? 'You have read every notification in your inbox.'
                    : 'When a new quote request arrives or a lead, project, or task is assigned to you, it will show up here.'
                }
              />
            </div>
          ) : (
            <div className="space-y-1.5 p-3 sm:p-4">
              {visible.map((notification) => (
                <NotificationRow
                  key={notification.id}
                  notification={notification}
                  onOpen={(item) => {
                    if (!item.readAt) void markRead(item.id)
                  }}
                  onRemove={(item) => void removeNotification(item.id)}
                />
              ))}
            </div>
          )}
        </Card>
      )}

      <div className="flex items-start gap-3 rounded-xl border border-line bg-white px-4 py-3 text-xs leading-relaxed text-steel shadow-card">
        <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
        <p>
          Notifications are delivered in real time over a secure WebSocket connection and
          are saved to your account, so anything missed while offline is waiting here when
          you return. Unread updates also appear on the browser tab title and the
          Notifications tab badge.
        </p>
      </div>
    </div>
  )
}
