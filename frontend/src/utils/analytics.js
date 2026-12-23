const CONSENT_KEY = 'mmc_cookie_consent_v1'
const VISITOR_KEY = 'mmc_analytics_visitor_id'
const SESSION_KEY = 'mmc_analytics_session_id'

export const CONSENT_EVENT = 'mmc:consent-changed'

let lastPageView = { key: null, at: 0 }

function randomId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `anon-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function safeGet(storage, key) {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

function safeSet(storage, key, value) {
  try {
    storage.setItem(key, value)
  } catch {
    // Storage can be blocked by browser privacy settings.
  }
}

function safeRemove(storage, key) {
  try {
    storage.removeItem(key)
  } catch {
    // Ignore blocked storage.
  }
}

export function getCookieConsent() {
  const raw = safeGet(window.localStorage, CONSENT_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    return {
      analytics: parsed.analytics === true,
      decidedAt: typeof parsed.decidedAt === 'string' ? parsed.decidedAt : '',
      version: 1,
    }
  } catch {
    return null
  }
}

export function hasAnalyticsConsent() {
  return getCookieConsent()?.analytics === true
}

function clearAnalyticsIds() {
  safeRemove(window.localStorage, VISITOR_KEY)
  safeRemove(window.sessionStorage, SESSION_KEY)
  lastPageView = { key: null, at: 0 }
}

export function setCookieConsent(analytics) {
  const consent = {
    analytics: Boolean(analytics),
    decidedAt: new Date().toISOString(),
    version: 1,
  }
  safeSet(window.localStorage, CONSENT_KEY, JSON.stringify(consent))
  if (!consent.analytics) clearAnalyticsIds()
  window.dispatchEvent(new CustomEvent(CONSENT_EVENT, { detail: consent }))
  return consent
}

function getOrCreateId(storage, key) {
  const existing = safeGet(storage, key)
  if (existing) return existing
  const value = randomId()
  safeSet(storage, key, value)
  return value
}

function sendEvent(event) {
  if (!hasAnalyticsConsent() || typeof window === 'undefined') return
  const visitorId = getOrCreateId(window.localStorage, VISITOR_KEY)
  const sessionId = getOrCreateId(window.sessionStorage, SESSION_KEY)
  const payload = {
    path: window.location.pathname.slice(0, 200),
    label: '',
    referrerHost: '',
    referrerPath: '',
    utmSource: '',
    utmMedium: '',
    utmCampaign: '',
    ...event,
    visitorId,
    sessionId,
  }
  try {
    fetch('/api/analytics/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      keepalive: true,
      body: JSON.stringify(payload),
    }).catch(() => undefined)
  } catch {
    // Analytics must never interrupt the user's experience.
  }
}

function safeLabel(value) {
  return String(value ?? '').trim().slice(0, 80)
}

export function trackPageView() {
  if (!hasAnalyticsConsent() || typeof window === 'undefined') return
  const key = `${window.location.pathname}${window.location.search}`
  const now = Date.now()
  if (lastPageView.key === key && now - lastPageView.at < 1500) return
  lastPageView = { key, at: now }

  let referrerHost = ''
  let referrerPath = ''
  try {
    if (document.referrer) {
      const referrer = new URL(document.referrer)
      if (referrer.origin !== window.location.origin) {
        referrerHost = referrer.hostname.slice(0, 200)
        referrerPath = referrer.pathname.slice(0, 200)
      }
    }
  } catch {
    referrerHost = ''
  }

  const params = new URLSearchParams(window.location.search)
  sendEvent({
    name: 'page_view',
    path: window.location.pathname.slice(0, 200),
    referrerHost,
    referrerPath,
    utmSource: (params.get('utm_source') ?? '').trim().slice(0, 120),
    utmMedium: (params.get('utm_medium') ?? '').trim().slice(0, 120),
    utmCampaign: (params.get('utm_campaign') ?? '').trim().slice(0, 120),
  })
}

export function trackCtaClick(label) {
  sendEvent({ name: 'cta_click', label: safeLabel(label) })
}

export function trackQuoteSubmit(label = 'quote_form') {
  sendEvent({ name: 'quote_submit', label: safeLabel(label) })
}

export function trackOutboundClick(label) {
  sendEvent({ name: 'outbound_click', label: safeLabel(label) })
}
