import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import { Client, Project } from '../../db/models'
import type { AuthContext } from '../../types/auth'
import { AppError } from '../../utils/AppError'
import { clientScopeFilter, mergeFilters } from '../../utils/access'
import { parsePagination, parseStringQuery, escapeRegex } from '../../utils/dates'
import { recordAudit } from '../../services/audit.service'
import { listProjects } from '../projects/project.service'

function iso(value: Date | string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

export function serializeClient(client: any, counts?: { projectCount?: number; activeProjectCount?: number }) {
  return {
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
    projectCount: counts?.projectCount ?? 0,
    activeProjectCount: counts?.activeProjectCount ?? 0,
    createdAt: iso(client.createdAt),
    updatedAt: iso(client.updatedAt),
  }
}

async function requireScopedClient(auth: AuthContext, id: string) {
  if (!ObjectId.isValid(id)) throw new AppError('Client not found.', { status: 404, code: 'NOT_FOUND' })
  const scope = await clientScopeFilter(auth)
  const client = await Client.findOne({ _id: id, ...scope })
  if (!client) throw new AppError('Client not found.', { status: 404, code: 'NOT_FOUND' })
  return client
}

export async function listClients(auth: AuthContext, query: Record<string, unknown>) {
  const { page, limit, skip } = parsePagination(query, 25)
  const scope = await clientScopeFilter(auth)
  const filters: Record<string, unknown>[] = []
  const search = parseStringQuery(query.search, 120)
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i')
    filters.push({ $or: [{ name: regex }, { email: regex }, { phone: regex }, { address: regex }] })
  }
  const filter = mergeFilters(scope, ...filters)
  const [items, total] = await Promise.all([
    Client.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    Client.countDocuments(filter),
  ])

  const clientIds = items.map((client: any) => client._id)
  const projectCounts = clientIds.length
    ? await Project.aggregate([
        { $match: { clientId: { $in: clientIds }, archivedAt: null } },
        {
          $group: {
            _id: '$clientId',
            projectCount: { $sum: 1 },
            activeProjectCount: {
              $sum: { $cond: [{ $in: ['$stage', ['draft', 'planning', 'in_progress', 'on_hold']] }, 1, 0] },
            },
          },
        },
      ])
    : []
  const countMap = new Map(projectCounts.map((row: any) => [String(row._id), row]))

  return {
    items: items.map((client: any) =>
      serializeClient(client, countMap.get(String(client._id))),
    ),
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  }
}

export async function getClientDetail(auth: AuthContext, id: string) {
  const client = await requireScopedClient(auth, id)
  const projectsData = await listProjects(auth, { clientId: id, limit: 100 })
  const activeCount = projectsData.items.filter((project: any) =>
    ['draft', 'planning', 'in_progress', 'on_hold'].includes(project.stage),
  ).length
  return {
    client: serializeClient(client.toObject(), {
      projectCount: projectsData.items.length,
      activeProjectCount: activeCount,
    }),
    projects: projectsData.items,
  }
}

export async function createClient(auth: AuthContext, input: Record<string, any>, ip?: string) {
  const client = await Client.create({
    name: input.name,
    type: input.type ?? 'company',
    email: input.email ?? '',
    phone: input.phone ?? '',
    address: input.address ?? '',
    contacts: input.contacts ?? [],
    createdBy: auth.user.id,
  })
  await recordAudit({
    actor: auth.user,
    action: 'client.create',
    entityType: 'client',
    entityId: String(client._id),
    summary: `Created client "${client.name}".`,
    ip,
  }).catch(() => undefined)
  return getClientDetail(auth, String(client._id))
}

export async function updateClient(auth: AuthContext, id: string, input: Record<string, any>, ip?: string) {
  const client = await requireScopedClient(auth, id)
  const changes: Record<string, unknown> = {}
  const simpleFields = ['name', 'type', 'email', 'phone', 'address'] as const
  for (const field of simpleFields) {
    if (input[field] !== undefined) {
      client[field] = input[field] ?? ''
      changes[field] = client[field]
    }
  }
  if (input.contacts !== undefined) {
    const existingIds = new Set(client.contacts.map((contact: any) => String(contact._id)))
    client.contacts = input.contacts.map((contact: any) => ({
      _id: contact._id && existingIds.has(String(contact._id)) ? contact._id : new ObjectId(),
      name: contact.name,
      role: contact.role ?? '',
      email: contact.email ?? '',
      phone: contact.phone ?? '',
    }))
    changes.contacts = input.contacts.length
  }
  await client.save()
  await recordAudit({
    actor: auth.user,
    action: 'client.update',
    entityType: 'client',
    entityId: String(client._id),
    summary: `Updated client "${client.name}".`,
    changes,
    ip,
  }).catch(() => undefined)
  return getClientDetail(auth, id)
}
