import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { MongoMemoryReplSet } from 'mongodb-memory-server'
import mongoose from 'mongoose'
import request from 'supertest'
import { createApp } from '../src/app'
import type { AppConfig } from '../src/config/env'
import { connectDatabase, syncAllIndexes } from '../src/db/connect'
import { ensureDefaults } from '../src/db/seed'
import { User } from '../src/db/models'
import { hashPassword } from '../src/modules/auth/auth.service'
import type { Role } from '@mmc/shared'

export const TEST_PASSWORD = 'Test-Password-123!'

export function passThrough(_req: any, _res: any, next: any) {
  next()
}

export interface TestContext {
  app: any
  config: AppConfig
  uploadDir: string
  mail: {
    enabled: boolean
    sent: any[]
    sendQuoteNotification: (lead: any) => Promise<{ sent: boolean }>
    sendInviteEmail: (input: any) => Promise<{ sent: boolean }>
    sendPasswordResetEmail: (input: any) => Promise<{ sent: boolean }>
    sendDailyDigest: (input: any) => Promise<{ sent: boolean }>
  }
}

let memoryServer: MongoMemoryReplSet | null = null
let sharedUploadDir = ''

export async function startMemoryDatabase() {
  memoryServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } })
  sharedUploadDir = await mkdtemp(path.join(os.tmpdir(), 'mmc-uploads-'))
  await connectDatabase({
    mongoUri: memoryServer.getUri(),
    mongoDbName: 'mmc_test',
    autoIndex: true,
  })
}

export async function stopMemoryDatabase() {
  await mongoose.disconnect()
  if (memoryServer) await memoryServer.stop()
  memoryServer = null
  if (sharedUploadDir) await rm(sharedUploadDir, { recursive: true, force: true })
}

export async function resetDatabase() {
  await mongoose.connection.dropDatabase()
  await syncAllIndexes()
  await ensureDefaults()
}

export function createTestContext(options: { quoteLimiter?: any; authLimiter?: any; analyticsLimiter?: any } = {}): TestContext {
  const config: AppConfig = {
    nodeEnv: 'test',
    isProduction: false,
    port: 0,
    clientOrigins: ['http://localhost:5180', 'http://localhost:5181'],
    mongoUri: memoryServer?.getUri() ?? '',
    mongoDbName: 'mmc_test',
    quoteRateWindowMs: 15 * 60 * 1000,
    quoteRateMax: 5,
    sessionIdleMinutes: 30,
    sessionAbsoluteHours: 12,
    appBaseUrl: 'http://localhost:5180/admin',
    trustProxy: false,
    inlineWorker: false,
    uploadDir: sharedUploadDir,
    uploadMaxBytes: 2 * 1024 * 1024,
    storage: {
      driver: 'local',
      s3Endpoint: '',
      s3Region: 'auto',
      s3Bucket: '',
      s3AccessKeyId: '',
      s3SecretAccessKey: '',
      s3ForcePathStyle: false,
    },
    ads: {
      oauthBaseUrl: 'http://localhost:5050',
      tokenEncryptionKey: Buffer.alloc(32, 7).toString('base64'),
      meta: { appId: '', appSecret: '', graphVersion: 'v24.0' },
      linkedin: {
        clientId: '',
        clientSecret: '',
        organizationId: '',
        scopes: 'w_organization_social',
        apiVersion: '202506',
      },
      tiktok: {
        clientKey: '',
        clientSecret: '',
        directPublishEnabled: false,
        privacyLevel: 'SELF_ONLY',
      },
    },
    smtp: { host: '', port: 587, secure: false, user: '', pass: '', from: '', notifyTo: '' },
    expoAccessToken: '',
  }

  const mail = {
    enabled: true,
    sent: [] as any[],
    async sendQuoteNotification(lead: any) {
      mail.sent.push({ type: 'quote', lead })
      return { sent: true }
    },
    async sendInviteEmail(input: any) {
      mail.sent.push({ type: 'invite', input })
      return { sent: true }
    },
    async sendPasswordResetEmail(input: any) {
      mail.sent.push({ type: 'reset', input })
      return { sent: true }
    },
    async sendDailyDigest(input: any) {
      mail.sent.push({ type: 'digest', input })
      return { sent: true }
    },
  }

  const app = createApp({
    config,
    quoteLimiter: options.quoteLimiter ?? passThrough,
    authLimiter: options.authLimiter ?? passThrough,
    analyticsLimiter: options.analyticsLimiter ?? passThrough,
    logger: { error: () => undefined },
  })

  return { app, config, uploadDir: sharedUploadDir, mail }
}

export interface TestUser {
  id: string
  email: string
  password: string
  role: Role
}

export async function createTestUser(role: Role, email = `${role}@mmc.test`, name?: string): Promise<TestUser> {
  const canonical = email.toLowerCase()
  const passwordHash = await hashPassword(TEST_PASSWORD)
  const user = await User.create({
    emailNormalized: canonical,
    email: canonical,
    fullName: name ?? `${role[0].toUpperCase()}${role.slice(1)} Tester`,
    role,
    status: 'active',
    passwordHash,
    canViewFinancials: false,
  })
  return { id: String(user._id), email: canonical, password: TEST_PASSWORD, role }
}

export async function loginAgent(app: any, user: TestUser) {
  const agent = request.agent(app)
  const response = await agent.post('/api/admin/auth/login').send({ email: user.email, password: user.password })
  if (response.status !== 200) {
    throw new Error(`Login failed for ${user.email}: ${response.status} ${JSON.stringify(response.body)}`)
  }
  return { agent, csrf: response.body.data.csrfToken as string, user: response.body.data.user }
}

export const validQuote = {
  fullName: 'Maria Santos',
  email: 'maria@example.com',
  phone: '0921 780 1834',
  serviceId: 'design-build',
  location: 'Quezon City',
  message: 'We are planning a two-storey renovation and would like a quote.',
  consent: true,
  website: '',
}
