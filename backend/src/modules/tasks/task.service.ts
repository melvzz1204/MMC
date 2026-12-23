import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import { TASK_PRIORITIES, TASK_STATUSES, type TaskStatus } from '@mmc/shared'
import { Lead, Project, Task, User } from '../../db/models'
import type { AuthContext } from '../../types/auth'
import { AppError } from '../../utils/AppError'
import {
  getAccessibleProject,
  isStaff,
  leadScopeFilter,
  mergeFilters,
  taskScopeFilter,
} from '../../utils/access'
import { parseDate, parsePagination, parseStringQuery, escapeRegex } from '../../utils/dates'
import { recordAudit } from '../../services/audit.service'
import { notifyTaskAssigned } from '../../services/notification.service'

function iso(value: Date | string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

export function serializeTask(task: any, maps?: {
  users?: Map<string, any>
  projects?: Map<string, any>
  leads?: Map<string, any>
}) {
  return {
    id: String(task._id),
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    dueAt: iso(task.dueAt),
    assigneeId: task.assigneeId ? String(task.assigneeId) : null,
    assigneeName: task.assigneeId ? (maps?.users?.get(String(task.assigneeId))?.fullName ?? null) : null,
    projectId: task.projectId ? String(task.projectId) : null,
    projectTitle: task.projectId ? (maps?.projects?.get(String(task.projectId))?.title ?? null) : null,
    projectCode: task.projectId ? (maps?.projects?.get(String(task.projectId))?.code ?? null) : null,
    leadId: task.leadId ? String(task.leadId) : null,
    leadName: task.leadId ? (maps?.leads?.get(String(task.leadId))?.fullName ?? null) : null,
    completedAt: iso(task.completedAt),
    isOverdue: Boolean(
      !['done', 'cancelled'].includes(task.status) && task.dueAt && new Date(task.dueAt) < new Date(),
    ),
    createdAt: iso(task.createdAt),
    updatedAt: iso(task.updatedAt),
  }
}

async function populateMaps(tasks: any[]) {
  const userIds = [...new Set(tasks.map((task) => (task.assigneeId ? String(task.assigneeId) : '')).filter(Boolean))]
  const projectIds = [...new Set(tasks.map((task) => (task.projectId ? String(task.projectId) : '')).filter(Boolean))]
  const leadIds = [...new Set(tasks.map((task) => (task.leadId ? String(task.leadId) : '')).filter(Boolean))]
  const [users, projects, leads] = await Promise.all([
    userIds.length ? User.find({ _id: { $in: userIds } }).select('fullName').lean() : [],
    projectIds.length ? Project.find({ _id: { $in: projectIds } }).select('title code').lean() : [],
    leadIds.length ? Lead.find({ _id: { $in: leadIds } }).select('fullName').lean() : [],
  ])
  return {
    users: new Map(users.map((user: any) => [String(user._id), user])),
    projects: new Map(projects.map((project: any) => [String(project._id), project])),
    leads: new Map(leads.map((lead: any) => [String(lead._id), lead])),
  }
}

export async function listTasks(auth: AuthContext, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 50)
  const scope = await taskScopeFilter(auth)
  const filters: Record<string, unknown>[] = []

  const status = parseStringQuery(query.status, 80)
  if (status) {
    const statuses = status.split(',').filter((value): value is TaskStatus => TASK_STATUSES.includes(value as TaskStatus))
    if (statuses.length > 0) filters.push({ status: { $in: statuses } })
  }
  if (query.focus === 'open') {
    filters.push({ status: { $in: ['open', 'in_progress'] } })
  }
  const assignee = parseStringQuery(query.assigneeId, 60)
  if (assignee === 'me') filters.push({ assigneeId: new ObjectId(auth.user.id) })
  else if (assignee === 'unassigned') filters.push({ assigneeId: null })
  else if (assignee && ObjectId.isValid(assignee)) filters.push({ assigneeId: new ObjectId(assignee) })

  const projectId = parseStringQuery(query.projectId, 60)
  if (projectId && ObjectId.isValid(projectId)) filters.push({ projectId: new ObjectId(projectId) })
  const leadId = parseStringQuery(query.leadId, 60)
  if (leadId && ObjectId.isValid(leadId)) filters.push({ leadId: new ObjectId(leadId) })

  if (query.overdue === '1' || query.overdue === 'true') {
    filters.push({ status: { $in: ['open', 'in_progress'] }, dueAt: { $ne: null, $lt: new Date() } })
  }
  const priority = parseStringQuery(query.priority, 20)
  if (priority) {
    const priorities = priority.split(',').filter((value) => TASK_PRIORITIES.includes(value as any))
    if (priorities.length > 0) filters.push({ priority: { $in: priorities } })
  }
  const search = parseStringQuery(query.search, 120)
  if (search) {
    filters.push({ title: new RegExp(escapeRegex(search), 'i') })
  }

  const filter = mergeFilters(scope, ...filters)
  const [items, total] = await Promise.all([
    Task.find(filter)
      .sort({ status: 1, dueAt: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Task.countDocuments(filter),
  ])
  const maps = await populateMaps(items)

  return {
    items: items.map((task: any) => serializeTask(task, maps)),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

async function validateReferences(auth: AuthContext, input: Record<string, any>) {
  if (input.assigneeId) {
    const assignee = await User.findOne({ _id: input.assigneeId, status: 'active' }).lean()
    if (!assignee) {
      throw new AppError('Select an active team member.', {
        status: 400,
        code: 'VALIDATION_ERROR',
        fields: { assigneeId: 'Select an active team member.' },
      })
    }
  }
  if (input.projectId) {
    const project = await getAccessibleProject(auth, String(input.projectId))
    if (!project) {
      throw new AppError('Select a project you can access.', {
        status: 400,
        code: 'VALIDATION_ERROR',
        fields: { projectId: 'Select an accessible project.' },
      })
    }
  }
  if (input.leadId) {
    const scopedLead = await Lead.findOne({ _id: input.leadId, ...leadScopeFilter(auth) }).lean()
    if (!scopedLead) {
      throw new AppError('Select a lead you can access.', {
        status: 400,
        code: 'VALIDATION_ERROR',
        fields: { leadId: 'Select an accessible lead.' },
      })
    }
  }
}

export async function createTask(auth: AuthContext, input: Record<string, any>, ip?: string) {
  await validateReferences(auth, input)
  const assigneeId = input.assigneeId ?? (isStaff(auth) ? auth.user.id : null)
  const task = await Task.create({
    title: input.title,
    description: input.description ?? '',
    projectId: input.projectId ?? null,
    leadId: input.leadId ?? null,
    assigneeId,
    dueAt: parseDate(input.dueAt, 'dueAt'),
    priority: input.priority ?? 'medium',
    status: 'open',
    createdBy: auth.user.id,
  })
  await recordAudit({
    actor: auth.user,
    action: 'task.create',
    entityType: 'task',
    entityId: String(task._id),
    summary: `Created task "${task.title}".`,
    ip,
  }).catch(() => undefined)
  if (assigneeId && String(assigneeId) !== auth.user.id) {
    await notifyTaskAssigned({ task, assigneeId: String(assigneeId), actor: auth.user }).catch(
      () => undefined,
    )
  }
  const maps = await populateMaps([task.toObject()])
  return serializeTask(task.toObject(), maps)
}

async function requireEditableTask(auth: AuthContext, taskId: string) {
  if (!ObjectId.isValid(taskId)) throw new AppError('Task not found.', { status: 404, code: 'NOT_FOUND' })
  const task = await Task.findById(taskId)
  if (!task) throw new AppError('Task not found.', { status: 404, code: 'NOT_FOUND' })
  if (!isStaff(auth)) return task

  const userId = auth.user.id
  const ownsTask = String(task.assigneeId ?? '') === userId || String(task.createdBy ?? '') === userId
  const projectAccessible = task.projectId ? Boolean(await getAccessibleProject(auth, String(task.projectId))) : false
  let leadAccessible = false
  if (task.leadId) {
    leadAccessible = Boolean(
      await Lead.exists({ _id: task.leadId, ...leadScopeFilter(auth) }),
    )
  }
  if (!ownsTask && !projectAccessible && !leadAccessible) {
    throw new AppError('Task not found.', { status: 404, code: 'NOT_FOUND' })
  }
  return task
}

export async function updateTask(auth: AuthContext, taskId: string, input: Record<string, any>, ip?: string) {
  const task = await requireEditableTask(auth, taskId)
  const previousAssigneeId = task.assigneeId ? String(task.assigneeId) : null
  if (input.assigneeId !== undefined) {
    if (input.assigneeId) {
      const assignee = await User.findOne({ _id: input.assigneeId, status: 'active' }).lean()
      if (!assignee) {
        throw new AppError('Select an active team member.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { assigneeId: 'Select an active team member.' },
        })
      }
    }
    task.assigneeId = input.assigneeId ? new ObjectId(input.assigneeId) : null
  }
  if (input.title !== undefined) task.title = input.title
  if (input.description !== undefined) task.description = input.description ?? ''
  if (input.priority !== undefined) task.priority = input.priority
  if (input.dueAt !== undefined) task.dueAt = parseDate(input.dueAt, 'dueAt')
  if (input.status !== undefined) {
    task.status = input.status
    if (input.status === 'done' && !task.completedAt) task.completedAt = new Date()
    if (input.status !== 'done') task.completedAt = null
  }
  await task.save()
  await recordAudit({
    actor: auth.user,
    action: 'task.update',
    entityType: 'task',
    entityId: String(task._id),
    summary: `Updated task "${task.title}".`,
    changes: input,
    ip,
  }).catch(() => undefined)
  const nextAssigneeId = task.assigneeId ? String(task.assigneeId) : null
  if (input.assigneeId !== undefined && nextAssigneeId && nextAssigneeId !== previousAssigneeId) {
    await notifyTaskAssigned({ task, assigneeId: nextAssigneeId, actor: auth.user }).catch(
      () => undefined,
    )
  }
  const maps = await populateMaps([task.toObject()])
  return serializeTask(task.toObject(), maps)
}

export async function deleteTask(auth: AuthContext, taskId: string, ip?: string) {
  const task = await requireEditableTask(auth, taskId)
  await Task.deleteOne({ _id: task._id })
  await recordAudit({
    actor: auth.user,
    action: 'task.delete',
    entityType: 'task',
    entityId: String(task._id),
    summary: `Deleted task "${task.title}".`,
    ip,
  }).catch(() => undefined)
}
