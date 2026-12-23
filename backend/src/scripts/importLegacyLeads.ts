import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { loadConfig, backendRoot } from '../config/env'
import { connectDatabase, disconnectDatabase, syncAllIndexes } from '../db/connect'
import { ensureDefaults } from '../db/seed'
import { Lead, LeadStatusHistory } from '../db/models'
import { validateQuoteRequest } from '../modules/leads/quote.validation'
import { normalizeEmail, normalizePhone } from '@mmc/shared'

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1] : undefined
}

async function main() {
  const inputPath = path.resolve(backendRoot, argument('input') || 'data/leads.json')
  const config = loadConfig()

  let records: any[]
  try {
    const raw = JSON.parse(await readFile(inputPath, 'utf8'))
    if (!Array.isArray(raw)) throw new Error('Input must be a JSON array.')
    records = raw
  } catch (error: any) {
    throw new Error(`Could not read leads from ${inputPath}: ${error?.message ?? 'read error'}`, { cause: error })
  }

  await connectDatabase({
    mongoUri: config.mongoUri,
    mongoDbName: config.mongoDbName,
    autoIndex: false,
  })
  await syncAllIndexes()
  await ensureDefaults()

  let imported = 0
  let skipped = 0
  let invalid = 0

  for (const record of records) {
    const legacyId = typeof record.id === 'string' && record.id ? record.id : null
    if (legacyId && (await Lead.exists({ legacyId }))) {
      skipped += 1
      continue
    }
    const validation = validateQuoteRequest({
      fullName: record.fullName,
      email: record.email,
      phone: record.phone,
      serviceId: record.serviceId,
      location: record.location,
      message: record.message,
      consent: record.consent === true,
      website: '',
    })
    if (!validation.valid || !validation.data) {
      invalid += 1
      continue
    }
    const data = validation.data
    const createdAt = record.createdAt ? new Date(record.createdAt) : new Date()
    const created = await Lead.create({
      publicId: /^[0-9a-f-]{36}$/i.test(legacyId ?? '') ? legacyId : randomUUID(),
      legacyId,
      fullName: data.fullName,
      email: data.email,
      emailNormalized: normalizeEmail(data.email),
      phone: data.phone,
      phoneNormalized: normalizePhone(data.phone),
      serviceId: data.serviceId,
      location: data.location,
      message: data.message,
      consent: true,
      source: 'website',
      status: 'new',
      createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
    })
    await LeadStatusHistory.create({
      leadId: created._id,
      fromStatus: null,
      toStatus: 'new',
      changedBy: null,
      changedAt: created.createdAt ?? new Date(),
      note: 'Imported from legacy leads.json.',
    })
    imported += 1
  }

  console.log(`Legacy import complete: ${imported} imported, ${skipped} skipped (already imported), ${invalid} invalid.`)
  await disconnectDatabase()
}

main().catch(async (error) => {
  console.error(`import-leads failed: ${error?.message ?? 'unknown error'}`)
  await disconnectDatabase().catch(() => undefined)
  process.exit(1)
})
