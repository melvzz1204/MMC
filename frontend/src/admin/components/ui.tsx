import {
  useEffect,
  useRef,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, LoaderCircle, X } from 'lucide-react'

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(' ')
}

const buttonBase =
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-[0.78rem] font-bold uppercase tracking-[0.09em] transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-55'

const buttonVariants: Record<string, string> = {
  primary: 'bg-gold text-ink hover:bg-gold-soft',
  navy: 'bg-ink text-white hover:bg-navy',
  outline: 'border border-line bg-white text-ink hover:border-blue/40 hover:bg-blue/5 hover:text-blue',
  ghost: 'bg-transparent text-steel hover:bg-mist/70 hover:text-ink',
  danger: 'border border-[#f0b4ae] bg-[#fff6f5] text-[#9a241a] hover:bg-[#fde8e6]',
}

export function buttonClass(variant: keyof typeof buttonVariants = 'primary', className = '') {
  return cn(buttonBase, buttonVariants[variant], className)
}

export function Button({
  variant = 'primary',
  className,
  children,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof buttonVariants }) {
  return (
    <button type={type} className={buttonClass(variant, className)} {...props}>
      {children}
    </button>
  )
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <section className={cn('rounded-xl border border-line bg-white shadow-card', className)}>{children}</section>
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow?: string
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        {eyebrow && (
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-blue">{eyebrow}</p>
        )}
        <h1 className="mt-1 font-display text-4xl font-extrabold uppercase leading-none text-ink sm:text-5xl">
          {title}
        </h1>
        {description && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-steel">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

const badgeTones: Record<string, string> = {
  neutral: 'border-ink/10 bg-canvas text-steel',
  blue: 'border-blue/15 bg-blue/10 text-blue-deep',
  green: 'border-emerald-600/20 bg-emerald-50 text-emerald-800',
  gold: 'border-gold/50 bg-gold/25 text-ink',
  red: 'border-red-600/20 bg-red-50 text-red-800',
  navy: 'border-ink bg-ink text-white',
}

export function Badge({
  tone = 'neutral',
  children,
  className = '',
}: {
  tone?: keyof typeof badgeTones
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.62rem] font-bold uppercase tracking-[0.1em] whitespace-nowrap',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Field({
  id,
  label,
  error,
  hint,
  required,
  className = '',
  children,
}: {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-[0.68rem] font-bold uppercase tracking-[0.12em] text-ink">
        {label}
        {required && <span className="ml-1 text-[#b42318]">*</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1 text-xs leading-relaxed text-steel">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs font-medium leading-relaxed text-[#b42318]">
          {error}
        </p>
      )}
    </div>
  )
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 rounded-xl border border-line bg-white p-10 text-sm text-steel">
      <LoaderCircle className="h-5 w-5 animate-spin text-blue" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-[#f0b4ae] bg-[#fff6f5] p-5 text-sm text-[#7a1b12]">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="leading-relaxed">{message}</p>
      </div>
      {onRetry && (
        <Button variant="outline" onClick={onRetry} className="border-[#f0b4ae]">
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line bg-white/70 px-6 py-10 text-center">
      <p className="font-display text-2xl font-bold uppercase text-ink">{title}</p>
      {description && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-steel">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function Modal({
  open,
  title,
  description,
  onClose,
  children,
  size = 'md',
}: {
  open: boolean
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open) return undefined
    const previousActive = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const bodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const panel = panelRef.current
    const focusables = () =>
      panel
        ? Array.from(
            panel.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((element) => element.getClientRects().length > 0)
        : []
    const frame = requestAnimationFrame(() => {
      const first = focusables()[0]
      ;(first ?? panel)?.focus({ preventScroll: true })
    })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab') return
      const list = focusables()
      if (list.length === 0) {
        event.preventDefault()
        panel?.focus()
        return
      }
      const first = list[0]
      const last = list[list.length - 1]
      if (event.shiftKey && (document.activeElement === first || !panel?.contains(document.activeElement))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (document.activeElement === last || !panel?.contains(document.activeElement))) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = bodyOverflow
      if (previousActive?.isConnected) previousActive.focus({ preventScroll: true })
    }
  }, [open])

  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }

  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto p-4 sm:items-center sm:p-6">
      <div
        className="fixed inset-0 bg-ink/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        tabIndex={-1}
        className={cn(
          'relative z-10 my-auto w-full rounded-2xl border border-line bg-white shadow-lift outline-none',
          widths[size],
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <h2 id="modal-title" className="font-display text-2xl font-extrabold uppercase leading-none text-ink">
              {title}
            </h2>
            {description && <p className="mt-1.5 text-sm leading-relaxed text-steel">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line text-steel hover:border-blue/40 hover:text-blue"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="px-5 py-5 sm:px-6">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function Notice({
  tone = 'blue',
  children,
}: {
  tone?: 'blue' | 'gold' | 'red' | 'green'
  children: ReactNode
}) {
  const tones = {
    blue: 'border-blue/15 bg-blue/5 text-blue-deep',
    gold: 'border-gold/50 bg-gold/15 text-ink',
    red: 'border-[#f0b4ae] bg-[#fff6f5] text-[#7a1b12]',
    green: 'border-emerald-600/20 bg-emerald-50 text-emerald-900',
  }
  return <div className={cn('rounded-lg border px-4 py-3 text-sm leading-relaxed', tones[tone])}>{children}</div>
}
