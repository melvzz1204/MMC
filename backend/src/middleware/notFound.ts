import type { RequestHandler } from 'express'
import { AppError } from '../utils/AppError'

export function notFound(req: any, _res: any, next: any) {
  next(
    new AppError(`Route ${req.method} ${req.path} was not found.`, {
      status: 404,
      code: 'NOT_FOUND',
    }),
  )
}

export const notFoundHandler: RequestHandler = notFound
