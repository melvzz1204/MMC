import type { Permission, Role } from '@mmc/shared'

export interface AuthUser {
  id: string
  email: string
  fullName: string
  role: Role
  status: 'active' | 'invited' | 'disabled'
  canViewFinancials: boolean
  permissions: Permission[]
}

export interface AuthContext {
  user: AuthUser
  sessionId: string
  csrfToken: string
}
