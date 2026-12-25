import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { Types } from 'mongoose'
import type { AppConfig } from '../../config/env'
import { OAuthState } from '../../db/models'
import { AppError } from '../../utils/AppError'

export function requireAdsEncryptionKey(config: AppConfig): Buffer {
  const key = Buffer.from(config.ads.tokenEncryptionKey, 'base64')
  if (key.length !== 32) {
    throw new AppError('Ad account connections are not configured yet.', {
      status: 503,
      code: 'ADS_NOT_CONFIGURED',
    })
  }
  return key
}

export function encryptAdsToken(config: AppConfig, plain: string): string {
  const key = requireAdsEncryptionKey(config)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${iv.toString('base64')}.${tag.toString('base64')}.${encrypted.toString('base64')}`
}

export function decryptAdsToken(config: AppConfig, packed: string): string {
  const key = requireAdsEncryptionKey(config)
  const [ivRaw, tagRaw, dataRaw] = String(packed || '').split('.')
  if (!ivRaw || !tagRaw || !dataRaw) {
    throw new AppError('Stored ad account credentials are invalid. Reconnect the account.', {
      status: 400,
      code: 'ADS_TOKEN_INVALID',
    })
  }
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(ivRaw, 'base64'))
    decipher.setAuthTag(Buffer.from(tagRaw, 'base64'))
    return Buffer.concat([
      decipher.update(Buffer.from(dataRaw, 'base64')),
      decipher.final(),
    ]).toString('utf8')
  } catch {
    throw new AppError('Stored ad account credentials are invalid. Reconnect the account.', {
      status: 400,
      code: 'ADS_TOKEN_INVALID',
    })
  }
}

const hashState = (raw: string) => createHash('sha256').update(raw).digest('hex')

export async function createAdsOAuthState(userId: string, platform: string): Promise<string> {
  const raw = randomBytes(32).toString('base64url')
  await OAuthState.create({
    stateHash: hashState(raw),
    userId: new Types.ObjectId(userId),
    platform,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000),
  })
  return raw
}

export async function consumeAdsOAuthState(raw: string) {
  if (!raw) return null
  return OAuthState.findOneAndDelete({
    stateHash: hashState(raw),
    expiresAt: { $gt: new Date() },
  }).lean()
}
