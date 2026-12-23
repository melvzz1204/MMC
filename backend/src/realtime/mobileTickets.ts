import { generateToken } from '../utils/crypto'

export interface MobileRealtimeTicket {
  userId: string
  sessionId: string
  expiresAt: number
}

const TICKET_TTL_MS = 60_000
const tickets = new Map<string, MobileRealtimeTicket>()

function pruneExpired(now = Date.now()) {
  for (const [ticket, entry] of tickets.entries()) {
    if (entry.expiresAt <= now) tickets.delete(ticket)
  }
}

export function issueMobileRealtimeTicket(input: {
  userId: string
  sessionId: string
}): { ticket: string; expiresAt: string } {
  const now = Date.now()
  pruneExpired(now)
  const token = generateToken(24)
  const expiresAt = now + TICKET_TTL_MS
  tickets.set(token, {
    userId: input.userId,
    sessionId: input.sessionId,
    expiresAt,
  })
  return { ticket: token, expiresAt: new Date(expiresAt).toISOString() }
}

export function consumeMobileRealtimeTicket(token: string): MobileRealtimeTicket | null {
  if (!token) return null
  const entry = tickets.get(token)
  if (!entry) return null
  tickets.delete(token)
  if (entry.expiresAt <= Date.now()) return null
  return entry
}

export function clearMobileRealtimeTickets() {
  tickets.clear()
}
