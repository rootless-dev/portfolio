# Portfolio

Personal portfolio of Carlos Eduardo Alves, senior software engineer and tech lead. Bilingual (Portuguese and English), laid out after Apple's pro product pages, with a 3D workspace in the hero.

## Stack

- React 19, TypeScript and Vite
- three.js for the hero scene, GSAP and ScrollTrigger for scroll choreography, Lenis for smooth scrolling
- Blender for the 3D model, built from a Python script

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
| `src/world/` | The 3D scene: renderer and lights (`Stage.ts`), model loading (`Desk.ts`), the laptop's live code screen (`codeScreen.ts`) |
| `src/choreography/` | Camera shots and the scroll-driven hero timeline |
| `blender/build_desk.py` | Builds the workspace model and exports `public/models/desk.glb` |
| `scripts/` | Screenshot capture and a cold-start load benchmark (Playwright) |

## 3D model

The model is generated, not hand-edited. Open Blender, run `blender/build_desk.py` from the Text Editor (or `blender -b -P blender/build_desk.py`), and it rebuilds the scene and exports `public/models/desk.glb` with Draco compression.

## Checks

```bash
node scripts/capture-keyframes.mjs http://localhost:5173/ out/           # screenshots of each section
node scripts/bench-load.mjs http://localhost:4173/ 3                     # cold-start benchmark, fresh profile per run
```

The benchmark forces a cold shader compile on every run, so it measures a first visit.

## Deploy

Static site: `bun run build` outputs `dist/`. On Vercel, importing the repository is enough; the Vite preset is detected automatically.
