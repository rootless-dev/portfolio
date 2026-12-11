// Cold-start benchmark of the hero: each run launches a fresh browser
// profile, so neither the HTTP cache nor the GPU shader cache is warm, as on
// a first visit.
//
// Usage: node scripts/bench-load.mjs <url> [runs]
// Reports, per run: when the 3D scene was ready, when the entrance started,
// main-thread long tasks, and frame times during the entrance.

import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const [url = 'http://localhost:5200/', runs = '3'] = process.argv.slice(2)

const probe = () => {
  // macOS keeps compiled Metal shaders in a system cache shared by every
  // browser profile, keyed on the translated code (comments are stripped).
  // A unique, live statement per shader forces a cold compile on every run
  // without touching that cache: an impossible discard in fragment shaders,
  // a harmless point size in vertex shaders.
  const nonce = (1e6 + Math.random() * 1e6).toFixed(3)
  for (const ctx of [WebGLRenderingContext, WebGL2RenderingContext]) {
    const original = ctx.prototype.shaderSource
    ctx.prototype.shaderSource = function (shader, source) {
      const fragment = this.getShaderParameter(shader, this.SHADER_TYPE) === this.FRAGMENT_SHADER
      const statement = fragment ? `if (gl_FragCoord.x < -${nonce}) discard;` : `gl_PointSize = ${nonce};`
      return original.call(this, shader, source.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => `${m} ${statement}`))
    }
  }

  window.__bench = { frames: [], longTasks: [], marks: {} }
  let last = performance.now()
  const loop = (now) => {
    window.__bench.frames.push([now, now - last])
    last = now
    const canvas = document.querySelector('.hero__canvas')
    if (canvas?.classList.contains('is-ready') && !window.__bench.marks.ready) window.__bench.marks.ready = now
    // The entrance has started once a hero line has moved off its start offset.
    const name = document.querySelector('.hero__name')
    const style = name && getComputedStyle(name)
    if (style && style.opacity !== '0' && style.transform !== 'none' && !window.__bench.marks.entrance) {
      window.__bench.marks.entrance = now
    }
    if (now < 6000) requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) window.__bench.longTasks.push([e.startTime, e.duration])
  }).observe({ type: 'longtask', buffered: true })
}

const round = (n) => Math.round(n)
const results = []

for (let i = 0; i < Number(runs); i++) {
  const profile = await mkdtemp(join(tmpdir(), 'bench-'))
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chrome',
    viewport: { width: 1440, height: 900 },
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
  })
  const page = context.pages()[0] ?? (await context.newPage())
  await page.addInitScript(probe)
  await page.goto(url)
  await page.waitForTimeout(6500)
  const b = await page.evaluate(() => window.__bench)
  await context.close()
  await rm(profile, { recursive: true, force: true })

  const start = b.marks.entrance ?? 0
  const entrance = b.frames.filter(([t]) => t >= start && t <= start + 1400).map(([, dt]) => dt)
  results.push({
    readyMs: round(b.marks.ready ?? -1),
    entranceMs: round(start),
    longTasks: b.longTasks.map(([t, d]) => `${round(d)}ms@${round(t)}`).join(' ') || 'none',
    entranceWorstFrameMs: round(Math.max(...entrance)),
    entranceFramesOver20ms: entrance.filter((dt) => dt > 20).length,
  })
}

console.table(results)
