import { Types } from 'mongoose'
import {
  PROJECT_STAGE_LABELS,
  ROLE_LABELS,
  SERVICE_LABELS,
  type ProjectStage,
  type Role,
} from '@mmc/shared'
import { Notification, User } from '../db/models'
import { realtimeHub } from '../realtime/hub'
import type { AuthUser } from '../types/auth'
import { AppError } from '../utils/AppError'
import { parsePagination } from '../utils/dates'
import { sendPushForNotifications } from './mobilePush.service'

const ObjectId = Types.ObjectId

export interface NotificationActor {
  id: string
  fullName: string
}

export type NotificationImportance = 'normal' | 'high'

export interface CreateNotificationInput {
  userIds: string[]
  type: string
  title: string
  body?: string
  link?: string
  importance?: NotificationImportance
  entityType?: string
  entityId?: string
  actor?: NotificationActor | null
  excludeUserIds?: string[]
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null
  return new Date(value).toISOString()
}

export function serializeNotification(notification: any) {
  return {
    id: String(notification._id),
    type: notification.type,
    title: notification.title,
    body: notification.body ?? '',
    link: notification.link ?? '',
    importance: notification.importance === 'high' ? 'high' : 'normal',
    entityType: notification.entityType ?? '',
    entityId: notification.entityId ?? '',
    actorId: notification.actorId ? String(notification.actorId) : null,
    actorName: notification.actorName ?? '',
    readAt: iso(notification.readAt),
    createdAt: iso(notification.createdAt) ?? new Date().toISOString(),
  }
}

function toObjectIds(userIds: string[]) {
  return [...new Set(userIds.filter((id) => ObjectId.isValid(id)).map(String))].map(
    (id) => new ObjectId(id),
  )
}

async function unreadCountsByUser(userIds: string[]): Promise<Map<string, number>> {
  const ids = toObjectIds(userIds)
  if (ids.length === 0) return new Map()
  const rows = await Notification.aggregate([
    { $match: { userId: { $in: ids }, readAt: null } },
    { $group: { _id: '$userId', count: { $sum: 1 } } },
  ])
  return new Map(rows.map((row: any) => [String(row._id), Number(row.count) || 0]))
}

export async function countUnreadNotifications(userId: string): Promise<number> {
  if (!ObjectId.isValid(userId)) return 0
  return Notification.countDocuments({ userId: new ObjectId(userId), readAt: null })
}

export async function createNotifications(input: CreateNotificationInput) {
  const excluded = new Set(
    (input.excludeUserIds ?? []).filter(Boolean).map(String),
  )
  const userIds = [...new Set((input.userIds ?? []).filter(Boolean).map(String))].filter(
    (id) => ObjectId.isValid(id) && !excluded.has(id),
  )
  if (userIds.length === 0) return []

  const actorId =
    input.actor && ObjectId.isValid(input.actor.id) ? new ObjectId(input.actor.id) : null

  const docs = await Notification.insertMany(
    userIds.map((userId) => ({
      userId: new ObjectId(userId),
      type: input.type,
      title: input.title,
      body: input.body ?? '',
      link: input.link ?? '',
      importance: input.importance === 'high' ? 'high' : 'normal',
      entityType: input.entityType ?? '',
      entityId: input.entityId ?? '',
      actorId,
      actorName: input.actor?.fullName ?? '',
      readAt: null,
    })),
  )

  const counts = await unreadCountsByUser(userIds)
  for (const doc of docs) {
    const userId = String(doc.userId)
    realtimeHub.sendToUser(userId, {
      type: 'notification',
      data: {
        notification: serializeNotification(doc),
        unreadCount: counts.get(userId) ?? 0,
      },
    })
  }
  await sendPushForNotifications(docs).catch(() => undefined)
  return docs
}

export async function activeUserIdsByRoles(roles: Role[]): Promise<string[]> {
  const users = await User.find({ status: 'active', role: { $in: roles } }).select('_id').lean()
  return users.map((user: any) => String(user._id))
}

export async function listNotifications(userId: string, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 20)
  const unreadOnly = query.unread === '1' || query.unread === 'true'
  const userObjectId = new ObjectId(userId)
  const filter: Record<string, unknown> = { userId: userObjectId }
  if (unreadOnly) filter.readAt = null

  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ userId: userObjectId, readAt: null }),
  ])

  return {
    items: items.map(serializeNotification),
    unreadCount,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

export async function markNotificationRead(userId: string, notificationId: string) {
  if (!ObjectId.isValid(notificationId)) {
    throw new AppError('Notification not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const userObjectId = new ObjectId(userId)
  const now = new Date()
  let notification = await Notification.findOneAndUpdate(
    { _id: notificationId, userId: userObjectId, readAt: null },
    { $set: { readAt: now } },
    { returnDocument: 'after' },
  ).lean()

  if (!notification) {
    notification = await Notification.findOne({ _id: notificationId, userId: userObjectId }).lean()
    if (!notification) {
      throw new AppError('Notification not found.', { status: 404, code: 'NOT_FOUND' })
    }
  }

  const unreadCount = await countUnreadNotifications(userId)
  realtimeHub.sendToUser(userId, {
    type: 'notification_read',
    data: { id: notificationId, unreadCount },
  })
  return { notification: serializeNotification(notification), unreadCount }
}

export async function markAllNotificationsRead(userId: string) {
  const now = new Date()
  const result = await Notification.updateMany(
    { userId: new ObjectId(userId), readAt: null },
    { $set: { readAt: now } },
  )
  realtimeHub.sendToUser(userId, {
    type: 'notifications_read_all',
    data: { unreadCount: 0 },
  })
  return {
    updated: Number(result.modifiedCount ?? 0),
    unreadCount: 0,
    readAt: now.toISOString(),
  }
}

export async function deleteNotification(userId: string, notificationId: string) {
  if (!ObjectId.isValid(notificationId)) {
    throw new AppError('Notification not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const deleted = await Notification.findOneAndDelete({
    _id: notificationId,
    userId: new ObjectId(userId),
  }).lean()
  if (!deleted) {
    throw new AppError('Notification not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const unreadCount = await countUnreadNotifications(userId)
  realtimeHub.sendToUser(userId, {
    type: 'notification_deleted',
    data: { id: notificationId, unreadCount },
  })
  return { id: notificationId, unreadCount }
}

// ---------------------------------------------------------------------------
// Domain helpers used by feature services. Every helper is best-effort at the
// call site: a notification failure must never break the underlying action.
// ---------------------------------------------------------------------------

export async function notifyNewPublicLead(lead: any) {
  const recipients = await activeUserIdsByRoles(['admin', 'manager', 'viewer'])
  await createNotifications({
    userIds: recipients,
    type: 'lead.created',
    title: `New quote request from ${lead.fullName}`,
    body: `${SERVICE_LABELS[lead.serviceId] ?? lead.serviceId} · ${lead.location}`,
    link: `/admin/leads/${lead._id}`,
    importance: 'high',
    entityType: 'lead',
    entityId: String(lead._id),
  })
}

export async function notifyLeadAssigned({
  lead,
  assigneeId,
  actor,
}: {
  lead: any
  assigneeId: string
  actor: NotificationActor
}) {
  if (!assigneeId || assigneeId === actor.id) return
  await createNotifications({
    userIds: [assigneeId],
    excludeUserIds: [actor.id],
    type: 'lead.assigned',
    title: `You were assigned a lead: ${lead.fullName}`,
    body: `${SERVICE_LABELS[lead.serviceId] ?? lead.serviceId} · ${lead.location}`,
    link: `/admin/leads/${lead._id}`,
    importance: 'high',
    entityType: 'lead',
    entityId: String(lead._id),
    actor,
  })
}

export async function notifyProjectAssigned({
  project,
  managerId,
  actor,
  leadName,
}: {
  project: any
  managerId: string
  actor: NotificationActor
  leadName?: string
}) {
  if (!managerId || managerId === actor.id) return
  await createNotifications({
    userIds: [managerId],
    excludeUserIds: [actor.id],
    type: 'project.assigned',
    title: `You were assigned project ${project.code}`,
    body: leadName
      ? `${project.title} · converted from lead ${leadName}`
      : project.title,
    link: `/admin/projects/${project._id}`,
    importance: 'high',
    entityType: 'project',
    entityId: String(project._id),
    actor,
  })
}

export async function notifyLeadConverted({
  lead,
  project,
  recipientIds,
  actor,
}: {
  lead: any
  project: any
  recipientIds: string[]
  actor: NotificationActor
}) {
  const recipients = recipientIds.filter((id) => id && id !== actor.id)
  if (recipients.length === 0) return
  await createNotifications({
    userIds: recipients,
    excludeUserIds: [actor.id],
    type: 'lead.converted',
    title: `Lead ${lead.fullName} converted to project ${project.code}`,
    body: project.title,
    link: `/admin/projects/${project._id}`,
    entityType: 'project',
    entityId: String(project._id),
    actor,
  })
}

export async function notifyProjectStageChanged({
  project,
  toStage,
  recipientIds,
  actor,
}: {
  project: any
  toStage: string
  recipientIds: string[]
  actor: NotificationActor
}) {
  const recipients = recipientIds.filter((id) => id && id !== actor.id)
  if (recipients.length === 0) return
  await createNotifications({
    userIds: recipients,
    excludeUserIds: [actor.id],
    type: 'project.stage',
    title: `Project ${project.code} moved to ${PROJECT_STAGE_LABELS[toStage as ProjectStage] ?? toStage}`,
    body: project.title,
    link: `/admin/projects/${project._id}`,
    entityType: 'project',
    entityId: String(project._id),
    actor,
  })
}

export async function notifyProjectMemberAdded({
  project,
  userId,
  actor,
}: {
  project: any
  userId: string
  actor: NotificationActor
}) {
  if (!userId || userId === actor.id) return
  await createNotifications({
    userIds: [userId],
    excludeUserIds: [actor.id],
    type: 'project.member_added',
    title: `You were added to project ${project.code}`,
    body: project.title,
    link: `/admin/projects/${project._id}`,
    entityType: 'project',
    entityId: String(project._id),
    actor,
  })
}

export async function notifyTaskAssigned({
  task,
  assigneeId,
  actor,
}: {
  task: any
  assigneeId: string
  actor: NotificationActor
}) {
  if (!assigneeId || assigneeId === actor.id) return
  const link = task.projectId
    ? `/admin/projects/${task.projectId}`
    : task.leadId
      ? `/admin/leads/${task.leadId}`
      : '/admin/tasks'
  await createNotifications({
    userIds: [assigneeId],
    excludeUserIds: [actor.id],
    type: 'task.assigned',
    title: `New task assigned: ${task.title}`,
    body: task.description ? String(task.description).slice(0, 180) : '',
    link,
    importance: 'high',
    entityType: 'task',
    entityId: String(task._id),
    actor,
  })
}

export async function notifyTeamMemberJoined(user: AuthUser) {
  const admins = await activeUserIdsByRoles(['admin'])
  const recipients = admins.filter((id) => id !== user.id)
  if (recipients.length === 0) return
  await createNotifications({
    userIds: recipients,
    excludeUserIds: [user.id],
    type: 'team.joined',
    title: `${user.fullName} joined the team`,
    body: `${ROLE_LABELS[user.role] ?? user.role} account activated`,
    link: '/admin/settings',
    entityType: 'user',
    entityId: user.id,
    actor: { id: user.id, fullName: user.fullName },
  })
}
