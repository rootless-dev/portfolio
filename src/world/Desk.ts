import * as THREE from 'three'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CodeScreen } from './codeScreen'

// The hero's workspace, modelled in Blender (blender/build_desk.py) and
// loaded from public/models/desk.glb. Authored materials ship as they are,
// with their reflectance tuned here; the laptop's display is driven live.

const MODEL_URL = '/models/desk.glb'
const DRACO_PATH = '/draco/'

/** How much of the studio environment each surface reflects. */
const REFLECTANCE: Record<string, number> = {
  alu: 1.4,
  alu_dark: 1.1,
  alu_glass: 1.2,
  bezel: 1.3,
  ceramic: 0.8,
  desk: 0.5,
  mat: 0.2,
}

export class Desk {
  readonly group = new THREE.Group()
  readonly code: CodeScreen
  readonly screenMaterial: THREE.MeshStandardMaterial
  /** Resolves once the model is in the scene; the display's frame is known then. */
  readonly ready: Promise<void>
  /** World-space centre and facing of the display, for the light it casts. */
  readonly screen = { center: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1) }

  private readonly disposables: { dispose(): void }[] = []

  constructor(options: { animate: boolean; shadows: boolean }) {
    this.code = new CodeScreen({ animate: options.animate })
    this.screenMaterial = new THREE.MeshStandardMaterial({
      color: '#000',
      // A matte, anti-glare panel: a glossy one mirrored the key light as a
      // white haze across the code.
      roughness: 0.7,
      metalness: 0,
      emissive: '#ffffff',
      emissiveMap: this.code.texture,
      emissiveIntensity: 1,
      envMapIntensity: 0.18,
    })
    this.disposables.push(this.code, this.screenMaterial)
    this.ready = this.load(options.shadows)
  }

  private async load(shadows: boolean) {
    const draco = new DRACOLoader().setDecoderPath(DRACO_PATH)
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(MODEL_URL)
    draco.dispose()

    const materials = new Set<THREE.Material>()
    gltf.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return
      this.disposables.push(object.geometry)
      object.castShadow = shadows && object.name !== 'desk' && object.name !== 'mat'
      object.receiveShadow = shadows
      if (object.material.name === 'screen') {
        object.material = this.screenMaterial
        object.castShadow = false
        return
      }
      materials.add(object.material)
    })
    for (const material of materials) {
      this.disposables.push(material)
      if (!(material instanceof THREE.MeshStandardMaterial)) continue
      material.envMapIntensity = REFLECTANCE[material.name] ?? 1
      // A white mug under a key light outshines the laptop; keep it a shade down.
      if (material.name === 'ceramic') material.color.multiplyScalar(0.7)
    }

    this.group.add(gltf.scene)
    gltf.scene.updateMatrixWorld(true)
    const screen = gltf.scene.getObjectByName('screen')
    if (screen) {
      new THREE.Box3().setFromObject(screen).getCenter(this.screen.center)
      // The display's quad faces the viewer: Blender's -y, exported as +z.
      this.screen.normal.set(0, 0, 1).applyQuaternion(screen.getWorldQuaternion(new THREE.Quaternion()))
    }
  }

  update(dt: number) {
    this.code.update(dt)
  }

  dispose() {
    this.disposables.forEach((d) => d.dispose())
  }
}
