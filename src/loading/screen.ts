import { overall } from './progress'

// The loading screen: a thin bar and a percentage on black, as on Apple's
// product pages. Its markup and styles are in index.html, so it shows before
// any script has loaded; this drives it. It never runs ahead of the real
// progress, never goes backwards, and leaves only once everything is in,
// fading out over the scene, which is drawn and ready underneath by then.

/** How long the bar rests at 100% before the screen fades. */
const HOLD_MS = 250
/** Matches the fade's transition in index.html. */
const FADE_MS = 700
/** How quickly the bar catches up with the measured progress, per second. */
const CATCH_UP = 7
/** And once everything is in: nothing is left to wait for, so no lingering. */
const CATCH_UP_DONE = 16

function deferred() {
  let resolve = () => {}
  const promise = new Promise<void>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

const revealing = deferred()
const gone = deferred()

/** Resolves when the screen starts to fade: the page is loaded and can be used. */
export const pageRevealing = revealing.promise
/** Resolves once the screen has faded out and been removed. */
export const pageShown = gone.promise

export function runLoadingScreen() {
  const root = document.getElementById('loader')
  const fill = root?.querySelector<HTMLElement>('.loader__fill')
  const value = root?.querySelector<HTMLElement>('.loader__value')
  if (!root || !fill || !value) {
    finish()
    return
  }

  let shown = 0
  let last = performance.now()

  const frame = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000)
    last = now
    const { fraction, complete } = overall()
    // 100% is kept for the moment everything has actually finished.
    const target = complete ? 1 : Math.min(fraction, 0.99)
    const rate = complete ? CATCH_UP_DONE : CATCH_UP
    shown = Math.max(shown, shown + (target - shown) * (1 - Math.exp(-dt * rate)))
    if (complete && 1 - shown < 0.01) shown = 1

    const percent = Math.floor(shown * 100)
    fill.style.transform = `scaleX(${shown})`
    value.textContent = `${percent}%`
    root.setAttribute('aria-valuenow', String(percent))

    if (shown < 1) requestAnimationFrame(frame)
    else window.setTimeout(leave, HOLD_MS)
  }

  const leave = () => {
    root.classList.add('is-done')
    finish()
    window.setTimeout(() => {
      root.remove()
      gone.resolve()
    }, FADE_MS)
  }

  requestAnimationFrame(frame)
}

function finish() {
  document.documentElement.classList.remove('is-loading')
  revealing.resolve()
  if (!document.getElementById('loader')) gone.resolve()
}
