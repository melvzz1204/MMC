import { Router } from 'express'
import { analyticsEventSchema } from '@mmc/shared'
import { validateBody } from '../../middleware/auth'
import { AnalyticsEvent } from '../../db/models'
import { asyncHandler } from '../../utils/asyncHandler'

export function createAnalyticsRouter({ analyticsLimiter }: { analyticsLimiter: any }) {
  const router = Router()

  router.post(
    '/events',
    analyticsLimiter,
    validateBody(analyticsEventSchema),
    asyncHandler(async (req, res) => {
      const input = req.body
      await AnalyticsEvent.create({
        name: input.name,
        visitorId: input.visitorId,
        sessionId: input.sessionId,
        path: input.path,
        label: input.label,
        referrerHost: input.referrerHost,
        referrerPath: input.referrerPath,
        utmSource: input.utmSource,
        utmMedium: input.utmMedium,
        utmCampaign: input.utmCampaign,
      })
      res.status(202).json({ success: true, data: { accepted: true } })
    }),
  )

  return router
}
