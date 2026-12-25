import { Platform } from 'react-native'

const defaultHost = Platform.OS === 'android' ? 'http://10.0.2.2:5050' : 'http://localhost:5050'
const apiRoot = (process.env.EXPO_PUBLIC_API_URL || `${defaultHost}/api`).replace(/\/+$/, '')

export const API_BASE_URL = `${apiRoot}/mobile`
export const WS_BASE_URL = API_BASE_URL.replace(/^http/i, (scheme) => (scheme.toLowerCase() === 'https' ? 'wss' : 'ws'))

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

interface ApiRequestOptions {
  method?: string
  body?: unknown
  auth?: boolean
}

let accessToken: string | null = null
let refreshToken: string | null = null
let refreshHandler: (() => Promise<boolean>) | null = null
let unauthorizedHandler: (() => void) | null = null
let refreshPromise: Promise<boolean> | null = null

export function setApiSession(next: {
  accessToken: string | null
  refreshToken: string | null
}) {
  accessToken = next.accessToken
  refreshToken = next.refreshToken
}

export function setRefreshHandler(handler: (() => Promise<boolean>) | null) {
  refreshHandler = handler
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  unauthorizedHandler = handler
}

async function runRefresh(): Promise<boolean> {
  if (!refreshHandler || !refreshToken) return false
  if (!refreshPromise) {
    refreshPromise = refreshHandler()
      .catch(() => false)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

async function request<T>(
  path: string,
  options: ApiRequestOptions,
  allowRetry: boolean,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.auth !== false && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  let body: any
  if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
    body = options.body
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
    })
  } catch {
    throw new ApiError('Cannot connect to the server. Please check your internet connection.', {
      code: 'NETWORK_ERROR',
    })
  }

  let payload: any = null
  try {
    payload = await response.json()
  } catch {
    payload = null
  }

  if (!response.ok) {
    if (response.status === 401 && options.auth !== false) {
      if (allowRetry && refreshToken) {
        const refreshed = await runRefresh()
        if (refreshed) return request<T>(path, options, false)
      }
      unauthorizedHandler?.()
    }
    throw new ApiError(payload?.error?.message ?? `Request failed (${response.status}).`, {
      status: response.status,
      code: payload?.error?.code ?? 'REQUEST_FAILED',
      fields: payload?.error?.fields ?? {},
    })
  }

  return (payload?.data ?? {}) as T
}

export function apiFetch<T = any>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  return request<T>(path, options, true)
}
