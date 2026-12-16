// How far the page has loaded, measured rather than guessed. Everything the
// page needs before it is shown registers a task here; the loading screen
// reads their combined progress every frame.
//
// A task weighs what it costs. A download weighs its size in bytes, learnt
// from the response itself; work that is not a download (running the 3D
// scene's code, compiling its shaders) weighs an equivalent number of bytes,
// so the bar moves at about the same pace through both.

type Task = {
  /** Bytes, or null until a download's size is known. */
  weight: number | null
  /** Fraction done, 0 to 1. */
  done: number
  finished: boolean
}

const tasks = new Map<string, Task>()
let sealed = false

export type TaskHandle = {
  /** Sets the task's weight, once known: a download's size. */
  size(bytes: number): void
  /** Reports the fraction done, 0 to 1. */
  progress(fraction: number): void
  /** Marks the task finished, whether it worked or failed. */
  finish(): void
}

/**
 * Registers a task, or returns the one already registered under that name.
 * A task without a weight counts towards the total once it is given one.
 */
export function task(name: string, weight: number | null = null): TaskHandle {
  let entry = tasks.get(name)
  if (!entry) {
    entry = { weight, done: 0, finished: false }
    tasks.set(name, entry)
  }
  const t = entry
  return {
    size(bytes) {
      if (!t.finished && bytes > 0) t.weight = bytes
    },
    progress(fraction) {
      if (!t.finished) t.done = Math.min(1, Math.max(t.done, fraction))
    },
    finish() {
      t.finished = true
      t.done = 1
    },
  }
}

/** Declares that every task has been registered: the page is done once they finish. */
export function seal() {
  sealed = true
}

/** The weighted fraction done, and whether everything has finished. */
export function overall() {
  let weight = 0
  let done = 0
  let complete = sealed
  for (const t of tasks.values()) {
    if (!t.finished) complete = false
    if (t.weight === null) continue
    weight += t.weight
    done += t.weight * t.done
  }
  return { fraction: weight > 0 ? done / weight : 0, complete }
}
