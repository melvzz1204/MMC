import { useEffect, useRef, useState } from 'react'
import { animate, useInView, useReducedMotion } from 'framer-motion'
import { EASE_OUT } from '../../utils/motion'

export default function StatCounter({
  value,
  display,
  prefix = '',
  suffix = '',
  animated = true,
  duration = 1.4,
  className,
}) {
  const ref = useRef(null)
  const inView = useInView(ref, { once: true, amount: 0.5 })
  const reduceMotion = useReducedMotion()
  const shouldAnimate = animated && !reduceMotion
  const [current, setCurrent] = useState(shouldAnimate ? 0 : value)

  useEffect(() => {
    if (!inView || !shouldAnimate) return undefined

    const controls = animate(0, value, {
      duration,
      ease: EASE_OUT,
      onUpdate: (latest) => setCurrent(Math.round(latest)),
    })

    return () => controls.stop()
  }, [inView, shouldAnimate, value, duration])

  const label = display ?? `${prefix}${value}${suffix}`

  return (
    <span ref={ref} className={className} aria-label={label}>
      <span aria-hidden="true">{display ?? `${prefix}${shouldAnimate ? current : value}${suffix}`}</span>
    </span>
  )
}
