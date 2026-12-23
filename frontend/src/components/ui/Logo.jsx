import { Link, useLocation } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import logoImage from '../../assets/images/brand/mmc-logo.png'
import { company } from '../../data/company'
import { cn } from '../../utils/cn'

export default function Logo({ className, onClick, badgeClassName }) {
  const location = useLocation()
  const reduceMotion = useReducedMotion()

  function handleClick(event) {
    onClick?.(event)
    if (location.pathname === '/') {
      window.scrollTo({ top: 0, left: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
    }
  }

  return (
    <Link
      to="/"
      onClick={handleClick}
      aria-label={`${company.name}, home`}
      className={cn('inline-flex items-center gap-3 rounded-md', className)}
    >
      <span
        className={cn(
          'grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-white shadow-[0_8px_24px_-10px_rgba(0,0,0,0.6)] ring-1 ring-white/25 sm:h-12 sm:w-12',
          badgeClassName,
        )}
      >
        <img
          src={logoImage}
          alt=""
          width="420"
          height="420"
          className="h-full w-full object-contain"
        />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="font-display text-[1.45rem] font-extrabold uppercase leading-none tracking-[0.04em] text-white sm:text-[1.6rem]">
          {company.wordmark.primary}
        </span>
        <span className="mt-1 text-[0.53rem] font-semibold uppercase leading-none tracking-[0.235em] text-white/65 sm:text-[0.57rem]">
          {company.wordmark.secondary}
        </span>
      </span>
    </Link>
  )
}
