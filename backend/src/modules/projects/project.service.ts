import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import {
  ACTIVE_PROJECT_STAGES,
  PROJECT_STAGES,
  PROJECT_STAGE_LABELS,
  SERVICE_LABELS,
  type ProjectStage,
} from '@mmc/shared'
import {
  Client,
  Counter,
  FileRecord,
  LeadActivity,
  Milestone,
  Project,
  ProjectMember,
  Task,
  User,
} from '../../db/models'
import { withTransaction } from '../../db/transaction'
import type { AuthContext } from '../../types/auth'
import { AppError } from '../../utils/AppError'
import {
  canViewFinancials,
  mergeFilters,
  projectScopeFilter,
} from '../../utils/access'
import { parseDate, parsePagination, parseStringQuery, escapeRegex } from '../../utils/dates'
import { recordAudit } from '../../services/audit.service'
import {
  notifyProjectAssigned,
  notifyProjectMemberAdded,
  notifyProjectStageChanged,
} from '../../services/notification.service'

function iso(value: Date | string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

function serializeMilestone(milestone: any) {
  return {
    id: String(milestone._id),
    title: milestone.title,
    dueAt: iso(milestone.dueAt),
    notes: milestone.notes ?? '',
    completedAt: iso(milestone.completedAt),
    isCompleted: Boolean(milestone.completedAt),
    isOverdue: Boolean(!milestone.completedAt && milestone.dueAt && new Date(milestone.dueAt) < new Date()),
  }
}

function serializeTask(task: any, users?: Map<string, any>) {
  return {
    id: String(task._id),
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    dueAt: iso(task.dueAt),
    assigneeId: task.assigneeId ? String(task.assigneeId) : null,
    assigneeName: task.assigneeId ? (users?.get(String(task.assigneeId))?.fullName ?? null) : null,
    projectId: task.projectId ? String(task.projectId) : null,
    leadId: task.leadId ? String(task.leadId) : null,
    completedAt: iso(task.completedAt),
    isOverdue: Boolean(
      !['done', 'cancelled'].includes(task.status) && task.dueAt && new Date(task.dueAt) < new Date(),
    ),
    createdAt: iso(task.createdAt),
  }
}

export function serializeProject(project: any, options: { auth: AuthContext; client?: any; manager?: any; extra?: Record<string, unknown> }) {
  const finance = canViewFinancials(options.auth)
  return {
    id: String(project._id),
    code: project.code,
    title: project.title,
    clientId: String(project.clientId),
    clientName: options.client?.name ?? null,
    sourceLeadId: project.sourceLeadId ? String(project.sourceLeadId) : null,
    serviceIds: project.serviceIds ?? [],
    services: (project.serviceIds ?? []).map((id: string) => ({ id, label: SERVICE_LABELS[id] ?? id })),
    location: project.location ?? '',
    stage: project.stage,
    stageLabel: PROJECT_STAGE_LABELS[project.stage as ProjectStage] ?? project.stage,
    estimatedValueCentavos: finance ? (project.estimatedValueCentavos ?? null) : null,
    contractValueCentavos: finance ? (project.contractValueCentavos ?? null) : null,
    targetStartDate: iso(project.targetStartDate),
    targetEndDate: iso(project.targetEndDate),
    actualStartDate: iso(project.actualStartDate),
    actualEndDate: iso(project.actualEndDate),
    managerId: project.managerId ? String(project.managerId) : null,
    managerName: options.manager?.fullName ?? null,
    progressUpdatedAt: iso(project.progressUpdatedAt),
    createdAt: iso(project.createdAt),
    updatedAt: iso(project.updatedAt),
    ...(options.extra ?? {}),
  }
}

function requireFinance(auth: AuthContext) {
  if (!canViewFinancials(auth)) {
    throw new AppError('You do not have permission to view or edit project values.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }
}

async function requireScopedProject(auth: AuthContext, projectId: string) {
  if (!ObjectId.isValid(projectId)) {
    throw new AppError('Project not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const scope = await projectScopeFilter(auth)
  const project = await Project.findOne({ _id: projectId, ...scope })
  if (!project) throw new AppError('Project not found.', { status: 404, code: 'NOT_FOUND' })
  return project
}

async function nextProjectCode(session?: any) {
  const year = new Date().getFullYear()
  const counter = await Counter.findOneAndUpdate(
    { _id: `project:${year}` },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after', session },
  )
  return `PRJ-${year}-${String(counter.seq).padStart(3, '0')}`
}

export async function listProjects(auth: AuthContext, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 24)
  const scope = await projectScopeFilter(auth)
  const filters: Record<string, unknown>[] = []

  const stage = parseStringQuery(query.stage, 60)
  if (stage) {
    const stages = stage.split(',').filter((value): value is ProjectStage => PROJECT_STAGES.includes(value as ProjectStage))
    if (stages.length > 0) filters.push({ stage: { $in: stages } })
  }
  if (query.active === '1' || query.active === 'true') {
    filters.push({ stage: { $in: ACTIVE_PROJECT_STAGES }, archivedAt: null })
  }
  const managerId = parseStringQuery(query.managerId, 60)
  if (managerId === 'me') filters.push({ managerId: new ObjectId(auth.user.id) })
  else if (managerId && ObjectId.isValid(managerId)) filters.push({ managerId: new ObjectId(managerId) })

  const search = parseStringQuery(query.search, 120)
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    const matchingClientIds = await Client.find({ name: regex }).distinct('_id')
    filters.push({
      $or: [
        { title: regex },
        { code: regex },
        { location: regex },
        { clientId: { $in: matchingClientIds } },
      ],
    })
  }
  const clientId = parseStringQuery(query.clientId, 60)
  if (clientId && ObjectId.isValid(clientId)) filters.push({ clientId: new ObjectId(clientId) })

  const filter = mergeFilters(scope, ...filters)
  const [items, total] = await Promise.all([
    Project.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    Project.countDocuments(filter),
  ])

  const clientIds = [...new Set(items.map((project: any) => String(project.clientId)))]
  const managerIds = [...new Set(items.map((project: any) => (project.managerId ? String(project.managerId) : null)).filter(Boolean))]
  const projectIds = items.map((project: any) => project._id)
  const [clients, managers, taskCounts, overdueCounts] = await Promise.all([
    Client.find({ _id: { $in: clientIds } }).select('name').lean(),
    User.find({ _id: { $in: managerIds } }).select('fullName').lean(),
    Task.aggregate([
      { $match: { projectId: { $in: projectIds }, status: { $in: ['open', 'in_progress'] } } },
      { $group: { _id: '$projectId', count: { $sum: 1 } } },
    ]),
    Task.aggregate([
      {
        $match: {
          projectId: { $in: projectIds },
          status: { $in: ['open', 'in_progress'] },
          dueAt: { $ne: null, $lt: new Date() },
        },
      },
      { $group: { _id: '$projectId', count: { $sum: 1 } } },
    ]),
  ])
  const clientMap = new Map(clients.map((client: any) => [String(client._id), client]))
  const managerMap = new Map(managers.map((user: any) => [String(user._id), user]))
  const taskMap = new Map(taskCounts.map((row: any) => [String(row._id), row.count]))
  const overdueMap = new Map(overdueCounts.map((row: any) => [String(row._id), row.count]))

  return {
    items: items.map((project: any) =>
      serializeProject(project, {
        auth,
        client: clientMap.get(String(project.clientId)),
        manager: project.managerId ? managerMap.get(String(project.managerId)) : null,
        extra: {
          openTasks: taskMap.get(String(project._id)) ?? 0,
          overdueTasks: overdueMap.get(String(project._id)) ?? 0,
        },
      }),
    ),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

export async function createProject(auth: AuthContext, input: Record<string, any>, ip?: string) {
  const client = await Client.findOne({ _id: input.clientId, archivedAt: null }).lean()
  if (!client) {
    throw new AppError('Select an existing client.', {
      status: 400,
      code: 'VALIDATION_ERROR',
      fields: { clientId: 'Select an existing client.' },
    })
  }
  if (input.managerId) {
    const manager = await User.findOne({ _id: input.managerId, status: 'active' }).lean()
    if (!manager) {
      throw new AppError('Select an active project manager.', {
        status: 400,
        code: 'VALIDATION_ERROR',
        fields: { managerId: 'Select an active team member.' },
      })
    }
  }

  const project = await withTransaction(async (session) => {
    const code = await nextProjectCode(session)
    const [created] = await Project.create(
      [
        {
          code,
          title: input.title,
          clientId: input.clientId,
          serviceIds: input.serviceIds,
          location: input.location,
          stage: input.stage ?? 'planning',
          estimatedValueCentavos: input.estimatedValueCentavos ?? null,
          contractValueCentavos: input.contractValueCentavos ?? null,
          targetStartDate: parseDate(input.targetStartDate, 'targetStartDate'),
          targetEndDate: parseDate(input.targetEndDate, 'targetEndDate'),
          managerId: input.managerId ?? auth.user.id,
          createdBy: auth.user.id,
          progressUpdatedAt: new Date(),
        },
      ],
      { session },
    )
    await ProjectMember.updateOne(
      { projectId: created._id, userId: created.managerId ?? auth.user.id },
      {
        $setOnInsert: {
          projectId: created._id,
          userId: created.managerId ?? auth.user.id,
          addedBy: auth.user.id,
        },
      },
      { upsert: true, session },
    )
    await recordAudit(
      {
        actor: auth.user,
        action: 'project.create',
        entityType: 'project',
        entityId: String(created._id),
        summary: `Created project ${code}.`,
        changes: { title: created.title, stage: created.stage },
        ip,
      },
      session,
    )
    return created
  })

  const managerId = project.managerId ? String(project.managerId) : null
  if (managerId && managerId !== auth.user.id) {
    await notifyProjectAssigned({ project, managerId, actor: auth.user }).catch(() => undefined)
  }

  return getProjectDetail(auth, String(project._id))
}

export async function getProjectDetail(auth: AuthContext, projectId: string) {
  const project = await requireScopedProject(auth, projectId)
  const projectObj = project.toObject()

  const [client, manager, members, milestones, tasks, files, activities] = await Promise.all([
    Client.findById(project.clientId).lean(),
    project.managerId ? User.findById(project.managerId).select('fullName email role').lean() : null,
    ProjectMember.find({ projectId: project._id }).lean(),
    Milestone.find({ projectId: project._id }).sort({ dueAt: 1, createdAt: 1 }).lean(),
    Task.find({ projectId: project._id }).sort({ status: 1, dueAt: 1 }).limit(100).lean(),
    FileRecord.find({ entityType: 'project', entityId: project._id }).sort({ createdAt: -1 }).lean(),
    LeadActivity.find({ projectId: project._id }).sort({ occurredAt: -1 }).limit(100).lean(),
  ])

  const userIds = [
    ...new Set([
      ...members.map((member: any) => String(member.userId)),
      ...tasks.map((task: any) => (task.assigneeId ? String(task.assigneeId) : '')).filter(Boolean),
      ...activities.map((activity: any) => (activity.actorId ? String(activity.actorId) : '')).filter(Boolean),
    ]),
  ].filter((id) => ObjectId.isValid(id))
  const users = await User.find({ _id: { $in: userIds } }).select('fullName email role').lean()
  const usersMap = new Map(users.map((user: any) => [String(user._id), user]))

  return {
    project: serializeProject(projectObj, { auth, client, manager }),
    client: client
      ? {
          id: String(client._id),
          name: client.name,
          type: client.type,
          email: client.email ?? '',
          phone: client.phone ?? '',
          address: client.address ?? '',
          contacts: (client.contacts ?? []).map((contact: any) => ({
            id: String(contact._id),
            name: contact.name,
            role: contact.role ?? '',
            email: contact.email ?? '',
            phone: contact.phone ?? '',
          })),
        }
      : null,
    milestones: milestones.map(serializeMilestone),
    tasks: tasks.map((task: any) => serializeTask(task, usersMap)),
    files: files.map((file: any) => ({
      id: String(file._id),
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      uploaderName: file.uploaderName,
      createdAt: iso(file.createdAt),
    })),
    activities: activities.map((activity: any) => ({
      id: String(activity._id),
      type: activity.kind,
      body: activity.body,
      outcome: activity.outcome ?? '',
      actorName: usersMap.get(String(activity.actorId))?.fullName ?? activity.actorName ?? 'Team member',
      occurredAt: iso(activity.occurredAt),
    })),
    members: members.map((member: any) => {
      const user = usersMap.get(String(member.userId))
      return {
        id: String(member._id),
        userId: String(member.userId),
        fullName: user?.fullName ?? 'Team member',
        email: user?.email ?? '',
        role: user?.role ?? '',
      }
    }),
  }
}

export async function updateProject(auth: AuthContext, projectId: string, input: Record<string, any>, ip?: string) {
  const project = await requireScopedProject(auth, projectId)
  const previousManagerId = project.managerId ? String(project.managerId) : null
  const changes: Record<string, unknown> = {}

  if (
    (input.estimatedValueCentavos !== undefined || input.contractValueCentavos !== undefined) &&
    !canViewFinancials(auth)
  ) {
    requireFinance(auth)
  }

  if (input.estimatedValueCentavos !== undefined) {
    project.estimatedValueCentavos = input.estimatedValueCentavos
    changes.estimatedValueCentavos = input.estimatedValueCentavos
  }
  if (input.contractValueCentavos !== undefined) {
    project.contractValueCentavos = input.contractValueCentavos
    changes.contractValueCentavos = input.contractValueCentavos
  }
  if (input.title !== undefined) {
    project.title = input.title
    changes.title = input.title
  }
  if (input.location !== undefined) {
    project.location = input.location
    changes.location = input.location
  }
  if (input.serviceIds !== undefined) {
    project.serviceIds = input.serviceIds
    changes.serviceIds = input.serviceIds
  }
  if (input.managerId !== undefined) {
    if (input.managerId) {
      const manager = await User.findOne({ _id: input.managerId, status: 'active' }).lean()
      if (!manager) {
        throw new AppError('Select an active project manager.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { managerId: 'Select an active team member.' },
        })
      }
    }
    project.managerId = input.managerId ? new ObjectId(input.managerId) : null
    changes.managerId = input.managerId ?? null
  }
  if (input.stage !== undefined && input.stage !== project.stage) {
    changes.stage = { from: project.stage, to: input.stage }
    project.stage = input.stage
    if (input.stage === 'completed' && !project.actualEndDate) {
      project.actualEndDate = new Date()
      changes.actualEndDate = project.actualEndDate.toISOString()
    }
    if (input.stage === 'in_progress' && !project.actualStartDate) {
      project.actualStartDate = new Date()
      changes.actualStartDate = project.actualStartDate.toISOString()
    }
  }
  for (const field of ['targetStartDate', 'targetEndDate', 'actualStartDate', 'actualEndDate'] as const) {
    if (input[field] !== undefined) {
      const parsed = parseDate(input[field], field)
      project[field] = parsed
      changes[field] = parsed ? parsed.toISOString() : null
    }
  }
  if (input.markProgressUpdate) {
    project.progressUpdatedAt = new Date()
    changes.progressUpdatedAt = project.progressUpdatedAt.toISOString()
  }

  await project.save()

  if (input.managerId !== undefined) {
    await ProjectMember.updateOne(
      { projectId: project._id, userId: project.managerId ?? auth.user.id },
      { $setOnInsert: { projectId: project._id, userId: project.managerId ?? auth.user.id, addedBy: auth.user.id } },
      { upsert: true },
    ).catch(() => undefined)
  }

  await recordAudit({
    actor: auth.user,
    action: 'project.update',
    entityType: 'project',
    entityId: String(project._id),
    summary: `Updated project ${project.code}.`,
    changes,
    ip,
  }).catch(() => undefined)

  const nextManagerId = project.managerId ? String(project.managerId) : null
  const managerChanged = input.managerId !== undefined && nextManagerId !== previousManagerId
  if (managerChanged && nextManagerId && nextManagerId !== auth.user.id) {
    await notifyProjectAssigned({ project, managerId: nextManagerId, actor: auth.user }).catch(
      () => undefined,
    )
  }
  if (changes.stage) {
    const memberIds = await ProjectMember.distinct('userId', { projectId: project._id }).catch(
      () => [] as any[],
    )
    const recipients = new Set<string>([
      ...memberIds.map((id: any) => String(id)),
      ...(previousManagerId ? [previousManagerId] : []),
      ...(nextManagerId ? [nextManagerId] : []),
    ])
    if (managerChanged && nextManagerId) recipients.delete(nextManagerId)
    await notifyProjectStageChanged({
      project,
      toStage: project.stage,
      recipientIds: [...recipients],
      actor: auth.user,
    }).catch(() => undefined)
  }

  return getProjectDetail(auth, projectId)
}

export async function logProjectActivity(
  auth: AuthContext,
  projectId: string,
  input: Record<string, any>,
  ip?: string,
) {
  const project = await requireScopedProject(auth, projectId)
  const occurredAt = parseDate(input.occurredAt, 'occurredAt') ?? new Date()
  const activity = await LeadActivity.create({
    projectId: project._id,
    kind: input.type,
    body: input.body,
    outcome: input.outcome ?? '',
    actorId: auth.user.id,
    actorName: auth.user.fullName,
    occurredAt,
  })
  project.progressUpdatedAt = new Date()
  await project.save()

  await recordAudit({
    actor: auth.user,
    action: 'project.activity',
    entityType: 'project',
    entityId: String(project._id),
    summary: `Logged project update on ${project.code}.`,
    ip,
  }).catch(() => undefined)

  return {
    id: String(activity._id),
    type: activity.kind,
    body: activity.body,
    outcome: activity.outcome ?? '',
    actorName: auth.user.fullName,
    occurredAt: iso(activity.occurredAt),
  }
}

export async function addMilestone(auth: AuthContext, projectId: string, input: Record<string, any>, ip?: string) {
  const project = await requireScopedProject(auth, projectId)
  const milestone = await Milestone.create({
    projectId: project._id,
    title: input.title,
    dueAt: parseDate(input.dueAt, 'dueAt'),
    notes: input.notes ?? '',
    createdBy: auth.user.id,
  })
  project.progressUpdatedAt = new Date()
  await project.save()
  await recordAudit({
    actor: auth.user,
    action: 'milestone.create',
    entityType: 'project',
    entityId: String(project._id),
    summary: `Added milestone "${milestone.title}".`,
    ip,
  }).catch(() => undefined)
  return serializeMilestone(milestone.toObject())
}

export async function updateMilestone(
  auth: AuthContext,
  projectId: string,
  milestoneId: string,
  input: Record<string, any>,
  ip?: string,
) {
  await requireScopedProject(auth, projectId)
  if (!ObjectId.isValid(milestoneId)) {
    throw new AppError('Milestone not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const milestone = await Milestone.findOne({ _id: milestoneId, projectId })
  if (!milestone) throw new AppError('Milestone not found.', { status: 404, code: 'NOT_FOUND' })

  if (input.title !== undefined) milestone.title = input.title
  if (input.dueAt !== undefined) milestone.dueAt = parseDate(input.dueAt, 'dueAt')
  if (input.notes !== undefined) milestone.notes = input.notes
  if (input.completed !== undefined) milestone.completedAt = input.completed ? new Date() : null
  await milestone.save()

  await recordAudit({
    actor: auth.user,
    action: 'milestone.update',
    entityType: 'project',
    entityId: projectId,
    summary: `Updated milestone "${milestone.title}".`,
    ip,
  }).catch(() => undefined)

  return serializeMilestone(milestone.toObject())
}

export async function deleteMilestone(auth: AuthContext, projectId: string, milestoneId: string, ip?: string) {
  await requireScopedProject(auth, projectId)
  if (!ObjectId.isValid(milestoneId)) {
    throw new AppError('Milestone not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const deleted = await Milestone.findOneAndDelete({ _id: milestoneId, projectId }).lean()
  if (!deleted) throw new AppError('Milestone not found.', { status: 404, code: 'NOT_FOUND' })
  await recordAudit({
    actor: auth.user,
    action: 'milestone.delete',
    entityType: 'project',
    entityId: projectId,
    summary: `Deleted milestone "${deleted.title}".`,
    ip,
  }).catch(() => undefined)
}

export async function addProjectMember(auth: AuthContext, projectId: string, userId: string, ip?: string) {
  const project = await requireScopedProject(auth, projectId)
  if (!ObjectId.isValid(userId)) {
    throw new AppError('Select a valid team member.', { status: 400, code: 'VALIDATION_ERROR' })
  }
  const user = await User.findOne({ _id: userId, status: 'active' }).lean()
  if (!user) throw new AppError('Select an active team member.', { status: 400, code: 'VALIDATION_ERROR' })
  await ProjectMember.updateOne(
    { projectId: project._id, userId: user._id },
    { $setOnInsert: { projectId: project._id, userId: user._id, addedBy: auth.user.id } },
    { upsert: true },
  )
  await recordAudit({
    actor: auth.user,
    action: 'project.member_add',
    entityType: 'project',
    entityId: String(project._id),
    summary: `Added ${user.fullName} to ${project.code}.`,
    ip,
  }).catch(() => undefined)
  await notifyProjectMemberAdded({
    project,
    userId: String(user._id),
    actor: auth.user,
  }).catch(() => undefined)
  return getProjectDetail(auth, projectId)
}

export async function removeProjectMember(auth: AuthContext, projectId: string, memberId: string, ip?: string) {
  const project = await requireScopedProject(auth, projectId)
  if (!ObjectId.isValid(memberId)) {
    throw new AppError('Project member not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const removed = await ProjectMember.findOneAndDelete({ _id: memberId, projectId: project._id }).lean()
  if (!removed) throw new AppError('Project member not found.', { status: 404, code: 'NOT_FOUND' })
  await recordAudit({
    actor: auth.user,
    action: 'project.member_remove',
    entityType: 'project',
    entityId: String(project._id),
    summary: `Removed a member from ${project.code}.`,
    ip,
  }).catch(() => undefined)
  return getProjectDetail(auth, projectId)
}

export { serializeTask, serializeMilestone, requireScopedProject, nextProjectCode }
