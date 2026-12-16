# Portfolio

Personal portfolio of Carlos Eduardo Alves, senior software engineer and tech lead. Bilingual (Portuguese and English), laid out after Apple's pro product pages. The hero is a real-time 3D scene: a desk in a pool of light in a dark room, and a camera that travels into the laptop's display as the page scrolls.

## Stack

- React 19, TypeScript and Vite
- three.js for the hero scene, GSAP and ScrollTrigger for scroll choreography, Lenis for smooth scrolling
- Blender for the 3D scene and its baked lighting, built from a Python script

## Run

```bash
bun install
bun run dev      # development server
bun run build    # type-check and production build into dist/
bun run lint
```

## Layout

| Path | What it holds |
|---|---|
| `src/content/profile.ts` | All page copy, in Portuguese and English |
| `src/components/` | Page sections: hero, highlights carousel, about, numbers, experience, skills, contact |
| `src/world/` | The 3D scene: renderer and post-processing (`Stage.ts`), the model, its display and bulb (`Room.ts`), the baked light mix (`lighting.ts`), the lamp's flicker and the display's wake-up (`flicker.ts`), haze and final grade (`haze.ts`, `finish.ts`) |
| `src/choreography/` | Camera shots and the scroll-driven hero timeline |
| `src/loading/` | The loading screen and what it measures: downloads counted byte by byte, the scene's shader compile, images, fonts. Its markup and styles are inline in `index.html` so it shows on the first paint |
| `blender/build_scene.py` | Builds the scene, bakes its lighting and exports `public/models/` |
| `scripts/` | Screenshot capture and a cold-start load benchmark (Playwright) |

## 3D scene

The scene is generated, not hand-edited. From the repository root:

```bash
blender -b -P blender/build_scene.py
```

It models the desk, the laptop and the lamp, path traces each of the three lights (the overhead spot, the lamp's bulb, the laptop's display) into its own lightmap, and writes to `public/models/`:

- `desk.glb`: geometry and materials, Draco-compressed, textures as WebP
- `light-<group>-<light>.webp`: one lightmap per mesh group and light

The page adds the three lightmaps together with a weight each, which is how the lamp flickers and the display wakes up while shadows and bounced light stay path traced. The wood and concrete are scanned CC0 materials from [Poly Haven](https://polyhaven.com), downloaded on first run into `blender/.cache` (not committed) together with the raw bakes. Needs Blender 5 and `cwebp` on the path; the script's docstring lists the switches for skipping the bake or rendering reference frames.

## Checks

```bash
node scripts/capture-keyframes.mjs http://localhost:5173/ out/           # screenshots of each section
node scripts/bench-load.mjs http://localhost:4173/ 3                     # cold-start benchmark, fresh profile per run
```

The benchmark forces a cold shader compile on every run, so it measures a first visit.

## Deploy

Static site: `bun run build` outputs `dist/`. On Vercel, importing the repository is enough; the Vite preset is detected automatically.
