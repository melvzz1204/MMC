import { loadConfig } from './config/env'
import { connectDatabase, disconnectDatabase } from './db/connect'
import { ensureDefaults } from './db/seed'
import { processAvailableJobs, scheduleNextDigest } from './jobs/processor'
import { createMailService } from './services/mail.service'

const pollMs = 3000

async function start() {
  const config = loadConfig()
  await connectDatabase({
    mongoUri: config.mongoUri,
    mongoDbName: config.mongoDbName,
    autoIndex: !config.isProduction,
  })
  await ensureDefaults()

  const mailService = createMailService({ smtp: config.smtp, logger: console })
  await scheduleNextDigest()
  console.log(`MMC worker started (${mailService.enabled ? 'email enabled' : 'email notifications disabled'}).`)

  let running = true
  const stop = () => {
    running = false
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)

  while (running) {
    let processed = 0
    try {
      processed = await processAvailableJobs({ mailService, logger: console })
    } catch (error: any) {
      console.error(`Worker loop error (${error?.name ?? 'Error'}).`)
    }
    if (!running) break
    await new Promise((resolve) => setTimeout(resolve, processed > 0 ? 250 : pollMs))
  }

  await disconnectDatabase()
}

start().catch((error) => {
  console.error(`Unable to start worker: ${error?.message ?? 'startup error'}`)
  process.exit(1)
})
