export class AppError extends Error {
  status: number
  code: string
  fields?: Record<string, string>

  constructor(
    message: string,
    options: { status?: number; code?: string; fields?: Record<string, string> } = {},
  ) {
    super(message)
    this.name = 'AppError'
    this.status = options.status ?? 500
    this.code = options.code ?? 'INTERNAL_ERROR'
    if (options.fields) this.fields = options.fields
  }
}
