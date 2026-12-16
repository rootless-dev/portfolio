// The two lights that misbehave: a lamp with a failing bulb, and a display
// that stutters awake.

/** A small seeded generator, so the lamp's fits are the same on every visit. */
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * A bulb on its way out: steady for a few seconds, then a fit of quick
 * dropouts, now and then a longer blackout before it catches again.
 */
export class LampFlicker {
  /** Brightness, 0 to 1. */
  value = 1

  private readonly random = mulberry32(20261215)
  private steadyFor = 1.6
  private steps: { level: number; time: number }[] = []
  private target = 1
  private clock = 0

  update(dt: number) {
    this.clock += dt
    if (this.steps.length) {
      this.steps[0].time -= dt
      this.target = this.steps[0].level
      if (this.steps[0].time <= 0) this.steps.shift()
    } else {
      this.target = 1
      this.steadyFor -= dt
      if (this.steadyFor <= 0) this.startFit()
    }
    // A slow shimmer on top, and a filament's worth of lag.
    const shimmer = 1 - 0.025 * (0.5 + 0.5 * Math.sin(this.clock * 21) * Math.sin(this.clock * 3.3))
    const goal = this.target * shimmer
    this.value += (goal - this.value) * Math.min(1, dt / 0.018)
  }

  private startFit() {
    const r = this.random
    this.steadyFor = 2.4 + r() * 5
    const dropouts = 2 + Math.floor(r() * 5)
    for (let i = 0; i < dropouts; i++) {
      this.steps.push({ level: 0.04 + r() * 0.3, time: 0.03 + r() * 0.08 })
      this.steps.push({ level: 0.65 + r() * 0.35, time: 0.03 + r() * 0.12 })
    }
    if (r() < 0.3) {
      // It goes out, hums back half lit, then catches.
      this.steps.push({ level: 0.02, time: 0.25 + r() * 0.45 })
      this.steps.push({ level: 0.45, time: 0.07 })
      this.steps.push({ level: 0.08, time: 0.05 })
    }
  }
}

// The display's wake-up: brightness by time since it was asked to turn on.
// It flashes, dies, flashes twice more and only then holds.
const WAKE: [time: number, level: number][] = [
  [0, 0],
  [0.03, 0.75],
  [0.09, 0.7],
  [0.11, 0],
  [0.3, 0],
  [0.32, 0.95],
  [0.37, 0.9],
  [0.39, 0.05],
  [0.56, 0],
  [0.58, 0.55],
  [0.63, 0.5],
  [0.66, 0.12],
  [0.78, 0.1],
  [0.86, 0.85],
  [1.15, 1],
]

const WAKE_SECONDS = WAKE[WAKE.length - 1][0]

export class ScreenWake {
  /** Brightness, 0 to 1. */
  value = 0

  private on = false
  private since = 0

  /** `instant` skips the stutter: for a still frame. */
  update(dt: number, on: boolean, instant = false) {
    if (on !== this.on) {
      this.on = on
      this.since = 0
    }
    this.since += dt
    if (!on) {
      this.value = Math.max(0, this.value - dt / 0.12)
      return
    }
    if (instant || this.since >= WAKE_SECONDS) {
      this.value = 1
      return
    }
    let i = 0
    while (i < WAKE.length - 2 && this.since > WAKE[i + 1][0]) i++
    const [t0, v0] = WAKE[i]
    const [t1, v1] = WAKE[i + 1]
    this.value = v0 + (v1 - v0) * Math.min(1, Math.max(0, (this.since - t0) / (t1 - t0)))
  }
}
