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
  smtp: SmtpConfig
  expoAccessToken: string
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

  return {
    nodeEnv,
    isProduction: nodeEnv === 'production',
    port: resolvePort(env.PORT),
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
