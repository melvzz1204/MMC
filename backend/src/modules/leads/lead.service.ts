import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import {
  ACTIVITY_TYPE_LABELS,
  CONTACT_ACTIVITY_TYPES,
  LEAD_SOURCE_LABELS,
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  OPEN_LEAD_STATUSES,
  SERVICE_LABELS,
  normalizeEmail,
  normalizePhone,
  type ActivityType,
  type LeadStatus,
} from '@mmc/shared'
import {
  Client,
  Counter,
  Lead,
  LeadActivity,
  LeadStatusHistory,
  LossReason,
  Project,
  ProjectMember,
  FileRecord,
  Settings,
  Task,
  User,
} from '../../db/models'
import { withTransaction } from '../../db/transaction'
import type { AuthContext } from '../../types/auth'
import { AppError } from '../../utils/AppError'
import { canViewFinancials, leadScopeFilter, mergeFilters } from '../../utils/access'
import { parseDate, parsePagination, parseStringQuery, escapeRegex, startOfManilaDay } from '../../utils/dates'
import { recordAudit } from '../../services/audit.service'
import {
  notifyLeadAssigned,
  notifyLeadConverted,
  notifyProjectAssigned,
} from '../../services/notification.service'

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null
  return new Date(value).toISOString()
}

function objectIdStrings(ids: any[]): ObjectId[] {
  return [...new Set(ids.filter(Boolean).map((id) => String(id)))].map((id) => new ObjectId(id))
}

async function userMap(ids: any[]): Promise<Map<string, any>> {
  const unique = objectIdStrings(ids)
  if (unique.length === 0) return new Map()
  const users = await User.find({ _id: { $in: unique } }).select('fullName email role').lean()
  return new Map(users.map((user: any) => [String(user._id), user]))
}

export function serializeLead(lead: any, options: { auth: AuthContext; users?: Map<string, any> }) {
  const { auth, users } = options
  const finance = canViewFinancials(auth)
  const assignee = lead.assigneeId ? users?.get(String(lead.assigneeId)) : null
  return {
    id: String(lead._id),
    publicId: lead.publicId,
    fullName: lead.fullName,
    email: lead.email,
    phone: lead.phone,
    serviceId: lead.serviceId,
    serviceLabel: SERVICE_LABELS[lead.serviceId] ?? lead.serviceId,
    location: lead.location,
    message: lead.message,
    source: lead.source,
    sourceLabel: LEAD_SOURCE_LABELS[lead.source] ?? lead.source,
    utmSource: lead.utmSource ?? '',
    utmMedium: lead.utmMedium ?? '',
    utmCampaign: lead.utmCampaign ?? '',
    utmTerm: lead.utmTerm ?? '',
    utmContent: lead.utmContent ?? '',
    referrer: lead.referrer ?? '',
    landingPath: lead.landingPath ?? '',
    status: lead.status,
    statusLabel: LEAD_STATUS_LABELS[lead.status as LeadStatus] ?? lead.status,
    assigneeId: lead.assigneeId ? String(lead.assigneeId) : null,
    assigneeName: assignee?.fullName ?? null,
    nextFollowUpAt: iso(lead.nextFollowUpAt),
    estimatedValueCentavos: finance ? (lead.estimatedValueCentavos ?? null) : null,
    lostReasonId: lead.lostReasonId ? String(lead.lostReasonId) : null,
    lostReasonLabel: lead.lostReasonLabel ?? '',
    lostNote: lead.lostNote ?? '',
    convertedClientId: lead.convertedClientId ? String(lead.convertedClientId) : null,
    convertedProjectId: lead.convertedProjectId ? String(lead.convertedProjectId) : null,
    firstContactedAt: iso(lead.firstContactedAt),
    lastActivityAt: iso(lead.lastActivityAt),
    wonAt: iso(lead.wonAt),
    lostAt: iso(lead.lostAt),
    archivedAt: iso(lead.archivedAt),
    createdAt: iso(lead.createdAt),
    updatedAt: iso(lead.updatedAt),
  }
}

async function requireScopedLead(auth: AuthContext, id: string) {
  if (!ObjectId.isValid(id)) {
    throw new AppError('Lead not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const lead = await Lead.findOne({ _id: id, ...leadScopeFilter(auth) })
  if (!lead) throw new AppError('Lead not found.', { status: 404, code: 'NOT_FOUND' })
  return lead
}

async function validateAssignee(assigneeId: string | null | undefined) {
  if (!assigneeId) return null
  const user = await User.findOne({ _id: assigneeId, status: 'active' }).lean()
  if (!user) {
    throw new AppError('The selected assignee is not an active team member.', {
      status: 400,
      code: 'VALIDATION_ERROR',
      fields: { assigneeId: 'Select an active team member.' },
    })
  }
  return user
}

export async function listLeads(auth: AuthContext, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 25)
  const scope = leadScopeFilter(auth)
  const filters: Record<string, unknown>[] = []

  const status = parseStringQuery(query.status, 200)
  if (status) {
    const statuses = status.split(',').filter((value): value is LeadStatus => LEAD_STATUSES.includes(value as LeadStatus))
    if (statuses.length > 0) filters.push({ status: { $in: statuses } })
  }

  const serviceId = parseStringQuery(query.serviceId, 60)
  if (serviceId) filters.push({ serviceId })

  const source = parseStringQuery(query.source, 40)
  if (source) filters.push({ source })

  const assignee = parseStringQuery(query.assigneeId, 60)
  if (assignee === 'me') filters.push({ assigneeId: new ObjectId(auth.user.id) })
  else if (assignee === 'unassigned') filters.push({ assigneeId: null })
  else if (assignee && ObjectId.isValid(assignee)) filters.push({ assigneeId: new ObjectId(assignee) })

  const search = parseStringQuery(query.search, 120)
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filters.push({
      $or: [
        { fullName: regex },
        { email: regex },
        { emailNormalized: regex },
        { phone: regex },
        { phoneNormalized: regex },
        { location: regex },
        { publicId: regex },
      ],
    })
  }

  if (query.uncontacted === '1' || query.uncontacted === 'true') {
    filters.push({ firstContactedAt: null, status: { $in: ['new', 'contacted'] } })
  }

  const followUp = parseStringQuery(query.followUp, 20)
  const now = new Date()
  if (followUp === 'overdue') {
    filters.push({ nextFollowUpAt: { $lt: now, $ne: null }, status: { $in: OPEN_LEAD_STATUSES } })
  } else if (followUp === 'none') {
    filters.push({ nextFollowUpAt: null, status: { $in: OPEN_LEAD_STATUSES } })
  } else if (followUp === 'upcoming') {
    filters.push({ nextFollowUpAt: { $gte: now }, status: { $in: OPEN_LEAD_STATUSES } })
  }

  if (query.open === '1' || query.open === 'true') {
    filters.push({ status: { $in: OPEN_LEAD_STATUSES } })
  }

  const createdFrom = parseStringQuery(query.from, 40)
  const createdTo = parseStringQuery(query.to, 40)
  if (createdFrom || createdTo) {
    const range: Record<string, Date> = {}
    if (createdFrom) range.$gte = startOfManilaDay(createdFrom)
    if (createdTo) {
      const end = startOfManilaDay(createdTo)
      end.setUTCDate(end.getUTCDate() + 1)
      range.$lt = end
    }
    filters.push({ createdAt: range })
  }

  const filter = mergeFilters(scope, ...filters)
  const sortKeyRaw = parseStringQuery(query.sort, 40) || 'createdAt'
  const sortWhitelist = ['createdAt', 'updatedAt', 'nextFollowUpAt', 'lastActivityAt', 'fullName', 'estimatedValueCentavos', 'status']
  const sortKey = sortWhitelist.includes(sortKeyRaw) ? sortKeyRaw : 'createdAt'
  const order = query.order === 'asc' ? 1 : -1

  const [items, total] = await Promise.all([
    Lead.find(filter).sort({ [sortKey]: order, _id: -1 }).skip(skip).limit(limit).lean(),
    Lead.countDocuments(filter),
  ])

  const users = await userMap(items.map((lead: any) => lead.assigneeId))

  return {
    items: items.map((lead: any) => serializeLead(lead, { auth, users })),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

export async function getLeadDetail(auth: AuthContext, id: string) {
  const lead = await requireScopedLead(auth, id)
  const leadObj = lead.toObject()

  const [activities, history, tasks, files, relatedProject, duplicateByEmail, duplicateByPhone] = await Promise.all([
    LeadActivity.find({ leadId: lead._id }).sort({ occurredAt: -1 }).limit(100).lean(),
    LeadStatusHistory.find({ leadId: lead._id }).sort({ changedAt: -1 }).limit(100).lean(),
    Task.find({ leadId: lead._id }).sort({ status: 1, dueAt: 1 }).limit(50).lean(),
    FileRecord.find({ entityType: 'lead', entityId: lead._id }).sort({ createdAt: -1 }).lean(),
    lead.convertedProjectId ? Project.findById(lead.convertedProjectId).select('title code stage').lean() : null,
    Lead.find({
      _id: { $ne: lead._id },
      emailNormalized: lead.emailNormalized,
    })
      .select('fullName status createdAt publicId')
      .limit(5)
      .lean(),
    lead.phoneNormalized
      ? Lead.find({
          _id: { $ne: lead._id },
          phoneNormalized: lead.phoneNormalized,
        })
          .select('fullName status createdAt publicId')
          .limit(5)
          .lean()
      : [],
  ])

  const users = await userMap([
    lead.assigneeId,
    lead.createdBy,
    ...activities.map((activity: any) => activity.actorId),
    ...history.map((entry: any) => entry.changedBy),
  ])
  const actor = (actorId: any, fallback?: string) =>
    actorId ? (users.get(String(actorId))?.fullName ?? fallback ?? 'Team member') : (fallback ?? 'System')

  const taskUsers = await userMap(tasks.map((task: any) => task.assigneeId))
  const duplicateIds = new Set<string>()
  const duplicates = [...duplicateByEmail, ...duplicateByPhone].filter((duplicate: any) => {
    const key = String(duplicate._id)
    if (duplicateIds.has(key)) return false
    duplicateIds.add(key)
    return true
  })

  return {
    lead: serializeLead(leadObj, { auth, users }),
    activities: activities.map((activity: any) => ({
      id: String(activity._id),
      type: activity.kind,
      typeLabel: ACTIVITY_TYPE_LABELS[activity.kind as ActivityType] ?? activity.kind,
      body: activity.body,
      outcome: activity.outcome ?? '',
      actorName: actor(activity.actorId, activity.actorName),
      occurredAt: iso(activity.occurredAt),
      createdAt: iso(activity.createdAt),
    })),
    statusHistory: history.map((entry: any) => ({
      id: String(entry._id),
      fromStatus: entry.fromStatus,
      fromStatusLabel: entry.fromStatus ? (LEAD_STATUS_LABELS[entry.fromStatus as LeadStatus] ?? entry.fromStatus) : null,
      toStatus: entry.toStatus,
      toStatusLabel: LEAD_STATUS_LABELS[entry.toStatus as LeadStatus] ?? entry.toStatus,
      changedByName: actor(entry.changedBy),
      changedAt: iso(entry.changedAt),
      note: entry.note ?? '',
    })),
    tasks: tasks.map((task: any) => ({
      id: String(task._id),
      title: task.title,
      status: task.status,
      priority: task.priority,
      dueAt: iso(task.dueAt),
      assigneeName: taskUsers.get(String(task.assigneeId))?.fullName ?? null,
    })),
    files: files.map((file: any) => ({
      id: String(file._id),
      originalName: file.originalName,
      mimeType: file.mimeType,
      size: file.size,
      uploaderName: file.uploaderName,
      createdAt: iso(file.createdAt),
    })),
    relatedProject: relatedProject
      ? { id: String(relatedProject._id), title: relatedProject.title, code: relatedProject.code, stage: relatedProject.stage }
      : null,
    duplicates: duplicates.map((duplicate: any) => ({
      id: String(duplicate._id),
      fullName: duplicate.fullName,
      status: duplicate.status,
      publicId: duplicate.publicId,
      createdAt: iso(duplicate.createdAt),
    })),
  }
}

export async function createManualLead(auth: AuthContext, input: Record<string, any>, ip?: string) {
  if (input.estimatedValueCentavos != null && !canViewFinancials(auth)) {
    throw new AppError('You do not have permission to set estimated values.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }

  let assigneeId: ObjectId | null = new ObjectId(auth.user.id)
  if (input.assigneeId) {
    await validateAssignee(input.assigneeId)
    assigneeId = new ObjectId(input.assigneeId)
  }

  const lead = await Lead.create({
    fullName: input.fullName,
    email: input.email,
    emailNormalized: normalizeEmail(input.email),
    phone: input.phone,
    phoneNormalized: normalizePhone(input.phone),
    serviceId: input.serviceId,
    location: input.location,
    message: input.message,
    consent: true,
    source: input.source ?? 'other',
    status: 'new',
    assigneeId,
    createdBy: auth.user.id,
    nextFollowUpAt: parseDate(input.nextFollowUpAt, 'nextFollowUpAt'),
    estimatedValueCentavos: input.estimatedValueCentavos ?? null,
  })

  await LeadStatusHistory.create({
    leadId: lead._id,
    fromStatus: null,
    toStatus: 'new',
    changedBy: auth.user.id,
    note: 'Lead created manually.',
  })

  await recordAudit({
    actor: auth.user,
    action: 'lead.create',
    entityType: 'lead',
    entityId: String(lead._id),
    summary: `Created lead for ${lead.fullName}.`,
    changes: { status: 'new', assigneeId: assigneeId ? String(assigneeId) : null },
    ip,
  }).catch(() => undefined)

  if (assigneeId && String(assigneeId) !== auth.user.id) {
    await notifyLeadAssigned({ lead, assigneeId: String(assigneeId), actor: auth.user }).catch(
      () => undefined,
    )
  }

  const users = await userMap([lead.assigneeId])
  return serializeLead(lead.toObject(), { auth, users })
}

export async function updateLead(auth: AuthContext, id: string, input: Record<string, any>, ip?: string) {
  const lead = await requireScopedLead(auth, id)
  const previousAssigneeId = lead.assigneeId ? String(lead.assigneeId) : null
  const finance = canViewFinancials(auth)
  const changes: Record<string, unknown> = {}
  const now = new Date()

  if (input.estimatedValueCentavos !== undefined && !finance) {
    throw new AppError('You do not have permission to change estimated values.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }

  if (input.assigneeId !== undefined) {
    if (!['admin', 'manager'].includes(auth.user.role)) {
      throw new AppError('Only Admins and Managers can reassign leads.', {
        status: 403,
        code: 'FORBIDDEN',
      })
    }
    await validateAssignee(input.assigneeId)
    lead.assigneeId = input.assigneeId ? new ObjectId(input.assigneeId) : null
    changes.assigneeId = input.assigneeId ?? null
  }

  const previousStatus = lead.status

  if (input.status !== undefined) {
    const nextStatus = input.status as LeadStatus
    if (['won', 'lost', 'archived'].includes(nextStatus) && !['admin', 'manager'].includes(auth.user.role)) {
      throw new AppError('Only Admins and Managers can mark a lead as Won, Lost, or Archived.', {
        status: 403,
        code: 'FORBIDDEN',
      })
    }
    if (lead.convertedProjectId && nextStatus !== 'won') {
      throw new AppError('This lead is already linked to a project and must remain Won.', {
        status: 400,
        code: 'LEAD_CONVERTED',
      })
    }
    if (nextStatus === 'lost') {
      const reasonId = input.lostReasonId ?? (lead.lostReasonId ? String(lead.lostReasonId) : null)
      if (!reasonId) {
        throw new AppError('Choose a reason before marking a lead as Lost.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { lostReasonId: 'Choose a reason.' },
        })
      }
      const reason = await LossReason.findOne({ _id: reasonId }).lean()
      if (!reason) {
        throw new AppError('Choose a valid loss reason.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { lostReasonId: 'Choose a valid reason.' },
        })
      }
      lead.lostReasonId = new ObjectId(reasonId)
      lead.lostReasonLabel = reason.label
      lead.lostNote = input.lostNote ?? lead.lostNote ?? ''
      lead.lostAt = now
      changes.lostReasonId = reasonId
    } else if (previousStatus === 'lost') {
      lead.lostReasonId = null
      lead.lostReasonLabel = ''
      lead.lostNote = ''
      lead.lostAt = null
      changes.lostReasonId = null
    }

    if (nextStatus === 'won' && !lead.wonAt) {
      lead.wonAt = now
      changes.wonAt = now.toISOString()
    }
    if (nextStatus !== 'won' && !lead.convertedProjectId) {
      lead.wonAt = null
    }
    if (nextStatus === 'archived') lead.archivedAt = now
    else if (previousStatus === 'archived') lead.archivedAt = null

    if (nextStatus !== previousStatus) {
      lead.status = nextStatus
      changes.status = { from: previousStatus, to: nextStatus }
      await LeadStatusHistory.create({
        leadId: lead._id,
        fromStatus: previousStatus,
        toStatus: nextStatus,
        changedBy: auth.user.id,
        note: input.note ?? '',
      })
    }
  } else if (input.lostReasonId && previousStatus === 'lost') {
    const reason = await LossReason.findOne({ _id: input.lostReasonId }).lean()
    if (!reason) {
      throw new AppError('Choose a valid loss reason.', {
        status: 400,
        code: 'VALIDATION_ERROR',
        fields: { lostReasonId: 'Choose a valid reason.' },
      })
    }
    lead.lostReasonId = new ObjectId(input.lostReasonId)
    lead.lostReasonLabel = reason.label
    lead.lostNote = input.lostNote ?? lead.lostNote ?? ''
    changes.lostReasonId = input.lostReasonId
  }

  const editableFields = ['fullName', 'email', 'phone', 'serviceId', 'location', 'message'] as const
  for (const field of editableFields) {
    if (input[field] !== undefined) {
      lead[field] = input[field]
      if (field === 'email') lead.emailNormalized = normalizeEmail(input[field])
      if (field === 'phone') lead.phoneNormalized = normalizePhone(input[field])
      changes[field] = input[field]
    }
  }

  if (input.estimatedValueCentavos !== undefined) {
    lead.estimatedValueCentavos = input.estimatedValueCentavos
    changes.estimatedValueCentavos = input.estimatedValueCentavos
  }

  if (input.nextFollowUpAt !== undefined) {
    lead.nextFollowUpAt = parseDate(input.nextFollowUpAt, 'nextFollowUpAt')
    changes.nextFollowUpAt = lead.nextFollowUpAt ? lead.nextFollowUpAt.toISOString() : null
  }

  if (input.lostNote !== undefined && lead.status === 'lost') {
    lead.lostNote = input.lostNote ?? ''
    changes.lostNote = lead.lostNote
  }

  await lead.save()

  if (Object.keys(changes).length > 0) {
    await recordAudit({
      actor: auth.user,
      action: 'lead.update',
      entityType: 'lead',
      entityId: String(lead._id),
      summary: `Updated lead ${lead.fullName}.`,
      changes,
      ip,
    }).catch(() => undefined)
  }

  const nextAssigneeId = lead.assigneeId ? String(lead.assigneeId) : null
  if (
    input.assigneeId !== undefined &&
    nextAssigneeId &&
    nextAssigneeId !== previousAssigneeId
  ) {
    await notifyLeadAssigned({ lead, assigneeId: nextAssigneeId, actor: auth.user }).catch(
      () => undefined,
    )
  }

  const users = await userMap([lead.assigneeId, lead.createdBy])
  return serializeLead(lead.toObject(), { auth, users })
}

export async function addLeadActivity(
  auth: AuthContext,
  leadId: string,
  input: Record<string, any>,
  ip?: string,
) {
  const lead = await requireScopedLead(auth, leadId)
  const occurredAt = parseDate(input.occurredAt, 'occurredAt') ?? new Date()
  const activity = await LeadActivity.create({
    leadId: lead._id,
    kind: input.type as ActivityType,
    body: input.body,
    outcome: input.outcome ?? '',
    actorId: auth.user.id,
    actorName: auth.user.fullName,
    occurredAt,
  })

  const changes: Record<string, unknown> = {}
  if (!lead.lastActivityAt || occurredAt > lead.lastActivityAt) {
    lead.lastActivityAt = occurredAt
  }
  if (CONTACT_ACTIVITY_TYPES.includes(input.type) && !lead.firstContactedAt) {
    lead.firstContactedAt = occurredAt
    changes.firstContactedAt = occurredAt.toISOString()
    if (lead.status === 'new') {
      const previous = lead.status
      lead.status = 'contacted'
      changes.status = { from: previous, to: 'contacted' }
      await LeadStatusHistory.create({
        leadId: lead._id,
        fromStatus: previous,
        toStatus: 'contacted',
        changedBy: auth.user.id,
        changedAt: occurredAt,
        note: 'First contact logged.',
      })
    }
  }
  await lead.save()

  await recordAudit({
    actor: auth.user,
    action: 'lead.activity',
    entityType: 'lead',
    entityId: String(lead._id),
    summary: `Logged ${ACTIVITY_TYPE_LABELS[input.type as ActivityType] ?? input.type} activity.`,
    changes,
    ip,
  }).catch(() => undefined)

  return {
    id: String(activity._id),
    type: activity.kind,
    body: activity.body,
    outcome: activity.outcome,
    actorName: auth.user.fullName,
    occurredAt: iso(activity.occurredAt),
  }
}

export async function convertLeadToProject(
  auth: AuthContext,
  leadId: string,
  input: Record<string, any>,
  ip?: string,
) {
  if (!['admin', 'manager'].includes(auth.user.role)) {
    throw new AppError('Only Admins and Managers can convert leads.', {
      status: 403,
      code: 'FORBIDDEN',
    })
  }
  const lead = await requireScopedLead(auth, leadId)

  if (lead.convertedProjectId) {
    const existingProject = await Project.findById(lead.convertedProjectId).lean()
    const existingClient = lead.convertedClientId ? await Client.findById(lead.convertedClientId).lean() : null
    if (existingProject) {
      return {
        alreadyConverted: true,
        lead: serializeLead(lead.toObject(), { auth }),
        project: { id: String(existingProject._id), code: existingProject.code, title: existingProject.title },
        client: existingClient ? { id: String(existingClient._id), name: existingClient.name } : null,
      }
    }
  }

  if (lead.status === 'lost' || lead.status === 'archived') {
    throw new AppError('Restore this lead before converting it to a project.', {
      status: 400,
      code: 'LEAD_NOT_CONVERTIBLE',
    })
  }

  let existingClient: any = null
  if (input.existingClientId) {
    existingClient = await Client.findOne({ _id: input.existingClientId, archivedAt: null })
    if (!existingClient) {
      throw new AppError('The selected client was not found.', {
        status: 400,
        code: 'VALIDATION_ERROR',
        fields: { existingClientId: 'Select an existing client.' },
      })
    }
  }

  let managerId: ObjectId | null = input.managerId ? new ObjectId(input.managerId) : null
  if (managerId) await validateAssignee(String(managerId))
  if (!managerId && lead.assigneeId) managerId = lead.assigneeId
  if (!managerId) managerId = new ObjectId(auth.user.id)

  let result: { project: any; client: any; lead: any }
  try {
    result = await withTransaction(async (session) => {
      const freshLead = await Lead.findById(lead._id).session(session)
      if (!freshLead) throw new AppError('Lead not found.', { status: 404, code: 'NOT_FOUND' })
      if (freshLead.convertedProjectId) {
        const project = await Project.findById(freshLead.convertedProjectId).session(session)
        const client = freshLead.convertedClientId
          ? await Client.findById(freshLead.convertedClientId).session(session)
          : null
        return { project, client, lead: freshLead }
      }

      let client = existingClient
        ? await Client.findById(existingClient._id).session(session)
        : null
      if (!client) {
        const [createdClient] = await Client.create(
          [
            {
              name: freshLead.fullName,
              type: 'individual',
              email: freshLead.email,
              phone: freshLead.phone,
              address: freshLead.location,
              contacts: [
                {
                  name: freshLead.fullName,
                  role: 'Primary contact',
                  email: freshLead.email,
                  phone: freshLead.phone,
                },
              ],
              createdBy: auth.user.id,
            },
          ],
          { session },
        )
        client = createdClient
      }

      const year = new Date().getFullYear()
      const counter = await Counter.findOneAndUpdate(
        { _id: `project:${year}` },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: 'after', session },
      )
      const code = `PRJ-${year}-${String(counter.seq).padStart(3, '0')}`
      const now = new Date()
      const serviceIds = freshLead.serviceId === 'not-sure' ? [] : [freshLead.serviceId]

      const [project] = await Project.create(
        [
          {
            code,
            title:
              input.projectTitle ||
              `${SERVICE_LABELS[freshLead.serviceId] ?? 'Construction'} - ${freshLead.location}`.slice(0, 140),
            clientId: client._id,
            sourceLeadId: freshLead._id,
            conversionKey: `lead:${freshLead._id}`,
            serviceIds,
            location: freshLead.location,
            stage: 'planning',
            estimatedValueCentavos:
              input.estimatedValueCentavos ?? freshLead.estimatedValueCentavos ?? null,
            contractValueCentavos: input.contractValueCentavos ?? null,
            targetStartDate: parseDate(input.targetStartDate, 'targetStartDate'),
            targetEndDate: parseDate(input.targetEndDate, 'targetEndDate'),
            managerId,
            createdBy: auth.user.id,
            progressUpdatedAt: now,
          },
        ],
        { session },
      )

      if (managerId) {
        await ProjectMember.updateOne(
          { projectId: project._id, userId: managerId },
          { $setOnInsert: { projectId: project._id, userId: managerId, addedBy: auth.user.id } },
          { upsert: true, session },
        )
      }

      const previousStatus = freshLead.status
      freshLead.status = 'won'
      freshLead.wonAt = freshLead.wonAt ?? now
      freshLead.lostAt = null
      freshLead.lostReasonId = null
      freshLead.lostReasonLabel = ''
      freshLead.lostNote = ''
      freshLead.convertedClientId = client._id
      freshLead.convertedProjectId = project._id
      freshLead.nextFollowUpAt = null
      await freshLead.save({ session })

      await LeadStatusHistory.create(
        [
          {
            leadId: freshLead._id,
            fromStatus: previousStatus,
            toStatus: 'won',
            changedBy: auth.user.id,
            changedAt: now,
            note: `Converted to project ${code}.`,
          },
        ],
        { session },
      )

      await recordAudit(
        {
          actor: auth.user,
          action: 'lead.convert',
          entityType: 'lead',
          entityId: String(freshLead._id),
          summary: `Converted lead to project ${code}.`,
          changes: {
            status: { from: previousStatus, to: 'won' },
            clientId: String(client._id),
            projectId: String(project._id),
          },
          ip,
        },
        session,
      )

      return { project, client, lead: freshLead }
    })
  } catch (error: any) {
    if (error?.code === 11000 && error?.keyPattern?.conversionKey) {
      const existing = await Project.findOne({ conversionKey: `lead:${lead._id}` }).lean()
      const fresh = await Lead.findById(lead._id).lean()
      if (existing) {
        const client = fresh?.convertedClientId ? await Client.findById(fresh.convertedClientId).lean() : null
        return {
          alreadyConverted: true,
          lead: fresh ? serializeLead(fresh, { auth }) : null,
          project: { id: String(existing._id), code: existing.code, title: existing.title },
          client: client ? { id: String(client._id), name: client.name } : null,
        }
      }
    }
    throw error
  }

  const users = await userMap([result.lead.assigneeId, result.lead.createdBy])

  const projectManagerId = result.project.managerId ? String(result.project.managerId) : null
  if (projectManagerId && projectManagerId !== auth.user.id) {
    await notifyProjectAssigned({
      project: result.project,
      managerId: projectManagerId,
      actor: auth.user,
      leadName: result.lead.fullName,
    }).catch(() => undefined)
  }
  const leadAssigneeId = result.lead.assigneeId ? String(result.lead.assigneeId) : null
  if (
    leadAssigneeId &&
    leadAssigneeId !== auth.user.id &&
    leadAssigneeId !== projectManagerId
  ) {
    await notifyLeadConverted({
      lead: result.lead,
      project: result.project,
      recipientIds: [leadAssigneeId],
      actor: auth.user,
    }).catch(() => undefined)
  }

  return {
    alreadyConverted: false,
    lead: serializeLead(result.lead.toObject(), { auth, users }),
    project: { id: String(result.project._id), code: result.project.code, title: result.project.title },
    client: { id: String(result.client._id), name: result.client.name },
  }
}

export async function getLeadStaleThresholdDays(): Promise<number> {
  const settings = await Settings.findById('company').lean()
  return settings?.targets?.staleLeadDays ?? 7
}
