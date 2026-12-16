// The single source of truth the hero's timeline writes to and the renderer
// reads from every frame. Plain numbers only, so it carries no three.js
// dependency and the timeline can exist before the 3D bundle loads.

export type Vec3 = [number, number, number]

export type Shot = {
  pos: Vec3
  target: Vec3
  fov: number
}

export const sceneState = {
  camera: {
    pos: [0, 0, 0] as Vec3,
    target: [0, 0, 0] as Vec3,
    fov: 30,
  },
  light: {
    /** Whether the display is awake. The stage plays the stutter it wakes with. */
    screenOn: false,
    /** How bright the awake display is: it eases down as it fills the frame. */
    screenGain: 1,
    /** The whole picture's brightness: 0 once the camera is through the glass. */
    fade: 1,
  },
}

export type SceneState = typeof sceneState
