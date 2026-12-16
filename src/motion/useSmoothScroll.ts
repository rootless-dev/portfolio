import { useEffect } from 'react'
import Lenis from 'lenis'
import { pageRevealing } from '../loading/screen'
import { gsap, prefersReducedMotion, ScrollTrigger } from './gsap'

let lenis: Lenis | null = null

/** Scrolls to an absolute position, smoothly when smooth scrolling is on. */
export function scrollToY(y: number) {
  if (lenis) lenis.scrollTo(y, { duration: 1.8 })
  else window.scrollTo({ top: y, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
}

/**
 * Inertial scrolling driven by GSAP's ticker, so ScrollTrigger and Lenis read
 * the same scroll position on the same frame. Skipped under reduced motion.
 */
export function useSmoothScroll() {
  useEffect(() => {
    if (prefersReducedMotion()) return

    // anchors: in-page links glide instead of jumping; offset clears the nav.
    const instance = new Lenis({ duration: 1.2, anchors: { offset: -52 } })
    lenis = instance
    // Held still under the loading screen.
    let alive = true
    instance.stop()
    pageRevealing.then(() => alive && instance.start())
    instance.on('scroll', ScrollTrigger.update)
    const raf = (time: number) => instance.raf(time * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)

    return () => {
      alive = false
      gsap.ticker.remove(raf)
      instance.destroy()
      lenis = null
    }
  }, [])
}
