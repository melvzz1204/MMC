import { describe, expect, it } from 'vitest'
import { validateQuoteForm } from './validators'

const validValues = {
  fullName: 'Maria Santos',
  email: 'maria@example.com',
  phone: '0921 780 1834',
  serviceId: 'design-build',
  location: 'Quezon City',
  message: 'We are planning a two-storey renovation and would like a quote.',
  consent: true,
  website: '',
}

describe('validateQuoteForm', () => {
  it('accepts a complete, valid request', () => {
    expect(validateQuoteForm(validValues)).toEqual({})
  })

  it('accepts the not-sure service option', () => {
    expect(validateQuoteForm({ ...validValues, serviceId: 'not-sure' })).toEqual({})
  })

  it('requires every mandatory field', () => {
    const errors = validateQuoteForm({})
    expect(Object.keys(errors).sort()).toEqual([
      'consent',
      'email',
      'fullName',
      'location',
      'message',
      'phone',
      'serviceId',
    ])
  })

  it('rejects invalid contact values', () => {
    const errors = validateQuoteForm({
      ...validValues,
      fullName: 'A',
      email: 'not-an-email',
      phone: '12345',
    })
    expect(errors.fullName).toBeDefined()
    expect(errors.email).toBeDefined()
    expect(errors.phone).toBeDefined()
  })

  it('rejects an unknown service', () => {
    expect(validateQuoteForm({ ...validValues, serviceId: 'plumbing' }).serviceId).toBeDefined()
  })

  it('enforces message length limits', () => {
    expect(validateQuoteForm({ ...validValues, message: 'too short' }).message).toBeDefined()
    expect(validateQuoteForm({ ...validValues, message: 'x'.repeat(2001) }).message).toBeDefined()
  })

  it('requires explicit consent', () => {
    expect(validateQuoteForm({ ...validValues, consent: false }).consent).toBeDefined()
  })

  it('trims whitespace before checking lengths', () => {
    expect(validateQuoteForm({ ...validValues, fullName: '  A  ' }).fullName).toBeDefined()
    expect(validateQuoteForm({ ...validValues, fullName: '  Maria Santos  ' })).toEqual({})
  })
})
