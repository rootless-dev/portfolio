import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { FXAAPass } from 'three/examples/jsm/postprocessing/FXAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import type { SceneState } from '../choreography/state'
import { FinishShader } from './finish'
import { HazeShader } from './haze'
import { LampFlicker, ScreenWake } from './flicker'
import { Room } from './Room'

// A dark room with a desk in a pool of light. The light itself is baked
// (see lighting.ts); what runs live is its mix: the lamp's failing bulb, the
// display waking up, and the highlights that follow the camera.

/** Composition is authored for 16:9; narrower frames widen the lens part way. */
const AUTHORED_ASPECT = 16 / 9

/** How bright each light plays, against the level it was baked at. */
const LEVEL = { key: 1.1, lamp: 1, screen: 0.42 }
/** How strong the real-time highlights are, against the physically matched level. */
const HIGHLIGHTS = 1

// The real-time lights add only highlights, so they are set in the units the
// bake used: a Blender light of P watts shines as P / 4π here.
const KEY = { color: new THREE.Color(0.9, 0.96, 1.0), intensity: 190 / (4 * Math.PI) }
const LAMP = { color: new THREE.Color(1.0, 0.63, 0.32), intensity: 9 / (4 * Math.PI) }
const SCREEN = { color: new THREE.Color(0.78, 0.87, 1.0), intensity: 0.1 }

/** The overhead light's cone, and how much of its light the room's air scatters. */
const KEY_HALF_ANGLE = THREE.MathUtils.degToRad(25)
const HAZE = 0.005
/** The haze belongs to the wide shot: it thins out between these distances from the display. */
const HAZE_RANGE = { near: 0.9, far: 4.2 }
const BLOOM = { strength: 0.005, radius: 0, threshold: 3 }
const NEAR = { min: 0.004, max: 0.2 }

export type Quality = 'high' | 'low'

export function detectQuality(): Quality {
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const cores = navigator.hardwareConcurrency ?? 4
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8
  return coarse || cores <= 4 || memory <= 4 ? 'low' : 'high'
}

export class Stage {
  /** Resolves when the room has loaded and been drawn. */
  readonly ready: Promise<void>

  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly camera = new THREE.PerspectiveCamera(30, 1, NEAR.min, 40)
  private readonly composer: EffectComposer
  private readonly finish: ShaderPass
  private readonly haze: ShaderPass
  private readonly room: Room
  private readonly keyLight: THREE.SpotLight
  private readonly lampLight: THREE.SpotLight
  private readonly screenLight: THREE.SpotLight
  private readonly lampFlicker = new LampFlicker()
  private readonly screenWake = new ScreenWake()
  private readonly state: SceneState
  private readonly animate: boolean
  private readonly target = new THREE.Vector3()
  private environment?: THREE.WebGLRenderTarget

  private active = true
  private pixelRatio: number
  private frame = 0
  private last = 0
  private time = 0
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
    this.renderer.toneMapping = THREE.AgXToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    // Nothing that casts a shadow moves: the maps are drawn once.
    this.renderer.shadowMap.enabled = high
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
    // Measured on a 2x display: at full density the frame takes 25 ms, at
    // 1.5 it holds 60 fps, and the picture is soft enough not to show it.
    this.pixelRatio = Math.min(window.devicePixelRatio, 1.5)
    this.renderer.setPixelRatio(this.pixelRatio)

    this.scene.background = new THREE.Color('#000000')

    // Three real-time lights where the baked ones are. The baked materials
    // take only their highlights (the sheen on the wood, the glint on the
    // laptop), since the lightmaps already hold the rest.
    this.keyLight = new THREE.SpotLight(KEY.color, 0, 0, THREE.MathUtils.degToRad(25), 0.8, 2)
    this.keyLight.castShadow = high
    this.keyLight.shadow.mapSize.set(2048, 2048)
    this.keyLight.shadow.camera.near = 1.5
    this.keyLight.shadow.camera.far = 6
    this.keyLight.shadow.bias = -0.0003
    this.keyLight.shadow.radius = 5

    this.lampLight = new THREE.SpotLight(LAMP.color, 0, 0, THREE.MathUtils.degToRad(56), 0.35, 2)
    this.lampLight.castShadow = high
    this.lampLight.shadow.mapSize.set(1024, 1024)
    this.lampLight.shadow.camera.near = 0.03
    this.lampLight.shadow.camera.far = 3
    this.lampLight.shadow.bias = -0.0008
    this.lampLight.shadow.radius = 4

    // The display, as a wide soft source set back behind the glass.
    this.screenLight = new THREE.SpotLight(SCREEN.color, 0, 1.6, THREE.MathUtils.degToRad(75), 1, 2)
    this.scene.add(this.keyLight, this.keyLight.target, this.lampLight, this.lampLight.target, this.screenLight, this.screenLight.target)

    this.room = new Room({ shadows: high })
    this.scene.add(this.room.group)

    const renderTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: high ? 4 : 0 })
    this.composer = new EffectComposer(this.renderer, renderTarget)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    this.haze = new ShaderPass(HazeShader)
    this.haze.uniforms.uProjectionInverse.value = this.camera.projectionMatrixInverse
    this.haze.uniforms.uCameraWorld.value = this.camera.matrixWorld
    this.haze.uniforms.uConeCos.value = Math.cos(KEY_HALF_ANGLE)
    this.composer.addPass(this.haze)
    // Only what truly glows blooms: the bulb, the inside of the shade, the
    // display. Kept faint: its widest blur reaches across the whole frame,
    // and any more of it washes the colour out of the wood.
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), BLOOM.strength, BLOOM.radius, BLOOM.threshold))
    this.composer.addPass(new OutputPass())
    // Multisampling averages light before it is tone mapped, which leaves
    // the edge of anything that glows stepped. This smooths the final picture.
    this.composer.addPass(new FXAAPass())
    this.finish = new ShaderPass(FinishShader)
    this.composer.addPass(this.finish)

    this.ready = this.room.ready.then(async () => {
      const { key, lamp, screen } = this.room
      this.keyLight.position.copy(key.at)
      this.keyLight.target.position.copy(key.at).add(key.aim)
      this.haze.uniforms.uLightAt.value.copy(key.at)
      this.haze.uniforms.uLightAim.value.copy(key.aim)
      this.lampLight.position.copy(lamp.at)
      this.lampLight.target.position.copy(lamp.at).add(lamp.aim)
      this.screenLight.position.copy(screen.center).addScaledVector(screen.normal, -0.3)
      this.screenLight.target.position.copy(screen.center).add(screen.normal)
      this.scene.updateMatrixWorld(true)

      this.captureEnvironment()
      this.renderer.shadowMap.needsUpdate = true
      // Compile before the first frame, so that frame never stalls half drawn.
      this.applyState(0)
      await this.renderer.compileAsync(this.scene, this.camera)
      this.render(0)
    })

    this.resize()
  }

  /**
   * Reflections come from the room itself: it is photographed once from
   * above the desk, lit by the overhead light alone, and that picture
   * becomes the environment every surface mirrors. The lamp stays out of
   * it: an environment has no distance, so a bulb this close to the camera
   * would shine on the far end of the floor as if it hung over it.
   */
  private captureEnvironment() {
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType })
    const probe = new THREE.CubeCamera(0.05, 30, cube)
    probe.position.set(0, 1.02, 0.3)
    this.setLights(1, 0, 0)
    probe.update(this.renderer, this.scene)
    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.environment = pmrem.fromCubemap(cube.texture)
    pmrem.dispose()
    cube.dispose()
    this.scene.environment = this.environment.texture
  }

  /** Each light as a fraction of its playing level. */
  private setLights(key: number, lamp: number, screen: number) {
    this.room.setLights(LEVEL.key * key, LEVEL.lamp * lamp, LEVEL.screen * screen)
    this.room.setGlow(lamp, screen)
    this.keyLight.intensity = HIGHLIGHTS * KEY.intensity * LEVEL.key * key
    this.lampLight.intensity = HIGHLIGHTS * LAMP.intensity * LEVEL.lamp * lamp
    this.screenLight.intensity = HIGHLIGHTS * SCREEN.intensity * LEVEL.screen * screen
  }

  resize() {
    this.width = window.innerWidth
    this.height = window.innerHeight
    this.renderer.setSize(this.width, this.height, false)
    this.composer.setPixelRatio(this.pixelRatio)
    this.composer.setSize(this.width, this.height)
    this.camera.aspect = this.width / this.height
    this.finish.uniforms.uAspect.value = this.camera.aspect
    if (!this.animate) this.render(0)
  }

  private applyState(dt: number) {
    const { camera: cam, light } = this.state
    const aspect = this.width / this.height
    let fov = cam.fov
    if (aspect < AUTHORED_ASPECT) {
      const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * (AUTHORED_ASPECT / aspect))
      fov = Math.min(70, THREE.MathUtils.lerp(fov, THREE.MathUtils.radToDeg(half * 2), 0.6))
    }
    this.camera.fov = fov
    this.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2])
    this.target.set(cam.target[0], cam.target[1], cam.target[2])
    this.camera.lookAt(this.target)
    // The near plane follows the camera in: far out it buys depth precision,
    // and at the end it has to fit between the lens and the display.
    const away = this.camera.position.distanceTo(this.room.screen.center)
    this.camera.near = THREE.MathUtils.clamp(away * 0.1, NEAR.min, NEAR.max)
    this.camera.updateProjectionMatrix()

    // From across the room the air shows the beam; up close it would only
    // lay a grey veil over the desk.
    const air = THREE.MathUtils.smoothstep(away, HAZE_RANGE.near, HAZE_RANGE.far)
    this.haze.uniforms.uHaze.value.copy(KEY.color).multiplyScalar(KEY.intensity * LEVEL.key * HAZE * air)
    this.haze.enabled = air > 0

    // A still frame (reduced motion) holds both lights steady.
    if (this.animate) this.lampFlicker.update(dt)
    this.screenWake.update(dt, light.screenOn, !this.animate)
    this.setLights(1, this.lampFlicker.value, this.screenWake.value * light.screenGain)

    this.time += dt
    this.finish.uniforms.uTime.value = this.time
    this.haze.uniforms.uTime.value = this.time
    this.finish.uniforms.uFade.value = light.fade
  }

  render(dt: number) {
    this.applyState(dt)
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
    }
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick)
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000)
    this.last = now
    if (document.hidden || !this.active) return
    this.render(dt)
    this.adapt(dt)
  }

  start() {
    if (this.animate) this.frame = requestAnimationFrame(this.tick)
    else this.ready.then(() => this.render(0))
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    this.room.dispose()
    this.environment?.dispose()
    this.keyLight.dispose()
    this.lampLight.dispose()
    this.screenLight.dispose()
    this.composer.dispose()
    this.renderer.dispose()
  }
}
