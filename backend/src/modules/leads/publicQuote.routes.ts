import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { Lead, LeadStatusHistory } from '../../db/models'
import { withTransaction } from '../../db/transaction'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { normalizeEmail, normalizePhone } from '@mmc/shared'
import { JOB_TYPES, enqueueJob } from '../../services/job.service'
import { notifyNewPublicLead } from '../../services/notification.service'
import { validateQuoteRequest } from './quote.validation'

export function createQuoteRouter({
  quotesLimiter,
  logger = console,
}: {
  quotesLimiter: any
  logger?: Pick<Console, 'error'>
}) {
  const router = Router()

  router.post(
    '/',
    quotesLimiter,
    asyncHandler(async (req, res) => {
      const result = validateQuoteRequest(req.body)

      if (result.honeypot) {
        return res.status(201).json({
          success: true,
          data: { id: randomUUID(), createdAt: new Date().toISOString() },
        })
      }

      if (!result.valid || !result.data) {
        throw new AppError('Please check the highlighted fields.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: result.errors,
        })
      }

      const input = result.data
      const lead = await withTransaction(async (session) => {
        const [created] = await Lead.create(
          [
            {
              fullName: input.fullName,
              email: input.email,
              emailNormalized: normalizeEmail(input.email),
              phone: input.phone,
              phoneNormalized: normalizePhone(input.phone),
              serviceId: input.serviceId,
              location: input.location,
              message: input.message,
              consent: true,
              source: input.source,
              utmSource: input.utmSource,
              utmMedium: input.utmMedium,
              utmCampaign: input.utmCampaign,
              utmTerm: input.utmTerm,
              utmContent: input.utmContent,
              referrer: input.referrer,
              landingPath: input.landingPath,
              status: 'new',
              assigneeId: null,
              createdBy: null,
            },
          ],
          { session },
        )

        await LeadStatusHistory.create(
          [
            {
              leadId: created._id,
              fromStatus: null,
              toStatus: 'new',
              changedBy: null,
              changedAt: created.createdAt ?? new Date(),
              note: 'Submitted through the public website.',
            },
          ],
          { session },
        )

        return created
      })

      try {
        await enqueueJob({
          type: JOB_TYPES.QUOTE_NOTIFICATION,
          payload: { leadId: String(lead._id) },
          idempotencyKey: `quote-notification:${lead._id}`,
        })
      } catch {
        logger.error('New lead saved, but the notification email could not be queued.')
      }

      try {
        await notifyNewPublicLead(lead)
      } catch {
        logger.error('New lead saved, but the live dashboard notification could not be created.')
      }

      return res.status(201).json({
        success: true,
        data: { id: lead.publicId, createdAt: (lead.createdAt ?? new Date()).toISOString() },
      })
    }),
  )

  return router
}
