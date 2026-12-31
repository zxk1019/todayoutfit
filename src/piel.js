// Los materiales de la persona: piel, ojos, cejas, pestañas y pelo. Los dibujos estan en public/cuerpo
import {
  AdditiveBlending, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, RepeatWrapping, ShaderChunk, SRGBColorSpace, TextureLoader, Vector4
} from 'three'

// Los dibujos y el cuerpo se guardan en el dispositivo la primera vez (ver sw.js): al cambiarlos, hay que subir VERSION
const VERSION = 1
export const rutaCuerpo = archivo => `${import.meta.env.BASE_URL}cuerpo/${archivo}?v=${VERSION}`
const cargador = new TextureLoader()

export async function traerDibujo(nombre, color = true) {
  const t = await cargador.loadAsync(rutaCuerpo(nombre + '.webp'))
  t.colorSpace = color ? SRGBColorSpace : NoColorSpace
  t.anisotropy = 8
  return t
}

// La luz entra un poco en la piel y sale rojiza donde empieza la sombra: sin eso parece plastico. Y brilla en dos capas:
// una mate y otra fina, de la grasa
const LUZ = /* glsl */ `
void luzDePiel(const in IncidentLight l, vec3 pos, vec3 n, vec3 v, vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
  float d = dot(vLisa, l.direction), fino = dot(n, l.direction);
  vec3 entra = vec3(0.32, 0.12, 0.07);
  vec3 luz = saturate((vec3(mix(d, fino, 0.35), mix(d, fino, 0.7), mix(d, fino, 0.8)) + entra) / ((1.0 + entra) * (1.0 + entra)));
  r.directDiffuse += l.color * luz * BRDF_Lambert(m.diffuseContribution);
  PhysicalMaterial grasa = m;
  grasa.roughness = 0.3;
  r.directSpecular += l.color * saturate(fino) * (0.75 * BRDF_GGX(l.direction, v, n, m) + 0.2 * BRDF_GGX(l.direction, v, n, grasa));
}
`

// Las manchas suaves de la piel, que en el dibujo no caben
const POROS = /* glsl */ `
varying vec3 vSitio, vLisa;
uniform sampler2D uDetalle, uRelieve;
uniform vec4 uCara;
float azar(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float ruido(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(azar(i), azar(i + vec3(1, 0, 0)), f.x), mix(azar(i + vec3(0, 1, 0)), azar(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(azar(i + vec3(0, 0, 1)), azar(i + vec3(1, 0, 1)), f.x), mix(azar(i + vec3(0, 1, 1)), azar(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`
// La piel de cerca, en un cuadro de 2 cm que se repite: los poros y la red de rayitas que los une. En rojo y verde hacia
// donde se inclina, y en azul la altura. Al alejarse, la tarjeta grafica hace la media y se va quedando lisa
const LADO = 512
let detalle = null
function crearDetalle() {
  if (detalle) return detalle
  let n = 11
  const azar = () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  // Un punto al azar en cada casilla; el poro es un hoyo, y entre celdas va la raya
  const celdas = lado => ({ lado, p: Float32Array.from({ length: lado * lado * 3 }, azar) })
  const cerca = ({ lado, p }, x, y) => {
    x *= lado / LADO; y *= lado / LADO
    const i = Math.floor(x), j = Math.floor(y)
    let a = 9, b = 9, cual = 0
    for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) {
      const c = (((j + v + lado) % lado) * lado + ((i + u + lado) % lado)) * 3
      const px = i + u + p[c] - x, py = j + v + p[c + 1] - y, d = Math.sqrt(px * px + py * py) // hypot es mucho mas lento
      if (d < a) { b = a; a = d; cual = p[c + 2] } else if (d < b) b = d
    }
    return [a, b, cual]
  }
  const grandes = celdas(26), red = celdas(46), fina = celdas(90)
  const h = new Float32Array(LADO * LADO)
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const [d, , cual] = cerca(grandes, x, y), [a, b] = cerca(red, x, y), [c, e] = cerca(fina, x, y)
    const poro = Math.max(0, 1 - d / (0.14 + 0.2 * cual)) ** 1.5 * (0.3 + 0.7 * cual)
    h[y * LADO + x] = 0.45 * Math.min(1, (b - a) * 2.6) + 0.18 * Math.min(1, (e - c) * 2.2) - 1.15 * poro
  }
  const datos = new Uint8Array(LADO * LADO * 4), en = (x, y) => h[((y + LADO) % LADO) * LADO + ((x + LADO) % LADO)]
  for (let y = 0; y < LADO; y++) for (let x = 0; x < LADO; x++) {
    const v = q => Math.min(255, Math.max(0, 128 + 260 * q))
    datos.set([v(en(x - 1, y) - en(x + 1, y)), v(en(x, y - 1) - en(x, y + 1)), Math.min(255, Math.max(0, 150 + 90 * en(x, y))), 255], (y * LADO + x) * 4)
  }
  detalle = new DataTexture(datos, LADO, LADO)
  Object.assign(detalle, { wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true })
  return detalle
}

// Donde esta la cara en el dibujo de la piel: ahi va el relieve de los parpados, los labios y las arrugas finas (relieve-cara.webp)
export const CARA = { x: 1390 / 2048, y: 700 / 2048, ancho: 560 / 2048, alto: 760 / 2048 }
const RELIEVE = /* glsl */ `
#include <normal_fragment_maps>
{
  float claro = smoothstep(0.0, 0.3, dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))); // en la piel oscura el brillo se ve mas
  vec2 g = detallePiel.xy * (1.0 - 0.75 * labio) * mix(0.2, 0.46, claro) + rayasLabio * mix(0.6, 1.0, claro);
  vec2 c = (vec2(vMapUv.x, 1.0 - vMapUv.y) - uCara.xy) / uCara.zw;
  if (c.x > 0.0 && c.y > 0.0 && c.x < 1.0 && c.y < 1.0) g += (texture2D(uRelieve, vec2(c.x, 1.0 - c.y)).rg * 2.0 - 1.0 - 0.004) * 1.5;
  // Hacia donde crece el dibujo por la superficie
  vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
  vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv);
  vec3 r1 = cross(py, normal), r2 = cross(normal, px), t = r1 * ux.x + r2 * uy.x, b = r1 * ux.y + r2 * uy.y;
  float l = inversesqrt(max(max(dot(t, t), dot(b, b)), 1e-20)) * faceDirection;
  normal = normalize(normal + (t * g.x + b * g.y) * l);
}
`

// La ropa interior esta pintada de verde en el dibujo, que la piel nunca lo es: ahi va la tela y lo demas se tiñe
const TINTE = /* glsl */ `
float labio = 0.0;
vec2 rayasLabio = vec2(0.0);
vec3 detallePiel = vec3(0.0);
#ifdef USE_MAP
{
  vec4 punto = texture2D(map, vMapUv);
  float tela = smoothstep(0.1, 0.35, (punto.g - punto.r) / (punto.g + punto.r + 0.01));
  punto.g = mix(min(punto.g, punto.r * 0.95), punto.g, tela);
  detallePiel = texture2D(uDetalle, vMapUv * 29.0).rgb;
  detallePiel.xy = (detallePiel.xy * 2.0 - 1.0 - 0.004) * (1.0 - tela) * (0.7 + 0.6 * ruido(vSitio * 45.0));
  float mancha = ruido(vSitio * 38.0) * 0.6 + ruido(vSitio * 110.0) * 0.4 - 0.5;
  vec3 piel = punto.rgb * diffuse * vec3(1.04, 0.965, 1.0) * (1.0 + mancha * vec3(0.05, -0.1, -0.08)) * (0.88 + 0.2 * detallePiel.z);

  // Los labios: mas apagados que en el dibujo, con sus rayitas y algo humedos
  vec2 l = (vMapUv - vec2(${(1860 / 2048).toFixed(5)}, ${(1 - 1060 / 2048).toFixed(5)})) * 2048.0;
  labio = (1.0 - smoothstep(0.75, 1.1, length(l / vec2(33.0, 45.0)))) * smoothstep(0.02, 0.12, (punto.r - punto.g) / (punto.r + punto.g + 0.01));
  if (labio > 0.0) {
    float claro = dot(piel, vec3(0.3, 0.6, 0.1));
    vec2 r = vec2(l.y * 0.95 + 0.6 * sin(l.x * 0.35), l.x * 0.09);
    float raya = ruido(vec3(r, 3.0)), otra = ruido(vec3(r + vec2(0.35, 0.0), 3.0));
    piel = mix(piel, mix(piel, claro * vec3(1.62, 0.8, 0.68), 0.5) * (0.8 + 0.16 * raya), labio);
    rayasLabio = vec2(0.0, (raya - otra) * 0.55 * labio);
  }
  diffuseColor.rgb = mix(piel, vec3(0.42) * smoothstep(0.1, 0.6, punto.g + 0.2), tela);
}
#endif
`

/** media: el color medio del dibujo; color: el que tiene que quedar */
export function crearPiel(map, { color, media } = {}, relieve = null) {
  const material = new MeshStandardMaterial({ map, roughness: 0.52 })
  if (color) {
    const a = new Color(color), b = new Color(media)
    const c = k => (a[k] * (1 - 0.2 * a[k])) / b[k] // las muy claras, algo menos, que con la luz se quemaban
    material.color.setRGB(c('r'), c('g') * (1.06 - 0.06 * Math.min(1, a.r * 3)), c('b') * (1.35 - 0.35 * Math.min(1, a.r * 3))) // las oscuras salian naranjas
  }
  material.onBeforeCompile = s => {
    s.vertexShader = 'varying vec3 vSitio, vLisa;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSitio = position; vLisa = normalize(normalMatrix * normal);')
    Object.assign(s.uniforms, { uDetalle: { value: crearDetalle() }, uRelieve: { value: relieve }, uCara: { value: new Vector4(CARA.x, CARA.y, CARA.ancho, CARA.alto) } })
    s.fragmentShader = POROS + s.fragmentShader
      .replace('#include <map_fragment>', TINTE)
      .replace('#include <normal_fragment_maps>', RELIEVE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness * (0.88 + 0.24 * ruido(vSitio * 60.0)) + 0.12 * (0.6 - detallePiel.z), 0.36, labio);')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + LUZ)
      .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight', 'luzDePiel( directLight'))
  }
  return material
}

// El ojo esta hundido: los parpados le quitan luz, sobre todo por arriba, y el blanco no es blanco
export function crearOjo(map) {
  const material = new MeshPhysicalMaterial({ map, roughness: 0.35 })
  material.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float hondo = smoothstep(0.05, 0.55, vLuz.w);
        vec3 blanco = mix(vec3(0.5, 0.3, 0.25), vec3(0.86, 0.82, 0.8), hondo);
        diffuseColor.rgb *= blanco;
      }`)
  }
  return material
}
// La cornea no se ve: solo su brillo
export const crearCornea = () => new MeshStandardMaterial({ color: '#000000', roughness: 0.07, envMapIntensity: 1.5, blending: AdditiveBlending, transparent: true, depthWrite: false })

const teñir = (hex, media) => { const c = new Color(hex); return c.setRGB(c.r / media, c.g / media, c.b / media) }
const MEDIA = 0.3 // el gris medio de los dibujos del pelo

/** Lo de debajo de los mechones (ver mechones.js). Va en dos pasadas: lo tupido y, encima, las puntas medio transparentes */
export function crearPelo(map, hex) {
  const { r, g, b } = new Color(hex)
  const gris = (r + g + b) / 3, color = teñir(hex, MEDIA).lerp(new Color(gris, gris, gris).multiplyScalar(1 / MEDIA), 0.3 * Math.min(1, gris * 4)) // el mismo que los mechones
  const material = new MeshStandardMaterial({ map, color: color.multiplyScalar(0.36 + 0.3 * Math.max(r, g, b)), roughness: 0.85, envMapIntensity: 0.6, side: DoubleSide })
  const tupido = material.clone(), puntas = material.clone()
  tupido.alphaTest = 0.6
  Object.assign(puntas, { transparent: true, depthWrite: false })
  return [tupido, puntas]
}
