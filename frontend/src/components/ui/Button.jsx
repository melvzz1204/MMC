import { Link } from 'react-router-dom'
import { cn } from '../../utils/cn'

const baseClasses =
  'group inline-flex min-h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-lg px-6 py-3 text-center text-[0.8rem] font-bold uppercase tracking-[0.13em] transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-60 disabled:transform-none'

const variantClasses = {
  primary:
    'bg-gold text-ink shadow-gold hover:-translate-y-0.5 hover:bg-gold-soft active:translate-y-0',
  secondary:
    'border border-white/25 bg-white/[0.04] text-white hover:-translate-y-0.5 hover:border-gold hover:bg-gold/10 hover:text-gold active:translate-y-0',
  navy: 'bg-ink text-white hover:-translate-y-0.5 hover:bg-navy active:translate-y-0',
  outline:
    'border border-ink/20 bg-transparent text-ink hover:-translate-y-0.5 hover:border-blue hover:bg-blue/5 hover:text-blue active:translate-y-0',
  white: 'bg-white text-ink hover:-translate-y-0.5 hover:bg-mist active:translate-y-0',
}

const sizeClasses = {
  md: 'min-h-12 px-6 text-[0.8rem]',
  lg: 'min-h-14 px-6 text-[0.86rem]',
  sm: 'min-h-11 px-5 text-[0.74rem]',
}

export default function Button({
  children,
  href,
  to,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconPosition = 'right',
  iconClassName,
  className,
  type = 'button',
  ...rest
}) {
  const classes = cn(baseClasses, variantClasses[variant], sizeClasses[size], className)

  const content = (
    <>
      {Icon && iconPosition === 'left' && (
        <Icon
          className={cn('h-4 w-4 shrink-0', iconClassName)}
          strokeWidth={2.2}
          aria-hidden="true"
        />
      )}
      <span>{children}</span>
      {Icon && iconPosition === 'right' && (
        <Icon
          className={cn(
            'h-4 w-4 shrink-0 transition-transform duration-300 group-hover:translate-x-0.5 motion-reduce:transform-none',
            iconClassName,
          )}
          strokeWidth={2.2}
          aria-hidden="true"
        />
      )}
    </>
  )

  if (to) {
    return (
      <Link to={to} className={classes} {...rest}>
        {content}
      </Link>
    )
  }

  if (href) {
    return (
      <a href={href} className={classes} {...rest}>
        {content}
      </a>
    )
  }

  return (
    <button type={type} className={classes} {...rest}>
      {content}
    </button>
  )
}
