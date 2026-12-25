import { randomUUID } from 'node:crypto'
import { Types } from 'mongoose'
import { AD_PLATFORM_LABELS, AD_PLATFORMS, type AdPlatform } from '@mmc/shared'
import { fileTypeFromBuffer } from 'file-type'
import { imageSize } from 'image-size'
import type { AppConfig } from '../../config/env'
import { AdMedia, AdPost, SocialConnection } from '../../db/models'
import { enqueueJob, JOB_TYPES } from '../../services/job.service'
import { createFileStorage } from '../../services/fileStorage.service'
import { createNotifications } from '../../services/notification.service'
import type { AuthContext } from '../../types/auth'
import { requirePermission } from '../../utils/access'
import { AppError } from '../../utils/AppError'
import { ADS_CONNECTORS, AdsConnectorError, isMetaPlatform } from './connectors'
import {
  consumeAdsOAuthState,
  createAdsOAuthState,
  decryptAdsToken,
  encryptAdsToken,
} from './tokenCrypto'

const IMAGE_MAX_BYTES = 10 * 1024 * 1024
const VIDEO_MAX_BYTES = 50 * 1024 * 1024
const CAPTION_MAX_LENGTH = 2200

const ALLOWED_TYPES: Record<string, { kind: 'image' | 'video'; ext: string; contentType: string }> = {
  'image/jpeg': { kind: 'image', ext: 'jpg', contentType: 'image/jpeg' },
  'image/png': { kind: 'image', ext: 'png', contentType: 'image/png' },
  'image/webp': { kind: 'image', ext: 'webp', contentType: 'image/webp' },
  'video/mp4': { kind: 'video', ext: 'mp4', contentType: 'video/mp4' },
}

function requireAdsManager(auth: AuthContext) {
  requirePermission(auth, 'ads.manage')
}

function ensurePlatform(value: string): AdPlatform {
  if (!(AD_PLATFORMS as readonly string[]).includes(value)) {
    throw new AppError('Unsupported social platform.', { status: 400, code: 'VALIDATION_ERROR' })
  }
  return value as AdPlatform
}

function platformConfigured(config: AppConfig, platform: AdPlatform) {
  return ADS_CONNECTORS[platform].isConfigured(config)
}

function platformDirectEnabled(config: AppConfig, platform: AdPlatform) {
  return ADS_CONNECTORS[platform].isDirectPublishEnabled(config)
}

async function serializeMedia(media: any, config: AppConfig) {
  const storage = createFileStorage(config)
  const previewUrl = media.storageKey
    ? await storage.getSignedUrl(media.storageKey, 3600).catch(() => '')
    : ''
  return {
    id: String(media._id),
    kind: media.kind,
    mimeType: media.mimeType,
    originalName: media.originalName,
    size: media.size,
    width: media.width ?? null,
    height: media.height ?? null,
    durationSeconds: media.durationSeconds ?? null,
    previewUrl,
    createdAt: media.createdAt,
  }
}

function serializeConnection(connection: any, config: AppConfig) {
  const platform = connection.platform as AdPlatform
  return {
    id: String(connection._id),
    platform,
    platformLabel: AD_PLATFORM_LABELS[platform] ?? platform,
    accountId: connection.accountId,
    accountName: connection.accountName,
    accountHandle: connection.accountHandle ?? '',
    avatarUrl: connection.avatarUrl ?? '',
    status: connection.status,
    expiresAt: connection.expiresAt ?? null,
    connected: connection.status === 'connected',
    directPublishEnabled: platformDirectEnabled(config, platform),
    createdAt: connection.createdAt,
    updatedAt: connection.updatedAt,
  }
}

function serializePost(post: any, media: any | null, config: AppConfig, previewUrl?: string) {
  return {
    id: String(post._id),
    caption: post.caption ?? '',
    status: post.status,
    media: media
      ? {
          id: String(media._id),
          kind: media.kind,
          mimeType: media.mimeType,
          originalName: media.originalName,
          width: media.width ?? null,
          height: media.height ?? null,
          durationSeconds: media.durationSeconds ?? null,
          previewUrl: previewUrl ?? '',
        }
      : null,
    targets: (post.targets ?? []).map((target: any) => ({
      id: String(target._id ?? ''),
      platform: target.platform,
      platformLabel: AD_PLATFORM_LABELS[target.platform as AdPlatform] ?? target.platform,
      connectionId: String(target.connectionId),
      accountName: target.accountName ?? '',
      status: target.status,
      platformPostId: target.platformPostId ?? '',
      errorCode: target.errorCode ?? '',
      errorMessage: target.errorMessage ?? '',
      attempts: target.attempts ?? 0,
      publishedAt: target.publishedAt ?? null,
    })),
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  }
}

export async function getAdsConnections(auth: AuthContext, config: AppConfig) {
  requireAdsManager(auth)
  const connections = await SocialConnection.find({}).sort({ platform: 1, accountName: 1 }).lean()
  const platforms = AD_PLATFORMS.map((platform) => ({
    platform,
    label: AD_PLATFORM_LABELS[platform],
    configured: platformConfigured(config, platform),
    directPublishEnabled: platformDirectEnabled(config, platform),
    connections: connections
      .filter((connection: any) => connection.platform === platform)
      .map((connection: any) => serializeConnection(connection, config)),
  }))
  return { platforms, connections: connections.map((c: any) => serializeConnection(c, config)) }
}

export async function startAdsConnection(
  auth: AuthContext,
  platformInput: string,
  config: AppConfig,
) {
  requireAdsManager(auth)
  const platform = ensurePlatform(platformInput)
  const connector = ADS_CONNECTORS[platform]
  if (!connector.isConfigured(config)) {
    throw new AppError(`${AD_PLATFORM_LABELS[platform]} is not configured on the server yet.`, {
      status: 503,
      code: 'ADS_NOT_CONFIGURED',
    })
  }
  const state = await createAdsOAuthState(auth.user.id, platform)
  return { platform, authUrl: connector.buildAuthUrl(config, state) }
}

export async function completeAdsOAuthCallback(
  apiPlatform: string,
  code: string,
  state: string,
  config: AppConfig,
) {
  const oauthState = await consumeAdsOAuthState(state)
  if (!oauthState) {
    throw new AppError('This connection link expired. Please try again from the app.', {
      status: 400,
      code: 'OAUTH_STATE_INVALID',
    })
  }
  if (apiPlatform === 'meta') {
    if (!isMetaPlatform(oauthState.platform)) {
      throw new AppError('Invalid social login state.', { status: 400, code: 'OAUTH_STATE_INVALID' })
    }
  } else if (oauthState.platform !== apiPlatform) {
    throw new AppError('Invalid social login state.', { status: 400, code: 'OAUTH_STATE_INVALID' })
  }
  if (!code) {
    throw new AppError('Social login was cancelled.', { status: 400, code: 'OAUTH_CANCELLED' })
  }
  const requestedPlatform = oauthState.platform as AdPlatform
  const connector = ADS_CONNECTORS[requestedPlatform]
  const connections = await connector.handleCallback(config, code, oauthState.platform)
  const saved: any[] = []
  for (const entry of connections) {
    const update: Record<string, unknown> = {
      platform: entry.platform,
      accountId: entry.accountId,
      accountName: entry.accountName,
      accountHandle: entry.accountHandle ?? '',
      avatarUrl: entry.avatarUrl ?? '',
      accessTokenEnc: encryptAdsToken(config, entry.accessToken),
      refreshTokenEnc: entry.refreshToken ? encryptAdsToken(config, entry.refreshToken) : '',
      expiresAt: entry.expiresAt ?? null,
      scopes: entry.scopes ?? [],
      status: 'connected',
      connectedBy: new Types.ObjectId(oauthState.userId),
      metadata: entry.metadata ?? {},
    }
    const doc = await SocialConnection.findOneAndUpdate(
      { platform: entry.platform, accountId: entry.accountId },
      { $set: update },
      { upsert: true, returnDocument: 'after' },
    ).lean()
    saved.push(serializeConnection(doc, config))
  }
  return { platform_def: requestedPlatform, connections: saved }
}

export async function disconnectAdsConnection(auth: AuthContext, id: string) {
  requireAdsManager(auth)
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError('Connection not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const result = await SocialConnection.deleteOne({ _id: new Types.ObjectId(id) })
  if (result.deletedCount === 0) {
    throw new AppError('Connection not found.', { status: 404, code: 'NOT_FOUND' })
  }
  return { deleted: true }
}

export async function uploadAdMedia(
  auth: AuthContext,
  input: {
    file?: { buffer: Buffer; originalname: string; mimetype: string; size: number }
    width?: string | number
    height?: string | number
    durationSeconds?: string | number
  },
  config: AppConfig,
) {
  requireAdsManager(auth)
  const file = input.file
  if (!file?.buffer || file.buffer.length === 0) {
    throw new AppError('Choose an image or video to upload.', { status: 400, code: 'VALIDATION_ERROR' })
  }
  const detected = await fileTypeFromBuffer(file.buffer)
  const typeInfo = detected?.mime ? ALLOWED_TYPES[detected.mime] : undefined
  if (!typeInfo) {
    throw new AppError('Upload a JPG, PNG, WebP image or an MP4 video.', {
      status: 400,
      code: 'UNSUPPORTED_MEDIA',
    })
  }
  const limit = typeInfo.kind === 'image' ? IMAGE_MAX_BYTES : VIDEO_MAX_BYTES
  if (file.buffer.length > limit) {
    throw new AppError(
      typeInfo.kind === 'image'
        ? 'Images must be 10 MB or smaller.'
        : 'Videos must be 50 MB or smaller.',
      { status: 400, code: 'FILE_TOO_LARGE' },
    )
  }
  let width: number | null
  let height: number | null
  let durationSeconds: number | null = null
  if (typeInfo.kind === 'image') {
    try {
      const dims = imageSize(file.buffer)
      width = dims.width ?? null
      height = dims.height ?? null
    } catch {
      width = null
      height = null
    }
  } else {
    const parsedWidth = Number(input.width)
    const parsedHeight = Number(input.height)
    const parsedDuration = Number(input.durationSeconds)
    width = Number.isFinite(parsedWidth) && parsedWidth > 0 ? Math.round(parsedWidth) : null
    height = Number.isFinite(parsedHeight) && parsedHeight > 0 ? Math.round(parsedHeight) : null
    durationSeconds =
      Number.isFinite(parsedDuration) && parsedDuration > 0
        ? Math.round(parsedDuration * 10) / 10
        : null
  }
  const storage = createFileStorage(config)
  const storageKey = `ads/${randomUUID()}.${typeInfo.ext}`
  await storage.put(storageKey, file.buffer, typeInfo.contentType)
  const media = await AdMedia.create({
    uploadedBy: new Types.ObjectId(auth.user.id),
    originalName: String(file.originalname || `upload.${typeInfo.ext}`).slice(0, 180),
    mimeType: typeInfo.contentType,
    size: file.buffer.length,
    width,
    height,
    durationSeconds,
    kind: typeInfo.kind,
    storageKey,
  })
  return serializeMedia(media.toObject(), config)
}

export async function listAdMedia(auth: AuthContext, config: AppConfig) {
  requireAdsManager(auth)
  const items = await AdMedia.find({}).sort({ createdAt: -1 }).limit(30).lean()
  return { items: await Promise.all(items.map((item: any) => serializeMedia(item, config))) }
}

export async function deleteAdMedia(auth: AuthContext, id: string, config: AppConfig) {
  requireAdsManager(auth)
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError('Media not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const media = await AdMedia.findById(id).lean()
  if (!media) throw new AppError('Media not found.', { status: 404, code: 'NOT_FOUND' })
  const used = await AdPost.exists({ mediaId: media._id })
  if (used) {
    throw new AppError('This media is used by a post. Delete the post first.', {
      status: 409,
      code: 'MEDIA_IN_USE',
    })
  }
  await createFileStorage(config).remove(media.storageKey)
  await AdMedia.deleteOne({ _id: media._id })
  return { deleted: true }
}

function validateCaption(input: unknown): string {
  const caption = String(input ?? '').trim()
  if (caption.length > CAPTION_MAX_LENGTH) {
    throw new AppError(`Caption must be ${CAPTION_MAX_LENGTH} characters or fewer.`, {
      status: 400,
      code: 'VALIDATION_ERROR',
    })
  }
  return caption
}

function validateId(value: unknown, label: string): string {
  const id = String(value ?? '')
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(`Choose a valid ${label}.`, { status: 400, code: 'VALIDATION_ERROR' })
  }
  return id
}

export async function createAdPost(
  auth: AuthContext,
  input: {
    mediaId?: unknown
    caption?: unknown
    targets?: Array<{ platform?: unknown; connectionId?: unknown }>
  },
  config: AppConfig,
) {
  requireAdsManager(auth)
  const mediaId = validateId(input.mediaId, 'media')
  const caption = validateCaption(input.caption)
  const media = await AdMedia.findById(mediaId).lean()
  if (!media) throw new AppError('Media not found.', { status: 404, code: 'NOT_FOUND' })
  const requested = Array.isArray(input.targets) ? input.targets : []
  if (requested.length === 0) {
    throw new AppError('Choose at least one social account.', { status: 400, code: 'VALIDATION_ERROR' })
  }
  const seen = new Set<string>()
  const targets: any[] = []
  for (const raw of requested) {
    const platform = ensurePlatform(String(raw.platform ?? ''))
    const connectionId = validateId(raw.connectionId, 'social account')
    if (seen.has(`${platform}:${connectionId}`)) continue
    seen.add(`${platform}:${connectionId}`)
    const connection = await SocialConnection.findById(connectionId).lean()
    if (!connection) {
      throw new AppError('One of the selected social accounts was not found.', {
        status: 400,
        code: 'CONNECTION_NOT_FOUND',
      })
    }
    if (connection.platform !== platform) {
      throw new AppError('The selected account does not match its platform.', {
        status: 400,
        code: 'VALIDATION_ERROR',
      })
    }
    if (connection.status !== 'connected') {
      throw new AppError(`${connection.accountName} needs to be reconnected before posting.`, {
        status: 400,
        code: 'CONNECTION_EXPIRED',
      })
    }
    if (!platformDirectEnabled(config, platform)) {
      throw new AppError(
        platform === 'tiktok'
          ? 'TikTok direct publishing is not approved yet. Use Share from phone instead.'
          : `${AD_PLATFORM_LABELS[platform]} is not configured for direct publishing.`,
        { status: 400, code: 'PLATFORM_NOT_ENABLED' },
      )
    }
    if (platform === 'tiktok' && media.kind !== 'video') {
      throw new AppError('TikTok only accepts videos. Remove TikTok or upload an MP4 video.', {
        status: 400,
        code: 'MEDIA_NOT_SUPPORTED',
      })
    }
    targets.push({
      platform,
      connectionId: connection._id,
      accountName: connection.accountName,
      status: 'pending',
      attempts: 0,
    })
  }
  if (targets.length === 0) {
    throw new AppError('Choose at least one social account.', { status: 400, code: 'VALIDATION_ERROR' })
  }
  const post = await AdPost.create({
    uploaderId: new Types.ObjectId(auth.user.id),
    mediaId: media._id,
    caption,
    status: 'publishing',
    targets,
  })
  for (let index = 0; index < targets.length; index += 1) {
    await enqueueJob({
      type: JOB_TYPES.AD_PUBLISH,
      payload: { postId: String(post._id), targetIndex: index },
      idempotencyKey: `ad-publish:${String(post._id)}:${index}:1`,
      maxAttempts: 1,
    })
  }
  const previewUrl = await createFileStorage(config)
    .getSignedUrl(media.storageKey, 3600)
    .catch(() => '')
  return serializePost(post.toObject(), media, config, previewUrl)
}

export async function listAdPosts(auth: AuthContext, config: AppConfig) {
  requireAdsManager(auth)
  const posts = await AdPost.find({}).sort({ createdAt: -1 }).limit(20).lean()
  const mediaIds = posts.map((post: any) => post.mediaId).filter(Boolean)
  const mediaDocs = await AdMedia.find({ _id: { $in: mediaIds } }).lean()
  const mediaMap = new Map(mediaDocs.map((media: any) => [String(media._id), media]))
  const storage = createFileStorage(config)
  const items = await Promise.all(
    posts.map(async (post: any) => {
      const media = mediaMap.get(String(post.mediaId)) ?? null
      const previewUrl = media
        ? await storage.getSignedUrl(media.storageKey, 3600).catch(() => '')
        : ''
      return serializePost(post, media, config, previewUrl)
    }),
  )
  return { items }
}

export async function getAdPost(auth: AuthContext, id: string, config: AppConfig) {
  requireAdsManager(auth)
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError('Post not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const post = await AdPost.findById(id).lean()
  if (!post) throw new AppError('Post not found.', { status: 404, code: 'NOT_FOUND' })
  const media = await AdMedia.findById(post.mediaId).lean()
  const previewUrl = media
    ? await createFileStorage(config).getSignedUrl(media.storageKey, 3600).catch(() => '')
    : ''
  return serializePost(post, media, config, previewUrl)
}

export async function retryAdPost(auth: AuthContext, id: string, config: AppConfig) {
  requireAdsManager(auth)
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError('Post not found.', { status: 404, code: 'NOT_FOUND' })
  }
  const post = await AdPost.findById(id)
  if (!post) throw new AppError('Post not found.', { status: 404, code: 'NOT_FOUND' })
  const failedIndexes: number[] = []
  post.targets.forEach((target: any, index: number) => {
    if (target.status === 'failed') failedIndexes.push(index)
  })
  if (failedIndexes.length === 0) {
    throw new AppError('There are no failed posts to retry.', { status: 400, code: 'NOTHING_TO_RETRY' })
  }
  for (const index of failedIndexes) {
    const target = post.targets[index]
    const connection = await SocialConnection.findById(target.connectionId).lean()
    if (!connection || connection.status !== 'connected') {
      throw new AppError(`${target.accountName} needs to be reconnected before retrying.`, {
        status: 400,
        code: 'CONNECTION_EXPIRED',
      })
    }
    target.status = 'pending'
    target.errorCode = ''
    target.errorMessage = ''
    await enqueueJob({
      type: JOB_TYPES.AD_PUBLISH,
      payload: { postId: String(post._id), targetIndex: index },
      idempotencyKey: `ad-publish:${String(post._id)}:${index}:retry:${Date.now()}:${index}`,
      maxAttempts: 1,
    })
  }
  post.status = 'publishing'
  await post.save()
  const media = await AdMedia.findById(post.mediaId).lean()
  const previewUrl = media
    ? await createFileStorage(config).getSignedUrl(media.storageKey, 3600).catch(() => '')
    : ''
  return serializePost(post.toObject(), media, config, previewUrl)
}

async function readStorageBuffer(config: AppConfig, storageKey: string): Promise<Buffer> {
  const stream = await createFileStorage(config).open(storageKey)
  const chunks: Buffer[] = []
  for await (const chunk of stream) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks)
}

async function recomputePostStatus(postId: string) {
  const post = await AdPost.findById(postId).lean()
  if (!post) return null
  const targets: any[] = post.targets ?? []
  if (targets.length === 0) return post
  const statuses = targets.map((target) => target.status)
  let status = 'publishing'
  if (statuses.every((item: string) => item === 'published')) status = 'published'
  else if (statuses.every((item: string) => item === 'failed')) status = 'failed'
  else if (statuses.every((item: string) => item === 'published' || item === 'failed')) {
    status = statuses.some((item: string) => item === 'published') ? 'partial' : 'failed'
  }
  if (post.status !== status) {
    await AdPost.updateOne({ _id: post._id }, { $set: { status } })
  }
  return { ...post, status }
}

export async function processAdPublishJob(
  payload: { postId?: string; targetIndex?: number },
  config: AppConfig,
) {
  const postId = String(payload.postId ?? '')
  const targetIndex = Number(payload.targetIndex)
  if (!Types.ObjectId.isValid(postId) || !Number.isInteger(targetIndex) || targetIndex < 0) return
  const post = await AdPost.findById(postId)
  if (!post) return
  const target = post.targets[targetIndex]
  if (!target) return
  if (target.status === 'published') return
  await AdPost.updateOne(
    { _id: post._id },
    {
      $set: {
        status: 'publishing',
        [`targets.${targetIndex}.status`]: 'publishing',
        [`targets.${targetIndex}.errorCode`]: '',
        [`targets.${targetIndex}.errorMessage`]: '',
      },
      $inc: { [`targets.${targetIndex}.attempts`]: 1 },
    },
  )
  const media = await AdMedia.findById(post.mediaId).lean()
  const connection = await SocialConnection.findById(target.connectionId).lean()
  const connector = ADS_CONNECTORS[target.platform as AdPlatform]
  const platformLabel = AD_PLATFORM_LABELS[target.platform as AdPlatform] ?? target.platform

  const markFailed = async (code: string, message: string, authExpired = false) => {
    await AdPost.updateOne(
      { _id: post._id },
      {
        $set: {
          [`targets.${targetIndex}.status`]: 'failed',
          [`targets.${targetIndex}.errorCode`]: code,
          [`targets.${targetIndex}.errorMessage`]: message.slice(0, 300),
        },
      },
    )
    if (authExpired && connection) {
      await SocialConnection.updateOne({ _id: connection._id }, { $set: { status: 'expired' } })
    }
  }

  if (!media || !connection || !connector) {
    await markFailed('MEDIA_MISSING', 'The media or social account is no longer available.')
  } else if (connection.status !== 'connected') {
    await markFailed('CONNECTION_EXPIRED', `${target.accountName} needs to be reconnected.`, true)
  } else {
    try {
      const accessToken = decryptAdsToken(config, connection.accessTokenEnc)
      const signedUrl = await createFileStorage(config).getSignedUrl(media.storageKey, 3600)
      const result = await connector.publish(config, {
        connection,
        media,
        caption: post.caption ?? '',
        accessToken,
        signedUrl,
        mediaBuffer: () => readStorageBuffer(config, media.storageKey),
      })
      await AdPost.updateOne(
        { _id: post._id },
        {
          $set: {
            [`targets.${targetIndex}.status`]: 'published',
            [`targets.${targetIndex}.platformPostId`]: result.platformPostId,
            [`targets.${targetIndex}.errorCode`]: '',
            [`targets.${targetIndex}.errorMessage`]: '',
            [`targets.${targetIndex}.publishedAt`]: new Date(),
          },
        },
      )
    } catch (error: any) {
      if (error instanceof AdsConnectorError) {
        await markFailed(error.code, error.message, error.authExpired)
      } else {
        await markFailed('PUBLISH_FAILED', `Could not publish to ${platformLabel}. Please try again.`)
      }
    }
  }

  const settled = await recomputePostStatus(postId)
  if (settled && settled.status !== 'publishing') {
    const targets: any[] = settled.targets ?? []
    const published = targets.filter((item) => item.status === 'published')
    const failed = targets.filter((item) => item.status === 'failed')
    let title = 'Ad post published'
    let body = `Published to ${published.map((item) => item.accountName).join(', ')}.`
    let type = 'ads.published'
    if (settled.status === 'partial') {
      title = 'Ad post needs attention'
      body = `Published to ${published.length} account${published.length === 1 ? '' : 's'}. Failed on ${failed.map((item) => item.accountName).join(', ')}. Open Ads to retry.`
      type = 'ads.partial'
    } else if (settled.status === 'failed') {
      title = 'Ad post failed'
      body = `Could not publish to ${failed.map((item) => item.accountName).join(', ')}. Open Ads to try again.`
      type = 'ads.failed'
    }
    await createNotifications({
      userIds: [String(settled.uploaderId)],
      type,
      title,
      body,
      entityType: 'ad_post',
      entityId: String(settled._id),
    }).catch(() => undefined)
  }
}
