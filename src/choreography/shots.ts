import type { Shot } from './state'

// The hero's two camera positions, in metres around the desk (three.js
// axes: y up, the viewer at +z). The laptop's display sits near
// (-0.05, 0.12, -0.27).

export const shots = {
  // A product shot from the front left, a little above: the whole setup.
  // Aimed above the desk so the setup sits low, under the headline.
  opening: { pos: [-0.56, 0.5, 0.98], target: [0, 0.11, -0.12], fov: 27 },
  // Where the scroll takes it: into the display, the code filling the frame.
  closing: { pos: [-0.07, 0.14, 0.17], target: [-0.055, 0.118, -0.27], fov: 34 },
} satisfies Record<string, Shot>
