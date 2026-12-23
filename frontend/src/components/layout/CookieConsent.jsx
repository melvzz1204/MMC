import { useState } from 'react'
import { Cookie } from 'lucide-react'
import { getCookieConsent, setCookieConsent, trackPageView } from '../../utils/analytics'

export default function CookieConsent() {
  const [visible, setVisible] = useState(() => !getCookieConsent())

  function acceptAll() {
    setCookieConsent(true)
    setVisible(false)
    trackPageView()
  }

  if (!visible) return null

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-3 bottom-3 z-[80] mx-auto max-w-4xl rounded-2xl border border-white/15 bg-ink p-4 text-white shadow-lift sm:bottom-5 sm:p-5"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <div className="flex items-start gap-3.5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-gold/20 text-gold">
            <Cookie className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-display text-2xl font-bold uppercase leading-none">
              We value your privacy.
            </p>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist/80">
              We use cookies and similar browser storage to remember your choice and, with your
              permission, first-party analytics to understand visits and button clicks so we can
              improve our website. No advertising cookies are used.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={acceptAll}
          className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-lg bg-gold px-6 text-[0.78rem] font-bold uppercase tracking-[0.14em] text-ink transition hover:bg-gold-soft"
        >
          Accept All
        </button>
      </div>
    </div>
  )
}
