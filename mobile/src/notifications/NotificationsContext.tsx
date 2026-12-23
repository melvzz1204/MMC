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
import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { useRouter } from 'expo-router'
import { useQueryClient } from '@tanstack/react-query'
import { WS_BASE_URL, apiFetch } from '@/api/client'
import type { AdminNotification, NotificationsPayload } from '@/api/types'
import { useAuth } from '@/auth/AuthContext'
import {
  presentLocalNotification,
  registerForPushNotifications,
  type PushRegistrationStatus,
} from './push'
import { resolveNotificationRoute } from './routing'

const LIST_LIMIT = 50

interface NotificationsContextValue {
  notifications: AdminNotification[]
  unreadCount: number
  connected: boolean
  loading: boolean
  error: string
  toast: AdminNotification | null
  pushStatus: PushRegistrationStatus | 'idle'
  pushToken: string | null
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  removeNotification: (id: string) => Promise<void>
  refresh: () => Promise<void>
  dismissToast: () => void
  enablePush: () => Promise<PushRegistrationStatus>
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  const queryClient = useQueryClient()
  const router = useRouter()
  const [notifications, setNotifications] = useState<AdminNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState<AdminNotification | null>(null)
  const [pushStatus, setPushStatus] = useState<PushRegistrationStatus | 'idle'>('idle')
  const [pushToken, setPushToken] = useState<string | null>(null)
  const pushStatusRef = useRef<PushRegistrationStatus | 'idle'>('idle')
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const loadVersion = useRef(0)

  useEffect(() => {
    pushStatusRef.current = pushStatus
  }, [pushStatus])

  const dismissToast = useCallback(() => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current)
      toastTimer.current = null
    }
    setToast(null)
  }, [])

  const showToast = useCallback((notification: AdminNotification) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast(notification)
    toastTimer.current = setTimeout(() => {
      setToast(null)
      toastTimer.current = null
    }, 6000)
  }, [])

  const loadNotifications = useCallback(async (silent = false) => {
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
  }, [])

  const invalidateFor = useCallback(
    (entityType: string) => {
      const keysByEntity: Record<string, string[]> = {
        lead: ['mobile-home', 'mobile-leads', 'mobile-lead'],
        project: ['mobile-home'],
        task: ['mobile-home'],
      }
      for (const key of keysByEntity[entityType] ?? []) {
        queryClient.invalidateQueries({ queryKey: [key] })
      }
    },
    [queryClient],
  )

  const markRead = useCallback(async (id: string) => {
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
      // The next refresh reconciles state.
    }
  }, [])

  const markAllRead = useCallback(async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'POST' })
      const now = new Date().toISOString()
      setNotifications((current) =>
        current.map((item) => (item.readAt ? item : { ...item, readAt: now })),
      )
      setUnreadCount(0)
    } catch {
      // Keep current state; user can retry.
    }
  }, [])

  const removeNotification = useCallback(async (id: string) => {
    try {
      const result = await apiFetch<{ id: string; unreadCount: number }>(
        `/notifications/${id}`,
        { method: 'DELETE' },
      )
      setNotifications((current) => current.filter((item) => item.id !== id))
      if (typeof result?.unreadCount === 'number') {
        setUnreadCount(result.unreadCount)
      }
    } catch {
      // Keep current state; user can retry.
    }
  }, [])

  const refresh = useCallback(() => loadNotifications(true), [loadNotifications])

  useEffect(() => {
    if (status === 'authenticated' && user) {
      void loadNotifications()
      return
    }
    loadVersion.current += 1
    setLoading(false)
    setNotifications([])
    setUnreadCount(0)
    setConnected(false)
    setError('')
    setPushStatus('idle')
    setPushToken(null)
    dismissToast()
  }, [status, user, loadNotifications, dismissToast])

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined
    let cancelled = false
    registerForPushNotifications().then((result) => {
      if (cancelled) return
      setPushStatus(result.status)
      setPushToken(result.token)
    })
    return () => {
      cancelled = true
    }
  }, [status, user?.id])

  const enablePush = useCallback(async () => {
    const result = await registerForPushNotifications()
    setPushStatus(result.status)
    setPushToken(result.token)
    return result.status
  }, [])

  useEffect(() => {
    if (status !== 'authenticated' || Platform.OS === 'web') return undefined
    try {
      void Notifications.setBadgeCountAsync(unreadCount).catch(() => undefined)
    } catch {
      // Badge APIs are not available in every environment.
    }
    return undefined
  }, [status, unreadCount])

  useEffect(() => {
    if (status !== 'authenticated' || Platform.OS === 'web') return undefined
    let subscription: Notifications.EventSubscription | null = null
    const handledIdentifiers = new Set<string>()

    const handleResponse = (response: Notifications.NotificationResponse) => {
      const request = response.notification.request
      if (handledIdentifiers.has(request.identifier)) return
      handledIdentifiers.add(request.identifier)
      const data = (request.content.data ?? {}) as Record<string, unknown>
      const notificationId = typeof data.notificationId === 'string' ? data.notificationId : ''
      if (notificationId) void markRead(notificationId)
      const route = resolveNotificationRoute(
        typeof data.link === 'string' ? data.link : null,
      )
      router.push(route as any)
    }

    try {
      const initialResponse = Notifications.getLastNotificationResponse()
      if (initialResponse) {
        handleResponse(initialResponse)
        Notifications.clearLastNotificationResponse()
      }
    } catch {
      // The response APIs are unavailable in some runtimes.
    }

    try {
      subscription = Notifications.addNotificationResponseReceivedListener(handleResponse)
    } catch {
      subscription = null
    }
    return () => subscription?.remove()
  }, [status, markRead, router])

  useEffect(() => {
    if (status !== 'authenticated' || !user) return undefined

    let disposed = false
    let socket: WebSocket | null = null
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined
    let attempt = 0

    function scheduleReconnect() {
      if (disposed) return
      if (reconnectTimer) clearTimeout(reconnectTimer)
      const delay = Math.min(30_000, 1000 * 2 ** Math.min(attempt, 5))
      attempt += 1
      reconnectTimer = setTimeout(() => {
        reconnectTimer = undefined
        void connect()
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
        if (typeof message.data?.unreadCount === 'number') {
          setUnreadCount(message.data.unreadCount)
        }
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
        if (incoming.importance === 'high' && Platform.OS !== 'web') {
          if (pushStatusRef.current !== 'registered') {
            void presentLocalNotification(incoming).then((presented) => {
              if (!presented) showToast(incoming)
            })
          }
        } else {
          showToast(incoming)
        }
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

    async function connect() {
      if (disposed) return
      try {
        const ticketPayload = await apiFetch<{ ticket: string; expiresAt: string }>(
          '/realtime/ticket',
          { method: 'POST' },
        )
        if (disposed) return
        const ws = new WebSocket(
          `${WS_BASE_URL}/ws?ticket=${encodeURIComponent(ticketPayload.ticket)}`,
        )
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
          // The close event schedules reconnection.
        }
        ws.onclose = (event) => {
          if (socket === ws) socket = null
          if (disposed) return
          setConnected(false)
          if (event.code === 4401) {
            void apiFetch('/me').catch(() => undefined)
          }
          scheduleReconnect()
        }
      } catch {
        if (!disposed) {
          setConnected(false)
          scheduleReconnect()
        }
      }
    }

    void connect()
    return () => {
      disposed = true
      if (reconnectTimer) clearTimeout(reconnectTimer)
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
      setConnected(false)
    }
  }, [status, user?.id, loadNotifications, showToast, invalidateFor])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  const value = useMemo<NotificationsContextValue>(
    () => ({
      notifications,
      unreadCount,
      connected,
      loading,
      error,
      toast,
      pushStatus,
      pushToken,
      markRead,
      markAllRead,
      removeNotification,
      refresh,
      dismissToast,
      enablePush,
    }),
    [
      notifications,
      unreadCount,
      connected,
      loading,
      error,
      toast,
      pushStatus,
      pushToken,
      markRead,
      markAllRead,
      removeNotification,
      refresh,
      dismissToast,
      enablePush,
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
