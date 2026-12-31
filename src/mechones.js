// El pelo, pelo a pelo: miles de mechones finos que salen de la forma del peinado. La direccion se saca del dibujo del
// peinado, que lleva los pelos pintados
import { BufferAttribute, BufferGeometry, Color, DataTexture, DoubleSide, FloatType, Mesh, MeshStandardMaterial, RGBAFormat, ShaderChunk } from 'three'

const LADO = 256
const direcciones = new WeakMap() // dibujo: hacia donde va el pelo en cada punto

// Los pelos pintados son rayas: van a lo largo de donde menos cambia el dibujo
function direccionDe(imagen) {
  if (direcciones.has(imagen)) return direcciones.get(imagen)
  const lienzo = Object.assign(document.createElement('canvas'), { width: LADO * 2, height: LADO * 2 })
  const pincel = lienzo.getContext('2d', { willReadFrequently: true })
  pincel.drawImage(imagen, 0, 0, LADO * 2, LADO * 2)
  const { data } = pincel.getImageData(0, 0, LADO * 2, LADO * 2), A = LADO * 2
  const hay = (x, y) => data[(y * A + x) * 4 + 3] / 255
  let xx = new Float32Array(LADO * LADO), xy = xx.slice(), yy = xx.slice()
  const alfa = xx.slice()
  for (let y = 2; y < A - 2; y++) for (let x = 2; x < A - 2; x++) {
    const n = (y >> 1) * LADO + (x >> 1)
    alfa[n] += hay(x, y) / 4
    if (Math.min(hay(x - 2, y), hay(x + 2, y), hay(x, y - 2), hay(x, y + 2)) < 0.9) continue // el borde del dibujo no es un pelo
    const v = (i, j) => data[((y + j) * A + x + i) * 4]
    const a = v(1, 0) - v(-1, 0), b = v(0, 1) - v(0, -1)
    xx[n] += a * a; xy[n] += a * b; yy[n] += b * b
  }
  const suave = q => {
    for (const paso of [1, LADO]) for (let vez = 0; vez < 2; vez++) {
      const r = q.slice()
      for (let i = 4 * paso; i < q.length - 4 * paso; i++) { let s = 0; for (let k = -4; k <= 4; k++) s += q[i + k * paso]; r[i] = s / 9 }
      q = r
    }
    return q
  }
  xx = suave(xx); xy = suave(xy); yy = suave(yy)
  const hacia = xx.map((_, i) => 0.5 * Math.atan2(2 * xy[i], xx[i] - yy[i]) + Math.PI / 2)
  // En un mechon suelto casi no hay rayas que mirar: el pelo va a lo largo de su forma
  const visto = new Uint8Array(LADO * LADO)
  for (let i = 0; i < visto.length; i++) {
    if (visto[i] || alfa[i] < 0.3) continue
    const trozo = [i]
    visto[i] = 1
    for (let k = 0; k < trozo.length; k++) for (const j of [trozo[k] - 1, trozo[k] + 1, trozo[k] - LADO, trozo[k] + LADO]) if (alfa[j] >= 0.3 && !visto[j]) { visto[j] = 1; trozo.push(j) }
    if (trozo.length > 1500) continue
    for (const a of trozo) {
      let n = 0, mx = 0, my = 0, sxx = 0, sxy = 0, syy = 0
      for (const b of trozo) {
        const x = (b % LADO) - (a % LADO), y = Math.floor(b / LADO) - Math.floor(a / LADO)
        if (x * x + y * y > 144) continue
        n++; mx += x; my += y; sxx += x * x; sxy += x * y; syy += y * y
      }
      hacia[a] = 0.5 * Math.atan2(2 * (sxy - (mx * my) / n), sxx - (mx * mx) / n - syy + (my * my) / n)
    }
  }
  const r = { hacia, alfa }
  direcciones.set(imagen, r)
  return r
}

// Siempre los mismos numeros: el pelo no cambia cada vez que se abre
function crearAzar(n = 7) {
  return () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// Un valor que cambia poco a poco por el espacio: los pelos vecinos se juntan en mechones
function porZonas(x, y, z) {
  const de = (i, j, k) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s) }
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k
  let r = 0
  for (let e = 0; e < 8; e++) { const a = e & 1, b = (e >> 1) & 1, c = e >> 2; r += de(i + a, j + b, k + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w) }
  return r
}

/** El borde de la malla del peinado que da a la cara: por donde va, hacia donde esta la piel y hacia donde cae el pelo */
function orillaDe(g, alfa, celda, coronilla, e) {
  const p = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array, caras = g.index.array
  const id = new Map(), junto = Array.from({ length: p.length / 3 }, (_, i) => { const c = [0, 1, 2].map(k => Math.round(p[i * 3 + k] * 2e4)).join(); if (!id.has(c)) id.set(c, i); return id.get(c) }) // en las costuras del dibujo hay dos puntos en el mismo sitio
  const veces = new Map(), clave = (a, b) => Math.min(junto[a], junto[b]) * 65536 + Math.max(junto[a], junto[b])
  for (let i = 0; i < caras.length; i++) { const c = clave(caras[i], caras[i - (i % 3) + ((i + 1) % 3)]); veces.set(c, (veces.get(c) ?? 0) + 1) }
  const lados = []
  for (let i = 0; i < caras.length; i++) {
    const t = Math.floor(i / 3), a = caras[i], b = caras[t * 3 + ((i + 1) % 3)], c = caras[t * 3 + ((i + 2) % 3)]
    if (veces.get(clave(a, b)) > 1) continue
    const A = [0, 1, 2].map(k => p[a * 3 + k]), B = [0, 1, 2].map(k => p[b * 3 + k]), C = [0, 1, 2].map(k => p[c * 3 + k])
    if (A[2] < 0.03 * e || A[1] < coronilla[1] - 0.13 * e) continue
    if (alfa[celda(uv[a * 2], uv[a * 2 + 1])] < 0.4 && alfa[celda(uv[c * 2], uv[c * 2 + 1])] < 0.4) continue
    const u = B.map((v, k) => v - A[k]), l = Math.hypot(...u)
    if (l < 1e-6) continue
    const v = A.map((q, k) => q - C[k]), s = (v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / (l * l), fuera = v.map((q, k) => q - s * u[k]), f = Math.hypot(...fuera) || 1
    const n = [0, 1, 2].map(k => nor[a * 3 + k]), d = A.map((q, k) => q - coronilla[k]), m = Math.hypot(...d) || 1
    // Si por fuera sigue habiendo peinado, es el borde de una capa y no el de la frente
    const medio = A.map((q, k) => (q + B[k]) / 2)
    let tapado = false
    for (let i = 0; i < p.length && !tapado; i += 3) {
      const x = p[i] - medio[0], y = p[i + 1] - medio[1], z = p[i + 2] - medio[2], lejos = x * x + y * y + z * z
      if (lejos > (0.045 * e) ** 2) continue
      const va = (x * fuera[0] + y * fuera[1] + z * fuera[2]) / f
      tapado = va > 0.003 * e && va * va > lejos * 0.3
    }
    if (tapado) continue
    lados.push({ a: A, b: B, fuera: fuera.map(q => q / f), n, d: d.map(q => q / m), t, l, puntas: [junto[a], junto[b]] })
  }
  // Los trozos sueltos no son la frente: solo cuentan los que hacen una linea larga
  const linea = new Map(), jefe = i => { while (linea.has(i)) i = linea.get(i); return i }
  for (const { puntas } of lados) { const [a, b] = puntas.map(jefe); if (a !== b) linea.set(a, b) }
  const mide = new Map()
  for (const { puntas, l } of lados) mide.set(jefe(puntas[0]), (mide.get(jefe(puntas[0])) ?? 0) + l)
  let largo = 0
  const buenos = lados.filter(q => mide.get(jefe(q.puntas[0])) > 0.03 * e)
  for (const q of buenos) q.hasta = largo += q.l
  return { lados: buenos, largo }
}

/** g: la malla del peinado. imagen: su dibujo. estilo: { largo, vuela, rizo } en metros para una persona de 1,7 m. recto: en el dibujo cae hacia abajo */
export function crearMechones(g, imagen, hex, H, fino, { largo = 0.06, vuela = 0.004, rizo = 0, recto = false, frente = 1 } = {}, pixel) {
  const { hacia, alfa } = direccionDe(imagen)
  const p = g.attributes.position.array, nor = g.attributes.normal.array, uv = g.attributes.uv.array, caras = g.index.array
  const T = caras.length / 3, e = H / 1.7, azar = crearAzar()
  const PASOS = rizo ? (fino ? 26 : 18) : largo > 0.12 ? 12 : 8, CUANTOS = (fino ? 1 : 0.25) * (rizo ? 14000 : largo > 0.12 ? 21000 : 26000) | 0
  const celda = (u, v) => { const x = Math.floor(u * LADO), y = Math.floor((1 - v) * LADO); return x < 0 || y < 0 || x >= LADO || y >= LADO ? -1 : y * LADO + x }
  let alto = -Infinity
  for (let i = 1; i < p.length; i += 3) alto = Math.max(alto, p[i])
  // Algunas capas miran hacia dentro: el pelo va siempre por el lado de fuera de la cabeza
  const afuera = (q, n) => (q[0] * n[0] + Math.max(0, q[1] - alto + 0.11 * e) * n[1] + (q[2] + 0.01 * e) * n[2] < 0 ? -1 : 1)
  // Que triangulo cae en cada sitio del dibujo
  const quien = new Int32Array(LADO * LADO).fill(-1)
  const areas = new Float32Array(T + 1)
  const planos = new Float32Array(T * 6) // lo que se avanza en el espacio por cada paso en el dibujo
  for (let t = 0; t < T; t++) {
    const [a, b, c] = [caras[t * 3], caras[t * 3 + 1], caras[t * 3 + 2]]
    const u0 = uv[a * 2], v0 = uv[a * 2 + 1], u1 = uv[b * 2] - u0, v1 = uv[b * 2 + 1] - v0, u2 = uv[c * 2] - u0, v2 = uv[c * 2 + 1] - v0
    const det = u1 * v2 - u2 * v1
    const e1 = [0, 1, 2].map(k => p[b * 3 + k] - p[a * 3 + k]), e2 = [0, 1, 2].map(k => p[c * 3 + k] - p[a * 3 + k])
    // Lo que tapa otra capa del peinado casi no se ve: ahi van pocos
    let tapado = false
    const medio = [0, 1, 2].map(k => p[a * 3 + k] + (e1[k] + e2[k]) / 3), hacia = [0, 1, 2].map(k => nor[a * 3 + k] + nor[b * 3 + k] + nor[c * 3 + k]), lh = (Math.hypot(...hacia) || 1) * afuera(medio, hacia)
    for (let i = 0; largo > 0.12 && i < p.length && !tapado; i += 3) {
      const x = p[i] - medio[0], y = p[i + 1] - medio[1], z = p[i + 2] - medio[2], lejos = x * x + y * y + z * z
      if (lejos > (0.03 * e) ** 2) continue
      const sale = (x * hacia[0] + y * hacia[1] + z * hacia[2]) / lh
      tapado = sale > 0.004 * e && sale * sale > lejos * 0.75
    }
    areas[t + 1] = areas[t] + Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) * (tapado ? 0.2 : largo > 0.12 && medio[1] > alto - 0.05 * e ? 4 : 1) // arriba, donde nacen, mas: hacia abajo ya se van juntando
    if (Math.abs(det) < 1e-12) continue
    for (let k = 0; k < 3; k++) { planos[t * 6 + k] = (e1[k] * v2 - e2[k] * v1) / det; planos[t * 6 + 3 + k] = (e2[k] * u1 - e1[k] * u2) / det }
    const xs = [u0, u0 + u1, u0 + u2].map(u => u * LADO), ys = [v0, v0 + v1, v0 + v2].map(v => (1 - v) * LADO)
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(LADO - 1, Math.max(...ys)); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(LADO - 1, Math.max(...xs)); x++) {
      const du = (x + 0.5) / LADO - u0, dv = 1 - (y + 0.5) / LADO - v0, B = (du * v2 - dv * u2) / det, C = (dv * u1 - du * v1) / det
      if (B > -0.1 && C > -0.1 && B + C < 1.1) quien[y * LADO + x] = t
    }
  }
  const coronilla = [0, alto + 0.02 * e, -0.035 * e]

  // El triangulo de al lado por cada canto (el de enfrente de cada esquina)
  const vecino = new Int32Array(T * 3).fill(-1), cantos = new Map()
  for (let i = 0; i < T * 3; i++) {
    const t = i - (i % 3), a = caras[t + ((i + 1) % 3)], b = caras[t + ((i + 2) % 3)], c = a < b ? a * 65536 + b : b * 65536 + a, otro = cantos.get(c)
    if (otro === undefined) cantos.set(c, i)
    else { vecino[i] = otro / 3 | 0; vecino[otro] = t / 3 }
  }
  // Que parte de cada esquina de t le toca al sitio (u, v) del dibujo
  const pesar = (t, u, v) => {
    const a = caras[t * 3], b = caras[t * 3 + 1], c = caras[t * 3 + 2]
    const u0 = uv[a * 2], v0 = uv[a * 2 + 1], u1 = uv[b * 2] - u0, v1 = uv[b * 2 + 1] - v0, u2 = uv[c * 2] - u0, v2 = uv[c * 2 + 1] - v0, det = u1 * v2 - u2 * v1
    w[1] = ((u - u0) * v2 - (v - v0) * u2) / det
    w[2] = ((v - v0) * u1 - (u - u0) * v1) / det
    w[0] = 1 - w[1] - w[2]
  }
  // Se busca primero por los de al lado: hay capas que comparten el mismo trozo del dibujo
  const buscar = (t, u, v, c) => {
    for (let n = 0; n < 8 && t >= 0; n++) {
      pesar(t, u, v)
      const k = w[0] < w[1] ? (w[0] < w[2] ? 0 : 2) : w[1] < w[2] ? 1 : 2
      if (w[k] >= -1e-4) return t
      t = vecino[t * 3 + k]
    }
    if (quien[c] >= 0) pesar(quien[c], u, v)
    return quien[c]
  }

  // Todo en listas ya hechas: son cientos de miles de puntos, y crear una lista por cada uno tarda diez veces mas
  const orilla = orillaDe(g, alfa, celda, coronilla, e)
  const DE_ORILLA = Math.min(fino ? 2600 : 900, orilla.largo / e * (fino ? 4500 : 1800)) * frente | 0
  const tope = (CUANTOS + DE_ORILLA) * (PASOS + 1) * 2
  const sitio = new Float32Array(tope * 3), tangente = new Int8Array(tope * 3), normal = new Int8Array(tope * 3), datos = new Int8Array(tope * 3)
  const trio = new Uint16Array(tope * 3), peso = new Uint8Array(tope * 3), indice = new Uint32Array((CUANTOS + DE_ORILLA) * PASOS * 6)
  let puntos = 0, lados = 0
  const w = [0, 0, 0], punto = [0, 0, 0], otro = [0, 0, 0], n = [0, 1, 0], d = [0, 0, 0], antes = [0, 0, 0]
  const linea = Array.from({ length: PASOS + 1 }, () => ({ q: [0, 0, 0], n: [0, 0, 0], d: [0, 0, 0], w: [0, 0, 0], t: 0 }))
  const en = (q, t, e, k) => w[0] * q[caras[t * 3] * e + k] + w[1] * q[caras[t * 3 + 1] * e + k] + w[2] * q[caras[t * 3 + 2] * e + k]
  const copiar = (a, b) => { a[0] = b[0]; a[1] = b[1]; a[2] = b[2] }
  const largoDe = v => Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
  // Pasa la linea a la malla: una cinta, separada de la cabeza por en medio
  const echar = (cuantos, sube, fase, tono, fuera, rizo) => {
    for (let i = 0; i < cuantos; i++) {
      const { q, n, d, t, w } = linea[i], f = i / (cuantos - 1)
      const aire = 0.0006 * e + sube * Math.sin(Math.min(1, f * 1.5) * 1.57) * (f > 0.7 ? 1 - (f - 0.7) * (fuera ? 1.6 : 3.2) : 1) + rizo * e * (0.5 + 0.5 * Math.cos(fase + f * 14)), ondea = (0.0012 * Math.sin(fase + f * 5) + rizo * Math.sin(fase + f * 14)) * e
      for (let l = -1; l <= 1; l += 2) {
        const donde = puntos * 3
        for (let k = 0; k < 3; k++) {
          const a = (k + 1) % 3, b = (k + 2) % 3
          sitio[donde + k] = q[k] + n[k] * aire + (n[a] * d[b] - n[b] * d[a]) * ondea
          tangente[donde + k] = d[k] * 127
          normal[donde + k] = n[k] * 127
          trio[donde + k] = caras[t * 3 + k]
          peso[donde + k] = Math.min(1, Math.max(0, w[k])) * 255
        }
        datos[donde] = f * 127
        datos[donde + 1] = l * 127
        datos[donde + 2] = tono * 127
        puntos++
      }
      if (i) { const a = puntos - 2; indice.set([a - 2, a - 1, a, a - 1, a + 1, a], lados); lados += 6 }
    }
  }
  for (let vez = 0; vez < CUANTOS; vez++) {
    const cual = azar() * areas[T]
    let t = 0
    for (let b = T; t < b - 1;) { const m = (t + b) >> 1; if (areas[m] <= cual) t = m; else b = m }
    const r1 = Math.sqrt(azar()), r2 = azar()
    w[0] = 1 - r1; w[1] = r1 * (1 - r2); w[2] = r1 * r2
    const u0 = en(uv, t, 2, 0), v0 = en(uv, t, 2, 1), nace = [t, ...w]
    let u = u0, v = v0
    if (alfa[celda(u, v)] < 0.45) continue
    for (let k = 0; k < 3; k++) punto[k] = en(p, t, 3, k)
    const zona = porZonas(punto[0] / (0.02 * e), punto[1] / (0.02 * e), punto[2] / (0.02 * e))
    const mide = largo * e * (0.45 + 0.75 * azar()), paso = mide / PASOS
    const sube = vuela * e * (largo > 0.12 && punto[1] > alto - 0.07 * e ? 0.35 : 1) * (0.25 + 0.9 * zona + (azar() < 0.05 ? 1.2 : 0.3) * azar()), fase = azar() * 6.28, tono = azar()
    let fuera = 0, cuantos = 0
    const apuntar = () => { const l = linea[cuantos++]; copiar(l.q, punto); copiar(l.n, n); copiar(l.d, d); copiar(l.w, w); l.t = t }
    const trazar = alReves => {
      for (let s = 0; s <= PASOS; s++) {
        if (!fuera) {
          for (let k = 0; k < 3; k++) n[k] = en(nor, t, 3, k)
          const l = (largoDe(n) || 1) * afuera(punto, n)
          for (let k = 0; k < 3; k++) n[k] /= l
          const a = (recto ? Math.PI / 2 : hacia[celda(u, v)]) + (zona - 0.5) * (recto ? 0.12 : 0.5), du = Math.cos(a), dv = -Math.sin(a)
          for (let k = 0; k < 3; k++) d[k] = planos[t * 6 + k] * du + planos[t * 6 + 3 + k] * dv
          const m = largoDe(d)
          if (!m) break
          const contra = s ? d[0] * antes[0] + d[1] * antes[1] + d[2] * antes[2] : d[0] * (punto[0] - coronilla[0]) + d[1] * (punto[1] - coronilla[1]) + d[2] * (punto[2] - coronilla[2])
          const g = ((contra < 0) === (s > 0 || !alReves) ? -1 : 1) / m
          for (let k = 0; k < 3; k++) d[k] *= g
          apuntar()
          u += du * g * paso
          v += dv * g * paso
          const c = celda(u, v), nuevo = c < 0 || alfa[c] < 0.3 ? -1 : buscar(t, u, v, c)
          if (nuevo < 0) fuera = 1
          else {
            t = nuevo
            let salto = 0
            for (let k = 0; k < 3; k++) { otro[k] = en(p, t, 3, k); salto += (otro[k] - punto[k]) ** 2 }
            if (Math.sqrt(salto) > paso * 2.5) { fuera = 1; t = linea[cuantos - 1].t; copiar(w, linea[cuantos - 1].w) } // ha saltado a otra parte del peinado
            else copiar(punto, otro)
          }
          copiar(antes, d)
        } else { // se acaba el dibujo: la punta sigue un poco en el aire
          if (alReves || ++fuera > 3 || (largo > 0.12 && punto[1] > alto - 0.2 * e)) break
          copiar(d, antes)
          d[1] -= 0.15
          for (let k = 0; k < 3; k++) punto[k] += d[k] * paso * 0.6
          apuntar()
        }
      }
    }
    trazar(false)
    if (largo > 0.12 && cuantos < PASOS / 2) { // nace al final de una capa: se sigue hacia la raiz, y se le da la vuelta
      t = nace[0]; w[0] = nace[1]; w[1] = nace[2]; w[2] = nace[3]
      u = u0; v = v0; fuera = cuantos = 0
      for (let k = 0; k < 3; k++) punto[k] = en(p, t, 3, k)
      trazar(true)
      for (let a = 0, b = cuantos - 1; a < b; a++, b--) [linea[a], linea[b]] = [linea[b], linea[a]]
      for (let i = 0; i < cuantos; i++) for (let k = 0; k < 3; k++) linea[i].d[k] *= -1
      fuera = 0
    }
    if (cuantos < (largo > 0.12 ? PASOS / 3 : 3)) continue
    echar(cuantos, sube, fase, tono, fuera, rizo)
  }

  // Los pelillos del borde de la frente: nacen un poco fuera, en la piel, y se meten en el peinado. Sin ellos parece un casco
  for (let vez = 0; vez < DE_ORILLA; vez++) {
    const cual = azar() * orilla.largo, s = orilla.lados.find(l => l.hasta >= cual)
    const r = azar(), sale = (0.0005 + 0.0055 * azar() ** 1.6) * e, mete = (0.006 + 0.012 * azar()) * e, lado = (azar() - 0.5) * 0.006 * e
    for (let i = 0; i <= PASOS; i++) {
      const f = i / PASOS, l = linea[i], va = sale * (1 - f) ** 2 - mete * f * f, alza = (-0.0012 + 0.0042 * f * (1.3 - f)) * e
      for (let k = 0; k < 3; k++) {
        l.q[k] = s.a[k] * (1 - r) + s.b[k] * r + s.fuera[k] * va + s.n[k] * alza + s.d[k] * (f * f * 0.008 * e + lado * f)
        l.n[k] = s.n[k]
      }
      l.t = s.t; l.w[0] = l.w[1] = l.w[2] = 1 / 3
    }
    for (let i = 0; i <= PASOS; i++) { const a = linea[Math.max(0, i - 1)].q, b = linea[Math.min(PASOS, i + 1)].q, d = linea[i].d; for (let k = 0; k < 3; k++) d[k] = b[k] - a[k]; const l = largoDe(d) || 1; for (let k = 0; k < 3; k++) d[k] /= l }
    echar(PASOS + 1, 0, azar() * 6.28, azar() * 0.5, 0, rizo * 0.5)
  }

  const m = new BufferGeometry()
  for (const [nombre, lista, entero] of [['position', sitio], ['normal', normal, true], ['tangente', tangente, true], ['datos', datos, true], ['quien', trio], ['cuanto', peso, true]]) {
    m.setAttribute(nombre, new BufferAttribute(lista.slice(0, puntos * 3), 3, entero))
  }
  m.setIndex(new BufferAttribute(indice.slice(0, lados), 1))

  // Lo que se ha movido cada punto del peinado con la fisica
  const N = p.length / 3, FILA = 128
  const mueve = new DataTexture(new Float32Array(FILA * Math.ceil(N / FILA) * 4), FILA, Math.ceil(N / FILA), RGBAFormat, FloatType)
  mueve.needsUpdate = true
  const quieto = p.slice()

  const malla = new Mesh(m, materialDePelo(pixel, hex, mueve, e, fino))
  malla.frustumCulled = false
  return {
    malla,
    seguir() {
      const d = mueve.image.data
      for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) d[i * 4 + k] = p[i * 3 + k] - quieto[i * 3 + k]
      mueve.needsUpdate = true
    },
    cerrar() {
      m.dispose()
      mueve.dispose()
    }
  }
}

const VERTICE = /* glsl */ `
attribute vec3 tangente, datos, cuanto;
attribute vec3 quien;
uniform highp sampler2D uMueve;
uniform float uAncho, uPixel;
varying vec3 vTangente, vDatos, vLado;
varying float vCubre;
vec3 movido(float n) { return texelFetch(uMueve, ivec2(int(n) % 128, int(n) / 128), 0).xyz; }
`

// Cada pelo es un tubo: la luz resbala a lo largo y hace un brillo cruzado, uno blanco y otro del color del pelo
const FRAGMENTO = /* glsl */ `
varying vec3 vTangente, vDatos, vLado;
varying float vCubre; // cuanto del pixel ocupa de verdad
float brillo(vec3 t, vec3 h, float e) { float c = dot(t, h); return pow(max(0.0, 1.0 - c * c), e * 0.5); }
void luzDePelo(const in IncidentLight l, vec3 pos, vec3 n, vec3 v, vec3 cc, const in PhysicalMaterial m, inout ReflectedLight r) {
  vec3 t = normalize(vTangente), h = normalize(l.direction + v);
  float tl = dot(t, l.direction), cae = saturate(dot(n, l.direction) * 0.75 + 0.25);
  r.directDiffuse += l.color * cae * sqrt(max(0.0, 1.0 - tl * tl)) * BRDF_Lambert(m.diffuseContribution);
  vec3 tinte = m.diffuseContribution / (max(m.diffuseContribution.r, max(m.diffuseContribution.g, m.diffuseContribution.b)) + 0.05);
  float da = smoothstep(-0.1, 0.35, dot(n, l.direction));
  r.directSpecular += l.color * da * (0.03 * brillo(normalize(t + n * (0.12 + 0.1 * vDatos.z)), h, 110.0) + 0.1 * tinte * brillo(normalize(t - n * (0.12 + 0.12 * vDatos.z)), h, 26.0) * (0.4 + 0.6 * vDatos.z));
}
`

/** Las cejas y las pestañas ya vienen pelo a pelo (ver taller.js): les pone lo que necesita el material */
export function ponerPelillos(g, tangente, quien) {
  const uv = g.attributes.uv.array, datos = new Float32Array(tangente.length)
  let tono = 0
  const azar = crearAzar()
  for (let i = 0; i < uv.length / 2; i++) {
    if (!(i % 2) && !uv[i * 2]) tono = azar()
    datos.set([uv[i * 2], uv[i * 2 + 1], tono], i * 3)
  }
  g.setAttribute('tangente', new BufferAttribute(tangente, 3))
  g.setAttribute('quien', new BufferAttribute(quien, 3))
  g.setAttribute('datos', new BufferAttribute(datos, 3))
}

/** pelillo: el ancho de una ceja o una pestaña, en metros. Sin decir nada mas que pixel, solo sirve para que la tarjeta grafica lo prepare */
export function materialDePelo(pixel, hex = 0, mueve = null, e = 1, fino = true, pelillo = 0) {
  const color = new Color(hex), gris = (color.r + color.g + color.b) / 3
  color.lerp(new Color(gris, gris, gris), 0.3 * Math.min(1, gris * 4)) // el claro, si no, sale de oro
  const material = new MeshStandardMaterial({ color, roughness: 0.5, side: DoubleSide })
  if (pelillo) Object.assign(material, { transparent: true, depthWrite: false, defines: { PELILLO: '' } })
  const luces = ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight', 'luzDePelo( directLight')
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uMueve: { value: mueve }, uAncho: { value: (pelillo || (fino ? 0.00018 : 0.00034)) * e }, uPixel: pixel })
    s.vertexShader = VERTICE + s.vertexShader
      .replace('#include <begin_vertex>', `vec3 transformed = position;
        #ifndef PELILLO
        transformed += movido(quien.x) * cuanto.x + movido(quien.y) * cuanto.y + movido(quien.z) * cuanto.z;
        #endif`)
      .replace('#include <project_vertex>', `vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        vTangente = normalize(normalMatrix * tangente);
        vLado = normalize(cross(vTangente, mvPosition.xyz));
        vDatos = datos;
        float ancho = uAncho * (1.0 - 0.75 * datos.x * datos.x), visto = max(ancho, -mvPosition.z * uPixel * 0.38);
        vCubre = ancho / visto;
        mvPosition.xyz += vLado * datos.y * visto;
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nworldPosition.xyz += mat3(modelMatrix) * normal * 0.008;') // la sombra del propio peinado no cuenta
    s.fragmentShader = s.fragmentShader
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + FRAGMENTO)
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= (0.55 + 0.75 * vDatos.z) * mix(0.55, 1.1, smoothstep(0.0, 0.5, vDatos.x));\n#ifdef PELILLO\ndiffuseColor.a = vCubre * 0.8 * (1.0 - 0.6 * vDatos.x * vDatos.x);\n#endif')
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal + vLado * vDatos.y * 0.45);\nvec3 nonPerturbedNormal = vec3(0.0, 0.0, 1.0);') // con la de verdad, el brillo se mide entre pixeles y un pelo es mas fino: sale un tablero
      .replace('#include <lights_fragment_begin>', luces)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.2;') // de lado, un pelo no es un espejo
  }
  return material
}
