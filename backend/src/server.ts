import { createApp } from './app'
import { loadConfig } from './config/env'
import { connectDatabase, disconnectDatabase } from './db/connect'
import { ensureDefaults } from './db/seed'
import { startWorkerLoop, type WorkerLoopHandle } from './jobs/workerLoop'
import { attachRealtimeServer } from './realtime/wsServer'
import { createMailService } from './services/mail.service'

async function start() {
  const config = loadConfig()
  await connectDatabase({
    mongoUri: config.mongoUri,
    mongoDbName: config.mongoDbName,
    autoIndex: !config.isProduction,
  })
  await ensureDefaults()

  const app = createApp({ config, logger: console })
  const server = app.listen(config.port, () => {
    console.log(`MMC API listening on http://localhost:${config.port}`)
  })
  const realtime = attachRealtimeServer(server, { config })
  let inlineWorker: WorkerLoopHandle | null = null
  if (config.inlineWorker) {
    const mailService = createMailService({ smtp: config.smtp, logger: console })
    inlineWorker = startWorkerLoop({ mailService, logger: console, config })
    console.log('Inline background worker started.')
  }

  let shuttingDown = false
  const shutdown = (signal: string) => {
    if (shuttingDown) return
    shuttingDown = true
    console.log(`${signal} received; closing server.`)
    inlineWorker?.stop()
    realtime.close()
    server.close(() => {
      Promise.resolve(inlineWorker?.done)
        .catch(() => undefined)
        .then(() => disconnectDatabase().catch(() => undefined))
        .finally(() => process.exit(0))
    })
  }

  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
}

start().catch((error) => {
  console.error(`Unable to start API: ${error?.message ?? 'startup error'}`)
  process.exit(1)
})
