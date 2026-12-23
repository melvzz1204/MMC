import { createReadStream } from 'node:fs'
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { Types } from 'mongoose'

const ObjectId = Types.ObjectId
type ObjectId = Types.ObjectId
import multer from 'multer'
import type { AppConfig } from '../../config/env'
import { Client, FileRecord, Lead } from '../../db/models'
import { getAccessibleProject, leadScopeFilter, clientScopeFilter } from '../../utils/access'
import { requirePermission } from '../../utils/access'
import { AppError } from '../../utils/AppError'
import { asyncHandler } from '../../utils/asyncHandler'
import { parseStringQuery } from '../../utils/dates'
import { recordAudit } from '../../services/audit.service'

const ALLOWED_TYPES: Record<string, { mime: string; label: string }> = {
  '.jpg': { mime: 'image/jpeg', label: 'JPEG image' },
  '.jpeg': { mime: 'image/jpeg', label: 'JPEG image' },
  '.png': { mime: 'image/png', label: 'PNG image' },
  '.webp': { mime: 'image/webp', label: 'WebP image' },
  '.gif': { mime: 'image/gif', label: 'GIF image' },
  '.pdf': { mime: 'application/pdf', label: 'PDF document' },
  '.doc': { mime: 'application/msword', label: 'Word document' },
  '.docx': {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    label: 'Word document',
  },
  '.xls': { mime: 'application/vnd.ms-excel', label: 'Excel spreadsheet' },
  '.xlsx': {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    label: 'Excel spreadsheet',
  },
  '.csv': { mime: 'text/csv', label: 'CSV file' },
  '.txt': { mime: 'text/plain', label: 'Text file' },
  '.zip': { mime: 'application/zip', label: 'ZIP archive' },
}

const ENTITY_TYPES = ['lead', 'client', 'project'] as const
type EntityType = (typeof ENTITY_TYPES)[number]

function safeOriginalName(name: string): string {
  const cleaned = Array.from(path.basename(name))
    .filter((character) => {
      const code = character.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
    .slice(0, 180)
  return cleaned || 'file'
}

export async function assertEntityAccess(auth: NonNullable<Express.Request['auth']>, entityType: EntityType, entityId: string) {
  if (!ObjectId.isValid(entityId)) {
    throw new AppError('The selected record was not found.', { status: 404, code: 'NOT_FOUND' })
  }
  if (entityType === 'lead') {
    const lead = await Lead.exists({ _id: entityId, ...leadScopeFilter(auth) })
    if (!lead) throw new AppError('Lead not found.', { status: 404, code: 'NOT_FOUND' })
  } else if (entityType === 'project') {
    const project = await getAccessibleProject(auth, entityId)
    if (!project) throw new AppError('Project not found.', { status: 404, code: 'NOT_FOUND' })
  } else if (entityType === 'client') {
    const client = await Client.exists({ _id: entityId, ...(await clientScopeFilter(auth)) })
    if (!client) throw new AppError('Client not found.', { status: 404, code: 'NOT_FOUND' })
  } else {
    throw new AppError('Invalid file target.', { status: 400, code: 'VALIDATION_ERROR' })
  }
}

export function createFileAdminRouter({ config }: { config: AppConfig }) {
  const router = Router()
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.uploadMaxBytes, files: 1 },
  })

  router.post(
    '/',
    upload.single('file'),
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'files.upload')
      const file = req.file
      if (!file) {
        throw new AppError('Choose a file to upload.', {
          status: 400,
          code: 'VALIDATION_ERROR',
          fields: { file: 'Choose a file to upload.' },
        })
      }
      const entityType = parseStringQuery(req.body?.entityType, 20) as EntityType
      const entityId = parseStringQuery(req.body?.entityId, 40)
      if (!ENTITY_TYPES.includes(entityType)) {
        throw new AppError('Invalid file target.', { status: 400, code: 'VALIDATION_ERROR' })
      }
      await assertEntityAccess(req.auth!, entityType, entityId)

      const originalName = safeOriginalName(file.originalname)
      const extension = path.extname(originalName).toLowerCase()
      const typeInfo = ALLOWED_TYPES[extension]
      if (!typeInfo) {
        throw new AppError('This file type is not allowed.', {
          status: 400,
          code: 'FILE_TYPE_NOT_ALLOWED',
          fields: { file: 'Upload an image, PDF, Office document, CSV, TXT, or ZIP file.' },
        })
      }
      if (!ObjectId.isValid(entityId)) {
        throw new AppError('The selected record was not found.', { status: 404, code: 'NOT_FOUND' })
      }

      const storageKey = `${randomUUID()}${extension}`
      await mkdir(config.uploadDir, { recursive: true })
      await writeFile(path.join(config.uploadDir, storageKey), file.buffer)

      const record = await FileRecord.create({
        entityType,
        entityId: new ObjectId(entityId),
        originalName,
        storageKey,
        mimeType: typeInfo.mime,
        size: file.size,
        uploadedBy: req.auth!.user.id,
        uploaderName: req.auth!.user.fullName,
      })

      await recordAudit({
        actor: req.auth!.user,
        action: 'file.upload',
        entityType,
        entityId,
        summary: `Uploaded ${originalName}.`,
        changes: { fileId: String(record._id), size: file.size, mimeType: typeInfo.mime },
      }).catch(() => undefined)

      res.status(201).json({
        success: true,
        data: {
          id: String(record._id),
          originalName: record.originalName,
          mimeType: record.mimeType,
          size: record.size,
          uploaderName: record.uploaderName,
          createdAt: record.createdAt,
        },
      })
    }),
  )

  router.get(
    '/:id/content',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'files.view')
      const record = ObjectId.isValid(String(req.params.id)) ? await FileRecord.findById(String(req.params.id)).lean() : null
      if (!record) throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
      await assertEntityAccess(req.auth!, record.entityType, String(record.entityId))

      const absolutePath = path.resolve(config.uploadDir, record.storageKey)
      const resolvedRoot = path.resolve(config.uploadDir)
      if (!absolutePath.startsWith(resolvedRoot + path.sep)) {
        throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
      }
      try {
        await stat(absolutePath)
      } catch {
        throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
      }

      const inline =
        req.query.inline === '1' && ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'].includes(record.mimeType)
      res.setHeader('Content-Type', record.mimeType)
      res.setHeader('Content-Length', String(record.size))
      res.setHeader('Cache-Control', 'private, no-store')
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader(
        'Content-Disposition',
        `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(record.originalName)}`,
      )
      createReadStream(absolutePath).pipe(res)
    }),
  )

  router.delete(
    '/:id',
    asyncHandler(async (req, res) => {
      requirePermission(req.auth!, 'files.upload')
      const record = ObjectId.isValid(String(req.params.id)) ? await FileRecord.findById(String(req.params.id)) : null
      if (!record) throw new AppError('File not found.', { status: 404, code: 'NOT_FOUND' })
      await assertEntityAccess(req.auth!, record.entityType, String(record.entityId))
      if (req.auth!.user.role === 'staff' && String(record.uploadedBy) !== req.auth!.user.id) {
        throw new AppError('You can only remove files you uploaded.', { status: 403, code: 'FORBIDDEN' })
      }
      await unlink(path.resolve(config.uploadDir, record.storageKey)).catch(() => undefined)
      await FileRecord.deleteOne({ _id: record._id })
      await recordAudit({
        actor: req.auth!.user,
        action: 'file.delete',
        entityType: record.entityType,
        entityId: String(record.entityId),
        summary: `Deleted ${record.originalName}.`,
      }).catch(() => undefined)
      res.json({ success: true, data: { message: 'File deleted.' } })
    }),
  )

  return router
}
