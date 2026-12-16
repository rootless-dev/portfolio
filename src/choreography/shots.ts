import type { Shot, Vec3 } from './state'

// The hero's one camera move, in metres (three.js axes: y up, the viewer at
// +z, the floor at y = 0). It opens wide on the desk in its pool of light,
// comes round to face the laptop, and keeps going until it is through the
// display.

// The display's centre and the way it faces, as blender/build_scene.py
// reports them (converted from Blender's axes).
const SCREEN_CENTER: Vec3 = [-0.02, 0.876, -0.0874]
const SCREEN_NORMAL: Vec3 = [0, 0.309, 0.9511]

/** A point straight in front of the display, `distance` away from it. */
const facing = (distance: number) => SCREEN_CENTER.map((c, i) => c + SCREEN_NORMAL[i] * distance) as Vec3

export type Keyframe = Shot & {
  /** Progress through the hero's scroll, 0 to 1. */
  at: number
}

/** Progress at which the display wakes: the camera is about two metres away. */
export const WAKE_AT = 0.36

/** Where the camera is square to the display, and how far from it. */
const FRONT_AT = 0.6
const FRONT_DISTANCE = 0.78
/** Where it ends: close enough to count the display's diodes. */
const LAST_DISTANCE = 0.011
const APPROACH_STEPS = 10

const lead: Keyframe[] = [
  // The whole room: the desk small in its pool of light, under the headline.
  { at: 0, pos: [-1.25, 1.72, 4.7], target: [0.02, 1.04, 0], fov: 27 },
  { at: 0.24, pos: [-0.95, 1.52, 3.05], target: [0.02, 0.96, 0], fov: 29 },
  { at: 0.44, pos: [-0.42, 1.3, 1.7], target: [-0.01, 0.9, -0.04], fov: 31 },
  { at: FRONT_AT, pos: facing(FRONT_DISTANCE), target: SCREEN_CENTER, fov: 32 },
]

// From there the distance shrinks by the same ratio at every step, so the
// display grows at a steady pace all the way in.
const approach: Keyframe[] = Array.from({ length: APPROACH_STEPS }, (_, i) => {
  const t = (i + 1) / APPROACH_STEPS
  return {
    at: FRONT_AT + (1 - FRONT_AT) * t,
    pos: facing(FRONT_DISTANCE * (LAST_DISTANCE / FRONT_DISTANCE) ** t),
    target: SCREEN_CENTER,
    fov: 32,
  }
})

export const dolly: Keyframe[] = [...lead, ...approach]

/** Light keyed to the same progress: [at, value] pairs, joined by straight lines. */
export const screenGain: [number, number][] = [
  [0, 1],
  [0.6, 1],
  // Dimmed on the way in, as an eye would adapt: the diodes keep their colour
  // instead of burning out to white.
  [0.8, 0.24],
  [1, 0.19],
]

export const fade: [number, number][] = [
  [0, 1],
  [0.95, 1],
  [0.995, 0],
  [1, 0],
]
