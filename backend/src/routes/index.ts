import { Router } from 'express'
import type { AppConfig } from '../config/env'
import { getHealth } from '../controllers/healthController'
import { createAuthMiddleware, createOriginGuard } from '../middleware/auth'
import { createAnalyticsRouter } from '../modules/analytics/analytics.routes'
import { createAuthRouter } from '../modules/auth/auth.routes'
import { createAdminRouter } from '../modules/admin/admin.routes'
import { createClientAdminRouter } from '../modules/clients/client.routes'
import { createFileAdminRouter } from '../modules/files/file.routes'
import { createLeadAdminRouter } from '../modules/leads/lead.routes'
import { createMobileRouter } from '../modules/mobile/mobile.routes'
import { createNotificationRouter } from '../modules/notifications/notification.routes'
import { createQuoteRouter } from '../modules/leads/publicQuote.routes'
import { createProjectRouter } from '../modules/projects/project.routes'
import { createReportRouter } from '../modules/reports/report.routes'
import { createTaskRouter } from '../modules/tasks/task.routes'
import { asyncHandler } from '../utils/asyncHandler'

export function createApiRouter({
  config,
  quoteLimiter,
  authLimiter,
  analyticsLimiter,
  logger = console,
}: {
  config: AppConfig
  quoteLimiter: any
  authLimiter: any
  analyticsLimiter: any
  logger?: Pick<Console, 'error'>
}) {
  const api = Router()

  api.get(
    '/health',
    asyncHandler(async (req, res) => {
      getHealth(req, res)
    }),
  )
  api.use('/quotes', createQuoteRouter({ quotesLimiter: quoteLimiter, logger }))
  api.use('/analytics', createAnalyticsRouter({ analyticsLimiter }))
  api.use('/mobile', createMobileRouter({ authLimiter, config }))

  const admin = Router()
  admin.use(createOriginGuard(config.clientOrigins, { allowLocalDev: !config.isProduction }))

  const { authenticate, csrfGate } = createAuthMiddleware({
    sessionIdleMs: config.sessionIdleMinutes * 60 * 1000,
  })

  admin.use(
    '/auth',
    createAuthRouter({
      config,
      authenticate,
      csrfGate,
      authLimiter,
    }),
  )

  admin.use(authenticate, csrfGate)
  admin.use('/leads', createLeadAdminRouter())
  admin.use('/clients', createClientAdminRouter())
  admin.use('/projects', createProjectRouter())
  admin.use('/tasks', createTaskRouter())
  admin.use('/notifications', createNotificationRouter())
  admin.use('/files', createFileAdminRouter({ config }))
  admin.use('/reports', createReportRouter())
  admin.use('/', createAdminRouter({ config }))

  api.use('/admin', admin)

  return api
}
