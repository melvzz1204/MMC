import path from 'node:path'
import { fileURLToPath } from 'node:url'
import dotenv from 'dotenv'

export const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

dotenv.config({ path: path.join(backendRoot, '.env'), quiet: true })

function parsePositiveInteger(value: string | undefined, name: string, fallback: number) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer.`)
  }
  return parsed
}

function parseBoolean(value: string | undefined, fallback = false) {
  if (value === undefined || value === '') return fallback
  return ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase())
}

function parseOrigins(value: string | undefined) {
  const raw = value && value.trim() ? value : 'http://localhost:5180'
  const origins = raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)

  if (origins.length === 0) {
    throw new Error('CLIENT_ORIGINS must contain at least one allowed origin.')
  }

  for (const origin of origins) {
    try {
      const parsed = new URL(origin)
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('protocol')
    } catch {
      throw new Error(`CLIENT_ORIGINS contains an invalid origin: ${origin}`)
    }
  }

  return origins
}

function resolvePort(value: string | undefined) {
  const port = Number(value ?? 5050)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.')
  }
  return port
}

function resolveAppBaseUrl(value: string | undefined) {
  const raw = String(value ?? 'http://localhost:5180/admin').trim().replace(/\/+$/, '')
  try {
    const parsed = new URL(raw)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('protocol')
  } catch {
    throw new Error('APP_BASE_URL must be a valid http(s) URL.')
  }
  return raw
}

export interface SmtpConfig {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
  from: string
  notifyTo: string
}

export interface AppConfig {
  nodeEnv: string
  isProduction: boolean
  port: number
  clientOrigins: string[]
  mongoUri: string
  mongoDbName: string
  quoteRateWindowMs: number
  quoteRateMax: number
  sessionIdleMinutes: number
  sessionAbsoluteHours: number
  appBaseUrl: string
  trustProxy: boolean
  inlineWorker: boolean
  uploadDir: string
  uploadMaxBytes: number
  storage: StorageConfig
  ads: AdsConfig
  smtp: SmtpConfig
  expoAccessToken: string
}

export interface AdsConfig {
  oauthBaseUrl: string
  tokenEncryptionKey: string
  meta: {
    appId: string
    appSecret: string
    graphVersion: string
  }
  linkedin: {
    clientId: string
    clientSecret: string
    organizationId: string
    scopes: string
    apiVersion: string
  }
  tiktok: {
    clientKey: string
    clientSecret: string
    directPublishEnabled: boolean
    privacyLevel: string
  }
}

export interface StorageConfig {
  driver: 'local' | 's3'
  s3Endpoint: string
  s3Region: string
  s3Bucket: string
  s3AccessKeyId: string
  s3SecretAccessKey: string
  s3ForcePathStyle: boolean
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const mongoUri = String(env.MONGODB_URI ?? '').trim()
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required. Set the MongoDB connection string in backend/.env.')
  }
  if (!/^mongodb(\+srv)?:\/\//i.test(mongoUri)) {
    throw new Error('MONGODB_URI must start with mongodb:// or mongodb+srv://.')
  }

  const mongoDbName = String(env.MONGODB_DB_NAME ?? '').trim()
  if (!mongoDbName || !/^[A-Za-z0-9_-]{1,63}$/.test(mongoDbName)) {
    throw new Error('MONGODB_DB_NAME is required and may contain only letters, numbers, _ and -.')
  }

  const nodeEnv = env.NODE_ENV || 'development'
  const port = resolvePort(env.PORT)

  const storageDriver = String(env.STORAGE_DRIVER ?? 'local').trim().toLowerCase()
  if (storageDriver !== 'local' && storageDriver !== 's3') {
    throw new Error('STORAGE_DRIVER must be either local or s3.')
  }
  const s3: StorageConfig = {
    driver: storageDriver,
    s3Endpoint: String(env.S3_ENDPOINT ?? '').trim(),
    s3Region: String(env.S3_REGION ?? 'auto').trim() || 'auto',
    s3Bucket: String(env.S3_BUCKET ?? '').trim(),
    s3AccessKeyId: String(env.S3_ACCESS_KEY_ID ?? '').trim(),
    s3SecretAccessKey: String(env.S3_SECRET_ACCESS_KEY ?? '').trim(),
    s3ForcePathStyle: parseBoolean(env.S3_FORCE_PATH_STYLE),
  }
  if (s3.driver === 's3') {
    const missing = [
      ['S3_ENDPOINT', s3.s3Endpoint],
      ['S3_BUCKET', s3.s3Bucket],
      ['S3_ACCESS_KEY_ID', s3.s3AccessKeyId],
      ['S3_SECRET_ACCESS_KEY', s3.s3SecretAccessKey],
    ]
      .filter(([, value]) => !value)
      .map(([name]) => name)
    if (missing.length > 0) {
      throw new Error(`STORAGE_DRIVER=s3 requires ${missing.join(', ')}.`)
    }
  }

  const rawOauthBase = String(env.ADS_OAUTH_BASE_URL ?? `http://localhost:${port}`)
    .trim()
    .replace(/\/+$/, '')
  try {
    const parsed = new URL(rawOauthBase)
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('protocol')
  } catch {
    throw new Error('ADS_OAUTH_BASE_URL must be a valid http(s) URL.')
  }
  const ads: AdsConfig = {
    oauthBaseUrl: rawOauthBase,
    tokenEncryptionKey: String(env.ADS_TOKEN_ENCRYPTION_KEY ?? '').trim(),
    meta: {
      appId: String(env.META_APP_ID ?? '').trim(),
      appSecret: String(env.META_APP_SECRET ?? '').trim(),
      graphVersion: String(env.META_GRAPH_VERSION ?? 'v24.0').trim() || 'v24.0',
    },
    linkedin: {
      clientId: String(env.LINKEDIN_CLIENT_ID ?? '').trim(),
      clientSecret: String(env.LINKEDIN_CLIENT_SECRET ?? '').trim(),
      organizationId: String(env.LINKEDIN_ORGANIZATION_ID ?? '').trim(),
      scopes: String(env.LINKEDIN_SCOPES ?? 'w_organization_social').trim(),
      apiVersion: String(env.LINKEDIN_API_VERSION ?? '202506').trim() || '202506',
    },
    tiktok: {
      clientKey: String(env.TIKTOK_CLIENT_KEY ?? '').trim(),
      clientSecret: String(env.TIKTOK_CLIENT_SECRET ?? '').trim(),
      directPublishEnabled: parseBoolean(env.TIKTOK_DIRECT_PUBLISH_ENABLED),
      privacyLevel: String(env.TIKTOK_PRIVACY_LEVEL ?? 'SELF_ONLY').trim() || 'SELF_ONLY',
    },
  }
  const anyConnectorConfigured =
    Boolean(ads.meta.appId && ads.meta.appSecret) ||
    Boolean(ads.linkedin.clientId && ads.linkedin.clientSecret) ||
    Boolean(ads.tiktok.clientKey && ads.tiktok.clientSecret)
  if (anyConnectorConfigured) {
    const keyBytes = Buffer.from(ads.tokenEncryptionKey, 'base64')
    if (keyBytes.length !== 32) {
      throw new Error(
        'ADS_TOKEN_ENCRYPTION_KEY must be set to a base64-encoded 32-byte key when social connectors are configured.',
      )
    }
  }

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port,
    clientOrigins: parseOrigins(env.CLIENT_ORIGINS),
    mongoUri,
    mongoDbName,
    quoteRateWindowMs: 15 * 60 * 1000,
    quoteRateMax: parsePositiveInteger(env.QUOTE_RATE_LIMIT_MAX, 'QUOTE_RATE_LIMIT_MAX', 5),
    sessionIdleMinutes: parsePositiveInteger(env.SESSION_IDLE_MINUTES, 'SESSION_IDLE_MINUTES', 30),
    sessionAbsoluteHours: parsePositiveInteger(
      env.SESSION_ABSOLUTE_HOURS,
      'SESSION_ABSOLUTE_HOURS',
      12,
    ),
    appBaseUrl: resolveAppBaseUrl(env.APP_BASE_URL),
    trustProxy: parseBoolean(env.TRUST_PROXY),
    inlineWorker: parseBoolean(env.INLINE_WORKER),
    uploadDir: path.resolve(backendRoot, env.UPLOAD_DIR || 'data/uploads'),
    uploadMaxBytes: parsePositiveInteger(env.UPLOAD_MAX_BYTES, 'UPLOAD_MAX_BYTES', 10 * 1024 * 1024),
    storage: s3,
    ads,
    smtp: {
      host: String(env.SMTP_HOST ?? '').trim(),
      port: parsePositiveInteger(env.SMTP_PORT, 'SMTP_PORT', 587),
      secure: parseBoolean(env.SMTP_SECURE),
      user: String(env.SMTP_USER ?? '').trim(),
      pass: String(env.SMTP_PASS ?? ''),
      from: String(env.SMTP_FROM ?? '').trim(),
      notifyTo: String(env.QUOTE_NOTIFY_TO ?? '').trim(),
    },
    expoAccessToken: String(env.EXPO_ACCESS_TOKEN ?? '').trim(),
  }
}
