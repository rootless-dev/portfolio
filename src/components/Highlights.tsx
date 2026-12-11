import { useCallback, useEffect, useRef, useState } from 'react'
import { releaseUrl, repoUrl } from '../content/profile'
import { useLocale } from '../i18n/locale'
import { prefersReducedMotion } from '../motion/gsap'
import { GitHubIcon } from './GitHubIcon'
import './Highlights.css'

/** How long each card holds before the gallery advances, in ms. */
const DWELL = 6500

type Visual =
  | { kind: 'screenshot'; src: string; width: number; height: number }
  | { kind: 'icon'; src: string }
  | { kind: 'keys'; keys: string[] }

/** The product image for each card, by repository. */
const VISUALS: Record<string, Visual> = {
  difflens: { kind: 'screenshot', src: '/projects/difflens-overview.webp', width: 1400, height: 913 },
  'orbit-downloader-tribute': { kind: 'icon', src: '/projects/orbit-icon.webp' },
  MyPasteApp: { kind: 'keys', keys: ['⌘', '⇧', 'V'] },
  rabbithole: { kind: 'screenshot', src: '/projects/rabbithole-overview.webp', width: 1400, height: 907 },
}

/**
 * Apple's highlights gallery: large cards in a scroll-snapping row, a
 * progress indicator that doubles as navigation, and a play/pause control.
 * It advances on its own only while on screen, and never under reduced motion.
 */
export function Highlights() {
  const { t } = useLocale()
  const sectionRef = useRef<HTMLElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<(HTMLElement | null)[]>([])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(() => !prefersReducedMotion())
  const [inView, setInView] = useState(false)
  const projects = t.projectList

  /** Scroll position that brings card i to the rail's start. */
  const stopFor = (i: number) => (cardRefs.current[i]?.offsetLeft ?? 0) - (cardRefs.current[0]?.offsetLeft ?? 0)

  const goTo = useCallback((next: number) => {
    trackRef.current?.scrollTo({ left: stopFor(next), behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    setIndex(next)
  }, [])

  // The card nearest the rail's start is the current one, however it got there.
  useEffect(() => {
    const track = trackRef.current
    if (!track) return
    let frame = 0
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const distances = cardRefs.current.map((_, i) => Math.abs(stopFor(i) - track.scrollLeft))
        setIndex(distances.indexOf(Math.min(...distances)))
      })
    }
    track.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      track.removeEventListener('scroll', onScroll)
    }
  }, [])

  useEffect(() => {
    const section = sectionRef.current
    if (!section) return
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 })
    observer.observe(section)
    return () => observer.disconnect()
  }, [])

  const running = playing && inView

  return (
    <section ref={sectionRef} className="highlights on-dark" id="projetos" aria-labelledby="highlights-title">
      <h2 id="highlights-title" className="headline-section highlights__title" data-reveal>
        {t.projects.headline}
      </h2>

      <div ref={trackRef} className="highlights__track" aria-roledescription="carousel">
        <div className="highlights__rail">
          {projects.map((project, i) => {
            const visual = VISUALS[project.repo]
            return (
              <article
                key={project.repo}
                ref={(el) => {
                  cardRefs.current[i] = el
                }}
                className="card"
                aria-roledescription="slide"
                aria-label={`${i + 1} / ${projects.length}: ${project.name}`}
                data-current={i === index}
              >
                <div className="card__copy">
                  <h3 className="headline-card">
                    {project.name}. <span className="card__pitch">{project.pitch}</span>
                  </h3>
                  <p className="card__detail">{project.detail}</p>
                  <p className="card__stack">
                    <span className="visually-hidden">{t.projects.technologies}: </span>
                    {project.stack.join(', ')}
                  </p>
                  <p className="card__links">
                    <a className="text-link" href={repoUrl(project.repo)} target="_blank" rel="noreferrer">
                      <GitHubIcon size={14} /> {t.projects.code}
                    </a>
                    {project.hasRelease && (
                      <a className="text-link" href={releaseUrl(project.repo)} target="_blank" rel="noreferrer">
                        {t.projects.download}
                      </a>
                    )}
                  </p>
                </div>
                {visual && (
                  <div className={`card__visual card__visual--${visual.kind}`} aria-hidden="true">
                    {visual.kind === 'screenshot' && (
                      <img src={visual.src} width={visual.width} height={visual.height} alt="" loading="lazy" decoding="async" />
                    )}
                    {visual.kind === 'icon' && <img src={visual.src} width={256} height={256} alt="" loading="lazy" />}
                    {visual.kind === 'keys' && (
                      <div className="card__keys">
                        {visual.keys.map((key) => (
                          <kbd key={key}>{key}</kbd>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </div>

      <div className="highlights__controls">
        <div className="dots">
          {projects.map((project, i) => (
            <button
              key={project.repo}
              type="button"
              className="dot"
              data-current={i === index}
              aria-label={`${t.projects.goTo} ${project.name}`}
              aria-current={i === index ? 'true' : undefined}
              onClick={() => goTo(i)}
            >
              {i === index && (
                <span
                  key={`${index}-${running}`}
                  className="dot__fill"
                  style={{ animationDuration: `${DWELL}ms`, animationPlayState: running ? 'running' : 'paused' }}
                  onAnimationEnd={() => goTo((index + 1) % projects.length)}
                />
              )}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="play"
          aria-label={playing ? t.projects.pause : t.projects.play}
          onClick={() => setPlaying((value) => !value)}
        >
          {playing ? (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <rect x="2" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
              <rect x="8.5" y="1" width="3.5" height="12" rx="1" fill="currentColor" />
            </svg>
          ) : (
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 1.5v11a.5.5 0 0 0 .77.42l8.5-5.5a.5.5 0 0 0 0-.84l-8.5-5.5A.5.5 0 0 0 3 1.5z" fill="currentColor" />
            </svg>
          )}
        </button>
      </div>
    </section>
  )
}
