import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import { hasPermission, permissionsForRole, type Permission, type Role } from '@mmc/shared'
import type { AuthContext, AuthUser } from '../types/auth'
import { Lead, Project, ProjectMember } from '../db/models'
import { AppError } from './AppError'

export function serializeUser(user: any): AuthUser {
  const role = user.role as Role
  const canViewFinancials = role === 'staff' ? Boolean(user.canViewFinancials) : true
  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    role,
    status: user.status,
    canViewFinancials,
    permissions: permissionsForRole(role, Boolean(user.canViewFinancials)),
  }
}

export function canViewFinancials(auth: AuthContext): boolean {
  return auth.user.permissions.includes('financials.view')
}

export function requirePermission(auth: AuthContext, permission: Permission): void {
  if (!hasPermission(auth.user.role, permission, auth.user.canViewFinancials)) {
    throw new AppError('You do not have permission to perform this action.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }
}

export function isStaff(auth: AuthContext): boolean {
  return auth.user.role === 'staff'
}

export function leadScopeFilter(auth: AuthContext): Record<string, unknown> {
  if (!isStaff(auth)) return {}
  return {
    $or: [{ assigneeId: new ObjectId(auth.user.id) }, { createdBy: new ObjectId(auth.user.id) }],
  }
}

export async function projectScopeFilter(auth: AuthContext): Promise<Record<string, unknown>> {
  if (!isStaff(auth)) return {}
  const memberProjectIds = await ProjectMember.distinct('projectId', {
    userId: new ObjectId(auth.user.id),
  })
  return {
    $or: [
      { _id: { $in: memberProjectIds } },
      { managerId: new ObjectId(auth.user.id) },
      { createdBy: new ObjectId(auth.user.id) },
    ],
  }
}

export async function clientScopeFilter(auth: AuthContext): Promise<Record<string, unknown>> {
  if (!isStaff(auth)) return {}
  const userId = new ObjectId(auth.user.id)
  const memberProjectIds = await ProjectMember.distinct('projectId', { userId })
  const projectClientIds = await Project.distinct('clientId', {
    $or: [{ _id: { $in: memberProjectIds } }, { managerId: userId }, { createdBy: userId }],
  })
  const leadClientIds = await Lead.distinct('convertedClientId', {
    $or: [{ assigneeId: userId }, { createdBy: userId }],
    convertedClientId: { $ne: null },
  })
  const ids = [...new Set([...projectClientIds, ...leadClientIds].map(String))].map(
    (id) => new ObjectId(id),
  )
  return { _id: { $in: ids } }
}

export async function taskScopeFilter(auth: AuthContext): Promise<Record<string, unknown>> {
  if (!isStaff(auth)) return {}
  const userId = new ObjectId(auth.user.id)
  const memberProjectIds = await ProjectMember.distinct('projectId', { userId })
  return {
    $or: [
      { assigneeId: userId },
      { createdBy: userId },
      { projectId: { $in: memberProjectIds } },
    ],
  }
}

export function canAccessLead(auth: AuthContext, lead: any): boolean {
  if (!isStaff(auth)) return true
  const userId = auth.user.id
  return String(lead.assigneeId ?? '') === userId || String(lead.createdBy ?? '') === userId
}

export async function getAccessibleProject(auth: AuthContext, projectId: string): Promise<any | null> {
  const scope = await projectScopeFilter(auth)
  return Project.findOne({ _id: projectId, ...scope }).lean()
}

export function mergeFilters(
  ...filters: Array<Record<string, unknown> | undefined>
): Record<string, unknown> {
  const active = filters.filter(
    (filter): filter is Record<string, unknown> => Boolean(filter && Object.keys(filter).length > 0),
  )
  if (active.length === 0) return {}
  if (active.length === 1) return active[0]
  return { $and: active }
}
