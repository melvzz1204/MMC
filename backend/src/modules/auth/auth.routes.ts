import { Router, type CookieOptions, type Response } from 'express'
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
} from '@mmc/shared'
import type { AppConfig } from '../../config/env'
import {
  SESSION_COOKIE,
  SESSION_COOKIE_PATH,
  validateBody,
} from '../../middleware/auth'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import {
  acceptInvitation,
  createSessionForUser,
  getPendingInvitation,
  loginWithPassword,
  logoutSession,
  requestPasswordReset,
  resetPasswordWithToken,
} from './auth.service'

export function sessionCookieOptions(config: AppConfig): CookieOptions {
  return {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    path: SESSION_COOKIE_PATH,
  }
}

export function clearSessionCookie(res: Response, config: AppConfig) {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config))
}

export function createAuthRouter({
  config,
  authenticate,
  csrfGate,
  authLimiter,
}: {
  config: AppConfig
  authenticate: any
  csrfGate: any
  authLimiter: any
}) {
  const router = Router()
  const policy = {
    idleMs: config.sessionIdleMinutes * 60 * 1000,
    absoluteMs: config.sessionAbsoluteHours * 60 * 60 * 1000,
  }

  router.post(
    '/login',
    authLimiter,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const { email, password } = req.body as { email: string; password: string }
      const result = await loginWithPassword(email, password, policy, {
        ip: req.ip,
        userAgent: req.get('user-agent') ?? '',
      })
      res.cookie(SESSION_COOKIE, result.token, sessionCookieOptions(config))
      res.json({
        success: true,
        data: { user: result.user, csrfToken: result.csrfToken },
      })
    }),
  )

  router.post(
    '/forgot-password',
    authLimiter,
    validateBody(forgotPasswordSchema),
    asyncHandler(async (req, res) => {
      await requestPasswordReset(req.body.email, config.appBaseUrl).catch(() => undefined)
      res.json({
        success: true,
        data: {
          message: 'If an active account matches that email, a password reset link has been sent.',
        },
      })
    }),
  )

  router.post(
    '/reset-password',
    authLimiter,
    validateBody(resetPasswordSchema),
    asyncHandler(async (req, res) => {
      await resetPasswordWithToken(req.body.token, req.body.password)
      res.json({
        success: true,
        data: { message: 'Your password has been reset. Sign in with your new password.' },
      })
    }),
  )

  router.get(
    '/invite',
    asyncHandler(async (req, res) => {
      const token = typeof req.query.token === 'string' ? req.query.token : ''
      if (!token) {
        throw new AppError('Invitation token is required.', { status: 400, code: 'INVITE_INVALID' })
      }
      const data = await getPendingInvitation(token)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/accept-invite',
    authLimiter,
    validateBody(acceptInviteSchema),
    asyncHandler(async (req, res) => {
      const { token, fullName, password } = req.body as {
        token: string
        fullName: string
        password: string
      }
      const user = await acceptInvitation({
        token,
        fullName,
        password,
        requestMeta: { ip: req.ip, userAgent: req.get('user-agent') ?? '' },
      })
      const session = await createSessionForUser({ ...user, _id: user.id }, policy, {
        ip: req.ip,
        userAgent: req.get('user-agent') ?? '',
      })
      res.cookie(SESSION_COOKIE, session.token, sessionCookieOptions(config))
      res.status(201).json({
        success: true,
        data: { user: session.user, csrfToken: session.csrfToken },
      })
    }),
  )

  router.get('/me', authenticate, (req, res) => {
    res.set('Cache-Control', 'no-store')
    res.json({
      success: true,
      data: { user: req.auth?.user, csrfToken: req.auth?.csrfToken },
    })
  })

  router.post(
    '/logout',
    authenticate,
    csrfGate,
    asyncHandler(async (req, res) => {
      if (req.auth?.sessionId) await logoutSession(req.auth.sessionId)
      clearSessionCookie(res, config)
      res.json({ success: true, data: { message: 'Signed out.' } })
    }),
  )

  return router
}
