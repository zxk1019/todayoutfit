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

// Un tubo de a hasta b con un radio distinto en cada punta. a y b: [x, y, z, radio]
function tubo(a, b, extra = 0, extraB = extra) {
  const [ax, ay, az] = a
  const dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az
  const largo2 = dx * dx + dy * dy + dz * dz
  const ra = a[3] + extra, dr = b[3] + extraB - ra
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az
    const t = Math.min(1, Math.max(0, (px * dx + py * dy + pz * dz) / largo2))
    return Math.hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - dr * t
  }
}

function huevo(cx, cy, cz, rx, ry, rz) {
  return (x, y, z) => {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz
    const k = Math.hypot(px, py, pz)
    return k < 1e-4 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / Math.hypot(px / rx, py / ry, pz / rz)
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
    const k = Math.hypot(x / a, pz / b)
    const d = k < 1e-4 ? -Math.min(a, b) : (k * (k - 1)) / Math.hypot(x / (a * a), pz / (b * b))
    return Math.max(d, y0 - y, y - y1)
  }
  f.medidas = medidas
  return f
}

// ---------- Cuerpo ----------

// Proporciones de una persona de altura 1. forma: -1 mas cadera que hombros, 0 parecido, 1 mas hombros
function proporciones(forma, g) {
  const h = 1 + 0.05 * forma // hombros y pecho
  const c = 1 - 0.06 * forma // cadera
  const w = 1 - (forma < 0 ? 0.05 : 0) // cintura
  const barriga = Math.max(0, g - 1) * 0.02
  const m = g ** 0.75 // brazos y piernas engordan menos que el tronco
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
      [0.828, 0.072 * h * m, 0.04 * m, -0.01],
      [0.85, 0.036 * m, 0.0335 * m, -0.007]
    ],
    cuello: [[0, 0.81, -0.01, 0.037 * m], [0, 0.89, 0, 0.033 * m]],
    hombro: [0.108 * h * g ** 0.4, 0.79, -0.007, 0.03 * m],
    codo: [0.108 * h * g ** 0.4 + 0.043, 0.631, -0.012, 0.0225 * m],
    muneca: [0.108 * h * g ** 0.4 + 0.07, 0.486, 0.012, 0.0155 * m ** 0.6],
    cadera: [0.047 * c * g ** 0.8, 0.485, -0.002, 0.048 * c * m],
    rodilla: [0.052 * c * g ** 0.5, 0.285, 0.002, 0.033 * m],
    gemelo: [0.055 * c * g ** 0.5, 0.215, -0.007, 0.0325 * m],
    tobillo: [0.055 * c * g ** 0.5, 0.05, -0.01, 0.0205 * m ** 0.6],
    gluteo: [0.042 * c * g, 0.503, -0.028 * g, 0.046 * g],
    pecho: forma < 0 ? [0.042 * g, 0.722, 0.047 * g, 0.036 * g] : null
  }
}

function formaCuerpo(altura, forma, g) {
  const H = altura
  const p = Object.fromEntries(Object.entries(proporciones(forma, g)).map(([k, v]) =>
    [k, v && v.map(x => (Array.isArray(x) ? x.map(n => n * H) : x * H))]))
  p.H = H
  const { hombro, codo, muneca, cadera, rodilla, gemelo, tobillo } = p
  p.talon = [tobillo[0], 0.021 * H, -0.021 * H, 0.021 * H]
  p.punta = [tobillo[0] + 0.012 * H, 0.013 * H, 0.09 * H, 0.0165 * H]
  p.empeine = [tobillo[0] + 0.003 * H, 0.03 * H, 0.03 * H, 0.018 * H]

  const tronco = columna(p.tronco)
  const cuello = tubo(...p.cuello)
  const craneo = huevo(0, 0.941 * H, -0.002 * H, 0.043 * H, 0.059 * H, 0.053 * H)
  const cara = huevo(0, 0.905 * H, 0.012 * H, 0.032 * H, 0.039 * H, 0.037 * H)
  const brazo = tubo(hombro, codo)
  const antebrazo = tubo(codo, muneca)
  const palma = [muneca[0] + 0.006 * H, muneca[1] - 0.045 * H, muneca[2] + 0.008 * H, 0.0165 * H]
  const mano = tubo(muneca, palma)
  const dedos = tubo(palma, [palma[0], palma[1] - 0.036 * H, palma[2] + 0.006 * H, 0.0105 * H])
  const pulgar = tubo([palma[0] - 0.004 * H, palma[1] + 0.018 * H, palma[2] + 0.01 * H, 0.009 * H], [palma[0] - 0.007 * H, palma[1] - 0.02 * H, palma[2] + 0.027 * H, 0.0065 * H])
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
  p.cuerpo = (x, y, z) => {
    x = Math.abs(x)
    if (y > 0.89 * H) return unir(unir(craneo(x, y, z), cara(x, y, z), 0.03 * H), cuello(x, y, z), 0.02 * H)
    const piernas = Math.min(muslo(x, y, z), pierna(x, y, z), unir(espinilla(x, y, z), p.pie(x, y, z), 0.02 * H))
    const manos = unir(Math.min(mano(x, y, z), dedos(x, y, z)), pulgar(x, y, z), 0.008 * H)
    const brazos = Math.min(brazo(x, y, z), antebrazo(x, y, z), manos)
    let d = unir(p.torso(x, y, z), piernas, 0.03 * H)
    d = unir(d, brazos, 0.04 * H)
    d = unir(d, cuello(x, y, z), 0.03 * H)
    return y > 0.8 * H ? unir(d, unir(craneo(x, y, z), cara(x, y, z), 0.03 * H), 0.02 * H) : d
  }
  return p
}

export function volumen(p) {
  const paso = p.H / 45
  let v = 0
  for (let x = paso / 2; x < 0.4 * p.H; x += paso)
    for (let y = paso / 2; y < 1.02 * p.H; y += paso)
      for (let z = -0.25 * p.H; z < 0.25 * p.H; z += paso)
        v += Math.min(1, Math.max(0, 0.5 - p.cuerpo(x, y, z) / paso))
  return 2 * v * paso ** 3
}

// Busca lo ancho que tiene que ser para que, con esa altura, pese eso
export function crearCuerpo({ altura, peso, forma = 0 }) {
  const H = altura / 100
  let g = 1
  for (let i = 0; i < 4; i++) {
    g *= (peso / (volumen(formaCuerpo(H, forma, g)) * DENSIDAD)) ** 0.6
    g = Math.min(2.2, Math.max(0.6, g))
  }
  return formaCuerpo(H, forma, g)
}

// ---------- Ropa ----------

// De 0 a 1 segun y va de a hasta b
const paso01 = (y, a, b) => Math.min(1, Math.max(0, (y - a) / (b - a)))

// Ondas suaves para que la tela no parezca plastico
function arrugas(x, y, z, H) {
  const u = y / H, v = x / H, w = z / H
  return Math.sin(52 * u + 6 * Math.sin(17 * v + 11 * w)) * Math.sin(31 * v - 23 * w + 9 * u) * H
}

// Partes de arriba. manga: 0 sin, 1 hasta la muñeca. bajo: por donde acaba. gordo: separacion del cuerpo.
// recto: 0 sigue la cintura, 1 cae recta. abierta: se ve lo de debajo
const ARRIBA = {
  camiseta: { manga: 0.38, bajo: 0.482, gordo: 0.008, recto: 0.8 },
  camiseta_larga: { manga: 1, bajo: 0.482, gordo: 0.008, recto: 0.8 },
  polo: { manga: 0.36, bajo: 0.485, gordo: 0.008, recto: 0.8, cuello: true, botones: [0.79, 0.76] },
  camisa: { manga: 1, bajo: 0.478, gordo: 0.009, recto: 0.7, cuello: true, botones: [0.79, 0.745, 0.7, 0.655, 0.61, 0.565, 0.52] },
  top_deporte: { manga: 0.3, bajo: 0.485, gordo: 0.008, recto: 0.7 },
  sudadera: { manga: 1, bajo: 0.472, gordo: 0.019, recto: 1, capucha: true, bolsillo: true, puños: true },
  jersey: { manga: 1, bajo: 0.476, gordo: 0.016, recto: 0.8, puños: true },
  chaqueta_chandal: { manga: 1, bajo: 0.474, gordo: 0.016, recto: 0.8, puños: true, cuello: true, cremallera: true },
  chaqueta: { manga: 1, bajo: 0.468, gordo: 0.024, recto: 0.8, cuello: true, abierta: 0.02 },
  americana: { manga: 1, bajo: 0.435, gordo: 0.023, recto: 1, cuello: true, abierta: 0.012, botones: [0.6, 0.555] },
  abrigo: { manga: 1, bajo: 0.36, gordo: 0.028, recto: 0.9, cuello: true, abierta: 0.02 },
  chubasquero: { manga: 1, bajo: 0.425, gordo: 0.027, recto: 1, capucha: true, cremallera: true }
}

// Partes de abajo. pernera: lo que se separa en el bajo
const ABAJO = {
  vaquero: { bajo: 0.04, gordo: 0.007, pernera: 0.012 },
  pantalon: { bajo: 0.045, gordo: 0.008, pernera: 0.013 },
  pantalon_vestir: { bajo: 0.035, gordo: 0.008, pernera: 0.016 },
  chandal: { bajo: 0.055, gordo: 0.012, pernera: 0.01 },
  pantalon_corto: { bajo: 0.31, gordo: 0.011, pernera: 0.02 }
}

const FALDAS = {
  falda_corta: { bajo: 0.375, vuelo: 0.03 },
  falda_larga: { bajo: 0.12, vuelo: 0.055 },
  vestido: { bajo: 0.33, vuelo: 0.045 }
}

const CALZADO = {
  zapatillas: { suela: 0.013, claro: true },
  zapatillas_deporte: { suela: 0.017, claro: true },
  zapatos: { suela: 0.008 },
  botas: { suela: 0.014, caña: 0.17 },
  sandalias: { suela: 0.01, tiras: true }
}

const mezclar = (a, b, t) => a + (b - a) * t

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
    const extra = g + abajo * 0.007 * H
    return [f * H, mezclar(a, Math.max(a, pecho[0]), cae) + extra, mezclar(b, Math.max(b, pecho[1]), cae) + extra, mezclar(c, Math.max(c, pecho[2]), cae) - (f < 0.6 ? 0.004 * H : 0)]
  }))
  const gluteo = huevo(...p.gluteo.slice(0, 3), ...[0, 0, 0].map(() => p.gluteo[3] + g + 0.004 * H))
  const busto = p.pecho && huevo(...p.pecho.slice(0, 3), ...[0, 0, 0].map(() => p.pecho[3] + g))

  // La manga acaba en un corte recto, perpendicular al brazo
  const corta = o.manga <= 0.5
  const t = corta ? o.manga * 2 : (o.manga - 0.5) * 2
  const [de, a] = corta ? [hombro, codo] : [codo, muneca]
  const fin = de.map((v, i) => mezclar(v, a[i], t))
  const largo = Math.hypot(a[0] - de[0], a[1] - de[1], a[2] - de[2])
  const dir = [0, 1, 2].map(i => (a[i] - de[i]) / largo)
  const holgura = corta ? 0.009 * H : 0.003 * H
  const manga1 = tubo(hombro, codo, g * 0.85, g * 0.7 + holgura)
  const manga2 = tubo(codo, muneca, g * 0.7 + holgura, g * 0.25 + 0.005 * H)

  const cuello = tubo([p.cuello[0][0], p.cuello[0][1], p.cuello[0][2], p.cuello[0][3]], p.cuello[1], 0.006 * H + g * 0.5)
  const abierta = o.abierta && o.abierta * H
  const K = 0.014 * H

  return (x, y, z) => {
    x = Math.abs(x)
    let d = unir(funda(x, y, z), gluteo(x, y, z), 0.05 * H)
    if (busto) d = unir(d, busto(x, y, z), 0.04 * H)
    let m = manga1(x, y, z)
    if (!corta) m = Math.min(m, manga2(x, y, z))
    m = cortar(m, (x - fin[0]) * dir[0] + (y - fin[1]) * dir[1] + (z - fin[2]) * dir[2], K)
    d = unir(d, m, 0.036 * H)
    if (o.bolsillo && z > 0) d -= 0.0055 * H * paso01(Math.min(y / H - 0.505, 0.59 - y / H, 0.078 - x / H - Math.max(0, y / H - 0.545) * 0.7), 0, 0.012)
    if (o.puños) d += 0.006 * H * (1 - paso01(y / H, o.bajo + 0.015, o.bajo + 0.04)) * (1 - paso01(x, hombro[0], codo[0])) // el elastico de abajo
    d += arrugas(x, y, z, H) * (0.0017 - 0.001 * paso01(y / H, 0.55, 0.75))
    d = cortar(d, o.bajo * H - y, K)
    // El hueco del cuello, mas bajo por delante
    d = cortar(d, -Math.max(cuello(x, y, z), (0.838 - (o.abierta ? 0.02 : 0)) * H - y - z * 0.35), K)
    if (abierta && z > 0) d = cortar(d, abierta + Math.max(0, y - 0.62 * H) * 0.17 - x, K)
    return d
  }
}

function parteCuello(p, o) {
  const H = p.H
  const eje = tubo([0, 0.81 * H, -0.008 * H, p.cuello[0][3]], p.cuello[1], 0.007 * H + o.gordo * 0.45 * H)
  const [de, a] = [0.822 * H, (0.862 + o.gordo * 0.25) * H]
  return (x, y, z) => {
    x = Math.abs(x)
    const alto = y + z * 0.3
    const d = Math.max(Math.abs(eje(x, y, z)) - 0.0045 * H, de - alto, alto - a)
    return z > 0 ? Math.max(d, 0.004 * H + (y - 0.82 * H) * 0.55 - x) : d // abierto por delante
  }
}

function parteCapucha(p, o) {
  const H = p.H
  const r = p.cuello[0][3] + (0.016 + o.gordo * 0.5) * H
  return (x, y, z) => {
    // Un rosco alrededor del cuello, mas gordo por detras
    const atras = Math.max(0, Math.min(1, (0.03 * H - z) / (0.08 * H)))
    const py = y - (0.838 + 0.004 * atras) * H + (z + 0.01 * H) * 0.3
    const pr = Math.hypot(x, (z + 0.012 * H) * 0.92) - r
    return Math.hypot(pr, py * 0.8) - (0.009 + 0.015 * atras) * H
  }
}

function parteAbajo(p, o) {
  const H = p.H
  const g = o.gordo * H
  const arriba = 0.006 * H // en la cadera va ceñido, para caber debajo de lo de arriba
  const cintura = 0.605 * H
  const base = columna(p.tronco)
  // Baja un poco mas que el cuerpo para tapar la entrepierna
  const funda = columna([0.435, 0.505, 0.56, 0.62].map(f => { const [a, b, c] = base.medidas(f * H); return [f * H, a + arriba, b + arriba, c] }))
  const gluteo = huevo(...p.gluteo.slice(0, 3), ...[0, 0, 0].map(() => p.gluteo[3] + arriba))
  const muslo = tubo(p.cadera, p.rodilla, arriba, g + o.pernera * 0.7 * H)
  const pierna = tubo(p.rodilla, p.tobillo, g + o.pernera * 0.7 * H, g + o.pernera * H)
  return (x, y, z) => {
    x = Math.abs(x)
    let d = unir(funda(x, y, z), gluteo(x, y, z), 0.05 * H)
    d = unir(d, Math.min(muslo(x, y, z), pierna(x, y, z)), 0.025 * H) + arrugas(x, y, z, H) * (0.0018 - 0.001 * paso01(y / H, 0.2, 0.45))
    return cortar(Math.max(d, y - cintura), o.bajo * H - y, 0.014 * H)
  }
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
  const muslo = tubo(p.cadera, p.rodilla, g)
  return (x, y, z) => {
    // Pliegues: mas hondos cuanto mas abajo
    const n = Math.max(0, 0.5 - y / H) * 0.05 * H
    const d = funda(x, y, z) + Math.cos(Math.atan2(x, z) * 14) * n * 0.5
    const cadera = unir(p.torso(Math.abs(x), y, z) - g, muslo(Math.abs(x), y, z), 0.03 * H)
    return cortar(Math.max(unir(d, Math.max(cadera, 0.42 * H - y), 0.02 * H), y - 0.605 * H), o.bajo * H - y, 0.012 * H)
  }
}

function parteZapato(p, o) {
  const H = p.H
  const { talon, punta, tobillo, empeine } = p
  const g = 0.0065 * H
  const pie = tubo(talon, punta, g)
  const arriba = tubo(tobillo, empeine, g)
  const caña = o.caña && tubo(tobillo, p.gemelo, g * 1.3, g * 0.9)
  const tapa = (o.caña ?? 0.052) * H
  return (x, y, z) => {
    x = Math.abs(x)
    let d = unir(pie(x, y, z), arriba(x, y, z), 0.022 * H)
    if (caña) d = unir(d, caña(x, y, z), 0.015 * H)
    d = Math.max(d, y - tapa - (o.caña ? 0 : Math.max(0, -z) * 0.25), 0.004 * H - y)
    if (o.tiras) d = Math.max(d, Math.min(Math.abs(z - 0.062 * H) - 0.011 * H, Math.abs(z - 0.005 * H) - 0.008 * H))
    return d
  }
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
 * tono: 'tela', 'clara' y 'oscura' (suelas, botones), segun el color de la prenda
 */
export function vestir(p, tipo) {
  const H = p.H
  const lado = p.muneca[0] + 0.09 * H
  const caja = (y0, y1, x = lado, z = 0.26) => [x, y0 * H, y1 * H, z * H]
  const piezas = []
  const o = ARRIBA[tipo]
  if (o) {
    const f = parteArriba(p, o)
    piezas.push({ f, caja: caja(o.bajo - 0.02, 0.87), tono: 'tela' })
    if (o.cuello) piezas.push({ f: parteCuello(p, o), caja: caja(0.79, 0.9, 0.11 * H, 0.12), tono: 'tela', fino: true })
    if (o.capucha) piezas.push({ f: parteCapucha(p, o), caja: caja(0.78, 0.92, 0.18 * H, 0.18), tono: 'tela' })
    const borde = o.abierta ? (o.abierta + 0.012) * H : 0
    if (o.botones) piezas.push({ bolas: o.botones.map(y => [borde, y * H, delante(f, y * H, H, borde)]).filter(b => b[2] !== null), radio: 0.0032 * H, tono: 'contraste' })
    if (o.cremallera) {
      const linea = []
      for (let y = o.bajo + 0.006; y < 0.815; y += 0.012) { const z = delante(f, y * H, H); if (z !== null) linea.push([0, y * H, z]) }
      piezas.push({ linea, radio: 0.0024 * H, tono: 'contraste' })
    }
  }
  if (ABAJO[tipo]) piezas.push({ f: parteAbajo(p, ABAJO[tipo]), caja: caja(ABAJO[tipo].bajo - 0.02, 0.63, 0.2 * H * Math.max(1, p.cadera[3] / (0.05 * H)), 0.24), tono: 'tela' })
  if (FALDAS[tipo]) piezas.push({ f: parteFalda(p, FALDAS[tipo]), caja: caja(FALDAS[tipo].bajo - 0.02, 0.63, p.tronco[1][1] + 0.12 * H, 0.26), tono: 'tela' })
  if (tipo === 'vestido') piezas.push({ f: parteArriba(p, { manga: 0.22, bajo: 0.585, gordo: 0.009, recto: 0 }), caja: caja(0.57, 0.87), tono: 'tela' })
  const c = CALZADO[tipo]
  if (c) {
    const x = p.tobillo[0] + 0.07 * H
    piezas.push({ f: parteZapato(p, c), caja: caja(-0.01, (c.caña ?? 0.07) + 0.02, x, 0.14), tono: 'tela', fino: true })
    piezas.push({ f: parteSuela(p, c), caja: caja(-0.012, 0.03, x, 0.14), tono: c.claro ? 'clara' : 'oscura', fino: true })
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
