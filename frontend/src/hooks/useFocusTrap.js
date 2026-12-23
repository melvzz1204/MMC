import { useEffect, useRef } from 'react'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',')

function getFocusable(container) {
  if (!container) return []
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute('hidden') &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.getClientRects().length > 0,
  )
}

export function useFocusTrap(active, containerRef, options = {}) {
  const { onEscape, initialFocusRef, restoreFocus = true } = options
  const onEscapeRef = useRef(onEscape)
  const initialFocusRefHolder = useRef(initialFocusRef)
  const restoreFocusRef = useRef(restoreFocus)

  useEffect(() => {
    onEscapeRef.current = onEscape
    initialFocusRefHolder.current = initialFocusRef
    restoreFocusRef.current = restoreFocus
  })

  useEffect(() => {
    if (!active) return undefined
    const container = containerRef.current
    if (!container) return undefined

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null

    const frame = requestAnimationFrame(() => {
      const target = initialFocusRefHolder.current?.current ?? getFocusable(container)[0] ?? container
      target.focus({ preventScroll: true })
    })

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onEscapeRef.current?.()
        return
      }

      if (event.key !== 'Tab') return

      const focusable = getFocusable(container)
      if (focusable.length === 0) {
        event.preventDefault()
        container.focus({ preventScroll: true })
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const current = document.activeElement

      if (event.shiftKey) {
        if (current === first || !container.contains(current)) {
          event.preventDefault()
          last.focus({ preventScroll: true })
        }
      } else if (current === last || !container.contains(current)) {
        event.preventDefault()
        first.focus({ preventScroll: true })
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', handleKeyDown)
      if (restoreFocusRef.current && previouslyFocused?.isConnected) {
        requestAnimationFrame(() => previouslyFocused.focus({ preventScroll: true }))
      }
    }
  }, [active, containerRef])
}
