import { rateLimit, ipKeyGenerator } from 'express-rate-limit'
import type { Request } from 'express'
import { normalizeEmail } from '@mmc/shared'
import { AppError } from '../utils/AppError'

export function createQuoteLimiter({ windowMs = 15 * 60 * 1000, limit = 5 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(
        new AppError(
          'Too many quote requests were sent from this connection. Please try again shortly, or call or email us directly.',
          { status: 429, code: 'RATE_LIMITED' },
        ),
      )
    },
  })
}

function emailFromRequest(req: Request): string {
  const email = (req.body as { email?: unknown } | undefined)?.email
  return typeof email === 'string' ? normalizeEmail(email).slice(0, 120) : ''
}

export function createAnalyticsLimiter({ windowMs = 10 * 60 * 1000, limit = 120 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError('Too many analytics events received. Please slow down.', { status: 429, code: 'RATE_LIMITED' }))
    },
  })
}

export function createAdsWriteLimiter({ windowMs = 60 * 1000, limit = 30 } = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) =>
      (req as any).auth?.user?.id
        ? String((req as any).auth.user.id)
        : ipKeyGenerator(req.ip ?? ''),
    handler: (_req, _res, next) => {
      next(new AppError('Too many ad requests. Please wait a moment and try again.', { status: 429, code: 'RATE_LIMITED' }))
    },
  })
}

export function createAuthLimiter({
  windowMs = 15 * 60 * 1000,
  limit = 10,
  message = 'Too many attempts. Please wait a few minutes and try again.',
} = {}) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}:${emailFromRequest(req)}`,
    handler: (_req, _res, next) => {
      next(new AppError(message, { status: 429, code: 'RATE_LIMITED' }))
    },
  })
}
