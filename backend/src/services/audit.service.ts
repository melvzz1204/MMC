import type { ClientSession } from 'mongoose'
import { AuditLog } from '../db/models'
import type { AuthContext } from '../types/auth'

export interface AuditInput {
  actor?: AuthContext['user'] | null
  action: string
  entityType: string
  entityId?: string
  summary?: string
  changes?: Record<string, unknown> | null
  ip?: string
}

export async function recordAudit(input: AuditInput, session?: ClientSession): Promise<void> {
  const doc = new AuditLog({
    actorId: input.actor?.id ?? null,
    actorName: input.actor?.fullName ?? 'System',
    actorRole: input.actor?.role ?? 'system',
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId ?? '',
    summary: input.summary ?? '',
    changes: input.changes ?? null,
    ip: input.ip ?? '',
  })
  await doc.save(session ? { session } : undefined)
}
