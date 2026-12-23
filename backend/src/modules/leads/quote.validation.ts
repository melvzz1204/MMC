import { LEAD_SOURCE_OPTIONS, SERVICE_IDS } from '@mmc/shared'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_PATTERN = /^[0-9+().\-\s]+$/
const SOURCE_VALUES = LEAD_SOURCE_OPTIONS.map((option) => option.value) as string[]

function cleanString(value: unknown, maxLength = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : ''
}

export interface QuoteValidationResult {
  valid: boolean
  errors: Record<string, string>
  data: Record<string, any> | null
  honeypot: boolean
}

export function validateQuoteRequest(input: unknown): QuoteValidationResult {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return {
      valid: false,
      errors: { form: 'Request body must be a JSON object.' },
      data: null,
      honeypot: false,
    }
  }

  const body = input as Record<string, unknown>
  const honeypot = cleanString(body.website).length > 0
  const fullName = cleanString(body.fullName, 200)
  const email = cleanString(body.email, 200)
  const phone = cleanString(body.phone, 50)
  const serviceId = cleanString(body.serviceId, 60)
  const location = cleanString(body.location, 200)
  const message = cleanString(body.message, 4000)
  const source = cleanString(body.source, 40) || 'website'
  const errors: Record<string, string> = {}

  if (fullName.length < 2 || fullName.length > 80) {
    errors.fullName = 'Enter your full name (2–80 characters).'
  }

  if (email.length > 120 || !EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter a valid email address.'
  }

  const digitCount = (phone.match(/\d/g) ?? []).length
  if (
    phone.length < 7 ||
    phone.length > 20 ||
    digitCount < 7 ||
    digitCount > 15 ||
    !PHONE_PATTERN.test(phone)
  ) {
    errors.phone = 'Enter a valid phone number (7–15 digits).'
  }

  if (!(SERVICE_IDS as readonly string[]).includes(serviceId)) {
    errors.serviceId = 'Choose a valid service.'
  }

  if (location.length < 2 || location.length > 120) {
    errors.location = 'Enter the project location (2–120 characters).'
  }

  if (message.length < 10) {
    errors.message = 'Tell us a little more about the project (at least 10 characters).'
  } else if (message.length > 2000) {
    errors.message = 'Please keep your message under 2,000 characters.'
  }

  if (body.consent !== true) {
    errors.consent = 'Please agree to be contacted about this inquiry.'
  }

  if (source !== 'website' && !SOURCE_VALUES.includes(source)) {
    errors.source = 'Choose a valid source.'
  }

  const valid = Object.keys(errors).length === 0

  return {
    valid,
    errors,
    honeypot,
    data: valid
      ? {
          fullName,
          email,
          phone,
          serviceId,
          location,
          message,
          consent: true,
          source,
          utmSource: cleanString(body.utmSource, 120),
          utmMedium: cleanString(body.utmMedium, 120),
          utmCampaign: cleanString(body.utmCampaign, 120),
          utmTerm: cleanString(body.utmTerm, 120),
          utmContent: cleanString(body.utmContent, 120),
          referrer: cleanString(body.referrer, 400),
          landingPath: cleanString(body.landingPath, 200),
        }
      : null,
  }
}
