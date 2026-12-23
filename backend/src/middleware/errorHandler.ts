import type { ErrorRequestHandler } from 'express'
import { ZodError } from 'zod'
import { AppError } from '../utils/AppError'

function zodFields(error: ZodError): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : 'form'
    if (!fields[key]) fields[key] = issue.message
  }
  return fields
}

export function errorHandler(logger: Pick<Console, 'error'> = console): ErrorRequestHandler {
  return function handleError(error: any, _req, res, next) {
    if (res.headersSent) return next(error)

    if (error instanceof ZodError) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please check the highlighted fields.',
          fields: zodFields(error),
        },
      })
    }

    if (error instanceof AppError) {
      const payload: any = {
        success: false,
        error: { code: error.code, message: error.message },
      }
      if (error.fields && Object.keys(error.fields).length > 0) {
        payload.error.fields = error.fields
      }
      return res.status(error.status).json(payload)
    }

    if (error?.code === 11000) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'That record already exists or was changed by another request.',
        },
      })
    }

    if (error?.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'One of the provided values is invalid.' },
      })
    }

    if (error?.name === 'ValidationError' && error?.errors) {
      const fields: Record<string, string> = {}
      for (const [key, value] of Object.entries<any>(error.errors)) {
        fields[key] = value?.message ?? 'Invalid value.'
      }
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Please check the highlighted fields.', fields },
      })
    }

    if (error?.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({
        success: false,
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'That file is larger than the upload limit.',
          fields: { file: 'File is too large.' },
        },
      })
    }

    if (error?.code === 'LIMIT_UNEXPECTED_FILE' || error?.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'UPLOAD_INVALID',
          message: 'Upload one file at a time using the file field.',
        },
      })
    }

    if (error?.type === 'entity.parse.failed') {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_JSON', message: 'Request body must be valid JSON.' },
      })
    }

    if (error?.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' },
      })
    }

    logger.error('Unhandled API error', { name: error?.name, message: error?.message })
    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Something went wrong. Please try again or contact support.',
      },
    })
  }
}
