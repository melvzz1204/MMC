import type { Request } from 'express'
import mongoose from 'mongoose'
import { AppError } from './AppError'

export function toObjectId(value: unknown, field = 'id'): mongoose.Types.ObjectId {
  if (typeof value !== 'string' || !/^[0-9a-fA-F]{24}$/.test(value)) {
    throw new AppError('The requested record was not found.', {
      status: 400,
      code: 'VALIDATION_ERROR',
      fields: { [field]: 'Invalid identifier.' },
    })
  }
  return new mongoose.Types.ObjectId(value)
}

export function idString(value: any): string | null {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value._id) return String(value._id)
  return String(value)
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName
}

export function clientIp(req: Request): string {
  return String(req.ip || req.socket.remoteAddress || '').slice(0, 80)
}
