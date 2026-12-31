// El material de la ropa del muñeco: costuras, bolsillos y tejido, dibujados en cada pixel por la tarjeta grafica.
// Asi salen finos sin que la forma 3D tenga que llevar mas triangulos
import { MeshStandardMaterial, Color, DoubleSide } from 'three'

// tejido: 1 punto fino, 2 lana, 3 vaquero, 4 liso, 5 impermeable, 6 piel (zapatos)
// banda: lo que mide el dobladillo o el elastico. elastico: con canale en vez de pespunte
const punto = { tejido: 1, banda: 0.013 }
const TELAS = {
  camiseta: punto,
  camiseta_larga: punto,
  polo: punto,
  top_deporte: { tejido: 1, banda: 0.01, brillo: 0.15 },
  vestido: { tejido: 4, banda: 0.012 },
  camisa: { tejido: 4, banda: 0.012 },
  sudadera: { tejido: 1, banda: 0.034, elastico: true },
  jersey: { tejido: 2, banda: 0.034, elastico: true },
  chaqueta_chandal: { tejido: 1, banda: 0.034, elastico: true, brillo: 0.15 },
  chaqueta: { tejido: 4, banda: 0.034, elastico: true },
  americana: { tejido: 4, banda: 0.02, arruga: 0.3 },
  abrigo: { tejido: 2, banda: 0.03 },
  chubasquero: { tejido: 5, banda: 0.02, brillo: 0.45 },
  vaquero: { tejido: 3, banda: 0.014, hilo: '#c98f4a' },
  pantalon: { tejido: 4, banda: 0.016 },
  pantalon_vestir: { tejido: 4, banda: 0.02, arruga: 0.45 },
  chandal: { tejido: 1, banda: 0.024, elastico: true },
  pantalon_corto: { tejido: 4, banda: 0.016 },
  falda_corta: { tejido: 4, banda: 0.012 },
  falda_larga: { tejido: 4, banda: 0.014 },
  zapatillas: { tejido: 4, banda: 0.005 },
  zapatillas_deporte: { tejido: 1, banda: 0.005 },
  zapatos: { tejido: 6, banda: 0.004, brillo: 0.55 },
  botas: { tejido: 6, banda: 0.006, brillo: 0.35 },
  sandalias: { tejido: 6, banda: 0.002, brillo: 0.25 }
}

const VERTICE = /* glsl */ `
attribute vec4 marcas;
attribute vec3 sitio;
attribute float hueco;
attribute vec4 foto;
attribute vec3 brazo;
varying vec4 vMarcas;
varying float vHueco;
varying vec3 vSitio;
varying vec4 vFoto;
varying vec3 vBrazo;
`

const FUNCIONES = /* glsl */ `
varying vec4 vMarcas; // hasta el bajo, hasta la costura, dentro de un bolsillo o solapa, y por donde va del brazo o la pierna
varying float vHueco;
varying vec3 vSitio;
varying vec4 vFoto;
varying vec3 vBrazo;
uniform float uH, uTejido, uBanda, uElastico, uArruga;
uniform vec3 uHilo;
uniform sampler2D uFoto, uMangas;
uniform vec3 uBase;
uniform float uConFoto, uLisa, uConDetras, uConMangas;

float azar(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float ruido(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(azar(i), azar(i + vec3(1, 0, 0)), f.x), mix(azar(i + vec3(0, 1, 0)), azar(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(azar(i + vec3(0, 0, 1)), azar(i + vec3(1, 0, 1)), f.x), mix(azar(i + vec3(0, 1, 1)), azar(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Un dibujo repetido que se borra cuando es mas fino que los pixeles, para que no haga aguas
float onda(float fase) { return sin(fase) * (1.0 - smoothstep(0.9, 2.2, fwidth(fase))); }

// Un punto de una de las caras que hay puestas en fila en la textura, sin coger nada de la de al lado
vec3 deLaCara(sampler2D t, float cara, float caras, vec2 c, float nivel) {
  float margen = min(0.4, 0.5 * exp2(nivel) / 512.0);
  c = clamp(c, vec2(margen * caras * 0.5, margen), 1.0 - vec2(margen * caras * 0.5, margen));
  return textureLod(t, vec2((cara + c.x) / caras, c.y), nivel).rgb;
}

// El color de la prenda en la foto. Delante, la foto tal cual. Detras, la de la espalda; si no la hay no se sabe
// lo que lleva, y se repite la tela de los lados, que no suele tener el dibujo. En las mangas, igual
vec3 deLaFoto(bool manga, float costura) {
  if (vFoto.w > 3.5) return uBase;
  if (manga && uConMangas > 0.5) {
    float cara = (vSitio.x > 0.0 ? 1.0 : 0.0) + (vBrazo.z < 0.0 ? 2.0 : 0.0);
    return deLaCara(uMangas, cara, 4.0, vec2(vBrazo.y, 1.0 - vBrazo.x), log2(max(1.0, fwidth(vBrazo.x) * 512.0)));
  }
  float nivel = log2(max(1.0, fwidth(vFoto.z) * 512.0));
  vec2 c = vFoto.xz;
  c.y = 1.0 - abs(1.0 - c.y); // en lo alto del hombro la tela sigue hacia atras
  float tela = 0.0; // 0 el dibujo, 1 la tela
  if (vFoto.w > 2.5) { tela = 1.0; c = vec2(0.03 + 0.25 * abs(fract((vFoto.x + vFoto.y) * 4.0) * 2.0 - 1.0), 0.45 + 0.4 * abs(fract(vFoto.z * 4.0) * 2.0 - 1.0)); }
  else if (manga && vFoto.w < 1.5) { tela = 1.0; c.x = 0.03 + 0.25 * abs(fract((vSitio.x + vSitio.z) / uH * 4.0) * 2.0 - 1.0); }
  else if (vFoto.w < 1.5) {
    float vuelta = atan(vFoto.x, vFoto.y) / 3.14159265;
    vuelta += 0.028 * sin(vuelta * 6.2831853); // el cuerpo es mas ancho que hondo: por delante se avanza mas deprisa
    if (uConDetras > 0.5 && abs(vuelta) > 0.5) return deLaCara(uFoto, 1.0, 2.0, vec2(vuelta > 0.0 ? vuelta - 0.5 : vuelta + 1.5, c.y), nivel);
    float detras = max(0.0, abs(vuelta) - 0.5);
    tela = uConDetras > 0.5 ? 0.0 : smoothstep(0.42, 0.5, abs(vuelta));
    c.x = 0.5 + sign(vuelta) * (detras > 0.0 ? 0.5 - 0.25 * (1.0 - abs(detras * 4.0 - 1.0)) : abs(vuelta));
  }
  else if (uConDetras > 0.5 && costura < 0.0) return deLaCara(uFoto, 1.0, 2.0, vec2(1.0 - c.x, c.y), nivel); // el pantalon por detras
  return mix(deLaCara(uFoto, 0.0, 2.0, c, nivel), uBase, tela * uLisa);
}

// Arrugas finas: ondas suaves y torcidas. En el cuerpo cuelgan y en los brazos y las piernas van cruzadas
float cresta(float n) { n = 2.0 * n - 1.0; return 1.0 - sqrt(n * n + 0.035); }
float arrugas(vec3 p, float t) {
  vec3 q = p + 0.05 * (vec3(ruido(p * 13.0), ruido(p * 13.0 + 7.0), ruido(p * 13.0 + 13.0)) - 0.5);
  q.y += q.x * 0.35;
  float cruza = smoothstep(0.0, 0.08, t);
  float a = cresta(mix(ruido(q * vec3(24.0, 8.0, 24.0)), ruido(q * vec3(14.0, 27.0, 14.0) + 5.0), cruza));
  float b = cresta(ruido(q.zxy * vec3(40.0, 34.0, 40.0) + 3.0));
  return (a * 0.7 + b * 0.22) * (0.35 + 1.1 * ruido(p * 7.0 + 20.0));
}
// Fibras sueltas, sin orden. Tambien se borran de lejos
float fibra(vec3 p, float f) { return (ruido(p * f) - 0.5) * (1.0 - smoothstep(0.5, 1.6, length(fwidth(p)) * f)); }
// El tejido visto de cerca, a su tamaño: el hilo de una camisa no llega al medio milimetro
float hilos(vec3 p) {
  float l = p.x + p.z, h = 0.0;
  if (uTejido < 1.5) h = 0.000014 * (abs(onda(l * 6200.0)) + 0.6 * onda(p.y * 9800.0 + 1.5 * sin(l * 6200.0))) + 0.00004 * fibra(p, 900.0);
  else if (uTejido < 2.5 && uElastico < 0.5) h = 0.00022 * fibra(p, 700.0) + 0.00012 * fibra(p.zxy, 1900.0) + 0.00007 * fibra(p, 4200.0); // paño
  else if (uTejido < 2.5) h = 0.00008 * (onda(l * 2100.0) + onda(p.y * 2300.0 + 1.2 * sin(l * 1050.0))) + 0.00012 * fibra(p, 1300.0);
  else if (uTejido < 3.5) h = 0.000022 * onda((l + p.y * 1.6) * 5600.0) + 0.00005 * fibra(p * vec3(1.0, 0.15, 1.0), 2600.0);
  else if (uTejido < 4.5) h = 0.000008 * (onda(l * 8500.0) + onda(p.y * 8500.0)) + 0.00003 * fibra(p, 800.0);
  else if (uTejido > 5.5) h = 0.00006 * ruido(p * 900.0);
  return h;
}

float raya(float d, float ancho) { return smoothstep(ancho, ancho * 0.3, abs(d)); }

// Lo que sobresale la tela en cada punto, en tanto por uno de la altura
float relieve(vec3 p, vec4 m) {
  float h = 0.0;
  float enBanda = smoothstep(uBanda, uBanda - 0.0012, m.x);
  if (uElastico > 0.5) {
    h += enBanda * (0.0016 + 0.0008 * (abs(p.x) < 0.075 && m.w < 0.001 ? onda(p.x * 800.0) : onda(p.z * 800.0))); // canale
  } else h -= 0.0009 * exp(-pow((m.x - uBanda) / 0.0011, 2.0)) * step(0.001, uBanda);
  h -= 0.0009 * exp(-pow(m.y / 0.0018, 2.0));  // costura hundida
  h += uArruga * 0.0032 * arrugas(p, m.w) * (1.0 - 0.7 * enBanda) + hilos(p);
  h += 0.0022 * smoothstep(-0.0007, 0.0007, m.z); // bolsillo, solapa o tapeta: una capa mas
  if (uTejido > 1.5 && uTejido < 2.5 && uElastico > 0.5) h += 0.0005 * onda((p.x + p.z) * 700.0) * (1.0 - enBanda); // punto gordo
  return h;
}

// Gira la normal segun el relieve
vec3 conRelieve(vec3 sitio, vec3 n, float h, float cara) {
  vec3 sx = dFdx(sitio), sy = dFdy(sitio);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * cara;
  if (abs(det) < 0.25 * length(cross(sx, sy))) return n; // el canto de la tela, que va de lado
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`

// La pelusa de la tela coge luz en los bordes. En el cuero y lo impermeable no
const PELUSA = /* glsl */ `
#include <opaque_fragment>
if (uTejido < 4.5) gl_FragColor.rgb += (diffuseColor.rgb * 0.3 + 0.015) * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
`

const COLOR = /* glsl */ `
#include <color_fragment>
vec4 m = vec4(vMarcas.xyz / uH, vMarcas.w);
bool conFoto = uConFoto > 0.5;
if (conFoto) { // los bolsillos y el tejido ya salen en la foto
  m.z = -1.0;
  diffuseColor.rgb = deLaFoto(m.w > 0.001 && m.y > 0.0 && vFoto.w > 0.5, m.y);
}
vec3 sitio = vSitio / uH;
float grano = mix(azar(floor(sitio * 2200.0)), 0.5, smoothstep(0.5, 1.6, length(fwidth(sitio)) * 2200.0));
if (conFoto) {}
else if (uTejido < 1.5) diffuseColor.rgb *= 0.96 + 0.08 * grano; // mezclilla
else if (uTejido < 2.5) diffuseColor.rgb *= 0.9 + 0.2 * mix(grano, ruido(sitio * 260.0), 0.5);
else if (uTejido < 3.5) { // vaquero: hilo en diagonal, y gastado en el muslo y la rodilla
  float sarga = 0.5 + 0.5 * onda((sitio.x + sitio.z + sitio.y * 1.6) * 5600.0);
  float gastado = smoothstep(0.02, 0.09, sitio.z + 0.045) * (exp(-pow((sitio.y - 0.4) / 0.075, 2.0)) + 0.6 * exp(-pow((sitio.y - 0.28) / 0.04, 2.0)));
  float trama = ruido(sitio * vec3(900.0, 70.0, 900.0)) * 0.6 + ruido(sitio * vec3(260.0, 24.0, 260.0)) * 0.4;
  diffuseColor.rgb *= 0.72 + 0.16 * sarga + 0.3 * trama;
  gastado = max(gastado, 0.55 * smoothstep(0.45, 0.8, arrugas(sitio, m.w))); // las crestas de las arrugas, tambien
  gastado = max(gastado, 0.8 * exp(-pow(m.x / 0.0025, 2.0)) + 0.5 * exp(-pow((m.y - 0.003) / 0.0025, 2.0))); // y los cantos y las costuras
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * 0.5 + diffuseColor.rgb * 0.5 + 0.1, 0.4 * gastado);
}
float h0 = relieve(sitio, m);
// El pespunte: puntadas paralelas al bajo y a los bolsillos
if (!conFoto && uTejido < 5.5 && uElastico < 0.5) {
  float paso = (sitio.x + sitio.z * 0.8 + sitio.y * step(0.0, m.z)) * 170.0;
  float puntada = mix(smoothstep(0.25, 0.45, fract(paso)), 0.65, smoothstep(0.15, 0.45, fwidth(paso)));
  float fino = max(length(fwidth(sitio)), 0.0008); // como poco, un pixel de ancho
  float linea = max(raya(m.x - uBanda, fino), raya(m.z - 0.0035, fino) * step(0.0, m.z));
  if (uTejido > 2.5 && uTejido < 3.5) linea = max(linea, raya(m.y - 0.004, fino));
  diffuseColor.rgb = mix(diffuseColor.rgb, uHilo, linea * puntada * 0.75 * min(1.0, 0.0012 / fino));
}
diffuseColor.rgb *= 1.0 - 0.22 * exp(-pow(m.y / 0.0013, 2.0));
diffuseColor.rgb *= 1.0 - 0.35 * smoothstep(-0.0035, -0.0004, m.z) * step(m.z, 0.0); // sombra al borde del bolsillo
if (!gl_FrontFacing) diffuseColor.rgb *= 0.5; // por dentro llega poca luz
`

// patron: { cuerpo, mangas, detras, base, lisa } sacado de la foto de la prenda, si tiene (ver estampado.js)
export function crearTela(tipo, color, H, patron = null) {
  const t = TELAS[tipo]
  const c = new Color(color)
  const claro = c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.12
  const material = new MeshStandardMaterial({ color: c, roughness: 0.92 - (t.brillo ?? 0), side: DoubleSide })
  const datos = {
    uH: { value: H },
    uFoto: { value: patron?.cuerpo ?? null },
    uMangas: { value: patron?.mangas ?? null },
    uConDetras: { value: patron?.detras ? 1 : 0 },
    uConMangas: { value: patron?.mangas ? 1 : 0 },
    uBase: { value: new Color(patron?.base ?? '#ffffff') },
    uLisa: { value: patron?.lisa ? 1 : 0 },
    uConFoto: { value: patron ? 1 : 0 },
    uTejido: { value: t.tejido },
    uArruga: { value: t.arruga ?? [0, 0.75, 0.45, 1, 0.9, 1.1, 0.25][t.tejido] },
    uBanda: { value: t.banda },
    uElastico: { value: t.elastico ? 1 : 0 },
    uHilo: { value: t.hilo ? new Color(t.hilo) : c.clone().lerp(new Color(claro ? '#000000' : '#ffffff'), claro ? 0.14 : 0.035) }
  }
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, datos)
    s.vertexShader = VERTICE + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMarcas = marcas; vHueco = hueco; vSitio = sitio; vFoto = foto; vBrazo = brazo;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FUNCIONES)
      .replace('#include <color_fragment>', COLOR)
      .replace('#include <normal_fragment_maps>', 'normal = conRelieve(-vViewPosition / uH, normal, h0, faceDirection);')
      .replace('#include <opaque_fragment>', PELUSA)
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vHueco; reflectedLight.directDiffuse *= mix(1.0, vHueco, 0.5);')
  }
  return material
}
