// El cuerpo del muñeco: una persona modelada (MakeHuman, CC0) que cambia de forma segun el genero, las medidas y la cara.
// Los datos estan en public/cuerpo/cuerpo.bin (ver herramientas/hacer-cuerpo.mjs). Aqui van en decimetros, como en MakeHuman

const DENSIDAD = 1.01 // kilos por decimetro cubico
const limitar = (v, a, b) => Math.min(b, Math.max(a, v))

export async function cargarHumano(ruta) {
  const r = await fetch(ruta)
  if (!r.ok) throw new Error('No se ha podido descargar el cuerpo del muñeco')
  return leerHumano(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}

// Donde engorda mas y donde menos quien pesa mucho, segun el hueso de cada zona
const GRASA = [[/pelvis|spine_0[12]/, 1.1], [/spine_03|thigh/, 0.85], [/upperarm|clavicle/, 0.55], [/neck|calf/, 0.4], [/lowerarm/, 0.3], [/hand|foot/, 0.05]]

// De que puntos sale el tamaño de lo que va en la cara: los mismos para todas las cejas y pestañas
const ESCALA_CARA = [[5399, 11998, 1.48], [791, 881, 2.3298], [962, 5320, 1.9221]]

/** Las cejas y las pestañas, pelo a pelo (ver herramientas/hacer-cejas.mjs). Cada punto de un pelo son dos vertices, uno a cada lado */
export async function cargarPelillos(h, nombre, ruta) {
  const r = await fetch(ruta)
  if (!r.ok) throw new Error('No se ha podido descargar ' + nombre)
  const todo = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(todo).getUint32(0, true)
  const refs = new Uint16Array(todo, 4, n * 3), sigue = new Uint16Array(todo, 4 + n * 6, n), cuanto = new Int16Array(todo, 4 + n * 8, n * 2), aparte = new Int16Array(todo, 4 + n * 12, n * 3)
  const mezcla = new Float32Array(n * 6), uv = new Float32Array(n * 4), indices = []
  for (let i = 0; i < n; i++) {
    const a = cuanto[i * 2] / 4096, b = cuanto[i * 2 + 1] / 4096
    mezcla.set([a, b, 1 - a - b, aparte[i * 3] / 1e4, aparte[i * 3 + 1] / 1e4, aparte[i * 3 + 2] / 1e4], i * 6)
    if (sigue[i]) { const v = i * 2; indices.push(v - 2, v - 1, v, v - 1, v + 1, v) }
  }
  for (let i = 0; i < n;) { // por donde va cada uno, de la raiz a la punta
    let f = i + 1
    while (f < n && sigue[f]) f++
    for (let k = i; k < f; k++) uv.set([(k - i) / Math.max(1, f - i - 1), -1, (k - i) / Math.max(1, f - i - 1), 1], k * 4)
    i = f
  }
  h.accesorios[nombre] = { refs, mezcla, escala: ESCALA_CARA, sigue, uv, de: Uint16Array.from({ length: n * 2 }, (_, i) => i >> 1), indices: Uint16Array.from(indices) }
}

export function leerHumano(todo) {
  const largo = new DataView(todo).getUint32(0, true)
  const cab = JSON.parse(new TextDecoder().decode(new Uint8Array(todo, 4, largo)))
  const lee = (Tipo, [donde, cuantos]) => new Tipo(todo, 4 + largo + donde, cuantos)
  const malla = m => ({ de: lee(Uint16Array, m.de), uv: lee(Float32Array, m.uv), indices: lee(Uint16Array, m.indices) })
  const h = {
    puntos: lee(Float32Array, cab.puntos),
    huesosDe: lee(Uint8Array, cab.huesosDe),
    pesos: lee(Uint8Array, cab.pesos),
    huesos: cab.huesos,
    hueso: Object.fromEntries(cab.huesos.map((q, i) => [q.nombre, i])),
    cuerpo: malla(cab.cuerpo),
    accesorios: Object.fromEntries(Object.entries(cab.accesorios).map(([n, a]) => [n, { ...malla(a), refs: lee(Uint16Array, a.refs), mezcla: lee(Float32Array, a.mezcla), escala: a.escala }])),
    cambios: Object.fromEntries(Object.entries(cab.cambios).map(([n, [donde, cuanto]]) => [n, [lee(Uint16Array, donde), lee(Int16Array, cuanto)]]))
  }
  // Cuanto es cada punto de brazo y de cabeza, de 0 a 255
  const parte = que => {
    const de = new Set(h.huesos.flatMap((q, i) => (que.test(q.nombre) ? [i] : [])))
    return Uint8Array.from({ length: h.puntos.length / 3 }, (_, i) => { let s = 0; for (let k = 0; k < 4; k++) if (de.has(h.huesosDe[i * 4 + k])) s += h.pesos[i * 4 + k]; return Math.min(255, s) })
  }
  h.brazo = parte(/arm|hand|index|middle|ring|pinky|thumb/)
  h.cabeza = parte(/head/)
  // Los triangulos con los puntos del cuerpo, sin los repetidos de las costuras del dibujo
  h.triangulos = Uint16Array.from(h.cuerpo.indices, i => h.cuerpo.de[i])
  h.piel = [...new Set(h.cuerpo.de)]
  const conVecinos = (puntos, cuanto) => {
    const vecinos = new Map([...puntos].map(i => [i, new Set()]))
    for (let n = 0; n < h.triangulos.length; n++) {
      const a = h.triangulos[n], b = h.triangulos[n - (n % 3) + ((n + 1) % 3)]
      vecinos.get(a)?.add(b)
      vecinos.get(b)?.add(a)
    }
    return { puntos, cuanto, vecinos: [...vecinos.values()].map(v => [...v]), q: new Float32Array(puntos.length * 3) }
  }
  const guardado = ([puntos, cuanto]) => conVecinos(lee(Uint16Array, puntos), Float32Array.from(lee(Uint8Array, cuanto), v => v / 255))
  h.liso = guardado(cab.liso)
  h.tirante = guardado(cab.tirante)
  const grasa = h.huesos.map(({ nombre }) => GRASA.find(([que]) => que.test(nombre))?.[1] ?? 0)
  h.grasa = conVecinos(h.piel, Float32Array.from(h.piel, i => [0, 1, 2, 3].reduce((s, k) => s + (grasa[h.huesosDe[i * 4 + k]] * h.pesos[i * 4 + k]) / 255, 0)))
  return h
}

/** Suma los cambios de forma. f: { genero 0 mujer..1 hombre, musculo y peso 0..1, alto -1..1, origen, cinta, cara } */
export function darForma(h, f) {
  const p = h.puntos.slice()
  const sumar = (nombre, cuanto) => {
    if (Math.abs(cuanto) < 1e-4 || !h.cambios[nombre]) return
    const [donde, d] = h.cambios[nombre]
    const k = cuanto / 1000
    for (let n = 0, j = 0; n < donde.length; n++, j += 3) {
      const i = donde[n] * 3
      p[i] += d[j] * k
      p[i + 1] += d[j + 1] * k
      p[i + 2] += d[j + 2] * k
    }
  }
  // Entre poco, normal y mucho. Quien pesa mas de lo que preve el modelo engorda aparte (ver engordar)
  const tres = v => (v < 0.5 ? { mi: 1 - 2 * v, av: 2 * v, ma: 0 } : { mi: 0, av: 2 - 2 * v, ma: 2 * v - 1 })
  const peso = tres(Math.min(f.peso, 1)), musculo = tres(f.musculo)
  for (const [g, cuanto] of [['m', 1 - f.genero], ['h', f.genero]]) {
    for (const b in peso) for (const a in musculo) sumar(`${g}-${a}-${b}`, cuanto * musculo[a] * peso[b])
    for (const r in f.origen) sumar(`${g}-${r}`, cuanto * f.origen[r])
    sumar(`${g}-alto-${f.alto < 0 ? 'min' : 'max'}`, cuanto * Math.abs(f.alto))
  }
  const par = (n, v, [menos, mas]) => sumar(`${n}-${v < 0 ? menos : mas}`, Math.abs(v))
  for (const n in f.cinta) par(n, f.cinta[n], ['decr', 'incr'])
  for (const n in f.cara) if (f.cara[n]) {
    if (h.cambios[n]) sumar(n, f.cara[n])
    else par(n, f.cara[n], [['decr', 'incr'], ['down', 'up'], ['in', 'out']].find(([a]) => h.cambios[`${n}-${a}`]) ?? ['', ''])
  }
  alisar(h, p)
  if (f.peso > 1) engordar(h, p, f.peso - 1)
  return p
}

// Una capa de grasa por igual, hacia fuera: estirar mas los cambios del modelo sacaba bultos
const CAPA = 0.25 // decimetros
function engordar(h, p, cuanto) {
  const hacia = normalesDe(p, h.triangulos)
  for (let vez = 0; vez < 6; vez++) pasada(hacia, h.grasa, 0.8)
  const { puntos, cuanto: parte } = h.grasa
  for (let n = 0; n < puntos.length; n++) {
    const i = puntos[n] * 3, x = p[i]
    for (let k = 0; k < 3; k++) p[i + k] += hacia[i + k] * parte[n] * cuanto * CAPA
    if (Math.abs(x) > 0.02 && p[i] * x < 0) p[i] = 0.01 * Math.sign(x) // los muslos se tocan, pero no se cruzan
  }
}

// Una pasada que lleva cada punto hacia la media de sus vecinos
function pasada(p, { puntos, cuanto, vecinos, q }, fuerza) {
  for (let n = 0; n < puntos.length; n++) {
    const v = vecinos[n], i = puntos[n] * 3
    for (let k = 0; k < 3; k++) {
      let s = 0
      for (const j of v) s += p[j * 3 + k]
      q[n * 3 + k] = p[i + k] + fuerza * cuanto[n] * (s / v.length - p[i + k])
    }
  }
  for (let n = 0; n < puntos.length; n++) for (let k = 0; k < 3; k++) p[puntos[n] * 3 + k] = q[n * 3 + k]
}

// La ropa interior es tela: por encima no se marca nada del cuerpo, solo su forma
function alisar(h, p) {
  for (let vez = 0; vez < 150; vez++) pasada(p, h.tirante, 0.9)
  // Una pasada que alisa y otra al reves, para que no encoja
  for (let vez = 0; vez < 14; vez++) { pasada(p, h.liso, 0.6); pasada(p, h.liso, -0.61) }
  return p
}

/** Lo mismo con la luz: que tampoco haga sombras donde la tela va tirante */
export function alisarNormales(h, normales) {
  for (let vez = 0; vez < 60; vez++) pasada(normales, h.tirante, 0.9)
}

function altoDe(h, p) {
  let a = Infinity, b = -Infinity
  for (const i of h.piel) { const y = p[i * 3 + 1]; if (y < a) a = y; if (y > b) b = y }
  return [a, b]
}

export function volumenDe(h, p) {
  let v = 0
  const t = h.triangulos
  for (let n = 0; n < t.length; n += 3) {
    const a = t[n] * 3, b = t[n + 1] * 3, c = t[n + 2] * 3
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
  }
  return Math.abs(v) / 6
}

// Los puntos donde un corte atraviesa el cuerpo a una altura. vale(i): si el punto i cuenta. cae: lo que baja el corte hacia delante
export function corte(t, p, y, vale, cae = 0) {
  const q = []
  const largo = Math.hypot(1, cae)
  for (let n = 0; n < t.length; n += 3) {
    if (!vale(t[n]) || !vale(t[n + 1]) || !vale(t[n + 2])) continue
    for (let k = 0; k < 3; k++) {
      const a = t[n + k] * 3, b = t[n + ((k + 1) % 3)] * 3
      const da = p[a + 1] + cae * p[a + 2] - y, db = p[b + 1] + cae * p[b + 2] - y
      if (da < 0 === db < 0) continue
      const u = da / (da - db)
      q.push([p[a] + (p[b] - p[a]) * u, (p[a + 2] + (p[b + 2] - p[a + 2]) * u) * largo])
    }
  }
  return q
}

// Lo que marca una cinta metrica bien estirada: el contorno sin los huecos
function cinta(q) {
  if (q.length < 3) return 0
  q.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cruz = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const medio = lista => {
    const r = []
    for (const s of lista) {
      while (r.length > 1 && cruz(r.at(-2), r.at(-1), s) <= 0) r.pop()
      r.push(s)
    }
    return r.slice(0, -1)
  }
  const borde = [...medio(q), ...medio(q.reverse())]
  return borde.reduce((s, a, i) => { const b = borde[(i + 1) % borde.length]; return s + Math.hypot(a[0] - b[0], a[1] - b[1]) }, 0)
}

export const juntas = (h, p) => h.huesos.map(({ puntos }) => {
  const s = [0, 0, 0]
  for (const i of puntos) for (let k = 0; k < 3; k++) s[k] += p[i * 3 + k] / puntos.length
  return s
})

/** Mide el cuerpo como se mide a una persona, en centimetros */
export function medir(h, p) {
  const j = juntas(h, p), en = n => j[h.hueso[n]]
  const cadera = en('thigh_l')[1], hombro = en('upperarm_l'), cuello = en('neck_01'), cabeza = en('head')
  const buscar = (de, a, mejor, cae) => {
    let m = null
    for (let i = 0; i <= 8; i++) {
      const y = de + ((a - de) * i) / 8, c = cinta(corte(h.triangulos, p, y, i => h.brazo[i] < 100, cae))
      if (c && (m === null || mejor(c, m))) m = c
    }
    return m
  }
  const mas = (a, b) => a > b, menos = (a, b) => a < b
  const alto = hombro[1] - cadera
  const [suelo, techo] = altoDe(h, p)
  return {
    altura: (techo - suelo) * 10,
    peso: volumenDe(h, p) * DENSIDAD,
    pecho: buscar(cadera + alto * 0.68, cadera + alto * 0.82, mas) * 10,
    cintura: buscar(cadera + alto * 0.28, cadera + alto * 0.52, menos) * 10,
    cadera: buscar(cadera - alto * 0.12, cadera + alto * 0.1, mas) * 10,
    cuello: buscar(cuello[1] + CAE * cuello[2], cabeza[1] + CAE * cabeza[2], menos, CAE) * 10, // el cuello se mide mas bajo por delante
    hombros: (Math.abs(hombro[0]) * 2 + 0.75) * 10,
    pierna: (cadera - suelo - 0.75) * 10
  }
}

const CAE = 0.45

// Que cambio de forma mueve cada medida
const MUEVE = { pecho: 'bust-circ', cintura: 'waist-circ', cadera: 'hips-circ', cuello: 'neck-circ', hombros: 'shoulder-dist', pierna: 'upperleg-height' }

// Sistema de ecuaciones pequeño, por Gauss
function resolver(A, b) {
  const M = A.map((f, i) => [...f, b[i]]), n = b.length
  for (let c = 0; c < n; c++) {
    let mejor = c
    for (let i = c + 1; i < n; i++) if (Math.abs(M[i][c]) > Math.abs(M[mejor][c])) mejor = i
    ;[M[c], M[mejor]] = [M[mejor], M[c]]
    if (Math.abs(M[c][c]) < 1e-6) M[c][c] = 1e-6
    for (let i = 0; i < n; i++) if (i !== c) { const k = M[i][c] / M[c][c]; for (let j = c; j <= n; j++) M[i][j] -= k * M[c][j] }
  }
  return M.map((f, i) => f[n] / f[i])
}

/**
 * Busca la forma que da la altura, el peso y las medidas de la persona. medidas en cm, todas opcionales.
 * Las que no se ponen salen solas. Si no cuadran con el peso, mandan las medidas
 */
export function crearHumano(h, { altura, peso, genero = 0.5, musculo = 0.5, medidas = {}, origen = { african: 1 / 3, asian: 1 / 3, caucasian: 1 / 3 }, cara = {} }) {
  const f = { genero, musculo, peso: 0.5, alto: 0, origen, cara, cinta: {} }
  const pedidas = Object.keys(MUEVE).filter(n => medidas[n])
  for (const n of pedidas) f.cinta[MUEVE[n]] = 0
  const quiero = [altura, peso, ...pedidas.map(n => medidas[n])]
  const mide = m => [m.altura, m.peso, ...pedidas.map(n => m[n])]
  const topes = [[-1.6, 1.6], [-0.2, 4], ...pedidas.map(() => [-2, 2])]
  // Lo que cambia cada medida (fila) con cada mando (columna). Se empieza a ojo y se corrige con lo que pasa de verdad (Broyden)
  const J = quiero.map((_, i) => quiero.map((_, k) => (i === k ? [25, 45][i] ?? 12 : k === 1 && i > 1 && /pecho|cintura|cadera/.test(pedidas[i - 2]) ? 25 : 0)))
  let x = [f.alto, f.peso, ...pedidas.map(() => 0)], p = darForma(h, f), m = medir(h, p)
  for (let v = 0; v < 14; v++) {
    const falta = mide(m).map((c, i) => quiero[i] - c)
    if (Math.abs(falta[0]) < 0.3 && Math.abs(falta[1]) < 0.5 && falta.slice(2).every(c => Math.abs(c) < 0.6)) break
    // El mando que llega a su tope se queda ahi, y su medida ya no cuenta: asi las demas si se cumplen
    const cambio = x.map(() => 0)
    let libres = x.map((_, k) => k)
    for (let topado = true; topado;) {
      const d = resolver(libres.map(i => libres.map(k => J[i][k])), libres.map(i => falta[i] - J[i].reduce((t, j, k) => t + (libres.includes(k) ? 0 : j * cambio[k]), 0)))
      libres.forEach((k, i) => { cambio[k] = d[i] })
      topado = false
      for (const k of libres) if (x[k] + cambio[k] !== limitar(x[k] + cambio[k], ...topes[k])) { cambio[k] = limitar(x[k] + cambio[k], ...topes[k]) - x[k]; topado = true; libres = libres.filter(l => l !== k) }
    }
    const nuevo = x.map((c, k) => c + limitar(cambio[k], -0.8, 0.8))
    const dx = nuevo.map((c, k) => c - x[k]), largo = dx.reduce((t, d) => t + d * d, 0)
    if (largo < 1e-5) break // ya no puede acercarse mas
    x = nuevo
    f.alto = x[0]
    f.peso = x[1]
    pedidas.forEach((n, k) => { f.cinta[MUEVE[n]] = x[k + 2] })
    p = darForma(h, f)
    const antes = mide(m)
    m = medir(h, p)
    mide(m).forEach((c, i) => {
      const sobra = c - antes[i] - J[i].reduce((t, j, k) => t + j * dx[k], 0)
      dx.forEach((d, k) => { J[i][k] += (sobra * d) / largo })
    })
  }
  return { p, m, f }
}

/** Pone un accesorio (pelo, ojos...) encima del cuerpo ya con forma */
export function colocar(h, nombre, p) {
  const { refs, mezcla, escala } = h.accesorios[nombre]
  const e = escala.map(([a, b, k], eje) => (k ? Math.abs(p[a * 3 + eje] - p[b * 3 + eje]) / k : 1))
  const q = new Float32Array(refs.length)
  for (let i = 0; i < refs.length; i += 3) for (let k = 0; k < 3; k++) {
    const n = i * 2
    q[i + k] = mezcla[n] * p[refs[i] * 3 + k] + mezcla[n + 1] * p[refs[i + 1] * 3 + k] + mezcla[n + 2] * p[refs[i + 2] * 3 + k] + mezcla[n + 3 + k] * e[k]
  }
  return q
}

// ---------- Bajar los brazos ----------

const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const punto = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unidad = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) }
const por = (m, v) => [0, 1, 2].map(k => m[k * 3] * v[0] + m[k * 3 + 1] * v[1] + m[k * 3 + 2] * v[2])
const porM = (a, b) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]))
const girar = (eje, g) => {
  const [x, y, z] = unidad(eje), c = Math.cos(g), s = Math.sin(g), t = 1 - c
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]
}
// El giro que lleva la direccion a hasta b
function de(a, b) {
  a = unidad(a); b = unidad(b)
  const c = cruz(a, b)
  return Math.hypot(...c) < 1e-6 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : girar(c, Math.acos(limitar(punto(a, b), -1, 1)))
}

/** Baja los brazos (en el modelo estan abiertos) y encoge un poco los dedos. Devuelve lo que se mueve cada punto y las juntas */
export function girarArticulaciones(h, p) {
  const j = juntas(h, p)
  const N = h.huesos.length
  const giro = Array(N).fill(null) // giros en el mundo
  const muslo = h.piel.reduce((m, i) => (Math.abs(p[i * 3 + 1] - j[h.hueso.thigh_l][1] + 1.2) < 0.15 && p[i * 3] > 0 && h.brazo[i] < 100 ? Math.min(m, p[i * 3]) : m), 9) // lo cerca que estan los muslos
  const junto = limitar(0.02 + muslo * 0.3, 0.02, 0.085)
  // Con la cadera ancha los brazos caen mas abiertos: si no, la mano se meteria en la ropa
  const hombro = j[h.hueso.upperarm_l], brazoL = Math.hypot(...[0, 1, 2].map(k => j[h.hueso.lowerarm_l][k] - hombro[k])), anteL = Math.hypot(...[0, 1, 2].map(k => j[h.hueso.hand_l][k] - j[h.hueso.lowerarm_l][k]))
  const mano = hombro[1] - brazoL - anteL, cadera = h.piel.reduce((m, i) => (Math.abs(p[i * 3 + 1] - mano) < 1.1 && h.brazo[i] < 30 ? Math.max(m, p[i * 3]) : m), 0)
  const abre = limitar((cadera + 0.62 - hombro[0]) / (0.2 * brazoL + 0.1 * anteL), 1, 3)
  for (const [l, s] of [['l', 1], ['r', -1]]) {
    const en = n => j[h.hueso[`${n}_${l}`]], pon = (n, m) => { giro[h.hueso[`${n}_${l}`]] = m }
    const dir = (a, b) => [0, 1, 2].map(k => en(b)[k] - en(a)[k])
    const clavicula = girar([0, 0, 1], -s * 0.17)
    pon('clavicle', clavicula)
    const brazo = de(dir('upperarm', 'lowerarm'), [s * 0.2 * abre, -1, -0.05])
    pon('upperarm', brazo)
    const ante = porM(de(por(brazo, dir('lowerarm', 'hand')), [s * 0.1 * abre, -1, 0.17]), brazo)
    pon('lowerarm', ante)
    pon('hand', ante)
    // En el modelo las piernas estan abiertas: se juntan, menos cuanto mas anchas
    const junta = girar([0, 0, 1], -s * junto)
    pon('thigh', junta)
    pon('calf', junta)
    pon('foot', girar([0, 1, 0], -s * 0.06))
    pon('ball', girar([0, 1, 0], -s * 0.06))
    // La mano suelta: los dedos, que en el modelo estan en abanico, se juntan y se cierran alrededor de los nudillos, mas cuanto mas cerca del meñique
    const nudillos = unidad(por(ante, dir('index_01', 'pinky_01')))
    const recto = d => unidad(por(ante, dir(`${d}_01`, `${d}_02`)))
    const medio = punto(recto('middle'), nudillos)
    for (const [d, cuanto] of [['index', 0.17], ['middle', 0.23], ['ring', 0.28], ['pinky', 0.32]]) {
      const v = recto(d), separa = (punto(v, nudillos) - medio) * 0.75
      let m = porM(de(v, v.map((c, k) => c - nudillos[k] * separa)), ante)
      for (const [n, dobla] of [['01', 1], ['02', 1.35], ['03', 0.8]]) { m = porM(girar(nudillos, s * cuanto * dobla), m); pon(`${d}_${n}`, m) }
    }
    const pulgar = recto('thumb'), indice = recto('index')
    const cae = porM(de(pulgar, pulgar.map((c, k) => c * 0.6 + indice[k] * 0.4)), ante)
    for (const n of ['01', '02', '03']) pon(`thumb_${n}`, cae)
  }
  // Cada hueso se mueve con el que lo lleva
  const matriz = Array(N)
  const nuevas = Array(N)
  const hacer = i => {
    if (matriz[i]) return
    const { padre } = h.huesos[i]
    if (padre >= 0) hacer(padre)
    const mp = padre >= 0 ? matriz[padre] : { r: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] }
    nuevas[i] = por(mp.r, j[i]).map((v, k) => v + mp.t[k])
    const r = giro[i] ?? mp.r
    matriz[i] = { r, t: por(r, j[i]).map((v, k) => nuevas[i][k] - v) }
  }
  for (let i = 0; i < N; i++) hacer(i)
  const q = new Float32Array(p.length)
  for (let i = 0; i < p.length / 3; i++) {
    const v = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
    for (let k = 0; k < 4; k++) {
      const w = h.pesos[i * 4 + k] / 255
      if (!w) continue
      const { r, t } = matriz[h.huesosDe[i * 4 + k]]
      for (let e = 0; e < 3; e++) q[i * 3 + e] += w * (r[e * 3] * v[0] + r[e * 3 + 1] * v[1] + r[e * 3 + 2] * v[2] + t[e])
    }
  }
  return { p: q, juntas: Object.fromEntries(h.huesos.map((b, i) => [b.nombre, nuevas[i]])) }
}

/**
 * Parte en cuatro los triangulos de las manos y la cabeza y redondea lo que sale: en el modelo tienen pocas caras, y las yemas y las orejas hacen pico.
 * m: { de, uv, indices } del cuerpo; puntos y normales: los del cuerpo sin repetir. Devuelve la malla ya abierta, un punto por vertice
 */
export function afinar(h, m, puntos, normales) {
  const finos = h.finos ??= h.huesos.map(({ nombre }) => /hand|index|middle|ring|pinky|thumb|head/.test(nombre))
  const fino = i => { let s = 0; for (let k = 0; k < 4; k++) if (finos[h.huesosDe[i * 4 + k]]) s += h.pesos[i * 4 + k]; return s > 200 }
  const n0 = m.de.length, de = [...m.de], uv = [...m.uv], q = [], n = [], caras = []
  for (const i of m.de) for (let k = 0; k < 3; k++) { q.push(puntos[i * 3 + k]); n.push(normales[i * 3 + k]) }
  const partidos = [], lados = new Map() // cuantas caras partidas tocan cada lado: donde acaba la mano no se redondea, o se abriria una raja
  const lado = (a, b) => Math.min(m.de[a], m.de[b]) * 65536 + Math.max(m.de[a], m.de[b])
  for (let t = 0; t < m.indices.length; t += 3) {
    const c = m.indices.subarray(t, t + 3)
    if (!c.every(i => fino(m.de[i]))) { caras.push(...c); continue }
    partidos.push(c)
    for (let k = 0; k < 3; k++) lados.set(lado(c[k], c[(k + 1) % 3]), (lados.get(lado(c[k], c[(k + 1) % 3])) ?? 0) + 1)
  }
  const medios = new Map()
  const medio = (a, b) => {
    const clave = Math.min(a, b) * n0 + Math.max(a, b)
    if (medios.has(clave)) return medios.get(clave)
    const curva = lados.get(lado(a, b)) > 1 ? 0.375 : 0, r = [0, 1, 2].map(k => (q[a * 3 + k] + q[b * 3 + k]) / 2), v = [...r]
    for (const i of [a, b]) {
      const lejos = [0, 1, 2].reduce((s, k) => s + (r[k] - q[i * 3 + k]) * n[i * 3 + k], 0)
      for (let k = 0; k < 3; k++) v[k] -= curva * lejos * n[i * 3 + k]
    }
    const w = [0, 1, 2].map(k => n[a * 3 + k] + n[b * 3 + k]), l = Math.hypot(...w) || 1, i = de.length
    q.push(...v)
    n.push(...w.map(c => c / l))
    uv.push((uv[a * 2] + uv[b * 2]) / 2, (uv[a * 2 + 1] + uv[b * 2 + 1]) / 2)
    de.push(de[a])
    medios.set(clave, i)
    return i
  }
  for (const [a, b, c] of partidos) { const x = medio(a, b), y = medio(b, c), z = medio(c, a); caras.push(a, x, z, x, b, y, z, y, c, x, y, z) }
  return { de: Uint16Array.from(de), uv: Float32Array.from(uv), caras: Uint16Array.from(caras), puntos: Float32Array.from(q), normales: Float32Array.from(n) }
}

/** Hacia donde mira la superficie en cada punto */
export function normalesDe(p, indices, de = null) {
  const n = new Float32Array(p.length)
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map(k => (de ? de[indices[t + k]] : indices[t + k]) * 3)
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
    const q = cruz(u, v)
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i + k] += q[k]
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1
    n[i] /= l; n[i + 1] /= l; n[i + 2] /= l
  }
  return n
}
