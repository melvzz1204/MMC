import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  LoaderCircle,
  RotateCcw,
  Send,
} from 'lucide-react'
import { serviceOptions } from '../../data/services'
import { company } from '../../data/company'
import { trackQuoteSubmit } from '../../utils/analytics'
import { submitQuote } from '../../services/quoteApi'
import { validateField, validateQuoteForm } from '../../utils/validators'
import Button from '../ui/Button'
import FormField from './FormField'

const INITIAL_VALUES = {
  fullName: '',
  email: '',
  phone: '',
  location: '',
  message: '',
  source: '',
  consent: false,
  website: '',
}

const SOURCE_OPTIONS = [
  { value: 'google', label: 'Google / search' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'referral', label: 'Referral' },
  { value: 'returning_client', label: 'Returning client' },
  { value: 'walk_in', label: 'Walk-in / phone' },
  { value: 'other', label: 'Other' },
]

function attributionFromPage(selectedSource) {
  const params = new URLSearchParams(window.location.search)
  const value = (name) => params.get(name)?.trim().slice(0, 120) || ''
  return {
    source: selectedSource || 'website',
    utmSource: value('utm_source'),
    utmMedium: value('utm_medium'),
    utmCampaign: value('utm_campaign'),
    utmTerm: value('utm_term'),
    utmContent: value('utm_content'),
    referrer: (document.referrer || '').slice(0, 400),
    landingPath: window.location.pathname.slice(0, 200),
  }
}

const FIELD_ORDER = [
  'fullName',
  'email',
  'phone',
  'serviceId',
  'location',
  'message',
  'consent',
]

export default function QuoteForm({ serviceId = '', onServiceChange }) {
  const [values, setValues] = useState(INITIAL_VALUES)
  const [errors, setErrors] = useState({})
  const [status, setStatus] = useState('idle')
  const [failure, setFailure] = useState(null)
  const [submittedName, setSubmittedName] = useState('')
  const [reference, setReference] = useState('')

  const formRef = useRef(null)
  const successRef = useRef(null)
  const submitting = status === 'submitting'

  const formValues = { ...values, serviceId }
  const serviceError = serviceId ? undefined : errors.serviceId

  useEffect(() => {
    if (status !== 'success') return undefined
    const frame = requestAnimationFrame(() => successRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [status])

  function clearError(field) {
    setErrors((previous) => {
      if (!previous[field]) return previous
      const next = { ...previous }
      delete next[field]
      return next
    })
  }

  function handleChange(field) {
    return (event) => {
      const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value
      setValues((previous) => ({ ...previous, [field]: value }))
      clearError(field)
    }
  }

  function handleBlur(field) {
    return () => {
      const message = validateField(field, formValues)
      setErrors((previous) => {
        const next = { ...previous }
        if (message) next[field] = message
        else delete next[field]
        return next
      })
    }
  }

  function handleServiceChange(event) {
    onServiceChange?.(event.target.value)
    clearError('serviceId')
  }

  function focusFirstError(fieldErrors) {
    const firstField = FIELD_ORDER.find((field) => fieldErrors[field])
    if (!firstField) return
    const element = formRef.current?.elements.namedItem(firstField)
    if (element instanceof HTMLElement) {
      element.focus()
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    setFailure(null)
    const nextErrors = validateQuoteForm(formValues)
    setErrors(nextErrors)

    if (Object.keys(nextErrors).length > 0) {
      setFailure({
        message: 'Please review the highlighted fields and try again.',
        showContact: false,
      })
      focusFirstError(nextErrors)
      return
    }

    setStatus('submitting')

    try {
      const data = await submitQuote({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        serviceId,
        location: values.location.trim(),
        message: values.message.trim(),
        consent: values.consent,
        website: values.website,
        ...attributionFromPage(values.source),
      })

      trackQuoteSubmit(serviceId || 'quote_form')
      const firstName = values.fullName.trim().split(/\s+/)[0]
      setSubmittedName(firstName)
      setReference(typeof data.id === 'string' ? data.id.slice(0, 8).toUpperCase() : '')
      setValues(INITIAL_VALUES)
      setErrors({})
      onServiceChange?.('')
      setStatus('success')
    } catch (error) {
      if (error?.fields && Object.keys(error.fields).length > 0) {
        setErrors(error.fields)
        setFailure({
          message: error.message || 'Please review the highlighted fields and try again.',
          showContact: false,
        })
        setStatus('idle')
        focusFirstError(error.fields)
        return
      }

      setFailure({
        message:
          error?.message ||
          'Something went wrong while sending your request. Please call or email us directly.',
        showContact: true,
      })
      setStatus('idle')
    }
  }

  function handleReset() {
    setValues(INITIAL_VALUES)
    setErrors({})
    setFailure(null)
    setSubmittedName('')
    setReference('')
    onServiceChange?.('')
    setStatus('idle')
    requestAnimationFrame(() => {
      formRef.current?.elements.namedItem('fullName')?.focus()
    })
  }

  if (status === 'success') {
    return (
      <div
        ref={successRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className="on-light flex min-h-full flex-col justify-center rounded-2xl bg-white p-6 shadow-lift outline-none sm:p-8 lg:p-10"
      >
        <span className="grid h-14 w-14 place-items-center rounded-full bg-blue/10 text-blue">
          <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
        </span>
        <p className="mt-6 text-[0.72rem] font-bold uppercase tracking-[0.22em] text-blue">
          Request received
        </p>
        <h3 className="mt-3 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-5xl">
          Thank you{submittedName ? `, ${submittedName}` : ''}.
        </h3>
        <p className="mt-4 max-w-md text-base leading-relaxed text-steel">
          Your quote request has been received. We’ll be in touch soon.
        </p>
        {reference && (
          <p className="mt-5 inline-flex w-fit items-center gap-2 rounded-md border border-ink/10 bg-paper px-3 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink">
            Reference <span className="text-blue">{reference}</span>
          </p>
        )}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Button variant="navy" icon={RotateCcw} iconPosition="left" onClick={handleReset}>
            Send Another Request
          </Button>
          <Button variant="outline" href={company.contact.mobile.href}>
            Call {company.contact.mobile.label}
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form
      ref={formRef}
      onSubmit={handleSubmit}
      noValidate
      aria-busy={submitting}
      aria-label="Quote request form"
      className="on-light relative rounded-2xl bg-white p-6 shadow-lift sm:p-8 lg:p-10"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.22em] text-blue">
            Request a Quote
          </p>
          <h3 className="mt-2 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-[2.6rem]">
            Tell us about your project.
          </h3>
        </div>
        <span className="hidden rounded-md border border-ink/10 bg-paper px-3 py-2 text-[0.65rem] font-semibold uppercase tracking-[0.14em] text-steel sm:inline-flex">
          No obligation
        </span>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-steel">
        Fields marked with <span className="font-bold text-[#b42318]">*</span> are required.
      </p>

      {failure && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-lg border border-[#f0b4ae] bg-[#fff6f5] p-4 text-sm text-[#7a1b12]"
        >
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#b42318]" aria-hidden="true" />
          <div>
            <p className="font-semibold leading-relaxed">{failure.message}</p>
            {failure.showContact && (
              <p className="mt-1.5 leading-relaxed">
                Call{' '}
                <a
                  href={company.contact.mobile.href}
                  className="font-semibold text-blue underline underline-offset-2"
                >
                  {company.contact.mobile.label}
                </a>{' '}
                or email{' '}
                <a
                  href={company.contact.email.href}
                  className="font-semibold text-blue underline underline-offset-2"
                >
                  {company.contact.email.label}
                </a>
                .
              </p>
            )}
          </div>
        </div>
      )}

      <div className="mt-7 grid gap-x-5 gap-y-5 sm:grid-cols-2">
        <FormField id="fullName" label="Full name" error={errors.fullName} required>
          <input
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            className="field-input"
            placeholder="Juan Dela Cruz"
            value={values.fullName}
            onChange={handleChange('fullName')}
            onBlur={handleBlur('fullName')}
            aria-required="true"
            aria-invalid={Boolean(errors.fullName)}
            aria-describedby={errors.fullName ? 'fullName-error' : undefined}
          />
        </FormField>

        <FormField id="phone" label="Mobile number" error={errors.phone} required>
          <input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            className="field-input"
            placeholder="0921 780 1834"
            value={values.phone}
            onChange={handleChange('phone')}
            onBlur={handleBlur('phone')}
            aria-required="true"
            aria-invalid={Boolean(errors.phone)}
            aria-describedby={errors.phone ? 'phone-error' : undefined}
          />
        </FormField>

        <FormField
          id="email"
          label="Email address"
          error={errors.email}
          required
          className="sm:col-span-2"
        >
          <input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            className="field-input"
            placeholder="you@company.com"
            value={values.email}
            onChange={handleChange('email')}
            onBlur={handleBlur('email')}
            aria-required="true"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'email-error' : undefined}
          />
        </FormField>

        <FormField
          id="serviceId"
          label="Service needed"
          error={serviceError}
          required
          className="sm:col-span-2"
        >
          <div className="relative">
            <select
              id="serviceId"
              name="serviceId"
              className="field-input appearance-none pr-10"
              value={serviceId}
              onChange={handleServiceChange}
              onBlur={handleBlur('serviceId')}
              aria-required="true"
              aria-invalid={Boolean(serviceError)}
              aria-describedby={serviceError ? 'serviceId-error' : undefined}
            >
              <option value="" disabled>
                Select a service
              </option>
              {serviceOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-steel"
              aria-hidden="true"
            />
          </div>
        </FormField>

        <FormField id="location" label="Project location" error={errors.location} required>
          <input
            id="location"
            name="location"
            type="text"
            autoComplete="address-level2"
            className="field-input"
            placeholder="City / barangay / development name"
            value={values.location}
            onChange={handleChange('location')}
            onBlur={handleBlur('location')}
            aria-required="true"
            aria-invalid={Boolean(errors.location)}
            aria-describedby={errors.location ? 'location-error' : undefined}
          />
        </FormField>

        <FormField
          id="source"
          label="How did you hear about us? (optional)"
          error={errors.source}
        >
          <div className="relative">
            <select
              id="source"
              name="source"
              className="field-input appearance-none pr-10"
              value={values.source}
              onChange={handleChange('source')}
            >
              <option value="">Select (optional)</option>
              {SOURCE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-steel"
              aria-hidden="true"
            />
          </div>
        </FormField>

        <FormField
          id="message"
          label="Project details"
          error={errors.message}
          required
          className="sm:col-span-2"
        >
          <textarea
            id="message"
            name="message"
            rows={5}
            className="field-input min-h-32 resize-y"
            placeholder="Scope of work, target timeline, and anything else we should know."
            value={values.message}
            onChange={handleChange('message')}
            onBlur={handleBlur('message')}
            aria-required="true"
            aria-invalid={Boolean(errors.message)}
            aria-describedby={errors.message ? 'message-error' : undefined}
          />
        </FormField>
      </div>

      <div className="mt-6">
        <label htmlFor="consent" className="flex items-start gap-3 text-sm leading-relaxed text-steel">
          <input
            id="consent"
            name="consent"
            type="checkbox"
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-ink/25"
            checked={values.consent}
            onChange={handleChange('consent')}
            onBlur={handleBlur('consent')}
            aria-required="true"
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={errors.consent ? 'consent-error' : undefined}
          />
          <span>
            I agree to be contacted about this inquiry.{' '}
            <span className="font-bold text-[#b42318]" aria-hidden="true">
              *
            </span>
          </span>
        </label>
        {errors.consent && (
          <p
            id="consent-error"
            className="mt-1.5 flex items-start gap-1.5 text-[0.82rem] font-medium leading-snug text-[#b42318]"
          >
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errors.consent}</span>
          </p>
        )}
      </div>

      <div className="absolute -left-[9999px] top-auto h-px w-px overflow-hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input
          id="website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={handleChange('website')}
        />
      </div>

      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="submit"
          size="lg"
          icon={submitting ? LoaderCircle : Send}
          iconClassName={submitting ? 'animate-spin motion-reduce:animate-none' : undefined}
          disabled={submitting}
        >
          {submitting ? 'Sending Request…' : 'Send Quote Request'}
        </Button>
        <p className="text-xs leading-relaxed text-steel">
          Your details are used only to respond to this inquiry.
        </p>
      </div>
    </form>
  )
}
