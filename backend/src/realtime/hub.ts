export interface RealtimeMessage {
  type: string
  data?: Record<string, unknown>
}

export interface RealtimeClient {
  userId: string
  sessionId: string
  send: (message: RealtimeMessage) => void
  close: (code?: number, reason?: string) => void
}

/**
 * In-memory registry of authenticated dashboard WebSocket connections.
 * A user may have several clients open (multiple tabs or devices); messages
 * are fanned out to every live connection for that user.
 */
class RealtimeHub {
  private clientsByUser = new Map<string, Set<RealtimeClient>>()

  add(client: RealtimeClient) {
    const existing = this.clientsByUser.get(client.userId) ?? new Set<RealtimeClient>()
    existing.add(client)
    this.clientsByUser.set(client.userId, existing)
  }

  remove(client: RealtimeClient) {
    const existing = this.clientsByUser.get(client.userId)
    if (!existing) return
    existing.delete(client)
    if (existing.size === 0) this.clientsByUser.delete(client.userId)
  }

  sendToUser(userId: string, message: RealtimeMessage) {
    const clients = this.clientsByUser.get(String(userId))
    if (!clients) return
    for (const client of [...clients]) {
      try {
        client.send(message)
      } catch {
        this.remove(client)
      }
    }
  }

  sendToUsers(userIds: string[], message: RealtimeMessage) {
    const unique = new Set(userIds.filter(Boolean).map(String))
    for (const userId of unique) this.sendToUser(userId, message)
  }

  disconnectSession(sessionId: string, code = 4401, reason = 'Session ended') {
    for (const [userId, clients] of [...this.clientsByUser.entries()]) {
      for (const client of [...clients]) {
        if (client.sessionId !== String(sessionId)) continue
        this.remove(client)
        try {
          client.close(code, reason)
        } catch {
          // Socket may already be closing.
        }
      }
      if (!this.clientsByUser.get(userId)?.size) this.clientsByUser.delete(userId)
    }
  }

  disconnectUser(userId: string, code = 4401, reason = 'Session ended') {
    const clients = this.clientsByUser.get(String(userId))
    if (!clients) return
    for (const client of [...clients]) {
      this.remove(client)
      try {
        client.close(code, reason)
      } catch {
        // Socket may already be closing.
      }
    }
    this.clientsByUser.delete(String(userId))
  }

  isUserOnline(userId: string): boolean {
    return Boolean(this.clientsByUser.get(String(userId))?.size)
  }

  connectionCount(): number {
    let count = 0
    for (const clients of this.clientsByUser.values()) count += clients.size
    return count
  }
}

export const realtimeHub = new RealtimeHub()
