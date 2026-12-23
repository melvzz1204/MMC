let csrfToken = ''

export function setCsrfToken(token: string) {
  csrfToken = token
}

export class ApiError extends Error {
  status: number
  code: string
  fields: Record<string, string>

  constructor(
    message: string,
    options: { status?: number; code?: string; fields?: Record<string, string> } = {},
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status ?? 0
    this.code = options.code ?? 'ERROR'
    this.fields = options.fields ?? {}
  }
}

interface RequestOptions {
  method?: string
  body?: unknown
  isForm?: boolean
}

function notifyUnauthorized() {
  window.dispatchEvent(new CustomEvent('mmc:unauthorized'))
}

async function readJson(response: Response): Promise<any> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function apiFetch<T = any>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (method !== 'GET' && method !== 'HEAD' && csrfToken) headers['X-CSRF-Token'] = csrfToken

  let body: BodyInit | undefined
  if (options.body !== undefined) {
    if (options.isForm) {
      body = options.body as FormData
    } else {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(options.body)
    }
  }

  let response: Response
  try {
    response = await fetch(`/api/admin${path}`, {
      method,
      headers,
      body,
      credentials: 'same-origin',
    })
  } catch {
    throw new ApiError('Could not reach the server. Check your connection and try again.', {
      code: 'NETWORK_ERROR',
    })
  }

  const payload = await readJson(response)

  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized()
    throw new ApiError(payload?.error?.message ?? `Request failed (${response.status}).`, {
      status: response.status,
      code: payload?.error?.code ?? 'REQUEST_FAILED',
      fields: payload?.error?.fields ?? {},
    })
  }

  return (payload?.data ?? {}) as T
}

export async function downloadCsv(path: string, fallbackName: string) {
  const response = await fetch(`/api/admin${path}`, { credentials: 'same-origin' })
  if (!response.ok) {
    if (response.status === 401) notifyUnauthorized()
    const payload = await readJson(response)
    throw new ApiError(payload?.error?.message ?? 'Could not export the CSV file.', {
      status: response.status,
      code: payload?.error?.code,
    })
  }
  const blob = await response.blob()
  const disposition = response.headers.get('content-disposition') ?? ''
  const match = /filename="([^"]+)"/.exec(disposition)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = match?.[1] ?? fallbackName
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}
