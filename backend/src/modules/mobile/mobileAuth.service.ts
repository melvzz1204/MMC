import { normalizeEmail } from '@mmc/shared'
import type { RequestHandler } from 'express'
import { MobileSession, User } from '../../db/models'
import { recordAudit } from '../../services/audit.service'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { serializeUser } from '../../utils/access'
import { generateToken, hashToken } from '../../utils/crypto'
import { realtimeHub } from '../../realtime/hub'
import { verifyPassword } from '../auth/auth.service'

export const MOBILE_ACCESS_TTL_MS = 30 * 60 * 1000
export const MOBILE_REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000

export function mobileSessionKey(sessionId: string): string {
  return `mobile:${sessionId}`
}

function mobileSessionIdFromKey(key: string): string {
  return key.startsWith('mobile:') ? key.slice('mobile:'.length) : key
}

function iso(value: Date | string | null | undefined): string | null {
  return value ? new Date(value).toISOString() : null
}

function buildSessionPayload(
  user: any,
  tokens: {
    accessToken: string
    refreshToken: string
    accessExpiresAt: Date | string
    refreshExpiresAt: Date | string
  },
) {
  return {
    user: serializeUser(user),
    canViewWebsiteAnalytics: user.role !== 'staff',
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessTokenExpiresAt: iso(tokens.accessExpiresAt),
    refreshTokenExpiresAt: iso(tokens.refreshExpiresAt),
  }
}

export async function loginMobile(
  input: {
    email: string
    password: string
    deviceName?: string
    platform?: string
  },
  requestMeta: { ip?: string; userAgent?: string } = {},
) {
  const emailNormalized = normalizeEmail(input.email)
  const user = await User.findOne({ emailNormalized }).select('+passwordHash')
  const invalid = () =>
    new AppError('Email or password is incorrect.', {
      status: 401,
      code: 'INVALID_CREDENTIALS',
    })

  if (!user || user.status !== 'active' || !user.passwordHash) throw invalid()
  const ok = await verifyPassword(user.passwordHash, input.password)
  if (!ok) throw invalid()

  const now = Date.now()
  const accessToken = generateToken(32)
  const refreshToken = generateToken(40)
  const accessExpiresAt = new Date(now + MOBILE_ACCESS_TTL_MS)
  const refreshExpiresAt = new Date(now + MOBILE_REFRESH_TTL_MS)

  await MobileSession.create({
    userId: user._id,
    accessTokenHash: hashToken(accessToken),
    refreshTokenHash: hashToken(refreshToken),
    accessExpiresAt,
    refreshExpiresAt,
    lastUsedAt: new Date(now),
    deviceName: input.deviceName ?? '',
    platform: input.platform ?? '',
    ip: requestMeta.ip ?? '',
    userAgent: (requestMeta.userAgent ?? '').slice(0, 300),
  })
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } })

  const payload = buildSessionPayload(user, {
    accessToken,
    refreshToken,
    accessExpiresAt,
    refreshExpiresAt,
  })

  await recordAudit({
    actor: payload.user,
    action: 'auth.mobile_login',
    entityType: 'user',
    entityId: payload.user.id,
    summary: 'Signed in to the mobile app.',
    ip: requestMeta.ip,
  }).catch(() => undefined)

  return payload
}

export async function refreshMobile(input: {
  refreshToken: string
  deviceName?: string
  platform?: string
}) {
  const session = await MobileSession.findOne({
    refreshTokenHash: hashToken(input.refreshToken),
  })
  const invalid = () =>
    new AppError('Your session has expired. Please sign in again.', {
      status: 401,
      code: 'REFRESH_INVALID',
    })
  if (!session || new Date(session.refreshExpiresAt).getTime() <= Date.now()) {
    if (session) await MobileSession.deleteOne({ _id: session._id })
    throw invalid()
  }

  const user = await User.findById(session.userId).lean()
  if (!user || user.status !== 'active') {
    await MobileSession.deleteOne({ _id: session._id })
    realtimeHub.disconnectSession(mobileSessionKey(String(session._id)), 4401, 'Session ended')
    throw invalid()
  }

  const now = Date.now()
  const accessToken = generateToken(32)
  const refreshToken = generateToken(40)
  const accessExpiresAt = new Date(now + MOBILE_ACCESS_TTL_MS)
  const refreshExpiresAt = new Date(now + MOBILE_REFRESH_TTL_MS)

  await MobileSession.updateOne(
    { _id: session._id },
    {
      $set: {
        accessTokenHash: hashToken(accessToken),
        refreshTokenHash: hashToken(refreshToken),
        accessExpiresAt,
        refreshExpiresAt,
        lastUsedAt: new Date(now),
        ...(input.deviceName !== undefined ? { deviceName: input.deviceName } : {}),
        ...(input.platform !== undefined ? { platform: input.platform } : {}),
      },
    },
  )

  return buildSessionPayload(user, {
    accessToken,
    refreshToken,
    accessExpiresAt,
    refreshExpiresAt,
  })
}

export async function logoutMobile(sessionKey: string) {
  const sessionId = mobileSessionIdFromKey(sessionKey)
  if (!sessionId) return
  await MobileSession.deleteOne({ _id: sessionId })
  realtimeHub.disconnectSession(mobileSessionKey(sessionId), 4401, 'Signed out')
}

export function createMobileAuthMiddleware(): RequestHandler {
  return asyncHandler(async (req, _res, next) => {
    const header = String(req.get('authorization') ?? '').trim()
    const match = /^Bearer\s+(.+)$/i.exec(header)
    const token = match?.[1]?.trim() ?? ''
    if (!token || token.length < 20) {
      throw new AppError('Please sign in to continue.', {
        status: 401,
        code: 'UNAUTHENTICATED',
      })
    }

    const session = await MobileSession.findOne({ accessTokenHash: hashToken(token) }).lean()
    const now = Date.now()
    if (
      !session ||
      new Date(session.accessExpiresAt).getTime() <= now ||
      new Date(session.refreshExpiresAt).getTime() <= now
    ) {
      if (session) await MobileSession.deleteOne({ _id: session._id })
      throw new AppError('Your session has expired. Please sign in again.', {
        status: 401,
        code: 'UNAUTHENTICATED',
      })
    }

    const user = await User.findById(session.userId).lean()
    if (!user || user.status !== 'active') {
      await MobileSession.deleteOne({ _id: session._id })
      throw new AppError('Please sign in to continue.', {
        status: 401,
        code: 'UNAUTHENTICATED',
      })
    }

    req.auth = {
      user: serializeUser(user),
      sessionId: mobileSessionKey(String(session._id)),
      csrfToken: '',
    }
    next()
  })
}
