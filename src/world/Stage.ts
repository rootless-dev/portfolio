import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import type { SceneState } from '../choreography/state'
import { Desk } from './Desk'
import { studioEnvironment } from './studioEnvironment'

// A product shot of the workspace: black studio, a soft key light from above
// left, a blue rim from behind, and the laptop's display lighting the desk.

/** Composition is authored for 16:9; narrower frames widen the lens part way. */
const AUTHORED_ASPECT = 16 / 9

export type Quality = 'high' | 'low'

export function detectQuality(): Quality {
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency ?? 4
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  return coarse || cores <= 4 || memory <= 4 ? 'low' : 'high'
}

export class Stage {
  /** Resolves when the model has loaded and been drawn. */
  readonly ready: Promise<void>

  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20)
  private readonly composer: EffectComposer
  private readonly desk: Desk
  private readonly screenLight: THREE.SpotLight
  private readonly envTarget: THREE.WebGLRenderTarget
  private readonly state: SceneState
  private readonly animate: boolean
  private readonly target = new THREE.Vector3()

  private active = true
  private pixelRatio: number
  private frame = 0
  private last = 0
  private slowFrames = 0
  private width = 1
  private height = 1

  constructor(canvas: HTMLCanvasElement, state: SceneState, options: { quality: Quality; animate: boolean }) {
    this.state = state
    this.animate = options.animate
    const high = options.quality === 'high'

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
    // Checking each shader's compile status is a synchronous round trip to
    // the GPU process: in production it made the main thread wait out every
    // cold compile. Keep it for development, where errors need reporting.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = high
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.pixelRatio = Math.min(window.devicePixelRatio, high ? 2 : 1.5)
    this.renderer.setPixelRatio(this.pixelRatio)

    this.scene.background = new THREE.Color('#000000')

    // Studio reflections: what makes aluminium read as aluminium.
    this.envTarget = studioEnvironment(this.renderer)
    this.scene.environment = this.envTarget.texture
    this.scene.environmentIntensity = 0.75

    // Key: a soft overhead spot, slightly warm, the only shadow caster.
    const key = new THREE.SpotLight('#fff6ee', 3.2, 4, Math.PI / 6, 0.9, 1.4)
    key.position.set(-0.7, 1.25, 0.55)
    key.target.position.set(0, 0, -0.05)
    key.castShadow = high
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.bias = -0.0004
    key.shadow.normalBias = 0.002
    key.shadow.radius = 6
    this.scene.add(key, key.target)

    // Rim: blue, low from behind and to the right, grazing the silhouettes
    // rather than lighting the desk top.
    const rim = new THREE.DirectionalLight('#2f7dff', 0.9)
    rim.position.set(0.9, 0.22, -1.1)
    this.scene.add(rim)

    // The display lights what is in front of it. A wide, soft spot rather
    // than a RectAreaLight: that light's lookup tables added ~200 KB and
    // most of the stage's start-up cost, for a difference hard to see here.
    this.screenLight = new THREE.SpotLight('#9ec4ff', 0, 0.9, Math.PI / 2.6, 1, 2)
    this.scene.add(this.screenLight, this.screenLight.target)

    this.desk = new Desk({ animate: options.animate, shadows: high })
    this.scene.add(this.desk.group)
    this.ready = this.desk.ready.then(async () => {
      const { center, normal } = this.desk.screen
      this.screenLight.position.copy(center).addScaledVector(normal, 0.02)
      this.screenLight.target.position.copy(center).addScaledVector(normal, 0.5).add(new THREE.Vector3(0, -0.18, 0))
      // Compile before the first frame, so that frame never stalls half drawn.
      this.applyState()
      await this.renderer.compileAsync(this.scene, this.camera)
      this.render()
    })

    const renderTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: high ? 4 : 0 })
    this.composer = new EffectComposer(this.renderer, renderTarget)
    // No bloom: it smeared specular highlights on the aluminium into haze,
    // and the display reads as lit without it.
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.composer.addPass(new OutputPass())

    this.resize()
  }

  resize() {
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.renderer.setSize(this.width, this.height, false)
    this.composer.setPixelRatio(this.pixelRatio)
    this.composer.setSize(this.width, this.height)
    this.camera.aspect = this.width / this.height
    if (!this.animate) this.render()
  }

  private applyState() {
    const { camera: cam, light } = this.state
    const aspect = this.width / this.height
    let fov = cam.fov
    if (aspect < AUTHORED_ASPECT) {
      const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (AUTHORED_ASPECT / aspect))
      fov = Math.min(64, THREE.MathUtils.lerp(fov, THREE.MathUtils.radToDeg(half * 2), 0.6))
    }
    this.camera.fov = fov
    this.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2])
    this.target.set(cam.target[0], cam.target[1], cam.target[2])
    this.camera.lookAt(this.target)
    this.camera.updateProjectionMatrix()

    this.renderer.toneMappingExposure = light.exposure
    this.desk.screenMaterial.emissiveIntensity = light.screen
    this.screenLight.intensity = light.screen * 0.55
  }

  render() {
    this.applyState()
    this.composer.render()
  }

  /** Stops drawing while the canvas is off screen. */
  setActive(active: boolean) {
    this.active = active
  }

  /** Steps resolution down, then drops shadows, while frames run long. */
  private adapt(dt: number) {
    if (dt > 1 / 45) this.slowFrames++
    else this.slowFrames = Math.max(0, this.slowFrames - 1)
    if (this.slowFrames < 90) return
    this.slowFrames = 0
    if (this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25)
      this.renderer.setPixelRatio(this.pixelRatio)
      this.resize()
    } else if (this.renderer.shadowMap.enabled) {
      this.renderer.shadowMap.enabled = false
    }
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000)
    this.last = now
    if (document.hidden || !this.active) return
    this.desk.update(dt)
    this.render()
    this.adapt(dt)
  }

  start() {
    if (this.animate) this.frame = requestAnimationFrame(this.tick)
    else this.render()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.desk.dispose()
    this.envTarget.dispose()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
