import { randomUUID } from 'node:crypto'
import type { AppConfig } from '../config/env'
import type { MailService, DailyDigestPayload } from '../services/mail.service'
import { processAdPublishJob } from '../modules/ads/ads.service'
import { JOB_TYPES, enqueueJob } from '../services/job.service'
import { Job, Lead, User } from '../db/models'
import type { AuthContext } from '../types/auth'
import { serializeUser } from '../utils/access'
import { getOverviewReport } from '../modules/reports/report.service'

const WORKER_LOCK_TIMEOUT_MS = 5 * 60 * 1000
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000

export function manilaDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function nextDigestRun(now = new Date()): Date {
  const manila = new Date(now.getTime() + MANILA_OFFSET_MS)
  const targetUtc = Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth(), manila.getUTCDate(), 0, 0, 0)
  let next = targetUtc
  if (next <= now.getTime()) next += 24 * 60 * 60 * 1000
  return new Date(next)
}

export async function scheduleNextDigest(now = new Date()) {
  const runAt = nextDigestRun(now)
  return enqueueJob({
    type: JOB_TYPES.DAILY_DIGEST_BUILD,
    payload: {},
    runAt,
    idempotencyKey: `daily-digest-build:${manilaDateKey(runAt)}`,
  })
}

async function buildDigests(mailService: MailService) {
  if (!mailService.enabled) return
  const dateKey = manilaDateKey(new Date())
  const dateLabel = new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    dateStyle: 'medium',
  }).format(new Date())
  const users = await User.find({ status: 'active' }).lean()

  for (const user of users) {
    const auth: AuthContext = {
      user: serializeUser(user),
      sessionId: '',
      csrfToken: '',
    }
    const report = await getOverviewReport(auth, {})
    const digest: DailyDigestPayload = {
      dateLabel,
      newLeads: report.kpis.newLeads,
      uncontactedLeads: report.kpis.uncontactedLeads,
      overdueFollowUps: report.kpis.overdueFollowUps,
      overdueTasks: report.kpis.overdueTasks,
      projectsNeedingUpdate: report.kpis.projectsNeedingUpdate,
      highlights: report.insights.slice(0, 4).map((insight: any) => `${insight.title}: ${insight.detail}`),
    }
    await enqueueJob({
      type: JOB_TYPES.DAILY_DIGEST,
      payload: { to: user.email, fullName: user.fullName, digest },
      idempotencyKey: `daily-digest-email:${dateKey}:${user._id}`,
    })
  }
}

export async function processJob(
  job: any,
  {
    mailService,
    logger = console,
    config,
  }: { mailService: MailService; logger?: Pick<Console, 'error'>; config?: AppConfig },
) {
  const payload = job.payload ?? {}

  switch (job.type) {
    case JOB_TYPES.QUOTE_NOTIFICATION: {
      if (!mailService.enabled) return
      const lead = await Lead.findById(payload.leadId).lean()
      if (!lead) return
      await mailService.sendQuoteNotification(lead)
      return
    }
    case JOB_TYPES.INVITE_EMAIL: {
      if (!mailService.enabled) return
      await mailService.sendInviteEmail(payload as any)
      return
    }
    case JOB_TYPES.PASSWORD_RESET_EMAIL: {
      if (!mailService.enabled) return
      await mailService.sendPasswordResetEmail(payload as any)
      return
    }
    case JOB_TYPES.DAILY_DIGEST_BUILD: {
      await buildDigests(mailService)
      await scheduleNextDigest(new Date())
      return
    }
    case JOB_TYPES.DAILY_DIGEST: {
      if (!mailService.enabled) return
      await mailService.sendDailyDigest(payload as any)
      return
    }
    case JOB_TYPES.AD_PUBLISH: {
      if (!config) {
        logger.error('Ads publish job skipped: server config was not provided.')
        return
      }
      await processAdPublishJob(payload as any, config)
      return
    }
    default:
      logger.error('Unknown background job type skipped.', { jobType: String(job.type) })
  }
}

export async function processAvailableJobs({
  mailService,
  workerId = `worker-${randomUUID()}`,
  batchSize = 10,
  logger = console,
  config,
}: {
  mailService: MailService
  workerId?: string
  batchSize?: number
  logger?: Pick<Console, 'error'>
  config?: AppConfig
}): Promise<number> {
  let processed = 0

  for (let index = 0; index < batchSize; index += 1) {
    const now = new Date()
    const job = await Job.findOneAndUpdate(
      {
        $or: [
          { status: 'queued', runAt: { $lte: now } },
          { status: 'processing', lockedAt: { $lt: new Date(now.getTime() - WORKER_LOCK_TIMEOUT_MS) } },
        ],
      },
      {
        $set: { status: 'processing', lockedAt: now, lockedBy: workerId },
        $inc: { attempts: 1 },
      },
      { sort: { runAt: 1 }, returnDocument: 'after' },
    ).lean()

    if (!job) break

    if (job.attempts > job.maxAttempts) {
      await Job.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'dead',
            lastError: 'Maximum attempts exceeded.',
            completedAt: now,
            lockedAt: null,
            lockedBy: null,
          },
        },
      )
      continue
    }

    try {
      await processJob(job, { mailService, logger, config })
      processed += 1
      await Job.updateOne(
        { _id: job._id },
        {
          $set: {
            status: 'completed',
            completedAt: new Date(),
            expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            lastError: null,
            lockedAt: null,
            lockedBy: null,
          },
        },
      )
    } catch (error: any) {
      const isDead = job.attempts >= job.maxAttempts
      const backoffMs = Math.min(60 * 60 * 1000, 1000 * 2 ** job.attempts)
      await Job.updateOne(
        { _id: job._id },
        {
          $set: {
            status: isDead ? 'dead' : 'queued',
            runAt: new Date(Date.now() + backoffMs),
            lastError: `Job failed (${error?.name ?? 'Error'}).`,
            completedAt: isDead ? new Date() : null,
            lockedAt: null,
            lockedBy: null,
          },
        },
      )
      logger.error('Background job failed.', { jobType: String(job.type) })
    }
  }

  return processed
}
