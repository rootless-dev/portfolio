import { gsap } from '../motion/gsap'
import { dolly, fade, screenGain, WAKE_AT, type Keyframe } from './shots'
import { sceneState } from './state'

// The hero's timeline, scrubbed by scroll across the hero section. Camera,
// light and type share one clock, so the move reverses as one.

/**
 * A smooth curve through keyframes that are not evenly spaced in time: a
 * cubic Hermite spline whose tangents account for the spacing, so closely
 * packed keys do not make it overshoot.
 */
function curve(pick: (k: Keyframe) => number, i: number, t: number) {
  const last = dolly.length - 1
  const tangent = (j: number) => {
    const a = dolly[Math.max(0, j - 1)]
    const b = dolly[Math.min(last, j + 1)]
    return (pick(b) - pick(a)) / (b.at - a.at)
  }
  const k1 = dolly[i]
  const k2 = dolly[i + 1]
  const dt = k2.at - k1.at
  const t2 = t * t
  const t3 = t2 * t
  return (
    (2 * t3 - 3 * t2 + 1) * pick(k1) +
    (t3 - 2 * t2 + t) * dt * tangent(i) +
    (-2 * t3 + 3 * t2) * pick(k2) +
    (t3 - t2) * dt * tangent(i + 1)
  )
}

function line(keys: [number, number][], p: number) {
  let i = 0
  while (i < keys.length - 2 && p > keys[i + 1][0]) i++
  const [t0, v0] = keys[i]
  const [t1, v1] = keys[i + 1]
  return v0 + (v1 - v0) * Math.min(1, Math.max(0, (p - t0) / (t1 - t0)))
}

/** Writes the camera and the light at progress p (0 to 1). */
export function writeDolly(p: number) {
  let i = 0
  while (i < dolly.length - 2 && p > dolly[i + 1].at) i++
  const t = Math.min(1, Math.max(0, (p - dolly[i].at) / (dolly[i + 1].at - dolly[i].at)))

  const { camera, light } = sceneState
  for (let axis = 0; axis < 3; axis++) {
    camera.pos[axis] = curve((k) => k.pos[axis], i, t)
    camera.target[axis] = curve((k) => k.target[axis], i, t)
  }
  camera.fov = curve((k) => k.fov, i, t)
  light.screenOn = p >= WAKE_AT
  light.screenGain = line(screenGain, p)
  light.fade = line(fade, p)
}

export function buildHeroTimeline(root: HTMLElement) {
  const q = gsap.utils.selector(root)
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } })
  writeDolly(0)

  // One continuous move: from the whole room into the laptop's display.
  const p = { t: 0 }
  tl.to(p, { t: 1, duration: 1, onUpdate: () => writeDolly(p.t) }, 0)

  // Type leaves early, with Apple's short travel and soft focus pull.
  tl.to(q('.hero__copy'), { autoAlpha: 0, y: -40, filter: 'blur(12px)', duration: 0.14, ease: 'power2.in' }, 0.05)
  tl.to(q('.hero__bar'), { autoAlpha: 0, y: 30, duration: 0.1, ease: 'power2.in' }, 0.04)
  tl.to(q('.hero__shade'), { autoAlpha: 0, duration: 0.2 }, 0.06)
  return tl
}
