import { cn } from '../../utils/cn'
import Reveal from './Reveal'

export default function SectionHeading({
  eyebrow,
  title,
  description,
  id,
  theme = 'light',
  align = 'left',
  className,
}) {
  const centered = align === 'center'
  const isDark = theme === 'dark'

  return (
    <div className={cn('max-w-3xl', centered && 'mx-auto text-center', className)}>
      <Reveal>
        <p
          className={cn(
            'text-[0.72rem] font-bold uppercase tracking-[0.24em]',
            centered && 'text-center',
            isDark ? 'text-gold' : 'text-blue',
          )}
        >
          {eyebrow}
        </p>
        <h2
          id={id}
          className={cn(
            'mt-4 font-display text-[clamp(2.5rem,5vw,4.25rem)] font-extrabold uppercase leading-[0.95] tracking-[-0.01em]',
            isDark ? 'text-white' : 'text-ink',
          )}
        >
          {title}
        </h2>
        {description && (
          <p
            className={cn(
              'mt-5 max-w-2xl text-base leading-relaxed sm:text-lg',
              centered && 'mx-auto',
              isDark ? 'text-mist/75' : 'text-steel',
            )}
          >
            {description}
          </p>
        )}
      </Reveal>
    </div>
  )
}
