import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { ZodType } from 'zod'
import { Session, User } from '../db/models'
import { AppError } from '../utils/AppError'
import { asyncHandler } from '../utils/asyncHandler'
import { serializeUser } from '../utils/access'
import { hashToken, timingSafeEqualString } from '../utils/crypto'
import { isAllowedOrigin } from '../utils/origins'

export const SESSION_COOKIE = 'mmc_session'
export const SESSION_COOKIE_PATH = '/api/admin'

export function createAuthMiddleware({
  sessionIdleMs,
  cookieName = SESSION_COOKIE,
}: {
  sessionIdleMs: number
  cookieName?: string
}): { authenticate: RequestHandler; csrfGate: RequestHandler } {
  const authenticate = asyncHandler(async (req, res, next) => {
    const rawToken = req.cookies?.[cookieName]
    if (typeof rawToken !== 'string' || rawToken.length < 20) {
      throw new AppError('Please sign in to continue.', { status: 401, code: 'UNAUTHENTICATED' })
    }

    const tokenHash = hashToken(rawToken)
    const session = await Session.findOne({ tokenHash }).lean()
    const now = new Date()

    if (
      !session ||
      new Date(session.expiresAt).getTime() <= now.getTime() ||
      new Date(session.absoluteExpiresAt).getTime() <= now.getTime()
    ) {
      if (session) await Session.deleteOne({ _id: session._id })
      res.clearCookie(cookieName, { path: SESSION_COOKIE_PATH })
      throw new AppError('Your session has expired. Please sign in again.', {
        status: 401,
        code: 'UNAUTHENTICATED',
      })
    }

    const user = await User.findById(session.userId).lean()
    if (!user || user.status !== 'active') {
      await Session.deleteOne({ _id: session._id })
      res.clearCookie(cookieName, { path: SESSION_COOKIE_PATH })
      throw new AppError('Please sign in to continue.', { status: 401, code: 'UNAUTHENTICATED' })
    }

    const idleExpiry = now.getTime() + sessionIdleMs
    const absoluteExpiry = new Date(session.absoluteExpiresAt).getTime()
    const nextExpiresAt = new Date(Math.min(idleExpiry, absoluteExpiry))

    if (nextExpiresAt.getTime() - new Date(session.expiresAt).getTime() > 30_000 || nextExpiresAt < session.expiresAt) {
      await Session.updateOne(
        { _id: session._id },
        { $set: { expiresAt: nextExpiresAt, lastSeenAt: now } },
      )
    }

    req.auth = {
      user: serializeUser(user),
      sessionId: String(session._id),
      csrfToken: session.csrfToken,
    }
    next()
  })

  const csrfGate: RequestHandler = (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    if (!req.auth) {
      return next(new AppError('Please sign in to continue.', { status: 401, code: 'UNAUTHENTICATED' }))
    }
    const token = String(req.get('x-csrf-token') ?? '')
    if (!token || !timingSafeEqualString(token, req.auth.csrfToken)) {
      return next(
        new AppError('Your session security token is missing or invalid. Refresh and try again.', {
          status: 403,
          code: 'CSRF_INVALID',
        }),
      )
    }
    return next()
  }

  return { authenticate, csrfGate }
}

export function createOriginGuard(
  allowedOrigins: string[],
  options: { allowLocalDev?: boolean } = {},
): RequestHandler {
  const allowed = new Set(allowedOrigins.map((origin) => origin.replace(/\/+$/, '')))
  return (req: Request, _res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
    let origin = (req.get('origin') ?? '').trim().replace(/\/+$/, '')
    if (!origin) {
      const referer = req.get('referer')
      if (referer) {
        try {
          origin = new URL(referer).origin
        } catch {
          origin = ''
        }
      }
    }
    if (
      !origin ||
      isAllowedOrigin(origin, allowed, { allowLocalDev: Boolean(options.allowLocalDev) })
    ) {
      return next()
    }
    return next(new AppError('Request origin is not allowed.', { status: 403, code: 'ORIGIN_NOT_ALLOWED' }))
  }
}

export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body)
    if (!result.success) return next(result.error)
    req.body = result.data
    return next()
  }
}
