import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiFetch } from './api'
import { useAuth } from './auth'

export interface AdminNotification {
  id: string
  type: string
  title: string
  body: string
  link: string
  importance?: 'normal' | 'high'
  entityType: string
  entityId: string
  actorId: string | null
  actorName: string
  readAt: string | null
  createdAt: string
}

export interface NotificationToast {
  id: string
  notification: AdminNotification
}

interface NotificationsPayload {
  items: AdminNotification[]
  unreadCount: number
}

interface NotificationsContextValue {
  notifications: AdminNotification[]
  unreadCount: number
  connected: boolean
  loading: boolean
  error: string
  toasts: NotificationToast[]
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  removeNotification: (id: string) => Promise<void>
  dismissToast: (id: string) => void
  refresh: () => Promise<void>
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null)

const LIST_LIMIT = 50
const TOAST_DURATION_MS = 7000

function websocketUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/api/admin/ws`
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const queryClient = useQueryClient()
  const [notifications, setNotifications] = useState<AdminNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toasts, setToasts] = useState<NotificationToast[]>([])
  const loadVersion = useRef(0)
  const toastTimers = useRef<Map<string, number>>(new Map())

  const loadNotifications = useCallback(
    async (silent = false) => {
      if (!user) return
      const version = ++loadVersion.current
      if (!silent) setLoading(true)
      try {
        const payload = await apiFetch<NotificationsPayload>(
          `/notifications?limit=${LIST_LIMIT}`,
        )
        if (version !== loadVersion.current) return
        setNotifications(payload.items ?? [])
        setUnreadCount(payload.unreadCount ?? 0)
        setError('')
      } catch (caught) {
        if (version !== loadVersion.current) return
        if (!silent) {
          setError(
            caught instanceof Error ? caught.message : 'Could not load notifications.',
          )
        }
      } finally {
        if (version === loadVersion.current) setLoading(false)
      }
    },
    [user],
  )

  const invalidateFor = useCallback(
    (entityType: string) => {
      const keysByEntity: Record<string, string[]> = {
        lead: ['leads', 'lead', 'report'],
        project: ['projects', 'project', 'tasks', 'report'],
        task: ['tasks', 'project', 'lead', 'report'],
        user: ['users'],
      }
      for (const key of keysByEntity[entityType] ?? []) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
    [queryClient],
  )

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
    const timer = toastTimers.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      toastTimers.current.delete(id)
    }
  }, [])

  const showToast = useCallback(
    (notification: AdminNotification) => {
      const toast: NotificationToast = {
        id: `${notification.id}-${Date.now()}`,
        notification,
      }
      setToasts((current) => [toast, ...current].slice(0, 4))
      const timer = window.setTimeout(() => {
        setToasts((current) => current.filter((item) => item.id !== toast.id))
        toastTimers.current.delete(toast.id)
      }, TOAST_DURATION_MS)
      toastTimers.current.set(toast.id, timer)
    },
    [],
  )

  useEffect(() => {
    const timers = toastTimers.current
    return () => {
      for (const timer of timers.values()) window.clearTimeout(timer)
      timers.clear()
    }
  }, [])

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined
    let cancelled = false
    const version = ++loadVersion.current
    apiFetch<NotificationsPayload>(`/notifications?limit=${LIST_LIMIT}`)
      .then((payload) => {
        if (cancelled || version !== loadVersion.current) return
        setNotifications(payload.items ?? [])
        setUnreadCount(payload.unreadCount ?? 0)
        setError('')
      })
      .catch((caught) => {
        if (cancelled || version !== loadVersion.current) return
        setError(
          caught instanceof Error ? caught.message : 'Could not load notifications.',
        )
      })
      .finally(() => {
        if (!cancelled && version === loadVersion.current) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [status, user])

  // Keep the browser tab title in sync with unread notifications.
  useEffect(() => {
    const baseTitle = 'MMC Operations Dashboard'
    if (status !== 'authenticated') return undefined
    const prefix = unreadCount > 99 ? '99+' : String(unreadCount)
    document.title = unreadCount > 0 ? `(${prefix}) ${baseTitle}` : baseTitle
    return () => {
      document.title = baseTitle
    }
  }, [status, unreadCount])

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined
    if (typeof window === 'undefined' || !('WebSocket' in window)) return undefined

    let disposed = false
    let socket: WebSocket | null = null
    let reconnectTimer: number | undefined
    let attempt = 0

    function scheduleReconnect() {
      if (disposed) return
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5))
      attempt += 1
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = undefined
        connect()
      }, delay)
    }

    function handleMessage(raw: string) {
      let message: any
      try {
        message = JSON.parse(raw)
      } catch {
        return
      }
      if (!message || typeof message.type !== 'string') return

      if (message.type === 'connected') {
        setConnected(true)
        attempt = 0
        setUnreadCount(Number(message.data?.unreadCount ?? 0))
        void loadNotifications(true)
        return
      }

      if (message.type === 'notification') {
        const incoming = message.data?.notification as AdminNotification | undefined
        if (!incoming?.id) return
        setNotifications((current) => {
          if (current.some((item) => item.id === incoming.id)) return current
          return [incoming, ...current].slice(0, LIST_LIMIT)
        })
        if (typeof message.data?.unreadCount === 'number') {
          setUnreadCount(message.data.unreadCount)
        } else {
          setUnreadCount((count) => count + 1)
        }
        showToast(incoming)
        invalidateFor(incoming.entityType)
        return
      }

      if (message.type === 'notification_read') {
        const id = String(message.data?.id ?? '')
        const now = new Date().toISOString()
        setNotifications((current) =>
          current.map((item) =>
            item.id === id && !item.readAt ? { ...item, readAt: now } : item,
          ),
        )
        if (typeof message.data?.unreadCount === 'number') {
          setUnreadCount(message.data.unreadCount)
        }
        return
      }

      if (message.type === 'notifications_read_all') {
        const now = new Date().toISOString()
        setNotifications((current) =>
          current.map((item) => (item.readAt ? item : { ...item, readAt: now })),
        )
        setUnreadCount(0)
        return
      }

      if (message.type === 'notification_deleted') {
        const id = String(message.data?.id ?? '')
        setNotifications((current) => current.filter((item) => item.id !== id))
        if (typeof message.data?.unreadCount === 'number') {
          setUnreadCount(message.data.unreadCount)
        }
      }
    }

    function connect() {
      if (disposed) return
      let ws: WebSocket
      try {
        ws = new WebSocket(websocketUrl())
      } catch {
        scheduleReconnect()
        return
      }
      socket = ws
      ws.onopen = () => {
        if (disposed) return
        attempt = 0
        setConnected(true)
      }
      ws.onmessage = (event) => {
        if (!disposed) handleMessage(String(event.data))
      }
      ws.onerror = () => {
        // onclose runs after this and handles reconnection.
      }
      ws.onclose = (event) => {
        if (socket === ws) socket = null
        if (disposed) return
        setConnected(false)
        if (event.code === 4401) {
          window.dispatchEvent(new CustomEvent('mmc:unauthorized'))
          return
        }
        scheduleReconnect()
      }
    }

    function handleOnline() {
      if (disposed) return
      if (socket && socket.readyState <= WebSocket.OPEN) return
      if (reconnectTimer) {
        window.clearTimeout(reconnectTimer)
        reconnectTimer = undefined
      }
      attempt = 0
      connect()
    }

    connect()
    window.addEventListener('online', handleOnline)
    return () => {
      disposed = true
      window.removeEventListener('online', handleOnline)
      if (reconnectTimer) window.clearTimeout(reconnectTimer)
      setConnected(false)
      if (socket) {
        const current = socket
        socket = null
        current.onopen = null
        current.onmessage = null
        current.onerror = null
        current.onclose = null
        try {
          current.close(1000, 'Dashboard closed')
        } catch {
          // Already closed.
        }
      }
    }
  }, [status, user, loadNotifications, showToast, invalidateFor])

  const markRead = useCallback(
    async (id: string) => {
      const wasUnread = notifications.some((item) => item.id === id && !item.readAt)
      if (wasUnread) {
        const now = new Date().toISOString()
        setNotifications((current) =>
          current.map((item) =>
            item.id === id && !item.readAt ? { ...item, readAt: now } : item,
          ),
        )
        setUnreadCount((count) => Math.max(0, count - 1))
      }
      try {
        const result = await apiFetch<{
          notification: AdminNotification
          unreadCount: number
        }>(`/notifications/${id}/read`, { method: 'PATCH' })
        if (result?.notification) {
          setNotifications((current) =>
            current.map((item) => (item.id === id ? result.notification : item)),
          )
        }
        if (typeof result?.unreadCount === 'number') {
          setUnreadCount(result.unreadCount)
        }
      } catch {
        void loadNotifications(true)
      }
    },
    [notifications, loadNotifications],
  )

  const markAllRead = useCallback(async () => {
    if (unreadCount === 0) return
    const now = new Date().toISOString()
    setNotifications((current) =>
      current.map((item) => (item.readAt ? item : { ...item, readAt: now })),
    )
    setUnreadCount(0)
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' })
    } catch {
      void loadNotifications(true)
    }
  }, [unreadCount, loadNotifications])

  const removeNotification = useCallback(
    async (id: string) => {
      const removed = notifications.find((item) => item.id === id)
      setNotifications((current) => current.filter((item) => item.id !== id))
      if (removed && !removed.readAt) {
        setUnreadCount((count) => Math.max(0, count - 1))
      }
      try {
        const result = await apiFetch<{ id: string; unreadCount: number }>(
          `/notifications/${id}`,
          { method: 'DELETE' },
        )
        if (typeof result?.unreadCount === 'number') {
          setUnreadCount(result.unreadCount)
        }
      } catch {
        void loadNotifications(true)
      }
    },
    [notifications, loadNotifications],
  )

  const refresh = useCallback(() => loadNotifications(true), [loadNotifications])

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount,
      connected,
      loading,
      error,
      toasts,
      markRead,
      markAllRead,
      removeNotification,
      dismissToast,
      refresh,
    }),
    [
      notifications,
      unreadCount,
      connected,
      loading,
      error,
      toasts,
      markRead,
      markAllRead,
      removeNotification,
      dismissToast,
      refresh,
    ],
  )

  return (
    <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
  )
}

export function useNotifications() {
  const context = useContext(NotificationsContext)
  if (!context) throw new Error('useNotifications must be used inside NotificationsProvider.')
  return context
}
