// Captures the page at fixed scroll positions so the composition can be
// reviewed frame by frame.
//
// Usage: node scripts/capture-keyframes.mjs <url> <out-dir> [width] [height] [stops...]
// A stop is either "hero:<0-1>" (progress through the 3D hero) or a CSS
// selector, scrolled to the top of the viewport. Defaults cover every section.
// With REDUCED_MOTION=1 it captures the reduced-motion page in full instead.

import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const [url = 'http://localhost:5199/', outDir = 'keyframes', width = '1440', height = '900', ...custom] =
  process.argv.slice(2)
const stops = custom.length
  ? custom
  : ['hero:0', 'hero:0.5', 'hero:1', '#projetos', '#sobre', '.numbers', '#experiencia', '#competencias', '#contato']

await mkdir(outDir, { recursive: true })

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } })
const problems = []
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text())
})
page.on('pageerror', (error) => problems.push(error.message))

if (process.env.REDUCED_MOTION === '1') await page.emulateMedia({ reducedMotion: 'reduce' })

await page.goto(url, { waitUntil: 'networkidle' })
await page.waitForSelector('.hero__canvas.is-ready', { timeout: 20000 })
await page.waitForTimeout(2500)

if (process.env.REDUCED_MOTION === '1') {
  const file = join(outDir, `reduced-motion-${width}x${height}.png`)
  await page.screenshot({ path: file, fullPage: true })
  console.log(file)
  stops.length = 0
}

for (const [index, stop] of stops.entries()) {
  await page.evaluate((target) => {
    if (target.startsWith('hero:')) {
      const hero = document.querySelector('.hero')
      const travel = hero.offsetHeight - window.innerHeight
      window.scrollTo(0, Number(target.slice(5)) * travel)
    } else {
      const el = document.querySelector(target)
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 52)
    }
  }, stop)
  // Let the scrub and the smoothing settle on the frame.
  await page.waitForTimeout(2800)
  const name = stop.replace(/[^a-z0-9.]+/gi, '-').replace(/^-|-$/g, '')
  const file = join(outDir, `${String(index).padStart(2, '0')}-${name}-${width}x${height}.png`)
  await page.screenshot({ path: file })
  console.log(file)
}

if (problems.length) console.log(`console problems:\n${[...new Set(problems)].join('\n')}`)
await browser.close()
