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
import type { AppConfig } from '../config/env'
import { AppError } from '../utils/AppError'

export interface FileStorage {
  put: (storageKey: string, body: Buffer, contentType: string) => Promise<void>
  open: (storageKey: string) => Promise<Readable>
  remove: (storageKey: string) => Promise<void>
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
      await mkdir(root, { recursive: true })
      await writeFile(resolveLocalPath(storageKey), body)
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
  }
}
