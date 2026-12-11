import * as THREE from 'three'

/**
 * A photo-studio environment painted on a small canvas: dark grey walls, a
 * large softbox overhead, two strip lights and a small cool fill behind.
 * Used for reflections only; it is what makes the aluminium read as silver.
 *
 * It replaces three's RoomEnvironment, whose PMREM pass compiled full PBR
 * materials for a whole room: about 480 ms of blocked main thread on a cold
 * first visit, against two small shaders here.
 */
export function studioEnvironment(renderer: THREE.WebGLRenderer) {
  const width = 256
  const height = 128
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')

  // Equirectangular: x is longitude (0 to 2π), y runs from straight up to
  // straight down. Walls dark grey rather than black, so metal facing them
  // stays metal-grey instead of going to ink.
  const walls = ctx.createLinearGradient(0, 0, 0, height)
  walls.addColorStop(0, '#2a2c31')
  walls.addColorStop(0.5, '#1c1e22')
  walls.addColorStop(1, '#0c0d0f')
  ctx.fillStyle = walls
  ctx.fillRect(0, 0, width, height)

  // Overhead softbox: broad and soft, the main source of the silver sheen.
  const overhead = ctx.createRadialGradient(width * 0.5, 0, 8, width * 0.5, 0, 92)
  overhead.addColorStop(0, '#ffffff')
  overhead.addColorStop(0.6, '#e6e8ec')
  overhead.addColorStop(1, 'rgba(40, 42, 47, 0)')
  ctx.fillStyle = overhead
  ctx.fillRect(0, 0, width, 80)

  // Two tall strip lights, front left and back right: long highlights.
  const strip = (x: number) => {
    const g = ctx.createLinearGradient(x, 0, x + width * 0.07, 0)
    g.addColorStop(0, 'rgba(255,255,255,0)')
    g.addColorStop(0.5, '#f4f6fa')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = g
    ctx.fillRect(x, height * 0.18, width * 0.07, height * 0.46)
  }
  strip(width * 0.13)
  strip(width * 0.58)

  // A small cool fill behind: the blue rim, seen in reflections.
  ctx.fillStyle = 'rgba(47, 125, 255, 0.35)'
  ctx.fillRect(width * 0.7, height * 0.4, width * 0.08, height * 0.1)

  const texture = new THREE.CanvasTexture(canvas)
  texture.mapping = THREE.EquirectangularReflectionMapping
  texture.colorSpace = THREE.SRGBColorSpace

  const pmrem = new THREE.PMREMGenerator(renderer)
  const target = pmrem.fromEquirectangular(texture)
  pmrem.dispose()
  texture.dispose()
  return target
}
