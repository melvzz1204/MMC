import readline from 'node:readline'
import { loadConfig } from '../config/env'
import { connectDatabase, disconnectDatabase, syncAllIndexes } from '../db/connect'
import { ensureDefaults } from '../db/seed'
import { User } from '../db/models'
import { hashPassword } from '../modules/auth/auth.service'
import { normalizeEmail } from '@mmc/shared'
import { recordAudit } from '../services/audit.service'

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(`--${name}`)
  return index >= 0 ? process.argv[index + 1] : undefined
}

async function promptHidden(question: string): Promise<string> {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
  const anyRl = rl as any
  const originalWrite = anyRl._writeToOutput.bind(rl)
  anyRl._writeToOutput = (text: string) => {
    if (text.includes(question)) originalWrite(text)
  }
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      process.stdout.write('\n')
      resolve(answer)
    })
  })
}

async function main() {
  const email = argument('email')
  const name = argument('name') || 'MMC Admin'
  const reset = process.argv.includes('--reset')
  if (!email) throw new Error('Usage: npm run create-admin -w backend -- --email admin@example.com --name "Admin Name"')

  const config = loadConfig()
  const password =
    process.env.ADMIN_PASSWORD ||
    (await promptHidden('New admin password (min 12 characters): '))
  if (password.length < 12 || password.length > 72) {
    throw new Error('Password must be between 12 and 72 characters.')
  }

  await connectDatabase({
    mongoUri: config.mongoUri,
    mongoDbName: config.mongoDbName,
    autoIndex: !config.isProduction,
  })
  if (config.isProduction) await syncAllIndexes()
  await ensureDefaults()

  const emailNormalized = normalizeEmail(email)
  const existing = await User.findOne({ emailNormalized }).select('+passwordHash')
  const passwordHash = await hashPassword(password)

  if (existing) {
    if (!reset) {
      throw new Error('A user with this email already exists. Re-run with --reset to reset the password and reactivate an Admin account.')
    }
    await User.updateOne(
      { _id: existing._id },
      { $set: { passwordHash, role: 'admin', status: 'active', fullName: name || existing.fullName } },
    )
    console.log(`Admin password reset for ${email}.`)
  } else {
    const created = await User.create({
      emailNormalized,
      email,
      fullName: name,
      role: 'admin',
      status: 'active',
      passwordHash,
      canViewFinancials: true,
    })
    await recordAudit({
      action: 'users.bootstrap_admin',
      entityType: 'user',
      entityId: String(created._id),
      summary: `Created initial Admin account for ${email}.`,
    }).catch(() => undefined)
    console.log(`Admin account created for ${email}.`)
  }

  await disconnectDatabase()
}

main().catch(async (error) => {
  console.error(`create-admin failed: ${error?.message ?? 'unknown error'}`)
  await disconnectDatabase().catch(() => undefined)
  process.exit(1)
})
