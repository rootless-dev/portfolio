import { useEffect } from 'react'
import { prefersReducedMotion } from './gsap'

/**
 * Apple's "staggered" reveal: elements marked data-reveal fade and rise once
 * as they enter the viewport. The motion itself is a CSS transition; this
 * only flips a class. Content stays visible without JavaScript, because the
 * hidden state applies only under html.reveal-ready.
 */
export function useReveal() {
  useEffect(() => {
    const root = document.documentElement
    if (prefersReducedMotion()) return
    root.classList.add('reveal-ready')

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          entry.target.classList.add('is-revealed')
          observer.unobserve(entry.target)
        }
      },
      { rootMargin: '0px 0px -12% 0px' },
    )
    document.querySelectorAll('[data-reveal]').forEach((el) => observer.observe(el))

    return () => {
      observer.disconnect()
      root.classList.remove('reveal-ready')
    }
  }, [])
}
