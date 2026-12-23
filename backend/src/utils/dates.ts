import { AppError } from './AppError'

export function parseDate(value: unknown, field = 'date'): Date | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = value instanceof Date ? value : new Date(String(value))
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(`Enter a valid ${field}.`, {
      status: 400,
      code: 'VALIDATION_ERROR',
      fields: { [field]: 'Enter a valid date.' },
    })
  }
  return parsed
}

export function startOfManilaDay(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!match) {
    const parsed = new Date(value)
    if (Number.isNaN(parsed.getTime())) throw new AppError('Invalid date filter.', { status: 400, code: 'VALIDATION_ERROR' })
    return parsed
  }
  return new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00+08:00`)
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

export function parsePagination(query: Record<string, unknown>, defaultLimit = 25) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? '1'), 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(String(query.limit ?? defaultLimit), 10) || defaultLimit))
  return { page, limit, skip: (page - 1) * limit }
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function parseStringQuery(value: unknown, maxLength = 200): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}
