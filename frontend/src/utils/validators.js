export const SERVICE_IDS = [
  'design-build',
  'renovation',
  'fit-out',
  'engineering-inspection',
  'supervision-management',
  'quantity-survey',
  'not-sure',
]

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const PHONE_PATTERN = /^[0-9+().\-\s]+$/

export function validateQuoteForm(values = {}) {
  const errors = {}
  const fullName = String(values.fullName ?? '').trim()
  const email = String(values.email ?? '').trim()
  const phone = String(values.phone ?? '').trim()
  const serviceId = String(values.serviceId ?? '').trim()
  const location = String(values.location ?? '').trim()
  const message = String(values.message ?? '').trim()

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

  if (!SERVICE_IDS.includes(serviceId)) {
    errors.serviceId = 'Choose the service you need.'
  }

  if (location.length < 2 || location.length > 120) {
    errors.location = 'Enter the project location (2–120 characters).'
  }

  if (message.length < 10) {
    errors.message = 'Tell us a little more about the project (at least 10 characters).'
  } else if (message.length > 2000) {
    errors.message = 'Please keep your message under 2,000 characters.'
  }

  if (values.consent !== true) {
    errors.consent = 'Please agree to be contacted about your inquiry.'
  }

  return errors
}

export function validateField(field, values) {
  return validateQuoteForm(values)[field]
}
