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
  uploadDir: string
  uploadMaxBytes: number
  smtp: SmtpConfig
  expoAccessToken: string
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
    uploadDir: path.resolve(backendRoot, env.UPLOAD_DIR || 'data/uploads'),
    uploadMaxBytes: parsePositiveInteger(env.UPLOAD_MAX_BYTES, 'UPLOAD_MAX_BYTES', 10 * 1024 * 1024),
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
