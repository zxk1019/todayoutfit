// Prepara public/cuerpo/cuerpo.bin con los datos de MakeHuman (CC0): el cuerpo, lo que lo cambia y lo que se le pone encima.
// Uso: node herramientas/hacer-cuerpo.mjs <carpeta data de mpfb2> <carpeta de makehuman_system_assets> <salida>
// mpfb2: https://github.com/makehumancommunity/mpfb2 (src/mpfb/data)
// makehuman_system_assets: https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
import { ropaInterior } from './ropa-interior.mjs'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'

const [datos, pack, salida] = process.argv.slice(2)

// Lee un .obj: puntos, puntos del dibujo y caras (de tres o cuatro esquinas) por grupo
function leerObj(ruta) {
  const v = [], vt = [], caras = []
  let grupo = ''
  for (const l of readFileSync(ruta, 'utf8').split('\n')) {
    const t = l.trim().split(/\s+/)
    if (t[0] === 'v') v.push(t.slice(1, 4).map(Number))
    else if (t[0] === 'vt') vt.push(t.slice(1, 3).map(Number))
    else if (t[0] === 'g') grupo = t[1]
    else if (t[0] === 'f') caras.push({ grupo, esquinas: t.slice(1).map(e => e.split('/').map(n => n - 1)) })
  }
  return { v, vt, caras }
}

// Junta las caras en triangulos. Cada pareja de punto y dibujo es un vertice
function triangulos({ vt, caras }) {
  const sitio = new Map(), de = [], uv = [], indices = []
  const vertice = ([a, b]) => {
    const clave = a + '/' + b
    if (!sitio.has(clave)) {
      sitio.set(clave, de.length)
      de.push(a)
      uv.push(...vt[b])
    }
    return sitio.get(clave)
  }
  for (const { esquinas } of caras) {
    const q = esquinas.map(vertice)
    for (let i = 2; i < q.length; i++) indices.push(q[0], q[i - 1], q[i])
  }
  return { de, uv, indices }
}

const base = leerObj(datos + '/3dobjs/base.obj')
const usados = new Set()
const usar = i => { usados.add(i); return i }

const cuerpo = triangulos({ vt: base.vt, caras: base.caras.filter(c => c.grupo === 'body') })
cuerpo.de.forEach(usar)

// Un accesorio (pelo, cejas, ojos...) va pegado a tres puntos del cuerpo, y crece con el
function accesorio(carpeta, nombre) {
  const obj = leerObj(`${carpeta}/${nombre}.obj`)
  const { de, uv, indices } = triangulos(obj)
  const escala = {}
  const refs = []
  let dentro = false
  for (const l of readFileSync(`${carpeta}/${nombre}.mhclo`, 'utf8').split('\n')) {
    const t = l.trim().split(/\s+/)
    if (/^[xyz]_scale$/.test(t[0])) escala[t[0][0]] = [usar(+t[1]), usar(+t[2]), +t[3]]
    else if (t[0] === 'verts') dentro = true
    else if (dentro && /^\d+$/.test(t[0])) {
      if (t.length === 1) refs.push([+t[0], +t[0], +t[0], 1, 0, 0, 0, 0, 0])
      else refs.push([...t, 0, 0, 0].slice(0, 9).map(Number))
    } else if (dentro && refs.length && t[0]) dentro = false
  }
  if (refs.length !== obj.v.length) throw new Error(`${nombre}: ${refs.length} puntos de ${obj.v.length}`)
  for (const r of refs) r.slice(0, 3).forEach(usar)
  return { refs, de, uv, indices, escala: ['x', 'y', 'z'].map(e => escala[e] ?? [0, 0, 0]) }
}
const accesorios = { ojos: accesorio(pack + '/eyes/high-poly', 'high-poly') }
// La cornea es transparente (en el dibujo, un redondel vacio en la esquina): va aparte, para pintar solo su brillo
{
  const { uv, indices } = accesorios.ojos
  const cornea = i => uv[i * 2] > 0.86 && uv[i * 2 + 1] < 0.14
  const caras = Array.from({ length: indices.length / 3 }, (_, t) => indices.slice(t * 3, t * 3 + 3))
  accesorios.cornea = { ...accesorios.ojos, indices: caras.filter(c => c.every(cornea)).flat() }
  accesorios.ojos.indices = caras.filter(c => !c.every(cornea)).flat()
}
for (let i = 1; i <= 12; i++) { const n = 'eyebrow' + String(i).padStart(3, '0'); accesorios['ceja' + i] = accesorio(`${pack}/eyebrows/${n}`, n) }
accesorios.pestana1 = accesorio(pack + '/eyelashes/eyelashes01', 'eyelashes01')
const PELOS = ['short01', 'short02', 'short03', 'short04', 'bob01', 'bob02', 'long01', 'ponytail01', 'braid01', 'afro01']
for (const n of PELOS) accesorios[n] = accesorio(`${pack}/hair/${n}`, n)

// Los huesos: donde empieza cada uno (el centro de unos puntos) y de cual cuelga
const cubos = {}
for (const { grupo, esquinas } of base.caras) if (grupo.startsWith('joint-')) for (const [a] of esquinas) (cubos[grupo] ??= new Set()).add(a)
const rig = JSON.parse(readFileSync(datos + '/rigs/standard/rig.game_engine.json'))
const nombres = Object.keys(rig)
const huesos = nombres.map(n => {
  const { head, parent } = rig[n]
  const puntos = head.strategy === 'CUBE' ? [...cubos[head.cube_name]] : head.vertex_indices ?? [head.vertex_index]
  puntos.forEach(usar)
  return { nombre: n, padre: nombres.indexOf(parent), puntos }
})
const pesos = new Map()
for (const [n, lista] of Object.entries(JSON.parse(readFileSync(datos + '/rigs/standard/weights.game_engine.json')).weights)) {
  for (const [i, p] of lista) (pesos.get(i) ?? pesos.set(i, []).get(i)).push([nombres.indexOf(n), p])
}

// Los cambios de forma
const leerCambio = ruta => {
  const f = datos + '/targets/' + ruta + '.target'
  const texto = existsSync(f) ? readFileSync(f, 'utf8') : gunzipSync(readFileSync(f + '.gz')).toString()
  const m = new Map()
  for (const l of texto.split('\n')) {
    const t = l.trim().split(/\s+/)
    if (/^\d+$/.test(t[0])) m.set(+t[0], t.slice(1, 4).map(Number))
  }
  return m
}
const cambios = {}
const poner = (nombre, ...rutas) => {
  const suma = new Map()
  for (const r of rutas) for (const [i, d] of leerCambio(r)) suma.set(i, d.map((v, k) => v + (suma.get(i)?.[k] ?? 0)))
  cambios[nombre] = suma
}
for (const [g, sexo] of [['m', 'female'], ['h', 'male']]) {
  for (const musculo of ['min', 'average', 'max']) for (const peso of ['min', 'average', 'max'])
    poner(`${g}-${musculo[0] + musculo[1]}-${peso[0] + peso[1]}`, `macrodetails/universal-${sexo}-young-${musculo}muscle-${peso}weight`)
  for (const r of ['african', 'asian', 'caucasian']) poner(`${g}-${r}`, `macrodetails/${r}-${sexo}-young`)
  for (const a of ['min', 'max']) poner(`${g}-alto-${a}`, `macrodetails/height/${sexo}-young-averagemuscle-averageweight-${a}height`)
}
// Las medidas con cinta: cuanto se ensancha o se estrecha cada sitio
for (const [d, lista] of [['torso', ['bust-circ', 'waist-circ', 'hips-circ', 'shoulder-dist']], ['neck', ['neck-circ']], ['legs', ['upperleg-height', 'lowerleg-height']]])
  for (const m of lista) for (const s of ['decr', 'incr']) poner(`${m}-${s}`, `${d}/measure-${m}-${s}`)
// La cara. Donde hay lado izquierdo y derecho van juntos
const CARA = {
  head: ['head-oval', 'head-round', 'head-square', 'head-rectangular', 'head-triangular', 'head-invertedtriangular', 'head-diamond', 'head-fat-decr', 'head-fat-incr', 'head-scale-horiz-decr', 'head-scale-horiz-incr', 'head-scale-vert-decr', 'head-scale-vert-incr'],
  forehead: ['forehead-scale-vert-decr', 'forehead-scale-vert-incr'],
  cheek: ['*-cheek-bones-decr', '*-cheek-bones-incr', '*-cheek-volume-decr', '*-cheek-volume-incr'],
  chin: ['chin-width-decr', 'chin-width-incr', 'chin-height-decr', 'chin-height-incr', 'chin-prominent-decr', 'chin-prominent-incr', 'chin-bones-decr', 'chin-bones-incr'],
  eyes: ['*-eye-scale-decr', '*-eye-scale-incr', '*-eye-height2-decr', '*-eye-height2-incr', '*-eye-corner2-down', '*-eye-corner2-up', '*-eye-trans-in', '*-eye-trans-out', '*-eye-epicanthus-in', '*-eye-epicanthus-out', '*-eye-eyefold-down', '*-eye-eyefold-up'],
  eyebrows: ['eyebrows-angle-down', 'eyebrows-angle-up', 'eyebrows-trans-down', 'eyebrows-trans-up'],
  nose: ['nose-scale-horiz-decr', 'nose-scale-horiz-incr', 'nose-scale-vert-decr', 'nose-scale-vert-incr', 'nose-scale-depth-decr', 'nose-scale-depth-incr', 'nose-hump-decr', 'nose-hump-incr', 'nose-point-down', 'nose-point-up', 'nose-point-width-decr', 'nose-point-width-incr', 'nose-width1-decr', 'nose-width1-incr'],
  mouth: ['mouth-scale-horiz-decr', 'mouth-scale-horiz-incr', 'mouth-upperlip-volume-decr', 'mouth-upperlip-volume-incr', 'mouth-lowerlip-volume-decr', 'mouth-lowerlip-volume-incr', 'mouth-trans-down', 'mouth-trans-up', 'mouth-angles-down', 'mouth-angles-up', 'mouth-cupidsbow-decr', 'mouth-cupidsbow-incr']
}
for (const [d, lista] of Object.entries(CARA)) for (const n of lista) {
  const rutas = n.includes('*') ? ['l', 'r'].map(l => `${d}/${n.replace('*', l)}`) : [`${d}/${n}`]
  poner(n.replace('*-', ''), ...rutas)
}

poner('sonrisa', 'expression/units/caucasian/mouth-corner-puller')

// ---------- A binario ----------
const orden = [...usados].sort((a, b) => a - b)
const nuevo = new Map(orden.map((v, i) => [v, i]))
const trozos = []
let largo = 0
const meter = (tipo, lista) => {
  const b = Buffer.from(tipo.from(lista).buffer)
  const donde = [largo, lista.length]
  const relleno = Buffer.alloc((4 - (b.length % 4)) % 4)
  trozos.push(b, relleno)
  largo += b.length + relleno.length
  return donde
}
const cab = { puntos: meter(Float32Array, orden.flatMap(i => base.v[i])) }
const pesosDe = i => { const l = (pesos.get(i) ?? [[0, 1]]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = l.reduce((t, p) => t + p[1], 0); return [0, 1, 2, 3].map(k => [l[k]?.[0] ?? 0, Math.round((255 * (l[k]?.[1] ?? 0)) / s)]) }
const p4 = orden.map(pesosDe)
cab.huesosDe = meter(Uint8Array, p4.flatMap(p => p.map(q => q[0])))
cab.pesos = meter(Uint8Array, p4.flatMap(p => p.map(q => q[1])))
// Debajo de la ropa interior el cuerpo va liso, como si fuera tela
const alturas = cuerpo.de.map(i => base.v[i][1]), suelo = Math.min(...alturas), alto = Math.max(...alturas) - suelo
const deBrazo = new Set(nombres.flatMap((n, i) => (/arm|hand|index|middle|ring|pinky|thumb/.test(n) ? [i] : [])))
const liso = [...new Set(cuerpo.de)].flatMap(i => {
  const brazo = pesosDe(i).reduce((s, [b, p]) => s + (deBrazo.has(b) ? p / 255 : 0), 0)
  const dentro = ropaInterior(base.v[i][0] / alto, (base.v[i][1] - suelo) / alto, base.v[i][2] / alto, brazo)
  return dentro > 0 ? [[nuevo.get(i), Math.round(255 * Math.min(1, dentro / 0.02))]] : []
})
// Y donde el modelo tiene mas detalle (pecho y ombligo) la tela pasa tirante por encima
const tirante = [[1786, 0.8], [8458, 0.8], [4117, 0.45]].flatMap(([c, r]) => [...new Set(cuerpo.de)].flatMap(i => {
  const d = Math.hypot(...base.v[i].map((v, k) => v - base.v[c][k])) / r
  return d < 1 ? [[nuevo.get(i), Math.round(255 * Math.min(1, (1 - d) * 3))]] : []
}))
cab.tirante = [meter(Uint16Array, tirante.map(l => l[0])), meter(Uint8Array, tirante.map(l => l[1]))]
cab.liso = [meter(Uint16Array, liso.map(l => l[0])), meter(Uint8Array, liso.map(l => l[1]))]
cab.huesos = huesos.map(h => ({ ...h, puntos: h.puntos.map(i => nuevo.get(i)) }))
cab.cuerpo = { de: meter(Uint16Array, cuerpo.de.map(i => nuevo.get(i))), uv: meter(Float32Array, cuerpo.uv), indices: meter(Uint16Array, cuerpo.indices) }
cab.accesorios = Object.fromEntries(Object.entries(accesorios).map(([n, a]) => [n, {
  refs: meter(Uint16Array, a.refs.flatMap(r => r.slice(0, 3).map(i => nuevo.get(i)))), mezcla: meter(Float32Array, a.refs.flatMap(r => r.slice(3))),
  de: meter(Uint16Array, a.de), uv: meter(Float32Array, a.uv), indices: meter(Uint16Array, a.indices), escala: a.escala.map(([i, j, k]) => [nuevo.get(i) ?? 0, nuevo.get(j) ?? 0, k])
}]))
cab.cambios = {}
for (const [n, m] of Object.entries(cambios)) {
  // En decimas de milimetro: lo que no llega no se nota
  const l = [...m].map(([i, d]) => [i, d.map(v => Math.round(v * 1000))]).filter(([i, d]) => nuevo.has(i) && d.some(v => v)).sort((a, b) => a[0] - b[0])
  cab.cambios[n] = [meter(Uint16Array, l.map(([i]) => nuevo.get(i))), meter(Int16Array, l.flatMap(([, d]) => d))]
}
let texto = Buffer.from(JSON.stringify(cab))
texto = Buffer.concat([texto, Buffer.alloc((4 - (texto.length % 4)) % 4, 32)])
const cabecera = Buffer.alloc(4)
cabecera.writeUInt32LE(texto.length)
const todo = gzipSync(Buffer.concat([cabecera, texto, ...trozos]), { level: 9 })
writeFileSync(salida, todo)
console.log(orden.length, 'puntos,', Object.keys(cambios).length, 'cambios,', cuerpo.indices.length / 3, 'triangulos,', (todo.length / 1e6).toFixed(2), 'MB')
