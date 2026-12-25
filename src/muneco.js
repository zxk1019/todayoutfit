// Muñeco 3D: la forma del cuerpo y de cada prenda se calcula, no hay modelos hechos.
// Todo son funciones f(x, y, z) que dicen a que distancia esta un punto de la superficie (negativo: dentro).
// La ropa es el mismo cuerpo un poco mas gordo y cortado por donde toca, asi que sirve para cualquier medida.
// Metros, y hacia arriba, z hacia delante. Las dos mitades son iguales: se calcula solo la de x positiva

const DENSIDAD = 1000 // kg por metro cubico, mas o menos la de una persona

// ---------- Piezas basicas ----------

// Une dos formas sin que se note la junta
function unir(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0)
  return Math.min(a, b) - (h * h) / (4 * k)
}

// Corta a por donde diga b, con el canto un poco redondo
const cortar = (a, b, k) => -unir(-a, -b, k)

const limitar = (v, a, b) => Math.min(b, Math.max(a, v))

// De 0 a 1 segun y va de a hasta b
const paso01 = (y, a, b) => Math.min(1, Math.max(0, (y - a) / (b - a)))

// Un tubo de a hasta b con un radio distinto en cada punta. a y b: [x, y, z, radio]
function tubo(a, b, extra = 0, extraB = extra) {
  const [ax, ay, az] = a
  const dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az
  const largo2 = dx * dx + dy * dy + dz * dz
  const ra = a[3] + extra, dr = b[3] + extraB - ra
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / largo2))
    const qx = px - dx * t, qy = py - dy * t, qz = pz - dz * t
    return Math.sqrt(qx * qx + qy * qy + qz * qz) - ra - dr * t // hypot es mucho mas lento
  }
}

function huevo(cx, cy, cz, rx, ry, rz) {
  return (x, y, z) => {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz
    const k = Math.sqrt(px * px + py * py + pz * pz)
    const ex = px / rx, ey = py / ry, ez = pz / rz
    return k < 1e-4 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / Math.sqrt(ex * ex + ey * ey + ez * ez)
  }
}

// Una columna de ovalos. secciones: [y, medio ancho, medio fondo, centro en z], de abajo a arriba
function columna(secciones) {
  const y0 = secciones[0][0]
  const y1 = secciones.at(-1)[0]
  const N = 160
  const tabla = new Float32Array((N + 1) * 3)
  for (let i = 0, s = 0; i <= N; i++) {
    const y = y0 + ((y1 - y0) * i) / N
    while (s < secciones.length - 2 && y > secciones[s + 1][0]) s++
    const p = secciones[Math.max(0, s - 1)], a = secciones[s], b = secciones[s + 1], q = secciones[Math.min(secciones.length - 1, s + 2)]
    const ancho = b[0] - a[0]
    const t = Math.min(1, Math.max(0, (y - a[0]) / ancho))
    for (let k = 1; k <= 3; k++) { // curva suave que pasa por todas las secciones
      const ma = a === p ? b[k] - a[k] : ((b[k] - p[k]) / (b[0] - p[0])) * ancho
      const mb = b === q ? b[k] - a[k] : ((q[k] - a[k]) / (q[0] - a[0])) * ancho
      const t2 = t * t, t3 = t2 * t
      tabla[i * 3 + k - 1] = (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[k] + (t3 - t2) * mb
    }
  }
  const medidas = y => {
    const i = Math.min(N - 1e-3, Math.max(0, ((y - y0) / (y1 - y0)) * N))
    const n = Math.floor(i), f = i - n
    return [0, 1, 2].map(k => tabla[n * 3 + k] * (1 - f) + tabla[n * 3 + 3 + k] * f)
  }
  const f = (x, y, z) => {
    const i = Math.min(N - 1e-3, Math.max(0, ((y - y0) / (y1 - y0)) * N))
    const n = Math.floor(i) * 3, u = i - Math.floor(i)
    const a = tabla[n] * (1 - u) + tabla[n + 3] * u
    const b = tabla[n + 1] * (1 - u) + tabla[n + 4] * u
    const pz = z - tabla[n + 2] * (1 - u) - tabla[n + 5] * u
    const px = x / a, qz = pz / b
    const k = Math.sqrt(px * px + qz * qz)
    const d = k < 1e-4 ? -Math.min(a, b) : (k * (k - 1)) / Math.sqrt((px * px) / (a * a) + (qz * qz) / (b * b))
    return Math.max(d, y0 - y, y - y1)
  }
  f.medidas = medidas
  return f
}

const LEJOS = 9 // para las marcas que no hay

// ---------- Cuerpo ----------

// Proporciones de una persona de altura 1. forma: -1 mas cadera que hombros, 0 parecido, 1 mas hombros
// k: cuanto mas ancho que lo normal es cada sitio, para que coincida con las medidas de la persona
function proporciones(forma, g, k) {
  const h = 1 + 0.05 * forma // hombros y pecho
  const c = 1 - 0.06 * forma // cadera
  const w = 1 - (forma < 0 ? 0.05 : 0) // cintura
  const barriga = Math.max(0, g - 1) * 0.02
  const m = g ** 0.75 // brazos y piernas engordan menos que el tronco
  const hombroX = 0.107 * h * g ** 0.4 * k.hombros
  // Los brazos cuelgan por fuera de la cadera
  const aparte = Math.max(0, 0.088 * c * g * k.cadera + 0.03 - hombroX - 0.058)
  const ancho = [k.cadera, k.cadera, (k.cadera + k.cintura) / 2, k.cintura, (k.cintura + k.pecho) / 2, k.pecho, (k.pecho + k.hombros) / 2, k.hombros, 1, 1]
  return {
    tronco: [
      [0.45, 0.062 * c * g, 0.05 * g, -0.004],
      [0.505, 0.088 * c * g, 0.062 * g, -0.002],
      [0.56, 0.087 * c * g, 0.062 * g, barriga * 0.6],
      [0.62, 0.084 * w * g, 0.06 * g, barriga + 0.002],
      [0.68, 0.092 * g, 0.066 * g, barriga * 0.6 + 0.002],
      [0.735, 0.101 * h * g, 0.071 * g, 0.002],
      [0.78, 0.103 * h * m, 0.06 * m, -0.004],
      [0.808, 0.099 * h * m, 0.048 * m, -0.008],
      [0.828, 0.068 * h * m, 0.036 * m, -0.012],
      [0.842, 0.03 * m, 0.024 * m, -0.012]
    ].map(([y, a, b, z], i) => [y, a * ancho[i], b * ancho[i], z]),
    cuello: [[0, 0.81, -0.012, 0.036 * m], [0, 0.89, -0.002, 0.031 * m]],
    hombro: [hombroX, 0.784, -0.007, 0.03 * m],
    codo: [hombroX + 0.036 + aparte * 0.6, 0.631, -0.017, 0.0215 * m],
    muneca: [hombroX + 0.058 + aparte, 0.486, 0.016, 0.0148 * m ** 0.6],
    cadera: [0.047 * c * g ** 0.8 * k.cadera, 0.485, -0.002, 0.048 * c * m * k.cadera],
    rodilla: [0.052 * c * g ** 0.5, 0.285, 0.002, 0.033 * m],
    gemelo: [0.055 * c * g ** 0.5, 0.215, -0.007, 0.0325 * m],
    tobillo: [0.055 * c * g ** 0.5, 0.05, -0.01, 0.0205 * m ** 0.6],
    gluteo: [0.042 * c * g * k.cadera, 0.503, -0.028 * g * k.cadera, 0.046 * g * k.cadera],
    pecho: forma < 0 ? [0.042 * g * k.pecho, 0.722, 0.047 * g * k.pecho, 0.036 * g * k.pecho] : null
  }
}

const mezcla = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t)

// En el hombro el brazo se funde con el tronco; por debajo de la axila van separados
const juntaBrazo = (y, abajo, arriba) => abajo + (arriba - abajo) * paso01(y, 0.72, 0.79)

const calavera = H => ({
  craneo: huevo(0, 0.943 * H, -0.007 * H, 0.0425 * H, 0.0545 * H, 0.0535 * H),
  cara: huevo(0, 0.906 * H, 0.011 * H, 0.0335 * H, 0.043 * H, 0.0385 * H)
})

// Una cabeza de maniqui: facciones suaves. Los ojos y la boca se pintan encima (ver cara.js)
function formaCabeza(H) {
  const { craneo, cara } = calavera(H)
  const barbilla = huevo(0, 0.877 * H, 0.031 * H, 0.0145 * H, 0.0115 * H, 0.0135 * H)
  const nariz = tubo([0, 0.923 * H, 0.0455 * H, 0.0035 * H], [0, 0.9035 * H, 0.0545 * H, 0.0058 * H])
  const labios = huevo(0, 0.8885 * H, 0.0445 * H, 0.0115 * H, 0.004 * H, 0.0055 * H)
  const ojo = huevo(0.0185 * H, 0.921 * H, 0.0575 * H, 0.0125 * H, 0.0085 * H, 0.0125 * H)
  const oreja = huevo(0.0425 * H, 0.912 * H, -0.006 * H, 0.0055 * H, 0.0165 * H, 0.0105 * H)
  return (x, y, z) => {
    let d = unir(craneo(x, y, z), cara(x, y, z), 0.03 * H)
    d = unir(d, barbilla(x, y, z), 0.016 * H)
    d = cortar(d, -ojo(x, y, z), 0.014 * H)
    d = unir(d, nariz(x, y, z), 0.008 * H)
    d = unir(d, labios(x, y, z), 0.005 * H)
    return unir(d, oreja(x, y, z), 0.005 * H)
  }
}

// Los peinados. alto y lado: grosor del pelo arriba y a los lados. frente: donde nace en la frente. flequillo: cae
// sobre la frente. largo: hasta donde cae por detras. rizo: lo que se ondula. tupe: lo que se levanta por delante
const PELOS = {
  rapado: { alto: 0.0022, lado: 0.0016 },
  corto: { alto: 0.011, lado: 0.0045 },
  tupe: { alto: 0.012, lado: 0.004, tupe: 0.017 },
  flequillo: { alto: 0.012, lado: 0.0075, frente: 0.9385, flequillo: true },
  rizado: { alto: 0.019, lado: 0.012, frente: 0.956, rizo: 0.0055 },
  afro: { alto: 0.042, lado: 0.036, frente: 0.958, rizo: 0.0045 },
  media: { alto: 0.012, lado: 0.011, largo: 0.862, ancho: 0.004 },
  largo: { alto: 0.012, lado: 0.011, largo: 0.755, ancho: 0.012 },
  coleta: { alto: 0.006, lado: 0.0045, recogido: 'coleta' },
  mono: { alto: 0.006, lado: 0.0045, recogido: 'mono' }
}

function formaPelo(H, o) {
  const { craneo, cara } = calavera(H)
  const oreja = huevo(0.046 * H, 0.911 * H, -0.004 * H, 0.012 * H, 0.0185 * H, 0.0125 * H)
  const frente = o.frente ?? 0.963
  const w = o.ancho ?? 0
  const melena = o.largo && columna([
    [o.largo * H, (0.044 + w * 1.2) * H, (0.03 + w * 0.6) * H, (-0.036 - w * 1.6) * H],
    [(o.largo * 0.5 + 0.46) * H, (0.05 + w) * H, (0.044 + w * 0.5) * H, (-0.024 - w * 0.8) * H],
    [0.92 * H, 0.0525 * H, 0.056 * H, -0.012 * H],
    [0.955 * H, 0.051 * H, 0.058 * H, -0.009 * H]
  ])
  const recogido = o.recogido === 'mono'
    ? huevo(0, 0.985 * H, -0.05 * H, 0.0255 * H, 0.0235 * H, 0.0245 * H)
    : (a => (x, y, z) => Math.min(a[0](x, y, z), unir(a[1](x, y, z), a[2](x, y, z), 0.01 * H)))([
        tubo([0, 0.957 * H, -0.058 * H, 0.0105 * H], [0, 0.96 * H, -0.07 * H, 0.0105 * H]),
        tubo([0, 0.957 * H, -0.074 * H, 0.0135 * H], [0, 0.9 * H, -0.096 * H, 0.019 * H]),
        tubo([0, 0.9 * H, -0.096 * H, 0.019 * H], [0, 0.825 * H, -0.093 * H, 0.0065 * H])
      ])
  return (x, y, z) => {
    x = Math.abs(x)
    const u = y / H, v = z / H
    const vuelta = Math.atan2(x, v + 0.007) // mechones: van de la coronilla hacia abajo
    let grosor = mezclar(o.lado, o.alto, paso01(u, 0.925, 0.985))
    if (o.tupe) grosor += o.tupe * campana(v, 0.034, 0.026) * paso01(u, 0.945, 0.975)
    if (o.rizo) grosor += o.rizo * (1.5 * ruido(x / H * 95, u * 95, v * 95) + ruido(x / H * 190, u * 190, v * 190) - 1.2)
    else grosor += Math.min(0.0011, o.lado * 0.3) * Math.sin(vuelta * 34 + 3 * ruido(vuelta * 5, u * 26, 1))
    // Donde nace: la frente (mas alta en las entradas), la sien, la patilla y la nuca
    const punta = o.rizo ? 0 : 0.0016 * Math.sin(vuelta * 31 + 5 * ruido(vuelta * 7, 0, 2))
    const entradas = o.frente ? 0 : 0.005 * campana(x / H, 0.025, 0.012)
    let nace = mezclar(frente + punta + entradas, 0.93, paso01(-v, -0.04, -0.021))
    nace = mezclar(nace, 0.903, paso01(-v, -0.021, -0.011))
    nace = mezclar(nace, 0.866 + punta, paso01(-v, 0.007, 0.018))
    // Ahi empieza fino y coge cuerpo hacia dentro. El flequillo no, que cae por encima
    const borde = Math.min(1, Math.max(0, u - nace) / Math.max(0.012, grosor * 0.9))
    if (o.flequillo) grosor *= mezclar(0.55, 1, borde)
    else grosor *= Math.sqrt(1 - (1 - borde) ** 2) * 0.96 + 0.04
    let d = unir(craneo(x, y, z), cara(x, y, z), 0.03 * H) - grosor * H
    d = cortar(d, nace * H - y, 0.002 * H)
    if (melena) {
      const cae = melena(x, y, z) - 0.0011 * H * Math.sin(vuelta * 34 + 3 * ruido(vuelta * 5, u * 26, 1))
      d = unir(d, cortar(cae, z - (0.013 - 0.25 * Math.max(0, 0.9 - u)) * H, 0.006 * H), 0.012 * H)
    } else if (!o.rizo || o.lado < 0.03) d = cortar(d, -oreja(x, y, z), 0.004 * H)
    return o.recogido ? unir(d, recogido(x, y, z) - 0.001 * H * Math.sin((o.recogido === 'mono' ? y / H * 420 : Math.atan2(x, v + 0.09) * 9)), 0.004 * H) : d
  }
}

// tapada: lleva capucha o cuello de abrigo, y el pelo largo va por dentro
export function piezasPelo(p, estilo, tapada) {
  const H = p.H
  let o = PELOS[estilo]
  if (!o) return []
  if (tapada && o.largo) o = { ...o, largo: Math.max(o.largo, 0.835), ancho: -0.004 }
  return [{ f: formaPelo(H, o), caja: [0.1 * H, ((o.largo ?? (o.recogido === 'coleta' ? 0.82 : 0.86)) - 0.012) * H, 1.045 * H, 0.125 * H], tono: 'tela', fino: 0.45 }]
}

// La mano cuelga relajada, con la palma hacia la pierna
function formaMano([mx, my, mz], H) {
  const en = (x, y, z, r) => [mx + x * H, my + y * H, mz + z * H, r * H]
  const palma = huevo(...en(0.003, -0.034, 0.005, 0).slice(0, 3), 0.0115 * H, 0.031 * H, 0.0225 * H)
  const dedos = [[0.0165, 0.036], [0.0062, 0.042], [-0.0042, 0.039], [-0.0135, 0.03]].flatMap(([z, largo]) => {
    const nudillo = en(0.003, -0.052, z, 0.0062), medio = en(0.001, -0.052 - largo * 0.55, z + 0.003, 0.0056), punta = en(-0.007, -0.052 - largo, z + 0.004, 0.0046)
    return [tubo(nudillo, medio), tubo(medio, punta)]
  })
  const pulgar = tubo(en(0.001, -0.02, 0.018, 0.0085), en(-0.004, -0.043, 0.033, 0.0062))
  const pulgar2 = tubo(en(-0.004, -0.043, 0.033, 0.0062), en(-0.008, -0.061, 0.036, 0.005))
  return (x, y, z) => {
    let d = Infinity
    for (const dedo of dedos) d = Math.min(d, dedo(x, y, z))
    return unir(unir(palma(x, y, z), d, 0.008 * H), Math.min(pulgar(x, y, z), pulgar2(x, y, z)), 0.01 * H)
  }
}

// Ruido suave entre 0 y 1, siempre el mismo
const azar = (i, j, k) => { const n = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return n - Math.floor(n) }
const AZAR = Float32Array.from({ length: 4096 }, (_, n) => azar(n & 15, (n >> 4) & 15, n >> 8))
function ruido(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z)
  let u = x - i, v = y - j, w = z - k
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w)
  const en = (a, b, c) => AZAR[((i + a) & 15) | (((j + b) & 15) << 4) | (((k + c) & 15) << 8)]
  const cara = c => (en(0, 0, c) * (1 - u) + en(1, 0, c) * u) * (1 - v) + (en(0, 1, c) * (1 - u) + en(1, 1, c) * u) * v
  return cara(0) * (1 - w) + cara(1) * w
}
// Una arruga: una cresta estrecha y un valle ancho
function cresta(x, y, z) {
  const n = 2 * ruido(x, y, z) - 1
  const r = 1 - Math.sqrt(n * n + 0.02)
  return r * r
}
const campana = (v, centro, ancho) => Math.exp(-(((v - centro) / ancho) ** 2))

const SALE = 0.005 // lo que sobresale el pliegue mas alto

// Lo que sobresalen los pliegues, de 0 a 1. Medidas en tanto por uno de la altura; t: por donde va de la manga o la pernera
function pliegue(x, y, z, t) {
  const doblez = 0.05 * (ruido(x * 9 + 5, y * 9, z * 9) - 0.5)
  x += doblez; y += doblez
  const ax = Math.sqrt(x * x + 0.0004)
  if (t > 0.001) { // se amontonan en la articulacion y en el bajo
    const junta = campana(t, 0.5, 0.14), fin = paso01(t, 0.7, 1)
    const cruzadas = cresta(x * 11 + 3, (y + z * 0.5 + ax * 0.4) * 24, z * 11)
    const largas = cresta(x * 21 + y * 4, y * 6, z * 21)
    return (cruzadas * (0.12 + 0.8 * junta + 0.65 * fin) + largas * 0.4 * (1 - junta) * (1 - fin)) * paso01(t, 0.02, 0.12)
  }
  const caida = cresta(x * 19 + y * 3 + 4, y * 4, z * 19) * paso01(y, 0.76, 0.56) // cuelga del pecho
  const axila = cresta((ax + y * 0.9) * 19, (ax - y) * 4, z * 8 + x * 3) * paso01(ax, 0.03, 0.09) * paso01(y, 0.6, 0.72) * paso01(y, 0.82, 0.75)
  const cintura = cresta(x * 6, y * 21 + ax * 12, z * 6) * campana(y, 0.585, 0.05) * paso01(ax, 0.02, 0.08)
  return caida * 0.8 + axila * 0.75 + cintura * 0.6
}

/** Botones, cremalleras y cordones van por encima de la tela ya plegada */
export function subir(H, q, fuerza) {
  q[2] += pliegue(q[0] / H, q[1] / H, q[2] / H, 0) * fuerza * SALE * H
}

/** Pliega la tela: mueve cada punto hacia fuera e inclina su normal */
export function plegar(H, m, fuerza, elastico) {
  const e = 0.003
  for (let i = 0; i < m.hueco.length; i++) {
    const t = m.marcas[i * 4 + 3]
    const k = fuerza * (elastico ? paso01(m.marcas[i * 4] / H, elastico, elastico + 0.015) : 1)
    if (!k) continue
    const x = m.puntos[i * 3] / H, y = m.puntos[i * 3 + 1] / H, z = m.puntos[i * 3 + 2] / H
    const p = pliegue(x, y, z, t)
    const d = [pliegue(x + e, y, z, t) - p, pliegue(x, y + e, z, t) - p, pliegue(x, y, z + e, t) - p]
    const n = [0, 1, 2].map(j => m.normales[i * 3 + j])
    const alo = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]
    const v = n.map((q, j) => q - ((d[j] - alo * q) / e) * k * 0.019) // algo mas inclinada que de verdad, para que se vea
    const l = Math.hypot(...v)
    for (let j = 0; j < 3; j++) {
      m.puntos[i * 3 + j] += n[j] * p * k * SALE * H
      m.normales[i * 3 + j] = v[j] / l
    }
    m.hueco[i] *= 1 - 0.3 * k * (0.5 - Math.min(0.5, p)) // el fondo del pliegue, mas oscuro
  }
}

/** Lo que hace falta para pintar la tela: lo cerca que esta cada punto del bajo y de las costuras, y lo metido que esta en un hueco */
export function marcar(f, H, m) {
  const n = m.puntos.length / 3
  m.marcas = new Float32Array(n * 4)
  m.hueco = new Float32Array(n)
  m.foto = new Float32Array(n * 4)
  m.brazo = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) {
    const x = m.puntos[i * 3], y = m.puntos[i * 3 + 1], z = m.puntos[i * 3 + 2]
    const a = m.normales[i * 3], b = m.normales[i * 3 + 1], c = m.normales[i * 3 + 2]
    m.marcas.set(f.marcas ? f.marcas(x, y, z) : [LEJOS, LEJOS, -LEJOS, 0], i * 4)
    m.foto.set(f.foto ? f.foto(x, y, z) : [x / H, z / H, y / H, 3], i * 4)
    if (f.brazo) m.brazo.set(f.brazo(x, y, z), i * 3)
    let tapado = 0
    for (const d of [0.018 * H, 0.05 * H]) tapado += Math.max(0, 1 - f(x + a * d, y + b * d, z + c * d) / d)
    m.hueco[i] = 1 - 0.42 * Math.min(2, tapado)
  }
}

/** Donde cae cada punto de la cabeza en el dibujo de la cara, que se proyecta de frente (ver cara.js). La nuca, fuera */
export function sitioEnLaCara(H, puntos) {
  const uv = new Float32Array((puntos.length / 3) * 2)
  for (let i = 0; i < uv.length / 2; i++) {
    const x = puntos[i * 3] / H, y = puntos[i * 3 + 1] / H
    uv[i * 2] = puntos[i * 3 + 2] > 0 ? x / 0.12 + 0.5 : x < 0 ? 0 : 1
    uv[i * 2 + 1] = (y - 0.86) / 0.12
  }
  return uv
}

// La entrepierna del modelo, y donde queda cada altura si la de la persona es otra. La cabeza no cambia
const ENTREPIERNA = 0.452
const alturaDe = (u, pierna) => (u < ENTREPIERNA ? (u * pierna) / ENTREPIERNA : u > 0.86 ? u : 0.86 - ((0.86 - u) * (0.86 - pierna)) / (0.86 - ENTREPIERNA))

/**
 * La postura: de frente y tieso parece un muñeco de prueba, asi que se apoya en una pierna, gira un poco
 * los hombros y mira hacia un lado. Tambien alarga o acorta las piernas segun la entrepierna.
 * Cambia los puntos ya calculados, los mismos en cuerpo y ropa.
 */
export function posar({ H, pierna }, puntos, normales) {
  const suave = (v, a, b) => { const t = paso01(v, a, b); return t * t * (3 - 2 * t) }
  const mover = (x, y, z) => {
    const u = y / H
    const giro = 0.09 * suave(u, 0.5, 0.8) - 0.3 * suave(u, 0.845, 0.91)
    const c = Math.cos(giro), s = Math.sin(giro)
    const rodilla = Math.sin(Math.PI * paso01(u, 0.04, 0.5)) ** 2 * suave(-x / H, -0.01, 0.03)
    return [x * c + z * s + H * 0.011 * Math.sin(Math.PI * paso01(u, 0.03, 0.86)), H * alturaDe(u, pierna), z * c - x * s + H * 0.022 * rodilla]
  }
  const e = 0.001 * H
  for (let i = 0; i < puntos.length; i += 3) {
    const x = puntos[i], y = puntos[i + 1], z = puntos[i + 2]
    const q = mover(x, y, z)
    if (normales) {
      const a = mover(x + e, y, z), b = mover(x, y + e, z), c = mover(x, y, z + e)
      for (let k = 0; k < 3; k++) { a[k] = (a[k] - q[k]) / e; b[k] = (b[k] - q[k]) / e; c[k] = (c[k] - q[k]) / e }
      const n0 = normales[i], n1 = normales[i + 1], n2 = normales[i + 2]
      let l = 0
      for (let k = 0; k < 3; k++) {
        const u = (k + 1) % 3, v = (k + 2) % 3
        const m = (b[u] * c[v] - b[v] * c[u]) * n0 + (c[u] * a[v] - c[v] * a[u]) * n1 + (a[u] * b[v] - a[v] * b[u]) * n2
        normales[i + k] = m
        l += m * m
      }
      l = Math.sqrt(l) || 1
      for (let k = 0; k < 3; k++) normales[i + k] /= l
    }
    for (let k = 0; k < 3; k++) puntos[i + k] = q[k]
  }
}

function formaCuerpo(altura, forma, g, k) {
  const H = altura
  const p = Object.fromEntries(Object.entries(proporciones(forma, g, k)).map(([k, v]) =>
    [k, v && v.map(x => (Array.isArray(x) ? x.map(n => n * H) : x * H))]))
  p.H = H
  const { hombro, codo, muneca, cadera, rodilla, gemelo, tobillo } = p
  p.talon = [tobillo[0], 0.021 * H, -0.021 * H, 0.021 * H]
  p.punta = [tobillo[0] + 0.012 * H, 0.013 * H, 0.09 * H, 0.0165 * H]
  p.empeine = [tobillo[0] + 0.003 * H, 0.03 * H, 0.03 * H, 0.018 * H]

  const tronco = columna(p.tronco)
  const cuello = tubo(...p.cuello)
  const cabeza = formaCabeza(H)
  const brazo = tubo(hombro, codo)
  const biceps = huevo(...mezcla(hombro, codo, 0.45), 0.024 * H * hombro[3] / (0.03 * H), 0.05 * H, 0.027 * H * hombro[3] / (0.03 * H))
  const antebrazo = tubo(codo, muneca)
  const musculo = huevo(...mezcla(codo, muneca, 0.25), codo[3] * 0.98, 0.045 * H, codo[3] * 1.05)
  const mano = formaMano(muneca, H)
  const muslo = tubo(cadera, rodilla)
  const pierna = tubo(rodilla, gemelo)
  const espinilla = tubo(gemelo, tobillo)
  const gluteo = huevo(...p.gluteo.slice(0, 3), p.gluteo[3], p.gluteo[3], p.gluteo[3])
  const pecho = p.pecho && huevo(...p.pecho.slice(0, 3), p.pecho[3], p.pecho[3], p.pecho[3])
  const pie1 = tubo(p.talon, p.punta)
  const pie2 = tubo(p.tobillo, p.empeine)

  p.pie = (x, y, z) => Math.max(unir(pie1(x, y, z), pie2(x, y, z), 0.02 * H), -y)
  p.torso = (x, y, z) => {
    let d = unir(tronco(x, y, z), gluteo(x, y, z), 0.05 * H)
    if (pecho) d = unir(d, pecho(x, y, z), 0.03 * H)
    return d
  }
  // El cuerpo se dibuja en tres trozos (sin manos ni cabeza, manos y cabeza), porque los dedos y la cara piden mas detalle
  p.sinBrazos = (x, y, z) => {
    const d = y > 0.4 * H ? p.torso(x, y, z) : Infinity
    return y < 0.6 * H ? unir(d, Math.min(muslo(x, y, z), pierna(x, y, z), y < 0.25 * H ? unir(espinilla(x, y, z), p.pie(x, y, z), 0.02 * H) : Infinity), 0.03 * H) : d
  }
  p.tronchado = (x, y, z) => {
    x = Math.abs(x)
    let d = p.sinBrazos(x, y, z)
    if (y < 0.4 * H) return d
    d = unir(d, unir(unir(brazo(x, y, z), biceps(x, y, z), 0.02 * H), unir(antebrazo(x, y, z), musculo(x, y, z), 0.02 * H), 0.012 * H), juntaBrazo(y / H, 0.012, 0.04) * H)
    return y > 0.76 * H ? unir(d, cuello(x, y, z) + 0.002 * H, 0.022 * H) : d
  }
  p.manos = (x, y, z) => { x = Math.abs(x); return unir(mano(x, y, z), antebrazo(x, y, z), 0.008 * H) }
  p.cabeza = (x, y, z) => {
    x = Math.abs(x)
    const d = unir(cabeza(x, y, z), cuello(x, y, z), 0.014 * H)
    return y < 0.86 * H ? unir(d, p.torso(x, y, z), 0.022 * H) : d // el cuello se abre hacia los hombros
  }
  p.cuerpo = (x, y, z) => Math.min(p.tronchado(x, y, z), y > 0.8 * H ? p.cabeza(x, y, z) : p.manos(x, y, z))
  return p
}

export function volumen(p) {
  const paso = p.H / 45
  let v = 0
  for (let y = paso / 2; y < 1.02 * p.H; y += paso) {
    const alto = p.H * (alturaDe((y + paso / 2) / p.H, p.pierna) - alturaDe((y - paso / 2) / p.H, p.pierna))
    for (let x = paso / 2; x < 0.4 * p.H; x += paso)
      for (let z = -0.25 * p.H; z < 0.25 * p.H; z += paso)
        v += Math.min(1, Math.max(0, 0.5 - p.cuerpo(x, y, z) / paso)) * alto
  }
  return 2 * v * paso ** 2
}

// Lo que marcaria una cinta metrica alrededor del cuerpo a esa altura, sin los brazos
export function contorno(p, y) {
  const N = 40
  let largo = 0, antes = null
  for (let i = 0; i <= N; i++) { // de delante a atras por un lado
    const a = (Math.PI * i) / N, dx = Math.sin(a), dz = Math.cos(a)
    let dentro = 0, fuera = 0.35 * p.H
    for (let j = 0; j < 16; j++) {
      const r = (dentro + fuera) / 2
      if (p.sinBrazos(dx * r, y, dz * r) < 0) dentro = r
      else fuera = r
    }
    const q = [dx * dentro, dz * dentro]
    if (antes) largo += Math.hypot(q[0] - antes[0], q[1] - antes[1])
    antes = q
  }
  return 2 * largo
}

// A que altura se toma cada contorno
const CINTA = { pecho: 0.735, cintura: 0.62, cadera: 0.505 }

/**
 * Busca lo ancho que tiene que ser cada sitio para que mida lo que dice la persona, y lo ancho de lo demas para que
 * con esa altura pese eso. medidas (en cm, todas opcionales): pecho, cintura, cadera, hombros y pierna (la entrepierna)
 */
export function crearCuerpo({ altura, peso, forma = 0, medidas = {} }) {
  const H = altura / 100
  const k = { pecho: 1, cintura: 1, cadera: 1, hombros: 1 }
  const pierna = medidas.pierna ? limitar(medidas.pierna / altura, 0.38, 0.52) : ENTREPIERNA
  const crear = () => Object.assign(formaCuerpo(H, forma, g, k), { pierna })
  let g = 1
  let p = crear()
  const tomadas = Object.keys(CINTA).filter(n => medidas[n])
  for (let i = 0; i < (tomadas.length || medidas.hombros ? 9 : 4); i++) {
    g = limitar(g * (peso / (volumen(p) * DENSIDAD)) ** 0.6, 0.6, 2.2)
    p = crear()
    for (const n of tomadas) k[n] = limitar((k[n] * medidas[n]) / 100 / contorno(p, CINTA[n] * H), 0.4, 2.5)
    if (medidas.hombros) k.hombros = limitar((k.hombros * (medidas.hombros / 200 - p.hombro[3])) / p.hombro[0], 0.6, 1.7)
    p = crear()
  }
  return p
}

export function piezasCuerpo(p) {
  const { H, muneca } = p
  const cortado = (f, y0, y1) => (x, y, z) => Math.max(f(x, y, z), y0 * H - y, y - y1 * H)
  return [
    { f: cortado(p.tronchado, -1, 0.822), caja: [muneca[0] + 0.05 * H, -0.02 * H, 0.88 * H, 0.26 * H] },
    { f: cortado(p.manos, 0.3, 0.5), caja: [muneca[0] + 0.04 * H, 0.37 * H, 0.51 * H, 0.08 * H], fino: 0.42 },
    { f: cortado(p.cabeza, 0.815, 2), caja: [0.16 * H, 0.805 * H, 1.01 * H, 0.075 * H], fino: 0.42, cara: true }
  ]
}

// ---------- Ropa ----------

// Partes de arriba. manga: 0 sin, 1 hasta la muñeca. bajo: por donde acaba. gordo: separacion del cuerpo.
// arruga: cuanto se arruga la tela (1 si no pone nada). recto: 0 sigue la cintura, 1 cae recta. abierta: se ve lo de debajo. solapa: lo ancha que es. cuello: redondo, camisa, alto o vuelto
const ARRIBA = {
  camiseta: { manga: 0.4, bajo: 0.472, gordo: 0.007, recto: 0.75, cuello: 'redondo' },
  camiseta_larga: { manga: 1, bajo: 0.472, gordo: 0.007, recto: 0.75, cuello: 'redondo' },
  polo: { manga: 0.38, bajo: 0.475, gordo: 0.007, recto: 0.75, cuello: 'camisa', tapeta: 0.735, botones: [0.785, 0.75] },
  camisa: { manga: 1, bajo: 0.468, gordo: 0.008, recto: 0.65, cuello: 'camisa', tapeta: 0, botones: [0.79, 0.745, 0.7, 0.655, 0.61, 0.565, 0.52], bolsillo: 'pecho', arruga: 1.2 },
  top_deporte: { manga: 0.3, bajo: 0.478, gordo: 0.007, recto: 0.5, cuello: 'redondo', arruga: 0.6 },
  sudadera: { manga: 1, bajo: 0.468, gordo: 0.015, recto: 1, capucha: true, cordones: true, bolsillo: 'canguro', puños: true, arruga: 1.1 },
  jersey: { manga: 1, bajo: 0.47, gordo: 0.013, recto: 0.8, puños: true, cuello: 'redondo', arruga: 0.7 },
  chaqueta_chandal: { manga: 1, bajo: 0.47, gordo: 0.014, recto: 0.8, puños: true, cuello: 'alto', cremallera: true },
  chaqueta: { manga: 1, bajo: 0.462, gordo: 0.018, recto: 0.8, puños: true, cuello: 'alto', abierta: 0.02 },
  americana: { manga: 1, bajo: 0.425, gordo: 0.017, recto: 0.45, cuello: 'vuelto', solapa: 0.043, abierta: 0, cierre: 0.595, botones: [0.588, 0.54], bolsillo: 'americana', arruga: 0.4 },
  abrigo: { manga: 1, bajo: 0.33, gordo: 0.021, recto: 0.7, cuello: 'vuelto', solapa: 0.056, abierta: 0.014, cierre: 0.6, bolsillo: 'americana', arruga: 0.4 },
  chubasquero: { manga: 1, bajo: 0.425, gordo: 0.021, recto: 0.9, capucha: true, cremallera: true, bolsillo: 'americana', arruga: 1.2 }
}

// Partes de abajo. pernera: lo que se separa en el bajo
const ABAJO = {
  vaquero: { bajo: 0.032, gordo: 0.0055, pernera: 0.01, arruga: 1.2 },
  pantalon: { bajo: 0.035, gordo: 0.0065, pernera: 0.011, arruga: 0.9 },
  pantalon_vestir: { bajo: 0.028, gordo: 0.0065, pernera: 0.012, raya: true, arruga: 0.4 },
  chandal: { bajo: 0.05, gordo: 0.01, pernera: 0.007, puños: true, arruga: 1.2 },
  pantalon_corto: { bajo: 0.31, gordo: 0.009, pernera: 0.016, arruga: 0.8 }
}

const FALDAS = {
  falda_corta: { bajo: 0.375, vuelo: 0.03, arruga: 0.3 },
  falda_larga: { bajo: 0.12, vuelo: 0.055, arruga: 0.4 },
  vestido: { bajo: 0.33, vuelo: 0.045, arruga: 0.6, arribaFoto: 0.815 }
}

const CALZADO = {
  zapatillas: { suela: 0.013, claro: true, cordones: 'clara' },
  zapatillas_deporte: { suela: 0.017, claro: true, cordones: 'clara' },
  zapatos: { suela: 0.008, fino: true, cordones: 'oscura' },
  botas: { suela: 0.014, caña: 0.17 },
  sandalias: { suela: 0.01, tiras: true }
}

const VESTIDO = { manga: 0.22, bajo: 0.585, gordo: 0.009, recto: 0, arruga: 0.6 } // la parte de arriba; la de abajo es una falda

const mezclar = (a, b, t) => a + (b - a) * t

// ---------- La forma elegida para cada prenda ----------
// Una prenda es { tipo, largo, ajuste, manga }. largo y ajuste: -1 corta o ceñida, 0 como la plantilla, 1 larga o ancha.
// manga: en las de manga corta, -1 sin mangas y 1 hasta el codo; en las de manga larga, -2 hasta el codo y -1 tres cuartos

const HOMBROS = 0.815
const CINTURA = 0.605
const estirar = (arriba, bajo, largo, menos, mas) => arriba - (arriba - bajo) * [menos, 1, mas][largo + 1]

function arribaDe({ tipo, largo = 0, ajuste = 0, manga = 0 }) {
  const o = tipo === 'vestido' ? VESTIDO : ARRIBA[tipo]
  if (!o) return null
  const conManga = { ...o, manga: (o.manga <= 0.5 ? { '-1': 0, 1: 0.5 } : { '-2': 0.5, '-1': 0.78 })[manga] ?? o.manga }
  if (tipo === 'vestido') return { ...conManga, bajoFoto: faldaDe({ tipo, largo, ajuste }).bajo }
  return {
    ...conManga,
    bajo: estirar(HOMBROS, o.bajo, largo, 0.72, 1.16),
    gordo: o.gordo + [-0.4 * o.gordo, 0, 0.015][ajuste + 1],
    recto: [o.recto * 0.4, o.recto, 1][ajuste + 1],
    bolsillo: largo < 0 && o.bolsillo !== 'pecho' ? undefined : o.bolsillo // en una corta no caben los de abajo
  }
}

function abajoDe({ tipo, largo = 0, ajuste = 0 }) {
  const o = ABAJO[tipo]
  if (!o) return null
  return {
    ...o,
    bajo: tipo === 'pantalon_corto' ? o.bajo - largo * 0.045 : o.bajo + (largo < 0 ? 0.045 : 0),
    gordo: o.gordo + [-0.4 * o.gordo, 0, 0.005][ajuste + 1],
    pernera: [0.002, o.pernera, o.pernera + 0.023][ajuste + 1]
  }
}

function faldaDe({ tipo, largo = 0, ajuste = 0 }) {
  const o = FALDAS[tipo]
  if (!o) return null
  return { ...o, bajo: estirar(CINTURA, o.bajo, largo, 0.78, tipo === 'vestido' ? 1.7 : 1.15), vuelo: o.vuelo + [-0.6 * o.vuelo, 0, 0.035][ajuste + 1] }
}

/** Lo que hace falta para poner la foto (ver estampado.js), en tanto por uno de la altura: lo largo que es lo que se ve, lo que mide media vuelta y por donde va la entrepierna */
export function medidasPrenda(prenda) {
  const arriba = arribaDe(prenda), abajo = abajoDe(prenda)
  return {
    largo: arriba ? HOMBROS - (arriba.bajoFoto ?? arriba.bajo) : 0,
    vuelta: 0.3 + 0.04 * (prenda.ajuste ?? 0),
    entrepierna: abajo ? (ENTREPIERNA - abajo.bajo) / (CINTURA - abajo.bajo) : 0
  }
}

// La medida de una prenda segun lo que lleva debajo: cada capa va mas ancha que la anterior, para que no la atraviese
function porEncima(p, prendaDe, debajo) {
  const o = { ...arribaDe(prendaDe) }
  let gordo = 0, capas = 0, abajo
  for (const prenda of debajo) {
    const d = arribaDe(prenda)
    o.falda = faldaDe(prenda) ?? o.falda
    if (ABAJO[prenda.tipo] || FALDAS[prenda.tipo]) abajo = prenda
    if (d) capas++
    if (!d) continue
    gordo = Math.max(d.gordo, gordo) + 0.009
    o.recto = Math.max(o.recto, d.recto)
  }
  o.gordo = Math.max(o.gordo, gordo)
  // Con las formas de la plantilla ya cabe. Con otras (una camiseta ceñida o larga, un pantalon ancho) se apoya en lo de abajo
  if (abajo && abajo.tipo !== 'vestido' && [prendaDe, ...debajo].some(q => q.largo || q.ajuste)) {
    const f = abajoDe(abajo) ? parteAbajo(p, abajoDe(abajo)) : parteFalda(p, faldaDe(abajo))
    o.apoyo = (x, y, z) => f(x, y, z) - (0.005 + 0.006 * capas) * p.H
  }
  return o
}

// Pliegues que se amontonan en el codo y en la muñeca, o en la rodilla y el tobillo. t: 0 arriba, 0.5 en la articulacion, 1 en el bajo
function pliegues(t, largo, lado, fuerza) {
  const articulacion = Math.max(0, 1 - Math.abs(t - 0.5) / 0.16), final = Math.max(0, (t - 0.72) / 0.28)
  return Math.sin(largo * 46 + 1.4 * Math.sin(lado * 90)) * (articulacion * 0.55 + final) * fuerza
}

// Que punto del patron de la foto (ver estampado.js) le toca a cada punto de la prenda. Devuelve [x, z, altura, modo].
// Modo 0: se envuelve alrededor del tronco. 1: igual, pero con mangas. 2: perneras, con x ya calculada. 3: tela sin dibujo. 4: solo el color
const enElPatron = (funda, bajo, arriba, H, modo) => (x, y, z) => {
  const [a, b, c] = funda.medidas(y)
  return [x / a, (z - c) / b, (y / H - bajo) / (arriba - bajo), modo]
}

const soloColor = { foto: () => [0, 0, 0, 4] }

function parteArriba(p, o) {
  const { H, hombro, codo, muneca } = p
  const g = o.gordo * H
  // El tronco del cuerpo, con la tela cayendo desde el pecho en vez de seguir la cintura
  const base = columna(p.tronco)
  const pecho = base.medidas(0.735 * H)
  const alturas = [Math.min(o.bajo - 0.02, 0.44), 0.5, 0.56, 0.62, 0.68, 0.735, 0.78, 0.808, 0.828, 0.855]
  const funda = columna(alturas.map(f => {
    const [a, b, c] = base.medidas(Math.max(f, 0.5) * H)
    const abajo = Math.max(0, Math.min(1, (0.7 - f) / 0.15)) // cuelga mas cuanto mas abajo
    const cae = f < 0.735 ? o.recto : 0
    const falda = o.falda && f < 0.49 ? 0.01 + ((o.falda.vuelo + 0.008) * (0.49 - f)) / (0.51 - o.falda.bajo) : 0
    const extra = g + (abajo * 0.005 + falda) * H
    return [f * H, mezclar(a, Math.max(a, pecho[0] * 0.98), cae) + extra, mezclar(b, Math.max(b, pecho[1]), cae) + extra, mezclar(c, Math.max(c, pecho[2]), cae) - (f < 0.6 ? 0.004 * H : 0)]
  }))
  const gluteo = huevo(...p.gluteo.slice(0, 3), ...[0, 0, 0].map(() => p.gluteo[3] + g + 0.004 * H))
  const busto = p.pecho && huevo(...p.pecho.slice(0, 3), ...[0, 0, 0].map(() => p.pecho[3] + g))

  // Las que acaban en la cadera tapan tambien el principio de la pernera
  const muslo = o.bajo > 0.45 && o.bajo < 0.5 && tubo(p.cadera, p.rodilla, g + 0.003 * H, g + 0.026 * H)

  // La manga acaba en un corte recto, perpendicular al brazo
  const corta = o.manga <= 0.5
  const t = corta ? o.manga * 2 : (o.manga - 0.5) * 2
  const [de, a] = corta ? [hombro, codo] : [codo, muneca]
  const fin = de.map((v, i) => mezclar(v, a[i], t))
  const largo = Math.hypot(a[0] - de[0], a[1] - de[1], a[2] - de[2])
  const dir = [0, 1, 2].map(i => (a[i] - de[i]) / largo)
  const holgura = corta ? 0.007 * H : 0.005 * H
  const manga1 = tubo(hombro, codo, g * 0.85, g * 0.7 + holgura)
  const manga2 = tubo(codo, muneca, g * 0.7 + holgura, g * 0.5 + 0.0025 * H)
  const alFinal = (x, y, z) => (fin[0] - x) * dir[0] + (fin[1] - y) * dir[1] + (fin[2] - z) * dir[2]
  const porElBrazo = y => (y > codo[1] ? (0.5 * (hombro[1] - y)) / (hombro[1] - codo[1]) : 0.5 + (0.5 * (codo[1] - y)) / (codo[1] - fin[1]))

  const cuello = tubo(p.cuello[0].slice(0, 4), p.cuello[1], 0.005 * H + g * 0.45)
  const hueco = (x, y, z) => Math.max(cuello(x, y, z), (0.836 - (o.solapa ? 0.006 : 0)) * H - y - z * 0.35)
  const K = 0.004 * H
  // Por donde se abre: arriba en pico si lleva solapa, y abajo un poco
  const apertura = y => o.abierta * H + (o.solapa ? Math.max(y * 0.24 - o.cierre * 0.24 * H, o.abierta ? 0 : 0.063 * H - y * 0.12) : Math.max(0, y - 0.62 * H) * 0.17)

  const tronco = (x, y, z) => {
    let d = unir(funda(x, y, z), gluteo(x, y, z), 0.05 * H)
    if (busto) d = unir(d, busto(x, y, z), 0.04 * H)
    if (o.apoyo && y < 0.65 * H) d = unir(d, o.apoyo(x, y, z), 0.03 * H)
    if (muslo && y < 0.54 * H) d = unir(d, muslo(x, y, z), 0.02 * H)
    return d
  }
  const manga = (x, y, z) => {
    let m = manga1(x, y, z)
    if (corta) return m
    m = unir(m, manga2(x, y, z), 0.008 * H)
    return m + pliegues(porElBrazo(y), y / H, z / H, Math.min(0.0034, 0.0014 + o.gordo * 0.1) * H)
  }
  // Sin mangas se corta por la sisa, que por debajo de la axila ya no toca el tronco
  const sisa = y => hombro[0] * 0.9 + Math.max(0, 0.765 * H - y) * 1.5
  const f = (lado, y, z) => {
    const x = Math.abs(lado)
    let d = tronco(x, y, z)
    if (!o.manga) d = cortar(d, x - sisa(y), K)
    else d = unir(d, cortar(manga(x, y, z), -alFinal(x, y, z), K), juntaBrazo(y / H, 0.01, 0.034) * H)
    if (o.puños) d += 0.004 * H * (1 - paso01(y / H, o.bajo + 0.022, o.bajo + 0.045)) * (1 - paso01(x, hombro[0], codo[0])) // el elastico de abajo
    d = cortar(d, o.bajo * H - y, K)
    d = cortar(d, -hueco(x, y, z), K)
    if (o.abierta !== undefined && z > 0) d = cortar(d, apertura(y) - x, K)
    return d
  }

  const enBolsillo = {
    pecho: (x, y) => Math.min(0.024 * H - Math.abs(x - 0.047 * H), y - 0.692 * H, 0.747 * H - y),
    canguro: (x, y) => Math.min(y - 0.502 * H, 0.588 * H - y, 0.078 * H - Math.abs(x) - Math.max(0, y - 0.535 * H) * 0.75),
    americana: (x, y) => Math.min(0.03 * H - Math.abs(Math.abs(x) - 0.07 * H), y - 0.497 * H, 0.515 * H - y)
  }[o.bolsillo]
  f.marcas = (lado, y, z) => {
    const x = Math.abs(lado)
    const esManga = o.manga > 0 && Math.max(manga(x, y, z), -alFinal(x, y, z)) < tronco(x, y, z) // pasado el puño ya no hay manga
    const borde = Math.min(esManga ? alFinal(x, y, z) : y - o.bajo * H, o.manga ? H : sisa(y) - x, hueco(x, y, z) + (o.solapa ? H : o.puños ? 0.02 * H : 0))
    const costura = !o.manga ? LEJOS : x - hombro[0] * 0.965 - (esManga ? 0 : Math.max(0, 0.765 * H - y) * 1.2) // la sisa, que abajo se mete en la axila
    let capa = -1
    if (z > 0 && !esManga) {
      if (o.tapeta !== undefined) capa = Math.max(capa, Math.min(0.0105 * H - x, y - o.tapeta * H))
      if (enBolsillo) capa = Math.max(capa, enBolsillo(lado, y))
      if (o.solapa) { // en pico hacia arriba, con la muesca del cuello
        const u = paso01(y / H, o.cierre, 0.765)
        capa = Math.max(capa, Math.min(apertura(y) + o.solapa * H * u * (y > 0.768 * H ? 0.62 : 1) - x, y - (o.cierre - 0.002) * H))
      }
    }
    return [borde, costura, capa, esManga ? Math.min(1, Math.max(0.02, porElBrazo(y))) : 0]
  }
  f.foto = enElPatron(funda, o.bajoFoto ?? o.bajo, HOMBROS, H, 1)
  // Por donde va de la manga (0 en el hombro, 1 en el puño), cuanto se ha dado la vuelta al brazo (0 por fuera, 1 por dentro) y si es por delante
  const hastaCodo = Math.hypot(...[0, 1, 2].map(i => codo[i] - hombro[i]))
  const total = Math.max(0.01 * H, t * largo + (corta ? 0 : hastaCodo))
  f.brazo = (lado, y, z) => {
    const [desde, hasta] = y > codo[1] ? [hombro, codo] : [codo, muneca]
    const l = Math.hypot(...[0, 1, 2].map(i => hasta[i] - desde[i]))
    const e = [0, 1, 2].map(i => (hasta[i] - desde[i]) / l)
    const q = [Math.abs(lado) - desde[0], y - desde[1], z - desde[2]]
    const k = q[0] * e[0] + q[1] * e[1] + q[2] * e[2]
    const [a, b, c] = q.map((v, i) => v - k * e[i])
    return [(k + (y > codo[1] ? 0 : hastaCodo)) / total, Math.abs(Math.atan2(c, b * e[0] - a * e[1])) / Math.PI, c / H]
  }
  return f
}

// Los cuellos son una cinta alrededor del cuello: de perfil, una o dos rayas con un poco de grosor
function parteCuello(p, o) {
  const H = p.H
  const r0 = p.cuello[0][3] + 0.0065 * H + o.gordo * 0.5 * H
  const raya = (r, h, [r1, h1], [r2, h2]) => {
    const dr = r2 - r1, dh = h2 - h1
    const t = Math.min(1, Math.max(0, ((r - r1) * dr + (h - h1) * dh) / (dr * dr + dh * dh)))
    return Math.hypot(r - r1 - dr * t, h - h1 - dh * t)
  }
  return (x, y, z) => {
    x = Math.abs(x)
    const h = y + z * 0.32 // mas alto por detras
    const r = Math.hypot(x, z + 0.011 * H)
    if (o.cuello === 'redondo') return raya(r, y + z * 0.35, [r0 + 0.0045 * H, 0.828 * H], [r0 - 0.001 * H, 0.8385 * H]) - 0.0034 * H
    const delante = paso01(z, -0.01 * H, 0.03 * H)
    if (o.cuello === 'alto') {
      const d = raya(r, h, [r0 + 0.002 * H, 0.818 * H], [r0 - 0.001 * H, 0.856 * H]) - 0.0042 * H
      return z > 0 ? cortar(d, (o.abierta ? 0.012 : 0.003) * H + Math.max(0, h - 0.825 * H) * 0.35 - x, 0.003 * H) : d
    }
    const vuelto = o.cuello === 'vuelto'
    const alto = (vuelto ? 0.846 : 0.85) * H
    const pie = raya(r, h, [r0, 0.818 * H], [r0, alto]) - 0.0028 * H
    const hoja = raya(r, h, [r0 + 0.002 * H, alto], [r0 + (vuelto ? 0.019 : 0.0085 + 0.003 * delante) * H, (vuelto ? 0.812 : 0.825 - 0.017 * delante) * H]) - 0.0028 * H
    if (z <= 0) return Math.min(pie, hoja)
    if (vuelto) return cortar(Math.min(pie, hoja), (y - o.cierre * H) * 0.24 + 0.004 * H - x, 0.004 * H) // por delante ya sigue la solapa
    return Math.min(Math.max(pie, 0.002 * H - x), Math.max(hoja, 0.003 * H + (alto - h) * 0.5 - x)) // las dos puntas
  }
}

// Caida sobre la espalda: un rosco alrededor del cuello y la bolsa detras, con su hueco
function parteCapucha(p, o) {
  const H = p.H
  const r = p.cuello[0][3] + (0.013 + o.gordo * 0.5) * H
  const fuera = huevo(0, 0.812 * H, -0.062 * H, 0.066 * H, 0.052 * H, 0.032 * H)
  const dentro = huevo(0, 0.866 * H, -0.05 * H, 0.046 * H, 0.04 * H, 0.03 * H)
  return (x, y, z) => {
    x = Math.abs(x)
    const atras = paso01(-z, -0.035 * H, 0.045 * H)
    const pico = z > 0 ? Math.max(0, 0.03 * H - x) * 0.55 : 0 // por delante se cruza en pico
    const py = y - (0.834 + 0.012 * atras) * H + (z + 0.01 * H) * 0.34 + pico
    const pr = Math.hypot(x, (z + 0.012 * H) * 0.92) - r - 0.004 * H * atras
    const rosco = Math.hypot(pr, py * 0.62) - (0.0085 + 0.0065 * atras) * H
    return cortar(unir(rosco, fuera(x, y, z), 0.026 * H), -dentro(x, y, z), 0.012 * H)
  }
}

function parteAbajo(p, o) {
  const H = p.H
  const g = o.gordo * H
  const arriba = 0.006 * H // en la cadera va ceñido, para caber debajo de lo de arriba
  const cintura = CINTURA * H
  const base = columna(p.tronco)
  // Baja un poco mas que el cuerpo para tapar la entrepierna
  const funda = columna([0.435, 0.505, 0.56, 0.62].map(f => { const [a, b, c] = base.medidas(f * H); return [f * H, a + arriba, b + arriba, c] }))
  const gluteo = huevo(...p.gluteo.slice(0, 3), ...[0, 0, 0].map(() => p.gluteo[3] + arriba))
  const muslo = tubo(p.cadera, p.rodilla, arriba, g + o.pernera * 0.7 * H)
  const pierna = tubo(p.rodilla, p.tobillo, g + o.pernera * 0.7 * H, g + o.pernera * H)
  const corto = o.bajo > 0.2
  const porLaPierna = y => (corto ? 0.3 * paso01(y, 0.48 * H, o.bajo * H) : y > p.rodilla[1] ? Math.max(0.02, (0.5 * (p.cadera[1] - y)) / (p.cadera[1] - p.rodilla[1])) : 0.5 + (0.5 * (p.rodilla[1] - y)) / (p.rodilla[1] - o.bajo * H))
  const f = (x, y, z) => {
    x = Math.abs(x)
    let d = unir(funda(x, y, z), gluteo(x, y, z), 0.05 * H)
    let m = Math.min(muslo(x, y, z), pierna(x, y, z))
    if (o.raya) m -= 0.006 * H * Math.max(0, 1 - Math.abs(x - p.rodilla[0]) / (0.012 * H)) * paso01(z, 0, 0.02 * H)
    d = unir(d, m, 0.025 * H) + pliegues(porLaPierna(y), y / H, x / H, (o.raya ? 0.0008 : 0.002) * H)
    if (o.puños) d += 0.006 * H * (1 - paso01(y / H, o.bajo + 0.018, o.bajo + 0.035))
    return cortar(Math.max(d, y - cintura), o.bajo * H - y, 0.004 * H)
  }
  f.marcas = (x, y, z) => {
    const eje = y > p.rodilla[1] ? mezclar(p.rodilla[2], p.cadera[2], (y - p.rodilla[1]) / (p.cadera[1] - p.rodilla[1])) : mezclar(p.tobillo[2], p.rodilla[2], (y - p.tobillo[1]) / (p.rodilla[1] - p.tobillo[1]))
    return [y - o.bajo * H, z - eje, -1, Math.min(1, Math.max(0, porLaPierna(y)))]
  }
  f.foto = (lado, y) => {
    const x = Math.abs(lado)
    const arco = v => Math.asin(limitar(v, -1, 1)) / Math.PI
    const [de, a] = y > p.rodilla[1] ? [p.rodilla, p.cadera] : [p.tobillo, p.rodilla]
    const t = limitar((y - de[1]) / (a[1] - de[1]), 0, 1)
    const pierna = 0.25 + arco((x - mezclar(de[0], a[0], t)) / (mezclar(de[3], a[3], t) + g + o.pernera * H)) / 2
    const cadera = arco(x / funda.medidas(y)[0])
    return [0.5 + Math.sign(lado) * mezclar(pierna, cadera, paso01(y, 0.42 * H, 0.5 * H)), 0, (y / H - o.bajo) / (0.605 - o.bajo), 2]
  }
  return f
}

function parteFalda(p, o) {
  const H = p.H
  const base = columna(p.tronco)
  const g = 0.006 * H
  const cad = base.medidas(0.505 * H)
  const abajo = (o.bajo - 0.02) * H
  const secciones = [[abajo, cad[0] + g + o.vuelo * H, cad[1] + g + (o.vuelo + 0.012) * H, cad[2]]]
  // Coge vuelo por debajo de la cadera, donde ya no la tapa lo de arriba
  for (const f of [0.49, 0.505, 0.56, 0.62]) { const [a, b, c] = base.medidas(Math.max(f, 0.505) * H); secciones.push([f * H, a + g, b + g, c]) }
  const funda = columna(secciones)
  const muslo = tubo(p.cadera, p.rodilla, g * 0.5)
  const f = (x, y, z) => {
    // Pliegues: mas hondos cuanto mas abajo
    const n = Math.max(0, 0.5 - y / H) * 0.05 * H
    const d = funda(x, y, z) + Math.cos(Math.atan2(x, z) * 14) * n * 0.5
    const cadera = unir(p.torso(Math.abs(x), y, z) - g * 0.5, muslo(Math.abs(x), y, z), 0.03 * H)
    return cortar(Math.max(unir(d, Math.max(cadera, 0.42 * H - y), 0.02 * H), y - 0.605 * H), o.bajo * H - y, 0.004 * H)
  }
  f.marcas = (x, y) => [y - o.bajo * H, LEJOS, -1, Math.max(0.002, 0.3 * paso01(y, 0.48 * H, o.bajo * H))]
  f.foto = enElPatron(funda, o.bajo, o.arribaFoto ?? 0.605, H, 0)
  return f
}

function parteZapato(p, o) {
  const H = p.H
  const { talon, punta, tobillo, empeine } = p
  const g = 0.0065 * H
  const pie = tubo(talon, [punta[0], punta[1], punta[2] + (o.fino ? 0.008 * H : 0), punta[3] * (o.fino ? 0.86 : 1)], g)
  const arriba = tubo(tobillo, empeine, g)
  const caña = o.caña && tubo(tobillo, p.gemelo, g * 1.3, g * 0.9)
  const tapa = (o.caña ?? 0.052) * H
  const f = (x, y, z) => {
    x = Math.abs(x)
    let d = unir(pie(x, y, z), arriba(x, y, z), 0.022 * H)
    if (caña) d = unir(d, caña(x, y, z), 0.015 * H)
    d = Math.max(d, y - tapa - (o.caña ? 0 : Math.max(0, -z) * 0.25), 0.004 * H - y)
    if (o.tiras) d = Math.max(d, Math.min(Math.abs(z - 0.062 * H) - 0.011 * H, Math.abs(z - 0.005 * H) - 0.008 * H))
    return d
  }
  // La puntera, y la pala por donde van los cordones
  f.marcas = (x, y, z) => [tapa - y, LEJOS, o.tiras || o.caña ? -1 : Math.max(z - 0.082 * H, Math.min(0.0125 * H - Math.abs(Math.abs(x) - empeine[0]), z - 0.018 * H, y - 0.03 * H)), 0]
  return f
}

// Cuatro cordones cruzados sobre el empeine de cada pie
function cordones(f, p) {
  const H = p.H
  const lineas = []
  for (const lado of [1, -1]) for (let i = 0; i < 4; i++) {
    const z = (0.026 + i * 0.0115) * H
    const linea = []
    for (let j = -2; j <= 2; j++) {
      const x = p.empeine[0] + j * 0.0048 * H
      let y = 0.09 * H
      while (y > 0 && f(x, y, z) > 0.0004 * H) y -= Math.max(0.0004 * H, f(x, y, z) * 0.7)
      linea.push([lado * x, y, z])
    }
    lineas.push(linea)
  }
  return lineas
}

function parteSuela(p, o) {
  const H = p.H
  const { talon, punta } = p
  const plano = tubo([talon[0], 0, talon[2], talon[3]], [punta[0], 0, punta[2], punta[3]], 0.0085 * H, 0.0105 * H)
  return (x, y, z) => Math.max(plano(Math.abs(x), 0, z), y - o.suela * H, -y)
}

// Por donde pasa la tela de delante a una altura
function delante(f, y, H, x = 0) {
  let z = 0.35 * H
  for (let i = 0; i < 60; i++) {
    const d = f(x, y, z)
    if (d < 0.0005 * H) return z
    z -= d * 0.8
    if (z < 0) return null
  }
  return z
}

/**
 * Las piezas que hay que dibujar para una prenda: [{ f, caja, tono }]
 * prenda: { tipo, largo, ajuste, manga }. debajo: lo que lleva por debajo, de dentro a fuera. tapada: si lleva algo encima
 * tono: 'tela', 'clara' y 'oscura' (suelas, botones), segun el color de la prenda
 */
export function vestir(p, prenda, debajo = [], tapada = false) {
  const { tipo } = prenda
  const H = p.H
  const lado = p.muneca[0] + 0.09 * H
  const caja = (y0, y1, x = lado, z = 0.26) => [x, y0 * H, y1 * H, z * H]
  const piezas = []
  const o = ARRIBA[tipo] && porEncima(p, prenda, debajo)
  const arruga = (o?.arruga ?? 1) * (tapada ? 0.35 : 1)
  if (o) {
    const f = parteArriba(p, o)
    piezas.push({ f, caja: caja(o.bajo - 0.02, 0.87), tono: 'tela', fino: 0.8, arruga, elastico: o.puños && 0.034 })
    if (o.cuello) piezas.push({ f: Object.assign(parteCuello(p, o), o.cuello === 'redondo' && soloColor), caja: caja(0.79, 0.88, 0.1 * H, 0.1), tono: 'tela', fino: 0.36 })
    if (o.capucha) piezas.push({ f: parteCapucha(p, o), caja: caja(0.74, 0.9, 0.13 * H, 0.13), tono: 'tela', fino: 0.55 })
    const baja = (x, y0, y1) => { // una linea por encima de la tela
      const linea = []
      for (let y = y1; y > y0; y -= 0.012) { const z = delante(f, y * H, H, x * H); if (z !== null) linea.push([x * H, y * H, z]) }
      return linea
    }
    const borde = o.abierta ? o.abierta + 0.012 : 0
    if (o.botones) piezas.push({ bolas: o.botones.map(y => [borde * H, y * H, delante(f, y * H, H, borde * H)]).filter(b => b[2] !== null), radio: (o.solapa ? 0.0042 : 0.003) * H, tono: 'contraste', arruga })
    if (o.cremallera) piezas.push({ lineas: [baja(0, o.bajo + 0.004, 0.815)], radio: 0.0024 * H, tono: 'contraste', arruga })
    if (o.cierre && !o.abierta) piezas.push({ lineas: [baja(-0.008, 0.505, o.cierre + 0.01)], radio: 0.0012 * H, tono: 'oscura', arruga })
    if (o.cordones) piezas.push({ lineas: [baja(0.017, 0.715, 0.808), baja(-0.017, 0.705, 0.808)], radio: 0.0024 * H, tono: 'clara', arruga })
  }
  const abajo = abajoDe(prenda)
  if (abajo) piezas.push({ f: parteAbajo(p, abajo), caja: caja(abajo.bajo - 0.02, 0.63, 0.2 * H * Math.max(1, p.cadera[3] / (0.05 * H)), 0.24), tono: 'tela', fino: 0.8, arruga: abajo.arruga, elastico: abajo.puños && 0.024 })
  const falda = faldaDe(prenda)
  if (falda) piezas.push({ f: parteFalda(p, falda), caja: caja(falda.bajo - 0.02, 0.63, p.tronco[1][1] + 0.12 * H, 0.26), tono: 'tela', arruga: falda.arruga })
  if (tipo === 'vestido') piezas.push({ f: parteArriba(p, arribaDe(prenda)), caja: caja(0.57, 0.87), tono: 'tela', fino: 0.8, arruga: VESTIDO.arruga * (tapada ? 0.35 : 1) }, { f: Object.assign(parteCuello(p, { gordo: 0.009, cuello: 'redondo' }), soloColor), caja: caja(0.79, 0.88, 0.1 * H, 0.1), tono: 'tela', fino: 0.36 })
  const c = CALZADO[tipo]
  if (c) {
    const x = p.tobillo[0] + 0.07 * H
    const zapato = parteZapato(p, c)
    if (c.cordones) piezas.push({ lineas: cordones(zapato, p), radio: 0.0019 * H, tono: c.cordones })
    piezas.push({ f: zapato, caja: caja(-0.01, (c.caña ?? 0.07) + 0.02, x, 0.14), tono: 'tela', fino: 0.6 })
    piezas.push({ f: parteSuela(p, c), caja: caja(-0.012, 0.03, x, 0.14), tono: c.claro ? 'clara' : 'oscura', fino: 0.6 })
  }
  return piezas
}

// ---------- De funcion a triangulos (surface nets) ----------

/** caja: [medio ancho, y minima, y maxima, medio fondo]. Devuelve { puntos, normales, caras } */
export function malla(f, [X, Y0, Y1, Z], paso) {
  const mx = Math.ceil(X / paso)
  const nx = 2 * mx + 1, ny = Math.ceil((Y1 - Y0) / paso) + 1, nz = 2 * Math.ceil(Z / paso) + 1
  const z0 = -Math.ceil(Z / paso) * paso
  const valores = new Float32Array(nx * ny * nz)
  const sitio = (i, j, k) => i + nx * (j + ny * k)

  // Por bloques: si el centro esta lejos de la superficie, el bloque entero se salta
  const B = 6
  const radio = paso * B * 0.87 * 1.6
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 <= mx; i0 += B) {
    const c = f((i0 + B / 2) * paso, Y0 + (j0 + B / 2) * paso, z0 + (k0 + B / 2) * paso)
    const lejos = Math.abs(c) > radio
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i <= Math.min(mx, i0 + B - 1); i++) {
      const v = lejos ? c : f(i * paso, Y0 + j * paso, z0 + k * paso)
      valores[sitio(mx + i, j, k)] = v
      valores[sitio(mx - i, j, k)] = v
    }
  }

  const indice = new Int32Array(valores.length).fill(-1)
  const puntos = [], normales = [], caras = []
  const e = paso * 0.4
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = mx; i < nx - 1; i++) {
    let dentro = 0
    for (let n = 0; n < 8; n++) { v[n] = valores[sitio(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))]; if (v[n] < 0) dentro++ }
    if (dentro === 0 || dentro === 8) continue
    let sx = 0, sy = 0, sz = 0, cortes = 0
    for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) {
      if (a & bit) continue
      const b = a | bit
      if (v[a] < 0 === v[b] < 0) continue
      const t = v[a] / (v[a] - v[b])
      sx += (a & 1) + (bit === 1 ? t : 0); sy += ((a >> 1) & 1) + (bit === 2 ? t : 0); sz += (a >> 2) + (bit === 4 ? t : 0)
      cortes++
    }
    let x = (i - mx + sx / cortes) * paso, y = Y0 + (j + sy / cortes) * paso, z = z0 + (k + sz / cortes) * paso
    // Hacia donde mira la superficie, con cuatro puntos alrededor
    const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e)
    const gx = a - b - c + d, gy = -a - b + c + d, gz = -a + b - c + d
    const g = Math.hypot(gx, gy, gz) || 1
    const ajuste = Math.max(-paso / 2, Math.min(paso / 2, f(x, y, z))) / g // lo pega a la superficie
    x -= gx * ajuste; y -= gy * ajuste; z -= gz * ajuste
    indice[sitio(i, j, k)] = puntos.length / 3
    puntos.push(x, y, z)
    normales.push(gx / g, gy / g, gz / g)
    indice[sitio(nx - 2 - i, j, k)] = puntos.length / 3 // la otra mitad, al reves
    puntos.push(-x, y, z)
    normales.push(-gx / g, gy / g, gz / g)
  }
  const saltos = [1, nx, nx * ny]
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = sitio(i, j, k)
    for (let eje = 0; eje < 3; eje++) {
      const dentro = valores[s] < 0
      if (dentro === valores[s + saltos[eje]] < 0) continue
      const u = saltos[(eje + 1) % 3], w = saltos[(eje + 2) % 3]
      const [a, b, c, d] = [indice[s - u - w], indice[s - w], indice[s], indice[s - u]]
      if (a < 0 || b < 0 || c < 0 || d < 0) continue
      if (dentro) caras.push(a, b, c, a, c, d)
      else caras.push(a, c, b, a, d, c)
    }
  }
  return { puntos: new Float32Array(puntos), normales: new Float32Array(normales), caras: new Uint32Array(caras) }
}
