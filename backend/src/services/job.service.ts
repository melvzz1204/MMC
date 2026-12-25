import { Job } from '../db/models'

export const JOB_TYPES = {
  QUOTE_NOTIFICATION: 'quote.notification',
  INVITE_EMAIL: 'auth.invite',
  PASSWORD_RESET_EMAIL: 'auth.password_reset',
  DAILY_DIGEST_BUILD: 'reports.daily_digest_build',
  DAILY_DIGEST: 'reports.daily_digest',
  AD_PUBLISH: 'ads.publish',
} as const

export interface EnqueueJobInput {
  type: string
  payload: Record<string, unknown>
  runAt?: Date
  idempotencyKey?: string
  maxAttempts?: number
}

export async function enqueueJob(input: EnqueueJobInput): Promise<{ id: string; queued: boolean }> {
  try {
    const job = await Job.create({
      type: input.type,
      payload: input.payload,
      runAt: input.runAt ?? new Date(),
      idempotencyKey: input.idempotencyKey ?? null,
      maxAttempts: input.maxAttempts ?? 3,
    })
    return { id: String(job._id), queued: true }
  } catch (error: any) {
    if (error?.code === 11000 && input.idempotencyKey) {
      const existing = await Job.findOne({ idempotencyKey: input.idempotencyKey }).lean()
      return { id: String(existing?._id ?? ''), queued: false }
    }
    throw error
  }
}
