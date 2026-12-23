import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import {
  DEFAULT_LOSS_REASONS,
  ROLE_LABELS,
  ROLES,
  type Role,
} from '@mmc/shared'
import { AuditLog, LossReason, Service, Settings, Session, User } from '../../db/models'
import type { AuthContext } from '../../types/auth'
import { AppError } from '../../utils/AppError'
import { recordAudit } from '../../services/audit.service'
import { realtimeHub } from '../../realtime/hub'
import { inviteUser } from '../auth/auth.service'
import { DEFAULT_SETTINGS } from '../../db/seed'

function iso(value: Date | string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

export function serializeUserRecord(user: any) {
  return {
    id: String(user._id),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    roleLabel: ROLE_LABELS[user.role as Role] ?? user.role,
    status: user.status,
    canViewFinancials: Boolean(user.canViewFinancials),
    lastLoginAt: iso(user.lastLoginAt),
    createdAt: iso(user.createdAt),
    updatedAt: iso(user.updatedAt),
  }
}

export async function listUserOptions() {
  const users = await User.find({ status: 'active' }).sort({ fullName: 1 }).select('fullName email role').lean()
  return users.map((user: any) => ({
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
  }))
}

export async function listUsers() {
  const users = await User.find({}).sort({ createdAt: 1 }).lean()
  return users.map(serializeUserRecord)
}

export async function inviteTeamMember(
  auth: AuthContext,
  input: { email: string; fullName: string; role: Role },
  options: { appBaseUrl: string; isProduction: boolean; ip?: string },
) {
  if (input.role !== 'staff' && !auth.user.permissions.includes('users.manage')) {
    throw new AppError('Only an Admin can invite Managers, Viewers, or other Admins.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }
  const invitation = await inviteUser({
    email: input.email,
    fullName: input.fullName,
    role: input.role,
    actor: auth.user,
    appBaseUrl: options.appBaseUrl,
    isProduction: options.isProduction,
    ip: options.ip,
  })
  return invitation
}

export async function updateTeamMember(
  auth: AuthContext,
  userId: string,
  input: { fullName?: string; role?: Role; status?: 'active' | 'disabled'; canViewFinancials?: boolean },
  ip?: string,
) {
  if (!ObjectId.isValid(userId)) {
    throw new AppError('Team member not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const user = await User.findById(userId)
  if (!user) throw new AppError('Team member not found.', { status: 404, code: 'NOT_FOUND' })

  const nextRole = input.role ?? user.role
  const nextStatus = input.status ?? user.status
  const removesActiveAdmin =
    user.role === 'admin' && user.status === 'active' && (nextRole !== 'admin' || nextStatus !== 'active')

  if (removesActiveAdmin) {
    const activeAdmins = await User.countDocuments({ role: 'admin', status: 'active' })
    if (activeAdmins <= 1) {
      throw new AppError('Keep at least one active Admin account.', {
        status: 400,
        code: 'LAST_ADMIN',
      })
    }
  }

  const changes: Record<string, unknown> = {}
  if (input.fullName !== undefined && input.fullName !== user.fullName) {
    changes.fullName = { from: user.fullName, to: input.fullName }
    user.fullName = input.fullName
  }
  if (input.role !== undefined && input.role !== user.role) {
    changes.role = { from: user.role, to: input.role }
    user.role = input.role
    if (input.role !== 'staff') user.canViewFinancials = false
  }
  if (input.status !== undefined && input.status !== user.status) {
    changes.status = { from: user.status, to: input.status }
    user.status = input.status
  }
  if (input.canViewFinancials !== undefined && input.canViewFinancials !== user.canViewFinancials) {
    changes.canViewFinancials = { from: user.canViewFinancials, to: input.canViewFinancials }
    user.canViewFinancials = input.canViewFinancials
  }

  if (nextStatus !== 'active') {
    await Session.deleteMany({ userId: user._id })
    realtimeHub.disconnectUser(String(user._id), 4401, 'Account is no longer active')
  }

  await user.save()

  if (Object.keys(changes).length > 0) {
    await recordAudit({
      actor: auth.user,
      action: 'users.update',
      entityType: 'user',
      entityId: String(user._id),
      summary: `Updated team account for ${user.email}.`,
      changes,
      ip,
    }).catch(() => undefined)
  }

  return serializeUserRecord(user.toObject())
}

export async function getSettingsData() {
  const [settings, lossReasons, services] = await Promise.all([
    Settings.findByIdAndUpdate(
      'company',
      { $setOnInsert: DEFAULT_SETTINGS },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
    ).lean(),
    LossReason.find({}).sort({ sortOrder: 1, label: 1 }).lean(),
    Service.find({ isActive: true }).sort({ sortOrder: 1 }).lean(),
  ])

  return {
    company: settings?.company ?? DEFAULT_SETTINGS.company,
    targets: settings?.targets ?? DEFAULT_SETTINGS.targets,
    services: services.map((service: any) => ({
      id: service._id,
      title: service.title,
      sortOrder: service.sortOrder,
    })),
    lossReasons: lossReasons.map((reason: any) => ({
      id: String(reason._id),
      label: reason.label,
      sortOrder: reason.sortOrder,
      isActive: reason.isActive,
    })),
  }
}

export async function updateSettingsData(
  auth: AuthContext,
  input: { company?: Record<string, string>; targets?: Record<string, number> },
  ip?: string,
) {
  const update: Record<string, unknown> = {}
  if (input.company) {
    for (const [key, value] of Object.entries(input.company)) {
      if (value !== undefined) update[`company.${key}`] = value
    }
  }
  if (input.targets) {
    for (const [key, value] of Object.entries(input.targets)) {
      if (value !== undefined) update[`targets.${key}`] = value
    }
  }
  if (Object.keys(update).length === 0) {
    throw new AppError('No settings changes were provided.', { status: 400, code: 'VALIDATION_ERROR' })
  }

  await Settings.findByIdAndUpdate('company', { $set: update }, { upsert: true, returnDocument: 'after' })
  await recordAudit({
    actor: auth.user,
    action: 'settings.update',
    entityType: 'settings',
    entityId: 'company',
    summary: 'Updated company settings or targets.',
    changes: update,
    ip,
  }).catch(() => undefined)

  return getSettingsData()
}

export async function listLossReasons(includeInactive = false) {
  const filter = includeInactive ? {} : { isActive: true }
  const reasons = await LossReason.find(filter).sort({ sortOrder: 1, label: 1 }).lean()
  return reasons.map((reason: any) => ({
    id: String(reason._id),
    label: reason.label,
    sortOrder: reason.sortOrder,
    isActive: reason.isActive,
  }))
}

export async function createLossReason(
  auth: AuthContext,
  input: { label: string; sortOrder?: number },
  ip?: string,
) {
  const latest = await LossReason.findOne({}).sort({ sortOrder: -1 }).select('sortOrder').lean()
  const reason = await LossReason.create({
    label: input.label,
    sortOrder: input.sortOrder ?? (latest?.sortOrder ?? 0) + 1,
    isActive: true,
    createdBy: auth.user.id,
  })
  await recordAudit({
    actor: auth.user,
    action: 'loss_reason.create',
    entityType: 'loss_reason',
    entityId: String(reason._id),
    summary: `Added loss reason "${reason.label}".`,
    ip,
  }).catch(() => undefined)
  return { id: String(reason._id), label: reason.label, sortOrder: reason.sortOrder, isActive: reason.isActive }
}

export async function updateLossReason(
  auth: AuthContext,
  reasonId: string,
  input: { label?: string; sortOrder?: number; isActive?: boolean },
  ip?: string,
) {
  if (!ObjectId.isValid(reasonId)) {
    throw new AppError('Loss reason not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const reason = await LossReason.findByIdAndUpdate(reasonId, { $set: input }, { returnDocument: 'after' }).lean()
  if (!reason) throw new AppError('Loss reason not found.', { status: 404, code: 'NOT_FOUND' })
  await recordAudit({
    actor: auth.user,
    action: 'loss_reason.update',
    entityType: 'loss_reason',
    entityId: reasonId,
    summary: `Updated loss reason "${reason.label}".`,
    changes: input,
    ip,
  }).catch(() => undefined)
  return { id: String(reason._id), label: reason.label, sortOrder: reason.sortOrder, isActive: reason.isActive }
}

export async function listAuditLogs(query: { page?: unknown; limit?: unknown }) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? '1'), 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? '30'), 10) || 30))
  const [items, total] = await Promise.all([
    AuditLog.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments({}),
  ])
  return {
    items: items.map((log: any) => ({
      id: String(log._id),
      actorName: log.actorName,
      actorRole: log.actorRole,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      summary: log.summary,
      changes: log.changes,
      createdAt: iso(log.createdAt),
    })),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

export { ROLES, DEFAULT_LOSS_REASONS }
