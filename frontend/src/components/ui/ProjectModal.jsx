import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, MapPin, X } from 'lucide-react'
import { useFocusTrap } from '../../hooks/useFocusTrap'
import { useScrollLock } from '../../hooks/useScrollLock'
import { trackCtaClick } from '../../utils/analytics'
import { EASE_OUT } from '../../utils/motion'
import Button from './Button'

export default function ProjectModal({ project, onClose }) {
  const panelRef = useRef(null)
  const closeButtonRef = useRef(null)
  const reduceMotion = useReducedMotion()
  const open = Boolean(project)

  useScrollLock(open)
  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    initialFocusRef: closeButtonRef,
  })

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {project && (
        <motion.div
          key="project-modal"
          className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6 lg:p-8"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0.01 : 0.22, ease: EASE_OUT }}
        >
          <div
            className="absolute inset-0 bg-ink/85 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-modal-title"
            tabIndex={-1}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 36, scale: reduceMotion ? 1 : 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : 24, scale: reduceMotion ? 1 : 0.985 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.32, ease: EASE_OUT }}
            className="on-light relative z-10 flex max-h-[92svh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-paper shadow-2xl outline-none sm:rounded-2xl lg:max-h-[88svh] lg:flex-row"
          >
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close project details"
              className="absolute right-3 top-3 z-30 grid h-11 w-11 place-items-center rounded-full bg-white text-ink shadow-[0_10px_30px_-10px_rgba(0,0,0,0.65)] transition hover:bg-gold"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            <div className="relative h-56 shrink-0 overflow-hidden bg-ink sm:h-72 lg:h-auto lg:w-[46%]">
              <img
                src={project.image}
                alt={project.alt}
                width={project.imageWidth}
                height={project.imageHeight}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink/65 to-transparent lg:hidden"
              />
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-6 sm:p-8 lg:p-10">
              <div className="lg:pr-10">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-blue">
                  {project.categoryLabel}
                </p>
                <h2
                  id="project-modal-title"
                  className="mt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] text-ink sm:text-5xl"
                >
                  {project.title}
                </h2>

                {project.ongoing && (
                  <p className="mt-4 inline-flex items-center gap-2 rounded-full bg-gold px-3 py-1.5 text-[0.62rem] font-bold uppercase tracking-[0.14em] text-ink">
                    <span className="h-1.5 w-1.5 rounded-full bg-ink" aria-hidden="true" />
                    Ongoing project
                  </p>
                )}

                <p className="mt-4 flex items-start gap-2 text-sm leading-relaxed text-steel">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-blue" aria-hidden="true" />
                  <span>{project.location}</span>
                </p>
              </div>

              <dl className="mt-6 space-y-5 border-t border-ink/10 pt-6">
                <div>
                  <dt className="text-[0.66rem] font-bold uppercase tracking-[0.18em] text-steel">
                    Scope of work
                  </dt>
                  <dd className="mt-2 text-base leading-relaxed text-ink/85">{project.scope}</dd>
                </div>
                <div>
                  <dt className="text-[0.66rem] font-bold uppercase tracking-[0.18em] text-steel">
                    Client / project partner
                  </dt>
                  <dd className="mt-2 text-sm font-medium leading-relaxed text-ink">
                    {project.client}
                  </dd>
                </div>
              </dl>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button
                  href="#contact"
                  onClick={() => {
                    trackCtaClick('project_modal_start_similar')
                    onClose()
                  }}
                  variant="navy"
                  size="sm"
                  icon={ArrowRight}
                >
                  Start Similar Project
                </Button>
                <Button variant="outline" size="sm" onClick={onClose}>
                  Back to Projects
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
