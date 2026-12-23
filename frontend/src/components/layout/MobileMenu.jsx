import { useRef } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Phone, X } from 'lucide-react'
import { navLinks } from '../../data/navigation'
import { company } from '../../data/company'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useScrollLock } from '../../hooks/useScrollLock'
import { trackCtaClick, trackOutboundClick } from '../../utils/analytics'
import { EASE_OUT } from '../../utils/motion'
import Button from '../ui/Button'
import Logo from '../ui/Logo'

export default function MobileMenu({ open, onClose }) {
  const panelRef = useRef(null)
  const closeButtonRef = useRef(null)
  const reduceMotion = useReducedMotion()

  useScrollLock(open)
  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    initialFocusRef: closeButtonRef,
  })

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          id="mobile-navigation"
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label="Site navigation"
          tabIndex={-1}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.01 : 0.22, ease: EASE_OUT }}
          className="fixed inset-0 z-[70] flex flex-col overflow-y-auto bg-ink text-white lg:hidden"
        >
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-blueprint opacity-50" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-1/3 h-72 w-72 rounded-full bg-blue/30 blur-3xl"
          />

          <div className="relative flex h-[4.75rem] shrink-0 items-center justify-between border-b border-white/10 px-5 sm:px-8">
            <Logo onClick={onClose} />
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="grid h-11 w-11 place-items-center rounded-lg border border-white/20 bg-white/[0.04] text-white transition hover:border-gold hover:text-gold"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <div className="relative flex flex-1 flex-col px-5 py-8 sm:px-8 sm:py-10">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.24em] text-gold">
              Menu
            </p>
            <nav aria-label="Mobile primary" className="mt-4">
              <ul className="divide-y divide-white/10 border-y border-white/10">
                {navLinks.map((link, index) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      onClick={onClose}
                      className="group flex min-h-16 items-center justify-between gap-4 py-4 font-display text-4xl font-bold uppercase leading-none text-white transition-colors hover:text-gold sm:text-5xl"
                    >
                      <span className="flex items-baseline gap-4">
                        <span className="font-sans text-[0.65rem] font-semibold tracking-[0.2em] text-gold">
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        {link.label}
                      </span>
                      <ArrowUpRight
                        className="h-5 w-5 shrink-0 text-white/40 transition-all duration-300 group-hover:-translate-y-1 group-hover:translate-x-1 group-hover:text-gold motion-reduce:transform-none"
                        aria-hidden="true"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button
                href="#contact"
                onClick={() => {
                  trackCtaClick('mobile_get_a_quote')
                  onClose()
                }}
                size="lg"
                icon={ArrowRight}
                className="w-full sm:w-auto"
              >
                Get a Quote
              </Button>
              <Button
                href={company.contact.mobile.href}
                onClick={() => trackOutboundClick('mobile_call')}
                variant="secondary"
                size="lg"
                icon={Phone}
                iconPosition="left"
                className="w-full sm:w-auto"
              >
                {company.contact.mobile.label}
              </Button>
            </div>

            <div className="mt-auto pt-10 text-sm leading-relaxed text-white/60">
              <p>
                Email:{' '}
                <a
                  href={company.contact.email.href}
                  className="text-white/85 underline decoration-white/25 underline-offset-4 transition hover:text-gold"
                >
                  {company.contact.email.label}
                </a>
              </p>
              <p className="mt-1.5">Serving {company.serviceArea}</p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
