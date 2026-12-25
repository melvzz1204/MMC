import { Router } from 'express'
import type { AppConfig } from '../../config/env'
import {
  activityCreateSchema,
  leadUpdateSchema,
  mobileDeviceDeleteSchema,
  mobileDeviceSchema,
  mobileLoginSchema,
  mobileLogoutSchema,
  mobileRefreshSchema,
} from '@mmc/shared'
import { validateBody } from '../../middleware/auth'
import { issueMobileRealtimeTicket } from '../../realtime/mobileTickets'
import {
  isExpoPushToken,
  registerPushToken,
  removePushToken,
  sendTestPushForUser,
} from '../../services/mobilePush.service'
import { requirePermission } from '../../utils/access'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { clientIp } from '../../utils/ids'
import { listLossReasons, listUserOptions } from '../admin/admin.service'
import { addLeadActivity, getLeadDetail, listLeads, updateLead } from '../leads/lead.service'
import { createNotificationRouter } from '../notifications/notification.routes'
import {
  createMobileAuthMiddleware,
  loginMobile,
  logoutMobile,
  refreshMobile,
} from './mobileAuth.service'
import { getMobileHome, getMobileWebsiteAnalytics } from './mobile.service'
import {
  adsPublicMediaHandler,
  createAdsOAuthRouter,
  createAdsRouter,
} from '../ads/ads.routes'

export function createMobileRouter({ authLimiter, config }: { authLimiter: any; config: AppConfig }) {
  const router = Router()
  const authenticate = createMobileAuthMiddleware()

  router.post(
    '/auth/login',
    authLimiter,
    validateBody(mobileLoginSchema),
    asyncHandler(async (req, res) => {
      const data = await loginMobile(req.body, {
        ip: clientIp(req),
        userAgent: req.get('user-agent') ?? '',
      })
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/auth/refresh',
    authLimiter,
    validateBody(mobileRefreshSchema),
    asyncHandler(async (req, res) => {
      const data = await refreshMobile(req.body)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/auth/logout',
    authenticate,
    validateBody(mobileLogoutSchema),
    asyncHandler(async (req, res) => {
      const { pushToken } = req.body as { pushToken?: string }
      if (pushToken) {
        await removePushToken(req.auth!.user.id, pushToken).catch(() => undefined)
      }
      await logoutMobile(req.auth!.sessionId)
      res.json({ success: true, data: { message: 'Signed out.' } })
    }),
  )

  router.get(
    '/auth/me',
    authenticate,
    asyncHandler(async (req, res) => {
      res.set('Cache-Control', 'no-store')
      res.json({
        success: true,
        data: {
          user: req.auth!.user,
          canViewWebsiteAnalytics: req.auth!.user.role !== 'staff',
        },
      })
    }),
  )

  router.use('/ads/oauth', createAdsOAuthRouter({ config }))
  router.get('/ads/media-public', adsPublicMediaHandler(config))

  router.use(authenticate)

  router.use('/ads', createAdsRouter({ config }))

  router.get(
    '/me',
    asyncHandler(async (req, res) => {
      res.set('Cache-Control', 'no-store')
      res.json({
        success: true,
        data: {
          user: req.auth!.user,
          canViewWebsiteAnalytics: req.auth!.user.role !== 'staff',
        },
      })
    }),
  )

  router.get(
    '/home',
    asyncHandler(async (req, res) => {
      const data = await getMobileHome(req.auth!, req.query as Record<string, unknown>)
      res.set('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/leads',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.view')
      const data = await listLeads(req.auth!, req.query as Record<string, unknown>)
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/leads/:id',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.view')
      const data = await getLeadDetail(req.auth!, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  router.patch(
    '/leads/:id',
    validateBody(leadUpdateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.edit')
      const data = await updateLead(
        req.auth!,
        String(req.params.id),
        req.body,
        clientIp(req),
      )
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/leads/:id/activities',
    validateBody(activityCreateSchema),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.edit')
      const data = await addLeadActivity(
        req.auth!,
        String(req.params.id),
        req.body,
        clientIp(req),
      )
      res.status(201).json({ success: true, data })
    }),
  )

  router.get(
    '/loss-reasons',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'leads.view')
      const data = await listLossReasons(false)
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/users/options',
    asyncHandler(async (req, res) => {
      const data = await listUserOptions()
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/analytics/website',
    asyncHandler(async (req, res) => {
      const data = await getMobileWebsiteAnalytics(
        req.auth!,
        req.query as Record<string, unknown>,
      )
      res.set('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/devices',
    validateBody(mobileDeviceSchema),
    asyncHandler(async (req, res) => {
      const input = req.body as {
        token: string
        platform: 'android' | 'ios'
        deviceName?: string
        appVersion?: string
      }
      if (!isExpoPushToken(input.token)) {
        throw new AppError('Enter a valid Expo push token.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { token: 'Invalid Expo push token.' },
        })
      }
      const data = await registerPushToken(req.auth!.user.id, input)
      res.status(201).json({ success: true, data })
    }),
  )

  router.post(
    '/devices/test-push',
    asyncHandler(async (req, res) => {
      const data = await sendTestPushForUser(req.auth!.user.id)
      res.json({ success: true, data })
    }),
  )

  router.delete(
    '/devices',
    validateBody(mobileDeviceDeleteSchema),
    asyncHandler(async (req, res) => {
      const data = await removePushToken(
        req.auth!.user.id,
        (req.body as { token: string }).token,
      )
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/realtime/ticket',
    asyncHandler(async (req, res) => {
      const data = issueMobileRealtimeTicket({
        userId: req.auth!.user.id,
        sessionId: req.auth!.sessionId,
      })
      res.status(201).json({ success: true, data })
    }),
  )

  router.use('/notifications', createNotificationRouter())

  return router
}
