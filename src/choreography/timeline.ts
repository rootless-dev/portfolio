import { gsap } from '../motion/gsap'
import { shots } from './shots'
import { sceneState, type Shot } from './state'

// The hero's timeline, scrubbed by scroll across the hero section. Camera,
// light and type share one clock, so the move reverses as one.

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function writeShot(from: Shot, to: Shot, t: number) {
  const cam = sceneState.camera
  for (let i = 0; i < 3; i++) {
    cam.pos[i] = lerp(from.pos[i], to.pos[i], t)
    cam.target[i] = lerp(from.target[i], to.target[i], t)
  }
  cam.fov = lerp(from.fov, to.fov, t)
}

export function applyShot(shot: Shot) {
  writeShot(shot, shot, 0)
}

export function buildHeroTimeline(root: HTMLElement) {
  const q = gsap.utils.selector(root)
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } })
  applyShot(shots.opening)

  // One continuous move: from the whole desk into the code on the display.
  const p = { t: 0 }
  tl.to(p, { t: 1, duration: 1, ease: 'power2.inOut', onUpdate: () => writeShot(shots.opening, shots.closing, p.t) }, 0)
  // The room dims as the display takes the frame.
  tl.to(sceneState.light, { exposure: 0.85, screen: 1.15, duration: 0.7, ease: 'power1.inOut' }, 0.3)

  // Type leaves early, with Apple's short travel and soft focus pull.
  tl.to(q('.hero__copy'), { autoAlpha: 0, y: -40, filter: 'blur(12px)', duration: 0.35, ease: 'power2.in' }, 0.2)
  tl.to(q('.hero__bar'), { autoAlpha: 0, y: 30, duration: 0.25, ease: 'power2.in' }, 0.15)
  tl.to(q('.hero__shade'), { autoAlpha: 0.35, duration: 0.35 }, 0.2)
  return tl
}
