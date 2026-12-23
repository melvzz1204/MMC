import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'

export default function ScrollManager() {
  const { pathname } = useLocation()
  const previousPathname = useRef(pathname)

  useEffect(() => {
    const pathnameChanged = previousPathname.current !== pathname
    previousPathname.current = pathname
    const hash = window.location.hash

    if (hash) {
      const id = decodeURIComponent(hash.slice(1))
      const frame = requestAnimationFrame(() => {
        document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'instant' })
      })
      return () => cancelAnimationFrame(frame)
    }

    if (pathnameChanged) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
    }

    return undefined
  }, [pathname])

  return null
}
