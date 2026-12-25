import type { AppConfig } from '../config/env'
import type { MailService } from '../services/mail.service'
import { processAvailableJobs, scheduleNextDigest } from './processor'

const POLL_MS = 3000

export interface WorkerLoopHandle {
  stop: () => void
  done: Promise<void>
}

export function startWorkerLoop({
  mailService,
  logger = console,
  pollMs = POLL_MS,
  config,
}: {
  mailService: MailService
  logger?: Pick<Console, 'error'>
  pollMs?: number
  config?: AppConfig
}): WorkerLoopHandle {
  let running = true
  let wake: (() => void) | null = null

  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms)
      wake = () => {
        clearTimeout(timer)
        resolve()
      }
    })

  const loop = async () => {
    try {
      await scheduleNextDigest()
    } catch {
      logger.error('Worker could not schedule the daily digest.')
    }

    while (running) {
      let processed = 0
      try {
        processed = await processAvailableJobs({ mailService, logger, config })
      } catch (error: any) {
        logger.error(`Worker loop error (${error?.name ?? 'Error'}).`)
      }
      if (!running) break
      await wait(processed > 0 ? 250 : pollMs)
    }
  }

  return {
    stop() {
      running = false
      wake?.()
    },
    done: loop(),
  }
}
