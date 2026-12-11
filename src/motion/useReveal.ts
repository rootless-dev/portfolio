import { useEffect } from 'react'
import { prefersReducedMotion } from './gsap'

const SELECTOR = '[data-reveal]'

/**
 * Apple's "staggered" reveal: elements marked data-reveal fade and rise once
 * as they enter the viewport. The motion itself is a CSS transition; this
 * only flips a class. Content stays visible without JavaScript, because the
 * hidden state applies only under html.reveal-ready.
 *
 * Elements React mounts later (a locale switch, a remounted list) are picked
 * up too: an element under reveal-ready that nobody observes would stay
 * invisible for good.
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
    const watch = (el: Element) => {
      if (!el.classList.contains('is-revealed')) observer.observe(el)
    }
    document.querySelectorAll(SELECTOR).forEach(watch)

    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return
          if (node.matches(SELECTOR)) watch(node)
          node.querySelectorAll(SELECTOR).forEach(watch)
        })
      }
    })
    mutations.observe(document.body, { childList: true, subtree: true })

    return () => {
      mutations.disconnect()
      observer.disconnect()
      root.classList.remove('reveal-ready')
    }
  }, [])
}
