import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACO_PATH, LIGHT_GROUPS, MODEL_URL, sceneFileUrls } from '../loading/sceneFiles'
import { lightLevels, loadLightMaps, useBakedLight } from './lighting'

// The hero's room: a desk on a concrete floor, a laptop and a lamp, modelled
// and lit in Blender (blender/build_scene.py) and loaded from
// public/models. The baked light is mixed here; the display and the bulb,
// the two things that glow, are drawn live.

const BULB_TINT = new THREE.Color(1.0, 0.74, 0.46)
/** Radiance of the display's white and of the bulb at full brightness. */
const SCREEN_GLOW = 3.2
const BULB_GLOW = 12

/** The display's diodes, per metre: coarser than a real panel, to be seen sooner. */
const DIODE_PITCH = 0.0006
const SCREEN_SIZE = { w: 0.3427, h: 0.2215 }

/** Blender's axes (z up, the viewer at -y) to three's (y up, the viewer at +z). */
const fromBlender = ([x, y, z]: number[]) => new THREE.Vector3(x, z, -y)

// Past a certain size on screen the display stops being a white sheet and
// shows what it is made of: rows of red, green and blue diodes.
const DIODES = /* glsl */ `
#ifdef USE_EMISSIVEMAP
	totalEmissiveRadiance *= texture2D( emissiveMap, vEmissiveMapUv ).rgb;
	vec2 cell = vEmissiveMapUv * vec2( ${(SCREEN_SIZE.w / DIODE_PITCH).toFixed(1)}, ${(SCREEN_SIZE.h / DIODE_PITCH).toFixed(1)} );
	float resolved = smoothstep( 4.0, 13.0, 1.0 / max( fwidth( cell.x ), 1e-4 ) );
	if ( resolved > 0.0 ) {
		vec2 inCell = fract( cell );
		float stripe = inCell.x * 3.0;
		// Distance from the middle of the diode, 0 to 0.5 each way.
		vec2 off = abs( vec2( fract( stripe ), inCell.y ) - 0.5 );
		float lit = ( 1.0 - smoothstep( 0.22, 0.4, off.x ) ) * ( 1.0 - smoothstep( 0.3, 0.43, off.y ) );
		vec3 diode = stripe < 1.0 ? vec3( 1.0, 0.0, 0.0 ) : stripe < 2.0 ? vec3( 0.0, 1.0, 0.0 ) : vec3( 0.0, 0.0, 1.0 );
		totalEmissiveRadiance *= mix( vec3( 1.0 ), diode * lit * 4.4, resolved );
	}
#endif
`

/**
 * What the display shows once awake: no content, only light. Deep blue at
 * the edges, rising to white at the centre, where the camera goes in. Soft
 * blobs of colour, each [x, y, radius, stretch, colour], x and radius as
 * fractions of the width and y of the height.
 */
const PANEL_GLOWS: [number, number, number, number, string][] = [
  [0.16, 0.82, 0.46, 1.5, '58, 52, 214'],
  [0.86, 0.2, 0.42, 1.3, '40, 150, 255'],
  [0.5, 0.52, 0.5, 1.7, '120, 176, 255'],
  [0.5, 0.5, 0.27, 1.6, '255, 255, 255'],
]

const PANEL_INSET = 3

function panelTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round((canvas.width * SCREEN_SIZE.h) / SCREEN_SIZE.w)
  const { width, height } = canvas
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)
  // The lit area stops just short of the quad's edge, so its outline is
  // drawn by texture filtering and stays smooth at any distance.
  ctx.beginPath()
  ctx.roundRect(PANEL_INSET, PANEL_INSET, width - PANEL_INSET * 2, height - PANEL_INSET * 2, 16)
  ctx.clip()

  const base = ctx.createLinearGradient(0, 0, width * 0.3, height)
  base.addColorStop(0, '#040c26')
  base.addColorStop(1, '#0a2466')
  ctx.fillStyle = base
  ctx.fillRect(0, 0, width, height)

  ctx.globalCompositeOperation = 'lighter'
  for (const [x, y, radius, stretch, colour] of PANEL_GLOWS) {
    ctx.save()
    ctx.translate(x * width, y * height)
    ctx.scale(stretch, 1)
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * width)
    glow.addColorStop(0, `rgba(${colour}, 1)`)
    glow.addColorStop(0.35, `rgba(${colour}, 0.62)`)
    glow.addColorStop(0.7, `rgba(${colour}, 0.16)`)
    glow.addColorStop(1, `rgba(${colour}, 0)`)
    ctx.fillStyle = glow
    ctx.fillRect(-width * 2, -height * 2, width * 4, height * 4)
    ctx.restore()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export class Room {
  readonly group = new THREE.Group()
  /** Resolves once the model and its lightmaps are in the scene. */
  readonly ready: Promise<void>
  /** World-space centre and facing of the display. */
  readonly screen = { center: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1) }
  /** Where the lamp's bulb is and where its shade points. */
  readonly lamp = { at: new THREE.Vector3(), aim: new THREE.Vector3(0, -1, 0) }
  /** Where the overhead light is and where it points. */
  readonly key = { at: new THREE.Vector3(0, 4, 0), aim: new THREE.Vector3(0, -1, 0) }

  private readonly screenMaterial: THREE.MeshStandardMaterial
  private readonly bulbMaterial = new THREE.MeshBasicMaterial()
  /** The radiance each light's lightmap stands for at its full value. */
  private readonly scales = new THREE.Vector3(1, 1, 1)
  private readonly disposables: { dispose(): void }[] = []

  constructor(options: { shadows: boolean }) {
    const panel = panelTexture()
    this.screenMaterial = new THREE.MeshStandardMaterial({
      color: '#000',
      roughness: 0.08,
      metalness: 0,
      emissive: '#fff',
      emissiveMap: panel,
      emissiveIntensity: 0,
      // The display lies a hair above the lid's glass: from across the room
      // the depth buffer cannot tell them apart without this.
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -8,
    })
    this.screenMaterial.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', DIODES)
    }
    this.disposables.push(panel, this.screenMaterial, this.bulbMaterial)
    this.ready = this.load(options.shadows)
  }

  private async load(shadows: boolean) {
    // The files were downloaded while the page started (loading/sceneFiles.ts);
    // the loaders are pointed at those copies instead of the network.
    const files = await sceneFileUrls()
    const manager = new THREE.LoadingManager()
    manager.setURLModifier((url) => files.get(url) ?? url)

    const draco = new DRACOLoader(manager).setDecoderPath(DRACO_PATH)
    const [gltf, ...lightMaps] = await Promise.all([
      new GLTFLoader(manager).setDRACOLoader(draco).loadAsync(MODEL_URL),
      ...LIGHT_GROUPS.map((group) => loadLightMaps(group, manager)),
    ])
    draco.dispose()
    const root = gltf.scene

    LIGHT_GROUPS.forEach((name, index) => {
      const object = root.getObjectByName(name)
      if (!object) throw new Error(`desk.glb has no "${name}"`)
      const maps = lightMaps[index]
      this.disposables.push(...Object.values(maps))
      const scale = object.userData.lightScale as number[] | undefined
      if (scale) this.scales.fromArray(scale)
      object.traverse((child) => {
        if (!(child instanceof THREE.Mesh) || !(child.material instanceof THREE.MeshStandardMaterial)) return
        useBakedLight(child.material, maps, name)
      })
    })

    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      this.disposables.push(object.geometry)
      object.castShadow = shadows
      object.receiveShadow = shadows
      const material = object.material as THREE.Material
      if (material.name === 'screen') {
        object.material = this.screenMaterial
        object.castShadow = false
      } else if (material.name === 'bulb') {
        object.material = this.bulbMaterial
        object.castShadow = false
        object.receiveShadow = false
      } else {
        this.disposables.push(material)
        if (material instanceof THREE.MeshStandardMaterial) {
          for (const map of [material.map, material.normalMap, material.roughnessMap]) {
            if (!map) continue
            map.anisotropy = 8
            this.disposables.push(map)
          }
        }
      }
    })

    this.group.add(root)
    root.updateMatrixWorld(true)

    const screen = root.getObjectByName('screen')
    if (screen) {
      new THREE.Box3().setFromObject(screen).getCenter(this.screen.center)
      // The display's quad faces Blender's -y before its tilt: three's +z.
      const tilt = Math.atan2(...this.tiltOf(screen))
      this.screen.normal.set(0, Math.sin(tilt), Math.cos(tilt))
    }
    const bulb = root.getObjectByName('bulb')
    if (bulb) {
      new THREE.Box3().setFromObject(bulb).getCenter(this.lamp.at)
      if (bulb.userData.aim) this.lamp.aim.copy(fromBlender(bulb.userData.aim)).normalize()
    }
    const floor = root.getObjectByName('floor')
    if (floor?.userData.keyAt) {
      this.key.at.copy(fromBlender(floor.userData.keyAt))
      this.key.aim.copy(fromBlender(floor.userData.keyAim)).normalize()
    }
  }

  /** The display's lean back from upright, as [rise, run] of its height. */
  private tiltOf(screen: THREE.Object3D): [number, number] {
    const size = new THREE.Box3().setFromObject(screen).getSize(new THREE.Vector3())
    return [size.z, size.y]
  }

  /** Sets how bright each light falls on the room: 1 is the level it was baked at. */
  setLights(key: number, lamp: number, screen: number) {
    lightLevels.value.set(key * this.scales.x, lamp * this.scales.y, screen * this.scales.z).multiplyScalar(Math.PI)
  }

  /** Sets how bright the bulb and the display themselves look, 0 to 1. */
  setGlow(lamp: number, screen: number) {
    this.bulbMaterial.color.copy(BULB_TINT).multiplyScalar(BULB_GLOW * lamp)
    this.screenMaterial.emissiveIntensity = SCREEN_GLOW * screen
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose())
  }
}
