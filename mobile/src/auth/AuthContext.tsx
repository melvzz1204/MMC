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
import * as Device from 'expo-device'
import { Platform } from 'react-native'
import { useQueryClient } from '@tanstack/react-query'
import {
  API_BASE_URL,
  apiFetch,
  setApiSession,
  setRefreshHandler,
  setUnauthorizedHandler,
} from '@/api/client'
import type { AuthUser, SessionPayload } from '@/api/types'
import { clearLocalPushState, getStoredPushToken } from '@/notifications/push'
import { deleteStoredValue, getStoredValue, setStoredValue } from '@/lib/storage'

const ACCESS_KEY = 'mmc_mobile_access_token'
const REFRESH_KEY = 'mmc_mobile_refresh_token'

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

interface AuthContextValue {
  status: AuthStatus
  user: AuthUser | null
  canViewWebsiteAnalytics: boolean
  login: (email: string, password: string) => Promise<AuthUser>
  logout: () => Promise<void>
  can: (permission: string) => boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [canViewWebsiteAnalytics, setCanViewWebsiteAnalytics] = useState(false)
  const accessRef = useRef<string | null>(null)
  const refreshRef = useRef<string | null>(null)

  const applySession = useCallback((session: SessionPayload) => {
    accessRef.current = session.accessToken
    refreshRef.current = session.refreshToken
    setApiSession({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    })
    setUser(session.user)
    setCanViewWebsiteAnalytics(session.canViewWebsiteAnalytics)
    setStatus('authenticated')
  }, [])

  const persistSession = useCallback(
    async (session: SessionPayload) => {
      await setStoredValue(ACCESS_KEY, session.accessToken)
      await setStoredValue(REFRESH_KEY, session.refreshToken)
      applySession(session)
    },
    [applySession],
  )

  const clearSession = useCallback(async () => {
    accessRef.current = null
    refreshRef.current = null
    setApiSession({ accessToken: null, refreshToken: null })
    await Promise.all([
      deleteStoredValue(ACCESS_KEY),
      deleteStoredValue(REFRESH_KEY),
    ])
    setUser(null)
    setCanViewWebsiteAnalytics(false)
    setStatus('anonymous')
    queryClient.clear()
  }, [queryClient])

  const performRefresh = useCallback(async () => {
    const token = refreshRef.current
    if (!token) return false
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          refreshToken: token,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
        }),
      })
      let payload: any = null
      try {
        payload = await response.json()
      } catch {
        payload = null
      }
      if (!response.ok || !payload?.data?.accessToken) return false
      await persistSession(payload.data as SessionPayload)
      return true
    } catch {
      return false
    }
  }, [persistSession])

  useEffect(() => {
    setRefreshHandler(performRefresh)
    return () => setRefreshHandler(null)
  }, [performRefresh])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      void clearSession()
    })
    return () => setUnauthorizedHandler(null)
  }, [clearSession])

  useEffect(() => {
    let cancelled = false
    async function boot() {
      try {
        const [storedAccess, storedRefresh] = await Promise.all([
          getStoredValue(ACCESS_KEY),
          getStoredValue(REFRESH_KEY),
        ])
        if (!storedAccess || !storedRefresh) {
          if (!cancelled) setStatus('anonymous')
          return
        }
        if (cancelled) return
        accessRef.current = storedAccess
        refreshRef.current = storedRefresh
        setApiSession({ accessToken: storedAccess, refreshToken: storedRefresh })
        const me = await apiFetch<{ user: AuthUser; canViewWebsiteAnalytics: boolean }>('/me')
        if (cancelled) return
        setUser(me.user)
        setCanViewWebsiteAnalytics(me.canViewWebsiteAnalytics)
        setStatus('authenticated')
      } catch {
        if (cancelled) return
        accessRef.current = null
        refreshRef.current = null
        setApiSession({ accessToken: null, refreshToken: null })
        await Promise.all([
          deleteStoredValue(ACCESS_KEY),
          deleteStoredValue(REFRESH_KEY),
        ])
        setUser(null)
        setCanViewWebsiteAnalytics(false)
        setStatus('anonymous')
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(
    async (email: string, password: string) => {
      const session = await apiFetch<SessionPayload>('/auth/login', {
        method: 'POST',
        auth: false,
        body: {
          email,
          password,
          platform: Platform.OS === 'ios' ? 'ios' : 'android',
          deviceName: Device.modelName ?? undefined,
        },
      })
      queryClient.clear()
      await persistSession(session)
      return session.user
    },
    [persistSession, queryClient],
  )

  const logout = useCallback(async () => {
    const pushToken = await getStoredPushToken()
    try {
      await apiFetch('/auth/logout', {
        method: 'POST',
        body: {
          refreshToken: refreshRef.current ?? undefined,
          pushToken: pushToken ?? undefined,
        },
      })
    } catch {
      // Clear local state even if the session already expired.
    }
    await clearSession()
    await clearLocalPushState()
  }, [clearSession])

  const can = useCallback(
    (permission: string) => Boolean(user?.permissions.includes(permission)),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, canViewWebsiteAnalytics, login, logout, can }),
    [status, user, canViewWebsiteAnalytics, login, logout, can],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}
