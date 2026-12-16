import * as THREE from 'three'
import { lightMapUrl, LIGHTS } from '../loading/sceneFiles'

// The room's light is path traced ahead of time (blender/build_scene.py):
// one lightmap per light, so each can be dimmed on its own at runtime. This
// file teaches three's standard material to add the three of them up.

export type LightName = (typeof LIGHTS)[number]
export type LightMaps = Record<LightName, THREE.Texture>

/**
 * How bright each light is right now, as the radiance its lightmap's full
 * value stands for. One vector shared by every baked material.
 */
export const lightLevels = { value: new THREE.Vector3() }

const SAMPLERS = /* glsl */ `
uniform sampler2D uLightLamp;
uniform sampler2D uLightScreen;
uniform vec3 uLightLevels;
`

// The lightmaps store the square root of the light, to spend their 8 bits
// where the eye needs them: in the dark.
const SUM = /* glsl */ `
vec3 bakedKey = lightMapTexel.rgb;
vec3 bakedLamp = texture2D( uLightLamp, vLightMapUv ).rgb;
vec3 bakedScreen = texture2D( uLightScreen, vLightMapUv ).rgb;
vec3 lightMapIrradiance = bakedKey * bakedKey * uLightLevels.x + bakedLamp * bakedLamp * uLightLevels.y + bakedScreen * bakedScreen * uLightLevels.z;
`

function swap(source: string, find: string, replacement: string) {
  if (!source.includes(find)) throw new Error(`three.js shader changed: "${find}" not found`)
  return source.replace(find, replacement)
}

// The baked light replaces every diffuse source: the environment map's
// share goes, and so does the real-time lights' (they stay for highlights).
const maps = swap(
  swap(THREE.ShaderChunk.lights_fragment_maps, 'vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;', SUM),
  'iblIrradiance += getIBLIrradiance( geometryNormal );',
  '',
)

/** Lights a material from the baked lightmaps instead of three's own diffuse light. */
export function useBakedLight(material: THREE.MeshStandardMaterial, lightMaps: LightMaps, cacheKey: string) {
  // The key light rides three's own lightmap slot, which also switches on
  // the second UV set; the other two are added next to it.
  material.lightMap = lightMaps.key
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uLightLamp = { value: lightMaps.lamp }
    shader.uniforms.uLightScreen = { value: lightMaps.screen }
    shader.uniforms.uLightLevels = lightLevels
    let fragment = shader.fragmentShader
    fragment = swap(fragment, '#include <lightmap_pars_fragment>', `#include <lightmap_pars_fragment>\n${SAMPLERS}`)
    fragment = swap(fragment, '#include <lights_fragment_maps>', maps)
    fragment = swap(fragment, '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse = vec3( 0.0 );')
    shader.fragmentShader = fragment
  }
  material.customProgramCacheKey = () => `baked-light-${cacheKey}`
}

/** Loads one group's three lightmaps, through `manager` (which knows where the files are). */
export async function loadLightMaps(group: string, manager: THREE.LoadingManager): Promise<LightMaps> {
  const loader = new THREE.TextureLoader(manager)
  const load = async (light: LightName) => {
    const texture = await loader.loadAsync(lightMapUrl(group, light))
    // Data, laid out the way glTF lays out UVs, read from the second UV set.
    texture.colorSpace = THREE.NoColorSpace
    texture.flipY = false
    texture.channel = 1
    texture.generateMipmaps = false
    texture.minFilter = THREE.LinearFilter
    return texture
  }
  const [key, lamp, screen] = await Promise.all(LIGHTS.map(load))
  return { key, lamp, screen }
}
