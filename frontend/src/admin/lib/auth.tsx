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
import type { Permission, Role } from '@mmc/shared'
import { apiFetch, setCsrfToken } from './api'

export interface AuthUser {
  id: string
  email: string
  fullName: string
  role: Role
  status: 'active' | 'invited' | 'disabled'
  canViewFinancials: boolean
  permissions: Permission[]
}

interface SessionPayload {
  user: AuthUser
  csrfToken: string
}

interface AuthContextValue {
  user: AuthUser | null
  status: 'loading' | 'authenticated' | 'anonymous'
  login: (email: string, password: string) => Promise<AuthUser>
  acceptInvite: (input: { token: string; fullName: string; password: string }) => Promise<AuthUser>
  logout: () => Promise<void>
  can: (permission: Permission) => boolean
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<AuthUser | null>(null)
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'anonymous'>('loading')
  const booted = useRef(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const applySession = useCallback((payload: SessionPayload | null) => {
    setCsrfToken(payload?.csrfToken ?? '')
    setUser(payload?.user ?? null)
    setStatus(payload ? 'authenticated' : 'anonymous')
  }, [])

  useEffect(() => {
    let cancelled = false
    apiFetch<SessionPayload>('/auth/me')
      .then((payload) => {
        if (cancelled) return
        booted.current = true
        applySession(payload)
      })
      .catch(() => {
        if (cancelled) return
        booted.current = true
        applySession(null)
      })
    return () => {
      cancelled = true
    }
  }, [applySession, refreshKey])

  useEffect(() => {
    const onUnauthorized = () => {
      if (!booted.current) return
      setCsrfToken('')
      setUser(null)
      setStatus('anonymous')
      queryClient.clear()
    }
    window.addEventListener('mmc:unauthorized', onUnauthorized)
    return () => window.removeEventListener('mmc:unauthorized', onUnauthorized)
  }, [queryClient])

  const login = useCallback(
    async (email: string, password: string) => {
      const payload = await apiFetch<SessionPayload>('/auth/login', {
        method: 'POST',
        body: { email, password },
      })
      queryClient.clear()
      applySession(payload)
      return payload.user
    },
    [applySession, queryClient],
  )

  const acceptInvite = useCallback(
    async (input: { token: string; fullName: string; password: string }) => {
      const payload = await apiFetch<SessionPayload>('/auth/accept-invite', {
        method: 'POST',
        body: input,
      })
      queryClient.clear()
      applySession(payload)
      return payload.user
    },
    [applySession, queryClient],
  )

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' })
    } catch {
      // Clear local state even if the session already expired.
    }
    applySession(null)
    queryClient.clear()
  }, [applySession, queryClient])

  const refresh = useCallback(async () => {
    setRefreshKey((value) => value + 1)
  }, [])

  const can = useCallback(
    (permission: Permission) => Boolean(user?.permissions.includes(permission)),
    [user],
  )

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, acceptInvite, logout, can, refresh }),
    [user, status, login, acceptInvite, logout, can, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider.')
  return context
}

export function safeNextPath(raw: string | null): string {
  if (!raw) return '/admin'
  if (!raw.startsWith('/admin') || raw.startsWith('//') || raw.includes('\\')) return '/admin'
  if (!/^\/admin(?:$|[/?#])/.test(raw)) return '/admin'
  if (raw.startsWith('/admin/login') || raw.startsWith('/admin/accept-invite')) return '/admin'
  return raw
}
