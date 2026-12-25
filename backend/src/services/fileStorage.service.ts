import { createHmac, timingSafeEqual } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl as presignS3Get } from '@aws-sdk/s3-request-presigner'
import type { AppConfig } from '../config/env'
import { AppError } from '../utils/AppError'

export interface FileStorage {
  put: (storageKey: string, body: Buffer, contentType: string) => Promise<void>
  open: (storageKey: string) => Promise<Readable>
  remove: (storageKey: string) => Promise<void>
  getSignedUrl: (storageKey: string, expiresInSeconds?: number) => Promise<string>
}

export function localMediaSecret(config: AppConfig): string {
  return config.ads.tokenEncryptionKey || 'mmc-local-dev-ads-media-secret'
}

export function signLocalMediaKey(secret: string, storageKey: string, expires: number): string {
  return createHmac('sha256', secret).update(`${storageKey}:${expires}`).digest('hex')
}

export function verifyLocalMediaSignature(
  secret: string,
  storageKey: string,
  expires: number,
  signature: string,
): boolean {
  if (!Number.isFinite(expires) || expires * 1000 < Date.now()) return false
  const expected = signLocalMediaKey(secret, storageKey, expires)
  const provided = Buffer.from(String(signature), 'utf8')
  const expectedBuf = Buffer.from(expected, 'utf8')
  return provided.length === expectedBuf.length && timingSafeEqual(provided, expectedBuf)
}

export function createFileStorage(config: AppConfig): FileStorage {
  if (config.storage.driver === 's3') {
    const client = new S3Client({
      region: config.storage.s3Region,
      endpoint: config.storage.s3Endpoint,
      forcePathStyle: config.storage.s3ForcePathStyle,
      credentials: {
        accessKeyId: config.storage.s3AccessKeyId,
        secretAccessKey: config.storage.s3SecretAccessKey,
      },
    })
    const bucket = config.storage.s3Bucket

    return {
      async put(storageKey, body, contentType) {
        await client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: storageKey,
            Body: body,
            ContentType: contentType,
          }),
        )
      },
      async open(storageKey) {
        try {
          const response = await client.send(
            new GetObjectCommand({ Bucket: bucket, Key: storageKey }),
          )
          if (!response.Body) {
            throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
          }
          return response.Body as Readable
        } catch (error: any) {
          if (
            error?.name === 'NoSuchKey' ||
            error?.name === 'NotFound' ||
            error?.$metadata?.httpStatusCode === 404
          ) {
            throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
          }
          throw error
        }
      },
      async remove(storageKey) {
        try {
          await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }))
        } catch {
          // Deleting is best-effort; the database record is still removed.
        }
      },
      async getSignedUrl(storageKey, expiresInSeconds = 3600) {
        const expiresIn = Math.min(7 * 24 * 3600, Math.max(60, Math.floor(expiresInSeconds)))
        return presignS3Get(
          client,
          new GetObjectCommand({ Bucket: bucket, Key: storageKey }),
          { expiresIn },
        )
      },
    }
  }

  const root = path.resolve(config.uploadDir)
  const resolveLocalPath = (storageKey: string) => {
    const absolutePath = path.resolve(root, storageKey)
    if (!absolutePath.startsWith(root + path.sep)) {
      throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
    }
    return absolutePath
  }

  return {
    async put(storageKey, body) {
      const absolutePath = resolveLocalPath(storageKey)
      await mkdir(path.dirname(absolutePath), { recursive: true })
      await writeFile(absolutePath, body)
    },
    async open(storageKey) {
      const absolutePath = resolveLocalPath(storageKey)
      try {
        await stat(absolutePath)
      } catch {
        throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
      }
      return createReadStream(absolutePath)
    },
    async remove(storageKey) {
      await unlink(resolveLocalPath(storageKey)).catch(() => undefined)
    },
    async getSignedUrl(storageKey, expiresInSeconds = 3600) {
      const expires = Math.floor(Date.now() / 1000) + Math.min(7 * 24 * 3600, Math.max(60, Math.floor(expiresInSeconds)))
      const signature = signLocalMediaKey(localMediaSecret(config), storageKey, expires)
      const params = new URLSearchParams({ key: storageKey, expires: String(expires), sig: signature })
      return `${config.ads.oauthBaseUrl}/api/mobile/ads/media-public?${params.toString()}`
    },
  }
}
