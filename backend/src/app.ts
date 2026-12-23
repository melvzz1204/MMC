import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import type { AppConfig } from './config/env'
import { createAnalyticsLimiter, createAuthLimiter, createQuoteLimiter } from './middleware/rateLimiters'
import { errorHandler } from './middleware/errorHandler'
import { notFoundHandler } from './middleware/notFound'
import { createApiRouter } from './routes'
import { AppError } from './utils/AppError'
import { isAllowedOrigin } from './utils/origins'

export interface CreateAppOptions {
  config: AppConfig
  quoteLimiter?: any
  authLimiter?: any
  analyticsLimiter?: any
  logger?: Pick<Console, 'error'>
}

export function createApp({
  config,
  quoteLimiter,
  authLimiter,
  analyticsLimiter,
  logger = console,
}: CreateAppOptions) {
  const app = express()
  const allowedOrigins = new Set(config.clientOrigins.map((origin) => origin.replace(/\/+$/, '')))
  const allowLocalDevOrigins = !config.isProduction

  app.disable('x-powered-by')
  if (config.trustProxy) app.set('trust proxy', 1)

  app.use(helmet())
  app.use(
    cors({
      origin(origin, callback) {
        if (
          isAllowedOrigin(origin ?? '', allowedOrigins, {
            allowLocalDev: allowLocalDevOrigins,
          })
        ) {
          callback(null, true)
          return
        }
        callback(
          new AppError('Origin is not allowed by CORS.', {
            status: 403,
            code: 'CORS_NOT_ALLOWED',
          }),
        )
      },
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Accept', 'Authorization', 'X-CSRF-Token'],
      credentials: true,
    }),
  )

  app.use(cookieParser())
  app.use(express.json({ limit: '20kb' }))

  app.use(
    '/api',
    createApiRouter({
      config,
      quoteLimiter:
        quoteLimiter ??
        createQuoteLimiter({ windowMs: config.quoteRateWindowMs, limit: config.quoteRateMax }),
      authLimiter: authLimiter ?? createAuthLimiter(),
      analyticsLimiter: analyticsLimiter ?? createAnalyticsLimiter(),
      logger,
    }),
  )

  app.use(notFoundHandler)
  app.use(errorHandler(logger))

  return app
}
