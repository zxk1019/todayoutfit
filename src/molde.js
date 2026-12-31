// Del cuerpo modelado (humano.js) a la ropa (muneco.js). Las plantillas de la ropa estan hechas para una persona de
// proporciones fijas: aqui se lleva el cuerpo a esas proporciones, se miden sus articulaciones y se calcula a que distancia
// de la piel esta cada punto del espacio. La ropa se corta sobre eso, y al final todo vuelve a las proporciones de la persona
import { colocar, corte, crearHumano, darForma, girarArticulaciones } from './humano.js'

// Una curva que siempre sube y pasa por todos los puntos [[x, y], ...]
function curva(q) {
  const n = q.length
  const d = q.slice(1).map((b, i) => (b[1] - q[i][1]) / (b[0] - q[i][0]))
  const m = q.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  return x => {
    if (x <= q[0][0]) return q[0][1] + (x - q[0][0]) * d[0]
    if (x >= q[n - 1][0]) return q[n - 1][1] + (x - q[n - 1][0]) * d[n - 2]
    let i = 0
    while (x > q[i + 1][0]) i++
    const h = q[i + 1][0] - q[i][0], t = (x - q[i][0]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * q[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * q[i + 1][1] + (t3 - t2) * h * m[i + 1]
  }
}

// ---------- A que distancia de la piel esta cada punto ----------

function distanciaTriangulo(px, py, pz, p, a, b, c) {
  const abx = p[b] - p[a], aby = p[b + 1] - p[a + 1], abz = p[b + 2] - p[a + 2]
  const acx = p[c] - p[a], acy = p[c + 1] - p[a + 1], acz = p[c + 2] - p[a + 2]
  const apx = px - p[a], apy = py - p[a + 1], apz = pz - p[a + 2]
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz
  let v = 0, w = 0
  if (d1 > 0 || d2 > 0) {
    const bpx = px - p[b], bpy = py - p[b + 1], bpz = pz - p[b + 2]
    const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz
    const cpx = px - p[c], cpy = py - p[c + 1], cpz = pz - p[c + 2]
    const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz
    const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4
    if (d3 >= 0 && d4 <= d3) v = 1
    else if (d6 >= 0 && d5 <= d6) w = 1
    else if (vc <= 0 && d1 >= 0 && d3 <= 0) v = d1 / (d1 - d3)
    else if (vb <= 0 && d2 >= 0 && d6 <= 0) w = d2 / (d2 - d6)
    else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { w = (d4 - d3) / (d4 - d3 + d5 - d6); v = 1 - w }
    else { const k = 1 / (va + vb + vc); v = vb * k; w = vc * k }
  }
  const x = apx - abx * v - acx * w, y = apy - aby * v - acy * w, z = apz - abz * v - acz * w
  return x * x + y * y + z * z
}

// Tapa los agujeros que quedan al separar un trozo del cuerpo: un abanico de triangulos en cada borde
function tapar(p, t) {
  const sigue = new Map()
  const lados = new Set()
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) lados.add(t[i + k] * 65536 + t[i + ((k + 1) % 3)])
  for (const l of lados) {
    const a = Math.floor(l / 65536), b = l % 65536
    if (!lados.has(b * 65536 + a)) sigue.set(b, a)
  }
  const extra = [], caras = []
  while (sigue.size) {
    const borde = []
    let i = sigue.keys().next().value
    while (sigue.has(i)) { borde.push(i); const j = sigue.get(i); sigue.delete(i); i = j }
    const centro = [0, 1, 2].map(k => borde.reduce((s, q) => s + p[q * 3 + k], 0) / borde.length)
    const c = (p.length + extra.length) / 3
    extra.push(...centro)
    borde.forEach((q, n) => caras.push(q, borde[(n + 1) % borde.length], c))
  }
  const puntos = new Float32Array(p.length + extra.length)
  puntos.set(p)
  puntos.set(extra, p.length)
  return [puntos, [...t, ...caras]]
}

/** Una caja de puntos con la distancia a la piel: negativa dentro. Solo la mitad de x positiva, que las dos son iguales */
function crearRejilla(puntos, triangulos, [x0, x1, y0, y1, z0, z1], paso) {
  const [p, t] = tapar(puntos, triangulos)
  const nx = Math.ceil((x1 - x0) / paso) + 1, ny = Math.ceil((y1 - y0) / paso) + 1, nz = Math.ceil((z1 - z0) / paso) + 1
  const LEJOS = 1e3
  const d = new Float32Array(nx * ny * nz).fill(LEJOS)
  const vueltas = new Int8Array(d.length)
  const B = 2.2 * paso // cerca de la piel, la distancia exacta
  for (let n = 0; n < t.length; n += 3) {
    const a = t[n] * 3, b = t[n + 1] * 3, c = t[n + 2] * 3
    const ix = k => Math.min(p[a + k], p[b + k], p[c + k]), ax = k => Math.max(p[a + k], p[b + k], p[c + k])
    const i0 = Math.max(0, Math.ceil((ix(0) - B - x0) / paso)), i1 = Math.min(nx - 1, Math.floor((ax(0) + B - x0) / paso))
    const j0 = Math.max(0, Math.ceil((ix(1) - B - y0) / paso)), j1 = Math.min(ny - 1, Math.floor((ax(1) + B - y0) / paso))
    const k0 = Math.max(0, Math.ceil((ix(2) - B - z0) / paso)), k1 = Math.min(nz - 1, Math.floor((ax(2) + B - z0) / paso))
    if (i1 < i0 || j1 < j0) continue
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const v = distanciaTriangulo(x0 + i * paso, y0 + j * paso, z0 + k * paso, p, a, b, c), s = i + nx * (j + ny * k)
      if (v < d[s]) d[s] = v
    }
    // Un rayo hacia delante desde cada punto: cuantas veces entra y sale de la piel dice si esta dentro
    const e = 1e-5
    const area = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1])
    if (Math.abs(area) < 1e-14) continue
    for (let j = Math.max(0, Math.ceil((ix(1) - e - y0) / paso)); j < ny && y0 + j * paso + e <= ax(1); j++)
      for (let i = Math.max(0, Math.ceil((ix(0) - e - x0) / paso)); i < nx && x0 + i * paso + e <= ax(0); i++) {
        const x = x0 + i * paso + e, y = y0 + j * paso + e * 0.7
        const v = ((x - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (y - p[a + 1])) / area
        const w = ((p[b] - p[a]) * (y - p[a + 1]) - (x - p[a]) * (p[b + 1] - p[a + 1])) / area
        if (v < 0 || w < 0 || v + w > 1) continue
        const z = p[a + 2] + (p[b + 2] - p[a + 2]) * v + (p[c + 2] - p[a + 2]) * w
        const hasta = Math.min(nz - 1, Math.floor((z - z0) / paso))
        for (let k = 0; k <= hasta; k++) vueltas[i + nx * (j + ny * k)] += area > 0 ? 1 : -1
      }
  }
  for (let s = 0; s < d.length; s++) if (d[s] < LEJOS) d[s] = Math.sqrt(d[s])
  // Lejos de la piel basta con ir sumando pasos, en todos los sentidos
  const saltos = [1, nx, nx * ny]
  for (let vez = 0; vez < 8; vez++) {
    const [sx, sy, sz] = [vez & 1, vez & 2, vez & 4]
    for (let kk = 0; kk < nz; kk++) for (let jj = 0; jj < ny; jj++) for (let ii = 0; ii < nx; ii++) {
      const i = sx ? nx - 1 - ii : ii, j = sy ? ny - 1 - jj : jj, k = sz ? nz - 1 - kk : kk
      const s = i + nx * (j + ny * k)
      if (d[s] < B) continue
      const de = (n, max, salto) => Math.min(n > 0 ? d[s - salto] : LEJOS, n < max - 1 ? d[s + salto] : LEJOS)
      let a = de(i, nx, saltos[0]), b = de(j, ny, saltos[1]), c = de(k, nz, saltos[2])
      if (a > b) [a, b] = [b, a]
      if (b > c) [b, c] = [c, b]
      if (a > b) [a, b] = [b, a]
      let v = a + paso
      if (v > b) {
        v = (a + b + Math.sqrt(Math.max(0, 2 * paso * paso - (a - b) ** 2))) / 2
        if (v > c) v = (a + b + c + Math.sqrt(Math.max(0, (a + b + c) ** 2 - 3 * (a * a + b * b + c * c - paso * paso)))) / 3
      }
      if (v < d[s]) d[s] = v
    }
  }
  for (let s = 0; s < d.length; s++) if (vueltas[s] > 0) d[s] = -d[s]
  return { d, nx, ny, nz, x0, y0, z0, paso }
}

/** La funcion que lee una rejilla. Fuera de la caja suma lo que falta hasta ella */
export function leerRejilla({ d, nx, ny, nz, x0, y0, z0, paso }) {
  const mx = nx - 1.001, my = ny - 1.001, mz = nz - 1.001
  return (x, y, z) => {
    let a = (Math.abs(x) - x0) / paso, b = (y - y0) / paso, c = (z - z0) / paso
    let fuera = 0
    if (a < 0 || a > mx) { const q = a < 0 ? 0 : mx; fuera += (a - q) ** 2; a = q }
    if (b < 0 || b > my) { const q = b < 0 ? 0 : my; fuera += (b - q) ** 2; b = q }
    if (c < 0 || c > mz) { const q = c < 0 ? 0 : mz; fuera += (c - q) ** 2; c = q }
    const i = a | 0, j = b | 0, k = c | 0
    a -= i; b -= j; c -= k
    const s = i + nx * (j + ny * k), w = nx * ny
    const v = ((d[s] * (1 - a) + d[s + 1] * a) * (1 - b) + (d[s + nx] * (1 - a) + d[s + nx + 1] * a) * b) * (1 - c)
      + ((d[s + w] * (1 - a) + d[s + w + 1] * a) * (1 - b) + (d[s + w + nx] * (1 - a) + d[s + w + nx + 1] * a) * b) * c
    return fuera ? Math.max(v, 0) + Math.sqrt(fuera) * paso : v
  }
}

// ---------- El molde ----------

// La altura de cada sitio en las plantillas de la ropa, de la entrepierna para arriba
const PLANTILLA = { rodilla: 0.285, entrepierna: 0.452, cintura: 0.62, pecho: 0.735, hombro: 0.7765, clavicula: 0.806, cuello: 0.852 }

/** Lleva el cuerpo a las proporciones de las plantillas y lo mide. datos: ver crearHumano, con la altura en cm */
export function crearMolde(h, datos) {
  const persona = crearHumano(h, datos)
  const H = datos.altura / 100
  const { puntos, juntas, aPlantilla, deReal, z0 } = aLaPlantilla(h, persona.p, H)
  // El cuerpo en tres trozos: la cabeza, los brazos, y lo demas
  const trozo = i => (h.brazo[i] > 127 ? 1 : h.cabeza[i] > 127 ? 2 : 0)
  const partes = [[], [], []]
  for (let n = 0; n < h.triangulos.length; n += 3) {
    const q = [0, 1, 2].map(k => trozo(h.triangulos[n + k]))
    partes[q[0] === q[1] || q[0] === q[2] ? q[0] : q[1] === q[2] ? q[1] : 0].push(h.triangulos[n], h.triangulos[n + 1], h.triangulos[n + 2])
  }
  const limites = (t, k) => t.reduce((s, i) => [Math.min(s[0], puntos[i * 3 + k]), Math.max(s[1], puntos[i * 3 + k])], [Infinity, -Infinity])
  const paso = 0.0075 * H, margen = 5 * paso
  const caja = (t, desde) => { const x = limites(t, 0), y = limites(t, 1), z = limites(t, 2); return [desde ?? Math.max(0, x[1] - 0.3 * H), x[1] + margen, y[0] - margen, y[1] + margen, z[0] - margen, z[1] + margen] }
  const izquierdo = partes[1].filter((_, n) => puntos[partes[1][n - (n % 3)] * 3] > 0) // un solo brazo
  const xBrazo = limites(izquierdo, 0)
  const rejillas = { torso: crearRejilla(puntos, partes[0], caja(partes[0], 0), paso), brazo: crearRejilla(puntos, izquierdo, caja(izquierdo, Math.max(0, xBrazo[0] - margen)), paso) }

  // Lo que mide cada sitio
  const deTronco = i => trozo(i) === 0
  const tajo = y => {
    const q = corte(h.triangulos, puntos, y, deTronco)
    if (!q.length) return null
    const x = Math.max(...q.map(v => Math.abs(v[0]))), a = Math.min(...q.map(v => v[1])), b = Math.max(...q.map(v => v[1]))
    return [x, (b - a) / 2, (a + b) / 2]
  }
  // En los hombros el corte coge tambien el arranque del brazo: ahi manda la plantilla
  const hombro = juntas.upperarm_l
  const tronco = [0.36, 0.41, 0.45, 0.505, 0.56, 0.62, 0.68, 0.735, 0.78, 0.808, 0.828, 0.842].map(f => {
    const [a, b, c] = tajo(f * H)
    const tope = { 0.78: 0.94, 0.808: 0.86, 0.828: 0.58, 0.842: 0.4 }[f]
    return [f * H, tope ? Math.min(a, hombro[0] * tope) : a, f > 0.8 ? Math.min(b, 0.05 * H) : b, c]
  })
  // El grosor de un brazo o una pierna entre dos articulaciones
  const grosor = (a, b, t0, t1, vale) => {
    const e = [0, 1, 2].map(k => b[k] - a[k]), l2 = e[0] ** 2 + e[1] ** 2 + e[2] ** 2
    let s = 0, n = 0
    for (const i of h.piel) {
      if (puntos[i * 3] < 0 || !vale(i)) continue
      const q = [0, 1, 2].map(k => puntos[i * 3 + k] - a[k]), t = (q[0] * e[0] + q[1] * e[1] + q[2] * e[2]) / l2
      if (t < t0 || t > t1) continue
      s += Math.hypot(...q.map((v, k) => v - t * e[k])); n++
    }
    return n ? s / n : 0.02 * H
  }
  const esBrazo = i => trozo(i) === 1
  const [codo, muneca, cadera, rodilla, tobillo] = ['lowerarm_l', 'hand_l', 'thigh_l', 'calf_l', 'foot_l'].map(n => juntas[n])
  const gemelo = [0, 1, 2].map(k => rodilla[k] + (tobillo[k] - rodilla[k]) * 0.3)
  // La planta: donde acaban el talon y la punta
  const pie = h.piel.filter(i => puntos[i * 3] > 0 && deTronco(i) && puntos[i * 3 + 1] < 0.03 * H)
  const [zTalon, zPunta] = limites(pie, 2)
  const enPie = (a, b) => { const l = pie.filter(i => puntos[i * 3 + 2] > a && puntos[i * 3 + 2] < b); return l.reduce((s, i) => s + puntos[i * 3], 0) / l.length }
  const xTalon = enPie(zTalon, zTalon + 0.03 * H), xPunta = enPie(zPunta - 0.045 * H, zPunta - 0.015 * H)
  const rCuello = (persona.m.cuello / 100 / (2 * Math.PI)) * 1.05
  // El cuello, por donde es mas estrecho: medio ancho, medio fondo, y el centro
  const l = Math.hypot(1, CAE), bordeCuello = corte(h.triangulos, puntos, 0.862 * H, i => h.brazo[i] < 100, CAE)
  const atras = Math.min(...bordeCuello.map(v => v[1])) / l, alante = Math.max(...bordeCuello.map(v => v[1])) / l
  const nuca = [Math.max(...bordeCuello.map(v => Math.abs(v[0]))), (alante - atras) / 2, 0.862 * H - (CAE * (atras + alante)) / 2, (atras + alante) / 2]
  const p = {
    H, rejillas, tronco, medidas: persona.m,
    cuello: [[0, 0.81 * H, -0.013 * H, rCuello * 1.08], [0, 0.89 * H, -0.004 * H, rCuello]],
    hombro: [...hombro, grosor(hombro, codo, 0.3, 0.5, esBrazo)],
    codo: [...codo, grosor(hombro, codo, 0.88, 1, esBrazo)],
    muneca: [...muneca, grosor(codo, muneca, 0.9, 1, esBrazo)],
    cadera: [...cadera, grosor(cadera, rodilla, 0.3, 0.45, deTronco)],
    rodilla: [...rodilla, grosor(cadera, rodilla, 0.92, 1, deTronco)],
    gemelo: [...gemelo, grosor(rodilla, tobillo, 0.2, 0.4, deTronco)],
    tobillo: [...tobillo, grosor(rodilla, tobillo, 0.85, 0.95, deTronco)],
    nuca,
    talon: [xTalon, 0.021 * H, zTalon + 0.021 * H, 0.021 * H],
    punta: [xPunta, 0.013 * H, zPunta - 0.0165 * H, 0.0165 * H]
  }
  const k = 0.42
  p.empeine = [p.talon[0] + (p.punta[0] - p.talon[0]) * k, 0.03 * H, p.talon[2] + (p.punta[2] - p.talon[2]) * k, 0.018 * H]
  // De la altura de la plantilla a la de verdad, en tabla para que vaya rapido
  p.alturas = Float32Array.from({ length: 1025 }, (_, i) => deReal((i / 1024) * 1.2 - 0.05))
  p.forma = persona.f
  p.vuelta = { aPlantilla, z0 }
  p.piel = puntos
  p.deBrazo = Uint8Array.from(h.brazo, v => (v > 127 ? 1 : 0))
  return p
}

export const CAE = 0.42 // un cuello esta mas bajo por delante que por detras: la altura se mira en y + CAE * z
const DM = 0.1 // en humano.js van en decimetros

// Baja los brazos y lleva cada altura a la que tiene en las plantillas
function aLaPlantilla(h, puntos, H, vuelta) {
  const { p, juntas } = girarArticulaciones(h, puntos)
  let suelo = Infinity
  for (const i of h.piel) suelo = Math.min(suelo, p[i * 3 + 1])
  const alto = y => ((y - suelo) * DM) / H
  let { aPlantilla, deReal, z0 } = vuelta ?? {}
  if (!aPlantilla) {
    let entrepierna = Infinity
    for (const i of h.piel) if (Math.abs(puntos[i * 3]) < 0.02) entrepierna = Math.min(entrepierna, alto(p[i * 3 + 1])) // lo mas bajo de la linea del medio
    const en = n => alto(juntas[n][1])
    const cintura = en('spine_02') + 0.012
    const sitios = [[0, 0], [en('calf_l'), PLANTILLA.rodilla], [entrepierna, PLANTILLA.entrepierna], [cintura, PLANTILLA.cintura],
      [cintura + (en('upperarm_l') - cintura) * 0.7, PLANTILLA.pecho], [en('upperarm_l'), PLANTILLA.hombro], [en('clavicle_l') + 0.004, PLANTILLA.clavicula], [en('neck_01'), PLANTILLA.cuello], [0.905, 0.905], [1.02, 1.02]]
    aPlantilla = curva(sitios)
    deReal = curva(sitios.map(([a, b]) => [b, a]))
    z0 = -0.011 * H - juntas.neck_01[2] * DM // el cuello, donde lo esperan las plantillas
  }
  const llevar = (q, i = 0) => [q[i] * DM, aPlantilla(alto(q[i + 1])) * H, q[i + 2] * DM + z0]
  const r = new Float32Array(p.length)
  for (let i = 0; i < p.length; i += 3) r.set(llevar(p, i), i)
  return { puntos: r, juntas: Object.fromEntries(Object.entries(juntas).map(([n, q]) => [n, llevar(q)])), aPlantilla, deReal, z0 }
}

/** El mismo cuerpo con otra cara. cara: los cambios de forma, de -1 a 1 (ver cara.js) */
export const darCara = (h, molde, cara) => darForma(h, { ...molde.forma, cara })

/** El cuerpo y lo que lleva encima (ojos, cejas, pelo...), todavia sin postura. accesorios: { pelo: 'short01', ceja: 'ceja-1'... } */
export function piezasPersona(h, molde, puntos, accesorios) {
  const { puntos: q } = aLaPlantilla(h, puntos, molde.H, molde.vuelta)
  const piezas = { cuerpo: { malla: h.cuerpo, puntos: q } }
  const dm = Float32Array.from(q, v => v / DM) // se colocan en decimetros, como en el modelo
  for (const n of Object.values(accesorios)) if (n) {
    piezas[n] = { malla: h.accesorios[n], puntos: colocar(h, n, dm).map(v => v * DM) }
  }
  return piezas
}
