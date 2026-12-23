const API_BASE_URL = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '')

export class QuoteApiError extends Error {
  constructor(message, { status = 0, code = 'UNKNOWN_ERROR', fields = {} } = {}) {
    super(message)
    this.name = 'QuoteApiError'
    this.status = status
    this.code = code
    this.fields = fields
  }
}

export async function submitQuote(payload) {
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 15000)

  try {
    const response = await fetch(`${API_BASE_URL}/quotes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    let body = null
    try {
      body = await response.json()
    } catch {
      body = null
    }

    if (!response.ok) {
      const error = body?.error
      if (response.status === 400 && error?.fields) {
        throw new QuoteApiError(error.message || 'Please check the highlighted fields.', {
          status: response.status,
          code: error.code || 'VALIDATION_ERROR',
          fields: error.fields,
        })
      }

      if (response.status === 429) {
        throw new QuoteApiError(
          'Too many requests were sent from this connection. Please try again shortly, or call or email us directly.',
          { status: response.status, code: 'RATE_LIMITED' },
        )
      }

      throw new QuoteApiError(
        error?.message ||
          'Something went wrong while sending your request. Please call or email us directly.',
        {
          status: response.status,
          code: error?.code || 'REQUEST_FAILED',
        },
      )
    }

    return body?.data ?? {}
  } catch (error) {
    if (error instanceof QuoteApiError) throw error

    if (error?.name === 'AbortError') {
      throw new QuoteApiError(
        'The request timed out. Please try again, or call or email us directly.',
        { code: 'TIMEOUT' },
      )
    }

    throw new QuoteApiError(
      'We could not reach the server. Please check your connection, or call or email us directly.',
      { code: 'NETWORK_ERROR' },
    )
  } finally {
    clearTimeout(timeoutId)
  }
}
