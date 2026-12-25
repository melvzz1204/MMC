import { loadConfig } from './config/env'
import { connectDatabase, disconnectDatabase } from './db/connect'
import { ensureDefaults } from './db/seed'
import { startWorkerLoop } from './jobs/workerLoop'
import { createMailService } from './services/mail.service'

async function start() {
  const config = loadConfig()
  await connectDatabase({
    mongoUri: config.mongoUri,
    mongoDbName: config.mongoDbName,
    autoIndex: !config.isProduction,
  })
  await ensureDefaults()

  const mailService = createMailService({ smtp: config.smtp, logger: console })
  console.log(`MMC worker started (${mailService.enabled ? 'email enabled' : 'email notifications disabled'}).`)

  const loop = startWorkerLoop({ mailService, logger: console, config })
  const stop = async () => {
    loop.stop()
    await loop.done.catch(() => undefined)
    await disconnectDatabase()
  }
  process.on('SIGINT', () => void stop().finally(() => process.exit(0)))
  process.on('SIGTERM', () => void stop().finally(() => process.exit(0)))
  await loop.done
  await disconnectDatabase()
}

start().catch((error) => {
  console.error(`Unable to start worker: ${error?.message ?? 'startup error'}`)
  process.exit(1)
})
