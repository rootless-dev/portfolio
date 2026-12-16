import { task } from './progress'

// The files the 3D scene is made of. They are fetched the moment the page
// starts, alongside the scene's code rather than after it, and read byte by
// byte so the loading screen can show how far each one has got. The scene
// then reads them from memory (see Room.ts) instead of downloading again.
//
// This module stays free of three.js: it runs in the page's first bundle.

export const MODEL_URL = '/models/desk.glb'
export const DRACO_PATH = '/draco/'

/** The mesh groups that carry lightmaps, and the lights each group is lit by. */
export const LIGHT_GROUPS = ['floor', 'furniture', 'laptop'] as const
export const LIGHTS = ['key', 'lamp', 'screen'] as const

export const lightMapUrl = (group: string, light: string) => `/models/light-${group}-${light}.webp`

const FILES = [
  MODEL_URL,
  ...LIGHT_GROUPS.flatMap((group) => LIGHTS.map((light) => lightMapUrl(group, light))),
  // DRACOLoader asks for these two when WebAssembly is available, which is
  // everywhere WebGL 2 is.
  `${DRACO_PATH}draco_wasm_wrapper.js`,
  `${DRACO_PATH}draco_decoder.wasm`,
]

/** What a download weighs while its size is unknown: a compressed response does not say. */
const UNKNOWN_SIZE = 200_000

const downloads = new Map<string, Promise<Blob>>()
let objectUrls: Promise<Map<string, string>> | undefined

async function download(url: string): Promise<Blob> {
  const progress = task(`file ${url}`)
  try {
    const response = await fetch(url)
    if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${response.status}`)
    // A compressed response's length counts the bytes on the wire, not the
    // ones read here.
    const length = response.headers.get('content-encoding') ? 0 : Number(response.headers.get('content-length'))
    progress.size(length > 0 ? length : UNKNOWN_SIZE)
    const reader = response.body.getReader()
    const chunks: Uint8Array<ArrayBuffer>[] = []
    let read = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      read += value.byteLength
      if (length > 0) progress.progress(read / length)
    }
    return new Blob(chunks, { type: response.headers.get('content-type') ?? '' })
  } finally {
    progress.finish()
  }
}

/** Starts every download. Safe to call more than once. */
export function preloadSceneFiles() {
  for (const url of FILES) {
    if (downloads.has(url)) continue
    const pending = download(url)
    // A failure is reported where the files are used; until then it is not unhandled.
    pending.catch(() => {})
    downloads.set(url, pending)
  }
}

/**
 * Resolves, once every file is in, to a map from each file's URL to an
 * in-memory copy of it. Rejects if any download failed.
 */
export function sceneFileUrls(): Promise<Map<string, string>> {
  preloadSceneFiles()
  objectUrls ??= Promise.all(FILES.map((url) => downloads.get(url)!)).then(
    (blobs) => new Map(FILES.map((url, i) => [url, URL.createObjectURL(blobs[i])])),
  )
  return objectUrls
}

/** Frees the in-memory copies, once the scene has been built from them. */
export function releaseSceneFiles() {
  objectUrls?.then((urls) => urls.forEach((url) => URL.revokeObjectURL(url)), () => {})
  objectUrls = undefined
  downloads.clear()
}
