import { Router } from 'express'
import multer from 'multer'
import type { AppConfig } from '../../config/env'
import { AdMedia } from '../../db/models'
import {
  createFileStorage,
  localMediaSecret,
  verifyLocalMediaSignature,
} from '../../services/fileStorage.service'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { createAdsWriteLimiter } from '../../middleware/rateLimiters'
import {
  completeAdsOAuthCallback,
  createAdPost,
  deleteAdMedia,
  disconnectAdsConnection,
  getAdPost,
  getAdsConnections,
  listAdMedia,
  listAdPosts,
  retryAdPost,
  startAdsConnection,
  uploadAdMedia,
} from './ads.service'

const MAX_ADS_MEDIA_BYTES = 50 * 1024 * 1024

export function adsPublicMediaHandler(config: AppConfig) {
  return asyncHandler(async (req, res) => {
    const key = typeof req.query.key === 'string' ? req.query.key : ''
    const expires = Number(req.query.expires)
    const signature = typeof req.query.sig === 'string' ? req.query.sig : ''
    if (
      !key ||
      !verifyLocalMediaSignature(localMediaSecret(config), key, expires, signature)
    ) {
      throw new AppError('This media link is invalid or has expired.', {
        status: 403,
        code: 'MEDIA_LINK_INVALID',
      })
    }
    const record = await AdMedia.findOne({ storageKey: key }).lean()
    if (!record) throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
    const stream = await createFileStorage(config).open(key)
    res.setHeader('Content-Type', record.mimeType)
    res.setHeader('Content-Length', String(record.size))
    res.setHeader('Cache-Control', 'private, max-age=300')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    stream.on('error', () => res.destroy())
    stream.pipe(res)
  })
}

export function createAdsOAuthRouter({ config }: { config: AppConfig }) {
  const router = Router()
  router.get(
    '/:platform/callback',
    asyncHandler(async (req, res) => {
      const platform = String(req.params.platform ?? '')
      const code = typeof req.query.code === 'string' ? req.query.code : ''
      const state = typeof req.query.state === 'string' ? req.query.state : ''
      const oauthError = typeof req.query.error === 'string' ? req.query.error : ''
      const deepLink = 'mmcops://ads/connected'
      try {
        if (oauthError) {
          throw new AppError('Social login was cancelled.', { status: 400, code: 'OAUTH_CANCELLED' })
        }
        const result = await completeAdsOAuthCallback(platform, code, state, config)
        const params = new URLSearchParams({
          status: 'success',
          platform: result.platform_def,
        })
        res.redirect(302, `${deepLink}?${params.toString()}`)
      } catch (error: any) {
        const message =
          error instanceof AppError
            ? error.message
            : 'Could not connect the social account. Please try again.'
        const params = new URLSearchParams({
          status: 'error',
          platform,
          message: message.slice(0, 200),
        })
        res.redirect(302, `${deepLink}?${params.toString()}`)
      }
    }),
  )
  return router
}

export function createAdsRouter({ config }: { config: AppConfig }) {
  const router = Router()
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_ADS_MEDIA_BYTES, files: 1 },
  })
  const writeLimiter = createAdsWriteLimiter()

  router.get(
    '/connections',
    asyncHandler(async (req, res) => {
      const data = await getAdsConnections(req.auth!, config)
      res.set('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/connections/:platform/start',
    writeLimiter,
    asyncHandler(async (req, res) => {
      const data = await startAdsConnection(req.auth!, String(req.params.platform), config)
      res.json({ success: true, data })
    }),
  )

  router.delete(
    '/connections/:id',
    asyncHandler(async (req, res) => {
      const data = await disconnectAdsConnection(req.auth!, String(req.params.id))
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/media',
    writeLimiter,
    upload.single('file'),
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as Record<string, unknown>
      const data = await uploadAdMedia(
        req.auth!,
        {
          file: req.file,
          width: body.width as string | undefined,
          height: body.height as string | undefined,
          durationSeconds: body.durationSeconds as string | undefined,
        },
        config,
      )
      res.status(201).json({ success: true, data })
    }),
  )

  router.get(
    '/media',
    asyncHandler(async (req, res) => {
      const data = await listAdMedia(req.auth!, config)
      res.set('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.delete(
    '/media/:id',
    asyncHandler(async (req, res) => {
      const data = await deleteAdMedia(req.auth!, String(req.params.id), config)
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/posts',
    writeLimiter,
    asyncHandler(async (req, res) => {
      const body = (req.body ?? {}) as any
      const data = await createAdPost(
        req.auth!,
        { mediaId: body.mediaId, caption: body.caption, targets: body.targets },
        config,
      )
      res.status(201).json({ success: true, data })
    }),
  )

  router.get(
    '/posts',
    asyncHandler(async (req, res) => {
      const data = await listAdPosts(req.auth!, config)
      res.set('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.get(
    '/posts/:id',
    asyncHandler(async (req, res) => {
      const data = await getAdPost(req.auth!, String(req.params.id), config)
      res.set('Cache-Control', 'private, no-store')
      res.json({ success: true, data })
    }),
  )

  router.post(
    '/posts/:id/retry',
    writeLimiter,
    asyncHandler(async (req, res) => {
      const data = await retryAdPost(req.auth!, String(req.params.id), config)
      res.json({ success: true, data })
    }),
  )

  return router
}
