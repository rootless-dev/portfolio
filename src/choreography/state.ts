// The single source of truth the hero's timeline writes to and the renderer
// reads from every frame. Plain numbers only, so it carries no three.js
// dependency and the timeline can exist before the 3D bundle loads.

export type Shot = {
  pos: [number, number, number]
  target: [number, number, number]
  fov: number
}

export const sceneState = {
  camera: {
    pos: [0, 0, 0] as [number, number, number],
    target: [0, 0, 0] as [number, number, number],
    fov: 30,
  },
  light: {
    exposure: 1,
    /** Display brightness; also drives the light the display casts. */
    screen: 1,
  },
}

export type SceneState = typeof sceneState
