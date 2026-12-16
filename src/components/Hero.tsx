import { useEffect, useLayoutEffect, useRef } from 'react'
import { identity } from '../content/profile'
import { useLocale } from '../i18n/locale'
import { task } from '../loading/progress'
import { pageRevealing } from '../loading/screen'
import { gsap, prefersReducedMotion, ScrollTrigger } from '../motion/gsap'
import { buildHeroTimeline, writeDolly } from '../choreography/timeline'
import { sceneState } from '../choreography/state'
import type { Stage } from '../world/Stage'
import { LinkedInIcon } from './LinkedInIcon'
import './Hero.css'

/** Scroll length of the hero, in viewport heights: the camera's one move. */
const HERO_VH = 360

// What the scene's work weighs on the loading screen, as bytes (see
// loading/progress.ts): running its code, then compiling its shaders and
// drawing the first frame.
const SCENE_CODE_WEIGHT = 250_000
const SCENE_READY_WEIGHT = 900_000

/** How far into the loading screen's fade the headline starts to rise, in seconds. */
const ENTRANCE_DELAY = 0.35

export function Hero() {
  const { t } = useLocale()
  const rootRef = useRef<HTMLElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reduced = useRef(prefersReducedMotion()).current

  useLayoutEffect(() => {
    const root = rootRef.current
    if (!root || reduced) {
      // No scroll move under reduced motion: the room holds its opening frame.
      writeDolly(0)
      return
    }
    const tl = buildHeroTimeline(root)
    const trigger = ScrollTrigger.create({ trigger: root, start: 'top top', end: 'bottom bottom', scrub: 1, animation: tl })

    // The page's one load-time entrance, played as the loading screen fades
    // over the finished scene. fromTo with explicit end values, reverted on
    // cleanup, so a re-run never freezes it half-played.
    const entrance = gsap.fromTo(
      root.querySelectorAll('.hero__copy > *, .hero__bar'),
      { y: 24, opacity: 0 },
      { y: 0, opacity: 1, duration: 1.2, ease: 'expo.out', stagger: 0.1, delay: ENTRANCE_DELAY, paused: true },
    )
    pageRevealing.then(() => entrance.play())
    return () => {
      entrance.revert()
      trigger.kill()
      tl.revert()
    }
  }, [reduced])

  // The room loads straight away, under the loading screen, which waits for
  // it; it stops drawing off screen.
  useEffect(() => {
    const root = rootRef.current
    const canvas = canvasRef.current
    if (!root || !canvas) return
    let stage: Stage | undefined
    let cancelled = false
    const code = task('scene code', SCENE_CODE_WEIGHT)
    const ready = task('scene ready', SCENE_READY_WEIGHT)
    // Without a scene the hero still reads, on black.
    const without = () => {
      canvas.style.display = 'none'
      code.finish()
      ready.finish()
    }

    import('../world/Stage').then(({ Stage, detectQuality }) => {
      code.finish()
      if (cancelled) return
      try {
        const created = new Stage(canvas, sceneState, { quality: detectQuality(), animate: !reduced })
        stage = created
        created.start()
        created.ready.then(
          () => {
            if (cancelled) return
            canvas.classList.add('is-ready')
            ready.finish()
          },
          (error: unknown) => {
            if (import.meta.env.DEV) console.error(error)
            if (!cancelled) without()
          },
        )
        if (import.meta.env.DEV) (window as unknown as { __stage?: Stage }).__stage = created
      } catch {
        // No WebGL.
        without()
      }
    }, without)

    const visibility = new IntersectionObserver(([entry]) => stage?.setActive(entry.isIntersecting))
    visibility.observe(root)
    const onResize = () => stage?.resize()
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      visibility.disconnect()
      window.removeEventListener('resize', onResize)
      stage?.dispose()
    }
  }, [reduced])

  return (
    <header
      ref={rootRef}
      className="hero on-dark"
      id="inicio"
      style={reduced ? undefined : { height: `${HERO_VH}vh` }}
    >
      <div className="hero__viewport">
        <canvas ref={canvasRef} className="hero__canvas" aria-hidden="true" />
        <div className="hero__shade" aria-hidden="true" />
        <div className="hero__copy">
          <h1 className="hero__name">
            {identity.firstNames} {identity.lastName}
          </h1>
          <p className="headline-xl hero__headline">{t.intro.headline}</p>
        </div>
        <div className="hero__bar">
          <p className="hero__bar-text">{t.intro.role}</p>
          <a className="pill pill--primary" href={identity.linkedinUrl} target="_blank" rel="noreferrer">
            <LinkedInIcon size={16} />
            {t.intro.secondaryCta}
          </a>
        </div>
      </div>
    </header>
  )
}
