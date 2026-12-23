import { loadConfig } from '../config/env'
import { connectDatabase, disconnectDatabase, syncAllIndexes } from '../db/connect'
import { ensureDefaults } from '../db/seed'

async function main() {
  const config = loadConfig()
  await connectDatabase({
    mongoUri: config.mongoUri,
    mongoDbName: config.mongoDbName,
    autoIndex: false,
  })
  await syncAllIndexes()
  await ensureDefaults()
  console.log('MongoDB indexes and default settings are up to date.')
  await disconnectDatabase()
}

main().catch(async (error) => {
  console.error(`sync-indexes failed: ${error?.message ?? 'unknown error'}`)
  await disconnectDatabase().catch(() => undefined)
  process.exit(1)
})
