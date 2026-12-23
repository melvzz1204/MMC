import { motion, useReducedMotion } from 'framer-motion'
import { EASE_OUT } from '../../utils/motion'

export default function Reveal({
  children,
  className,
  delay = 0,
  y = 24,
  amount = 0.2,
  once = true,
  ...rest
}) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: reduceMotion ? 0 : y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once, amount }}
      transition={{
        duration: reduceMotion ? 0.01 : 0.6,
        ease: EASE_OUT,
        delay: reduceMotion ? 0 : delay,
      }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}
