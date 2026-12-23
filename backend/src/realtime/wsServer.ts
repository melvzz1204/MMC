import type { IncomingMessage, Server as HttpServer } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocketServer, type WebSocket } from 'ws'
import type { AppConfig } from '../config/env'
import { MobileSession, Notification, Session, User } from '../db/models'
import { SESSION_COOKIE } from '../middleware/auth'
import { hashToken } from '../utils/crypto'
import { isAllowedOrigin, normalizeOrigin } from '../utils/origins'
import { realtimeHub, type RealtimeClient, type RealtimeMessage } from './hub'
import { consumeMobileRealtimeTicket } from './mobileTickets'

export const WS_PATH = '/api/admin/ws'
export const MOBILE_WS_PATH = '/api/mobile/ws'

const HEARTBEAT_MS = 30_000
const MAX_PAYLOAD_BYTES = 16 * 1024

interface ConnectionMeta {
  ws: WebSocket
  client: RealtimeClient
  userId: string
  sessionKind: 'web' | 'mobile'
  dbSessionId: string
  alive: boolean
}

function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {}
  if (!header) return cookies
  for (const part of header.split(';')) {
    const index = part.indexOf('=')
    if (index <= 0) continue
    const key = part.slice(0, index).trim()
    const rawValue = part.slice(index + 1).trim()
    try {
      cookies[key] = decodeURIComponent(rawValue)
    } catch {
      cookies[key] = rawValue
    }
  }
  return cookies
}

function rejectUpgrade(socket: Duplex, status: number, statusText: string, message: string) {
  try {
    socket.write(
      `HTTP/1.1 ${status} ${statusText}\r\n` +
        'Connection: close\r\n' +
        'Content-Type: text/plain; charset=utf-8\r\n' +
        `Content-Length: ${Buffer.byteLength(message)}\r\n` +
        '\r\n' +
        message,
    )
  } catch {
    // Ignore write failures on a dying socket.
  }
  socket.destroy()
}

function readRequestUrl(url: string | undefined): URL | null {
  try {
    return new URL(url ?? '/', 'http://localhost')
  } catch {
    return null
  }
}

async function authenticateUpgrade(
  req: IncomingMessage,
  sessionIdleMs: number,
): Promise<{ userId: string; sessionId: string } | null> {
  const cookies = parseCookies(req.headers.cookie)
  const rawToken = cookies[SESSION_COOKIE]
  if (typeof rawToken !== 'string' || rawToken.length < 20) return null

  const session = await Session.findOne({ tokenHash: hashToken(rawToken) }).lean()
  if (!session) return null
  const now = new Date()
  if (
    new Date(session.expiresAt).getTime() <= now.getTime() ||
    new Date(session.absoluteExpiresAt).getTime() <= now.getTime()
  ) {
    await Session.deleteOne({ _id: session._id })
    return null
  }

  const user = await User.findById(session.userId).lean()
  if (!user || user.status !== 'active') {
    await Session.deleteOne({ _id: session._id })
    return null
  }

  const idleExpiry = now.getTime() + sessionIdleMs
  const absoluteExpiry = new Date(session.absoluteExpiresAt).getTime()
  const nextExpiresAt = new Date(Math.min(idleExpiry, absoluteExpiry))
  if (
    nextExpiresAt.getTime() - new Date(session.expiresAt).getTime() > 30_000 ||
    nextExpiresAt < session.expiresAt
  ) {
    await Session.updateOne(
      { _id: session._id },
      { $set: { expiresAt: nextExpiresAt, lastSeenAt: now } },
    )
  }

  return { userId: String(user._id), sessionId: String(session._id) }
}

function sendJson(ws: WebSocket, message: RealtimeMessage) {
  if (ws.readyState !== 1) return
  ws.send(JSON.stringify(message))
}

/**
 * Attaches the authenticated admin notification WebSocket server to an
 * existing HTTP server. Upgrades to any other path are destroyed.
 */
export function attachRealtimeServer(
  server: HttpServer,
  options: { config: AppConfig },
): { close: () => void; wss: WebSocketServer } {
  const { config } = options
  const allowedOrigins = new Set(
    config.clientOrigins.map((origin) => normalizeOrigin(origin)),
  )
  const allowLocalDevOrigins = !config.isProduction
  const sessionIdleMs = config.sessionIdleMinutes * 60 * 1000
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES })
  const connections = new Map<WebSocket, ConnectionMeta>()

  function cleanup(ws: WebSocket) {
    const meta = connections.get(ws)
    if (!meta) return
    connections.delete(ws)
    realtimeHub.remove(meta.client)
  }

  function register(
    ws: WebSocket,
    auth: {
      userId: string
      sessionId: string
      sessionKind: 'web' | 'mobile'
      dbSessionId: string
    },
  ) {
    const meta: ConnectionMeta = {
      ws,
      userId: auth.userId,
      sessionKind: auth.sessionKind,
      dbSessionId: auth.dbSessionId,
      alive: true,
      client: {
        userId: auth.userId,
        sessionId: auth.sessionId,
        send: (message) => sendJson(ws, message),
        close: (code, reason) => {
          try {
            ws.close(code ?? 4401, reason)
          } catch {
            ws.terminate()
          }
        },
      },
    }
    connections.set(ws, meta)
    realtimeHub.add(meta.client)

    ws.on('pong', () => {
      meta.alive = true
    })
    ws.on('message', (raw) => {
      try {
        const parsed = JSON.parse(String(raw))
        if (parsed?.type === 'ping') sendJson(ws, { type: 'pong' })
      } catch {
        // Ignore malformed client messages.
      }
    })
    ws.on('close', () => cleanup(ws))
    ws.on('error', () => {
      cleanup(ws)
      try {
        ws.terminate()
      } catch {
        // Already closed.
      }
    })

    void Notification.countDocuments({ userId: auth.userId, readAt: null })
      .then((unreadCount) => {
        sendJson(ws, { type: 'connected', data: { unreadCount } })
      })
      .catch(() => {
        sendJson(ws, { type: 'connected', data: { unreadCount: 0 } })
      })
  }

  async function onUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    const requestUrl = readRequestUrl(req.url)
    if (!requestUrl) {
      rejectUpgrade(socket, 400, 'Bad Request', 'Invalid request URL.')
      return
    }
    const pathname = requestUrl.pathname
    if (pathname !== WS_PATH && pathname !== MOBILE_WS_PATH) {
      rejectUpgrade(socket, 404, 'Not Found', 'WebSocket endpoint not found.')
      return
    }

    const origin = String(req.headers.origin ?? '').trim().replace(/\/+$/, '')
    if (
      origin &&
      !isAllowedOrigin(origin, allowedOrigins, { allowLocalDev: allowLocalDevOrigins })
    ) {
      rejectUpgrade(socket, 403, 'Forbidden', 'Origin is not allowed.')
      return
    }

    try {
      if (pathname === WS_PATH) {
        const auth = await authenticateUpgrade(req, sessionIdleMs)
        if (!auth) {
          rejectUpgrade(socket, 401, 'Unauthorized', 'Please sign in to continue.')
          return
        }
        if (socket.destroyed) return
        wss.handleUpgrade(req, socket, head, (ws) => {
          register(ws, {
            userId: auth.userId,
            sessionId: auth.sessionId,
            sessionKind: 'web',
            dbSessionId: auth.sessionId,
          })
        })
        return
      }

      const ticket = requestUrl.searchParams.get('ticket') ?? ''
      const entry = consumeMobileRealtimeTicket(ticket)
      if (!entry) {
        rejectUpgrade(socket, 401, 'Unauthorized', 'Invalid or expired realtime ticket.')
        return
      }
      const user = await User.findById(entry.userId).select('status').lean()
      if (!user || user.status !== 'active') {
        rejectUpgrade(socket, 401, 'Unauthorized', 'Please sign in to continue.')
        return
      }
      if (socket.destroyed) return
      wss.handleUpgrade(req, socket, head, (ws) => {
        register(ws, {
          userId: entry.userId,
          sessionId: entry.sessionId,
          sessionKind: 'mobile',
          dbSessionId: entry.sessionId.replace(/^mobile:/, ''),
        })
      })
    } catch {
      rejectUpgrade(socket, 500, 'Internal Server Error', 'Could not establish live connection.')
    }
  }

  server.on('upgrade', onUpgrade)

  const heartbeat = setInterval(() => {
    void (async () => {
      const now = Date.now()
      for (const meta of [...connections.values()]) {
        if (!meta.alive) {
          cleanup(meta.ws)
          try {
            meta.ws.terminate()
          } catch {
            // Already closed.
          }
          continue
        }
        meta.alive = false
        try {
          meta.ws.ping()
        } catch {
          // Close handler will clean up.
        }

        try {
          let sessionValid = false
          if (meta.sessionKind === 'mobile') {
            const session = await MobileSession.findById(meta.dbSessionId)
              .select('refreshExpiresAt')
              .lean()
            sessionValid = Boolean(
              session && new Date(session.refreshExpiresAt).getTime() > now,
            )
          } else {
            const session = await Session.findById(meta.dbSessionId)
              .select('expiresAt absoluteExpiresAt')
              .lean()
            sessionValid = Boolean(
              session &&
                new Date(session.expiresAt).getTime() > now &&
                new Date(session.absoluteExpiresAt).getTime() > now,
            )
          }
          if (!sessionValid) {
            cleanup(meta.ws)
            meta.ws.close(4401, 'Session expired')
            setTimeout(() => {
              try {
                meta.ws.terminate()
              } catch {
                // Already closed.
              }
            }, 1_000).unref?.()
          }
        } catch {
          // Database hiccup; keep the connection until the next tick.
        }
      }
    })()
  }, HEARTBEAT_MS)
  heartbeat.unref?.()

  return {
    wss,
    close() {
      clearInterval(heartbeat)
      server.off('upgrade', onUpgrade)
      for (const meta of [...connections.values()]) {
        cleanup(meta.ws)
        try {
          meta.ws.terminate()
        } catch {
          // Already closed.
        }
      }
      wss.close()
    },
  }
}
