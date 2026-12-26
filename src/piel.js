// Los materiales de la persona: piel, ojos, cejas, pestañas y pelo. Los dibujos estan en public/cuerpo
import { AdditiveBlending, Color, DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, SRGBColorSpace, TextureLoader } from 'three'

// Los dibujos y el cuerpo se guardan en el dispositivo la primera vez (ver sw.js): al cambiarlos, hay que subir VERSION
const VERSION = 1
export const rutaCuerpo = archivo => `${import.meta.env.BASE_URL}cuerpo/${archivo}?v=${VERSION}`
const cargador = new TextureLoader()

export async function traerDibujo(nombre) {
  const t = await cargador.loadAsync(rutaCuerpo(nombre + '.webp'))
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 8
  return t
}

// La luz entra un poco en la piel y sale rojiza donde empieza la sombra: sin eso parece plastico
const LUZ = /* glsl */ `
#include <opaque_fragment>
#if NUM_DIR_LIGHTS > 0
{
  float frente = dot(geometryNormal, directionalLights[0].direction);
  float borde = smoothstep(-0.45, 0.0, frente) * (1.0 - smoothstep(0.0, 0.5, frente));
  float contorno = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 3.0);
  gl_FragColor.rgb += diffuseColor.rgb * (vec3(0.16, 0.035, 0.015) * borde + vec3(0.2, 0.12, 0.09) * contorno);
}
#endif
`

// La ropa interior esta pintada de verde en el dibujo, que la piel nunca lo es: ahi va la tela y lo demas se tiñe
const TINTE = /* glsl */ `
#ifdef USE_MAP
{
  vec4 punto = texture2D(map, vMapUv);
  float tela = smoothstep(-0.1, 0.0, (punto.g - punto.r) / (punto.g + punto.r + 0.001));
  diffuseColor.rgb = mix(punto.rgb * diffuse, vec3(0.42) * smoothstep(0.1, 0.6, punto.g + 0.2), tela);
}
#endif
`

/** media: el color medio del dibujo; color: el que tiene que quedar */
export function crearPiel(map, { color, media } = {}) {
  const material = new MeshStandardMaterial({ map, roughness: 0.56 })
  if (color) {
    const a = new Color(color), b = new Color(media)
    const c = k => (a[k] * (1 - 0.2 * a[k])) / b[k] // las muy claras, algo menos, que con la luz se quemaban
    material.color.setRGB(c('r'), c('g'), c('b'))
  }
  material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', TINTE).replace('#include <opaque_fragment>', LUZ)
  }
  return material
}

export const crearOjo = map => new MeshPhysicalMaterial({ map, roughness: 0.35 })
// La cornea no se ve: solo su brillo
export const crearCornea = () => new MeshStandardMaterial({ color: '#000000', roughness: 0.04, blending: AdditiveBlending, transparent: true, depthWrite: false })

const teñir = (hex, media) => { const c = new Color(hex); return c.setRGB(c.r / media, c.g / media, c.b / media) }
const MEDIA = 0.3 // el gris medio de los dibujos del pelo y las cejas

export const crearCeja = (map, hex) => new MeshStandardMaterial({ map, color: teñir(hex, MEDIA).multiplyScalar(0.8), roughness: 0.8, transparent: true, depthWrite: false, side: DoubleSide })
export const crearPestana = map => new MeshStandardMaterial({ map, roughness: 0.8, transparent: true, depthWrite: false, side: DoubleSide })

/** El pelo va en dos pasadas: lo tupido y, encima, las puntas medio transparentes */
export function crearPelo(map, hex) {
  const material = new MeshStandardMaterial({ map, color: teñir(hex, MEDIA).multiplyScalar(0.7), roughness: 0.55, side: DoubleSide })
  const tupido = material.clone(), puntas = material.clone()
  tupido.alphaTest = 0.6
  Object.assign(puntas, { transparent: true, depthWrite: false })
  return [tupido, puntas]
}
