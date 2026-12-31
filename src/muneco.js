// La ropa del muñeco: la forma de cada prenda se calcula, no hay modelos hechos.
// Todo son funciones f(x, y, z) que dicen a que distancia esta un punto de la superficie (negativo: dentro).
// La ropa es el cuerpo de la persona (ver humano.js y molde.js) un poco mas gordo y cortado por donde toca, asi que sirve para cualquier medida.
// Metros, y hacia arriba, z hacia delante. Las dos mitades son iguales: se calcula solo la de x positiva
import { CAE, leerRejilla } from './molde.js'

// ---------- Piezas basicas ----------

// Une dos formas sin que se note la junta
function unir(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0)
  return Math.min(a, b) - (h * h) / (4 * k)
}

// La tela va de lado a lado: no se mete en los huecos del centro del cuerpo. cuanto: de 0 a 1
const tensa = (x, H, cuanto = 1) => -unir(-Math.abs(x), -0.036 * H * cuanto, 0.03 * H * cuanto + 1e-6)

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

// En la axila el brazo se funde con el tronco; por debajo van separados, y encima del hombro casi tambien, que si no se abomba
const juntaBrazo = (y, abajo, arriba) => abajo + (arriba - abajo) * paso01(y, 0.72, 0.77) * (1 - 0.85 * paso01(y, 0.775, 0.81))

/** Lo que hace falta para pintar la tela: lo cerca que esta cada punto del bajo y de las costuras, y lo metido que esta en un hueco */
export function marcar(f, H, m) {
  const n = m.puntos.length / 3
  m.marcas = new Float32Array(n * 4)
  m.hueco = new Float32Array(n)
  m.foto = new Float32Array(n * 4)
  m.brazo = new Float32Array(n * 3)
  m.deBrazo = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const x = m.puntos[i * 3], y = m.puntos[i * 3 + 1], z = m.puntos[i * 3 + 2]
    const a = m.normales[i * 3], b = m.normales[i * 3 + 1], c = m.normales[i * 3 + 2]
    m.marcas.set(f.marcas ? f.marcas(x, y, z) : [LEJOS, LEJOS, -LEJOS, 0], i * 4)
    m.foto.set(f.foto ? f.foto(x, y, z) : [x / H, z / H, y / H, 3], i * 4)
    if (f.brazo) m.brazo.set(f.brazo(x, y, z), i * 3)
    if (f.deBrazo) m.deBrazo[i] = f.deBrazo(x, y, z)
    let tapado = 0
    for (const d of [0.018 * H, 0.05 * H]) tapado += Math.max(0, 1 - f(x + a * d, y + b * d, z + c * d) / d)
    m.hueco[i] = 1 - 0.42 * Math.min(2, tapado)
  }
}

const ENTREPIERNA = 0.452 // la de las plantillas

/**
 * La postura: de frente y tieso parece un maniqui. Carga el peso en una pierna, con la cadera hacia un lado y los hombros
 * hacia el otro, dobla un poco los brazos, adelanta el pie libre y gira la cabeza. Tambien devuelve cada altura a la de la
 * persona (ver molde.js). Cambia los puntos ya calculados, los mismos en cuerpo y ropa.
 * deBrazo: cuanto es de brazo cada punto, de 0 a 1 (lo que no lo es no se mueve al doblarlo)
 */
export function posar({ H, alturas, codo }, puntos, normales, deBrazo) {
  const suave = (v, a, b) => { const t = paso01(v, a, b); return t * t * (3 - 2 * t) }
  const alturaDe = u => {
    const i = limitar(((u + 0.05) / 1.2) * 1024, 0, 1023.99), n = Math.floor(i)
    return alturas[n] + (alturas[n + 1] - alturas[n]) * (i - n)
  }
  const mover = (x, y, z, brazo) => {
    const u = y / H
    const libre = suave(-x / H, -0.012, 0.03) * suave(u, 0.56, 0.4) // la pierna que no carga
    // El antebrazo se dobla hacia delante, un brazo mas que el otro
    const baja = Math.max(0, (codo[1] - y) / H + 0.012)
    const dobla = (baja * baja) / (baja + 0.03)
    z += brazo * H * (x > 0 ? 0.1 : 0.26) * dobla
    x += brazo * H * Math.sign(x) * 0.12 * dobla // y se separa un poco, para que la mano no se meta en la ropa
    const alto = u - 0.862
    const caida = 0.05 * suave(u, 0.3, 0.5) * suave(u, 0.68, 0.56) - 0.04 * suave(u, 0.66, 0.79) * suave(u, 0.88, 0.82) // cadera y hombros
    const ladea = 0.05 * suave(u, 0.85, 0.9)
    const giro = 0.1 * suave(u, 0.5, 0.8) - 0.24 * suave(u, 0.835, 0.9) - 0.04 * suave(u, 0.3, 0.5)
    const c = Math.cos(giro), s = Math.sin(giro)
    const rodilla = Math.sin(Math.PI * paso01(u, 0.04, 0.5)) ** 2 * suave(-x / H, -0.01, 0.03)
    const vaiven = 0.014 * Math.sin(Math.PI * paso01(u, 0.03, 0.86)) ** 1.5
    return [
      (x + ladea * alto * H) * c + z * s + H * (vaiven - 0.008 * libre * suave(u, 0.45, 0.05)),
      H * alturaDe(u) + caida * Math.max(-0.12 * H, Math.min(0.12 * H, x)) * (1 - 0.7 * brazo * suave(u, 0.7, 0.6)) - ladea * x,
      z * c - x * s + H * (0.02 * rodilla + 0.03 * libre * suave(u, 0.45, 0.05))
    ]
  }
  const e = 0.001 * H
  for (let i = 0; i < puntos.length; i += 3) {
    const x = puntos[i], y = puntos[i + 1], z = puntos[i + 2]
    const brazo = deBrazo?.[i / 3] ?? 0
    const q = mover(x, y, z, brazo)
    if (normales) {
      const a = mover(x + e, y, z, brazo), b = mover(x, y + e, z, brazo), c = mover(x, y, z + e, brazo)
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

/** Las distancias al cuerpo, a partir del molde (ver crearMolde) */
export function crearCuerpo(molde) {
  const p = { ...molde }
  p.torso = leerRejilla(p.rejillas.torso) // sin brazos ni cabeza
  p.brazo = leerRejilla(p.rejillas.brazo)
  return p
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
  vaquero: { bajo: 0.032, gordo: 0.0045, pernera: 0.007, arruga: 1.2 },
  pantalon: { bajo: 0.035, gordo: 0.0055, pernera: 0.008, arruga: 0.9 },
  pantalon_vestir: { bajo: 0.028, gordo: 0.0065, pernera: 0.012, raya: true, arruga: 0.4 },
  chandal: { bajo: 0.05, gordo: 0.01, pernera: 0.007, puños: true, arruga: 1.2 },
  pantalon_corto: { bajo: 0.31, gordo: 0.009, pernera: 0.016, arruga: 0.8 }
}

const FALDAS = {
  falda_corta: { bajo: 0.375, vuelo: 0.03, arruga: 0.3 },
  falda_larga: { bajo: 0.12, vuelo: 0.055, arruga: 0.4 },
  vestido: { bajo: 0.33, vuelo: 0.045, gordo: 0.011, arruga: 0.6, arribaFoto: 0.815 }
}

// punta: lo que sobra por delante de los dedos. cuña: lo que sube la suela hacia el talon. tacon: lo alto del hueco de delante del tacon
const CALZADO = {
  zapatillas: { suela: 0.0165, claro: true, cordones: 'clara', punta: 0.008 },
  zapatillas_deporte: { suela: 0.0165, cuña: 0.008, claro: true, cordones: 'clara', punta: 0.009, puntera: true },
  zapatos: { suela: 0.0115, fino: true, cordones: 'oscura', punta: 0.017, puntera: true, tacon: 0.0068 },
  botas: { suela: 0.0155, caña: 0.17, punta: 0.01, puntera: true, tacon: 0.0085 },
  sandalias: { suela: 0.01, tiras: true }
}

const VESTIDO = { manga: 0.22, bajo: 0.44, sinBajo: true, gordo: 0.009, recto: 0, arruga: 0.6 } // la parte de arriba; desde la cintura se va volviendo falda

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
  return { ...o, bajo: estirar(CINTURA, o.bajo, largo, 0.86, tipo === 'vestido' ? 1.7 : 1.15), vuelo: o.vuelo + [-0.6 * o.vuelo, 0, 0.035][ajuste + 1] }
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
    if (d.capucha) o.deCapucha = parteCapucha(p, { ...d, tapada: true })
    gordo = Math.max(d.gordo, gordo) + 0.009
    o.recto = Math.max(o.recto, d.recto)
  }
  o.gordo = Math.max(o.gordo, gordo)
  o.suelto = capas > 0 // el elastico no aprieta lo que lleva debajo
  // Con las formas de la plantilla ya cabe. Con otras (una camiseta ceñida o larga, un pantalon ancho) se apoya en lo de abajo
  if (abajo && abajo.tipo !== 'vestido' && [prendaDe, ...debajo].some(q => q.largo || q.ajuste)) {
    const f = abajoDe(abajo) ? parteAbajo(p, abajoDe(abajo)) : parteFalda(p, faldaDe(abajo))
    o.apoyo = (x, y, z) => f(x, y, z) - (0.005 + 0.006 * capas) * p.H
  }
  return o
}

// Que punto del patron de la foto (ver estampado.js) le toca a cada punto de la prenda. Devuelve [x, z, altura, modo].
// Modo 0: se envuelve alrededor del tronco. 1: igual, pero con mangas. 2: perneras, con x ya calculada. 3: tela sin dibujo. 4: solo el color
const enElPatron = (funda, bajo, arriba, H, modo) => (x, y, z) => {
  const [a, b, c] = funda.medidas(y)
  return [x / a, (z - c) / b, (y / H - bajo) / (arriba - bajo), modo]
}

const soloColor = { foto: () => [0, 0, 0, 4] }

const conPie = o => o.cuello && o.cuello !== 'redondo'
const MUESCA = 0.768 // la altura donde se juntan el cuello y la solapa
const doblezCuello = o => ({ camisa: 0.86, vuelto: 0.856, alto: 0.866 })[o.cuello] // lo alto que llega

// El hueco por donde sale el cuello: un tubo ovalado que se inclina con el. 0 en el canto de la tela y negativo dentro
function hoyoCuello(p, o) {
  const [a0, b0, y0, z0] = p.nuca
  const mas = (o.capucha ? 0.019 : o.solapa ? 0.0105 : o.cuello === 'redondo' ? 0.0135 : o.cuello === 'alto' ? 0.0085 : 0.004) * p.H + o.gordo * 0.35 * p.H
  const redondo = o.cuello === 'redondo' ? 1 : 0
  const a = a0 + mas + redondo * 0.002 * p.H, b = b0 + mas + redondo * 0.016 * p.H
  // Por detras la nuca sube casi recta. Un cuello con pie la sigue de cerca; en los demas, ahi el borde lo pone la altura
  let atras = b * 1.4
  if (conPie(o)) {
    atras = b0
    while (atras < b0 * 2 && p.torso(0, 0.845 * p.H, z0 + 0.22 * (0.845 * p.H - y0) - atras) < 0) atras += 0.001 * p.H
    atras += mas
  }
  return (x, y, z) => {
    const dz = z - z0 - 0.22 * (y - y0)
    const fondo = dz < 0 ? atras : b
    const px = x / a, pz = dz / fondo
    const k = Math.sqrt(px * px + pz * pz)
    const d = k < 1e-4 ? -b : (k * (k - 1)) / Math.sqrt((px * px) / (a * a) + (pz * pz) / (fondo * fondo))
    return cortar(d, mezclar(0.84, 0.76, paso01(dz / p.H, -0.02, 0.02)) * p.H - y, 0.022 * p.H)
  }
}

// Por delante el hueco corta el pecho muy de lado: lo que en el tubo es 1 cm, por encima de la tela son casi 3
const alBies = (p, z) => 1 - 0.62 * paso01((z - p.nuca[3]) / p.H, 0, 0.05)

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

  // Las que pasan de la cadera tapan tambien el principio de la pernera
  const muslo = !o.sinBajo && o.bajo < 0.5 && tubo(p.cadera, p.rodilla, g + 0.003 * H, g + 0.026 * H)

  // La manga acaba en un corte recto, perpendicular al brazo
  const corta = o.manga <= 0.5
  const t = corta ? o.manga * 2 : (o.manga - 0.5) * 2
  const [de, a] = corta ? [hombro, codo] : [codo, muneca]
  const fin = de.map((v, i) => mezclar(v, a[i], t))
  const largo = Math.hypot(a[0] - de[0], a[1] - de[1], a[2] - de[2])
  const dir = [0, 1, 2].map(i => (a[i] - de[i]) / largo)
  const holgura = corta ? 0.007 * H : 0.005 * H
  // En el hombro no puede ser mas gorda que lo que hay de la articulacion a la piel, o haria hombreras
  const enHombro = [...hombro.slice(0, 3), Math.min(hombro[3], Math.max(-p.torso(...hombro), -p.brazo(...hombro)))]
  const ancha = g * (o.suelto ? 0.45 : 0.7) // la manga de debajo no se dibuja (ver taller.js), asi que no hace falta mas sitio
  // En el codo, donde se juntan los dos tubos, se funden: si no, saldria un anillo
  const enCodo = corta ? codo : [...codo.slice(0, 3), codo[3] - 0.0055 * H]
  const manga1 = tubo(enHombro, enCodo, g * 0.85, ancha + holgura)
  const manga2 = tubo(enCodo, muneca, ancha + holgura, g * (o.suelto ? 0.5 : 0.2) + 0.0025 * H)
  const alFinal = (x, y, z) => (fin[0] - x) * dir[0] + (fin[1] - y) * dir[1] + (fin[2] - z) * dir[2]
  const porElBrazo = y => (y > codo[1] ? (0.5 * (hombro[1] - y)) / (hombro[1] - codo[1]) : 0.5 + (0.5 * (codo[1] - y)) / (codo[1] - fin[1]))

  const hoyo = hoyoCuello(p, o)
  // Por arriba no queda nada, sea ancho o estrecho el cuello
  const hueco = (x, y, z) => Math.max(Math.min(hoyo(x, y, z), ((conPie(o) ? doblezCuello(o) - 0.004 : 0.855) * H - y - CAE * z) * 1.5), (0.79 * H - y) * 1.5)
  const K = 0.004 * H, redondo = o.cuello === 'redondo'
  // Por donde se abre: arriba en pico si lleva solapa, y abajo un poco
  const apertura = y => o.abierta * H + (o.solapa ? Math.max(y * 0.24 - o.cierre * 0.24 * H, o.abierta ? 0 : 0.063 * H - y * 0.12) : Math.max(0, y - 0.62 * H) * 0.17)

  // Una americana o un abrigo llevan hombrera: del cuello al hombro van rectos, y la manga cae desde ahi
  const relleno = o.solapa && tubo([0.055 * H, 0.822 * H, hombro[2], 0.018 * H], [hombro[0] - 0.002 * H, 0.786 * H, hombro[2], 0.016 * H], g * 0.6)
  const hombrera = (d, x, y, z) => (relleno && y > 0.7 * H ? unir(d, relleno(x, y, z), 0.02 * H) : d)

  const cuelga = o.bajo < 0.45 && !o.falda // lo largo cae recto desde la cadera, no se mete por debajo de ella
  const tronco = (x, y, z) => {
    // Por debajo de la cintura, sitio para lo que se lleva abajo
    const piel = p.torso(tensa(x, H), cuelga ? Math.max(y, 0.48 * H) : y, z) - (o.sinBajo ? g : mezclar(Math.max(g, 0.0125 * H), g, paso01(y / H, 0.6, 0.66)))
    let d = unir(funda(x, y, z), cuelga ? piel : Math.max(piel + Math.max(0, 0.48 * H - y) * 0.6, 0.42 * H - y), 0.01 * H)
    // Se va despegando antes de la cinturilla, o se notaria como un escalon
    if (o.apoyo && y < CINTURA * H) d = mezclar(unir(d, o.apoyo(x, y, z), 0.03 * H), d, paso01(y / H, 0.55, CINTURA))
    if (muslo && y < 0.64 * H) d = unir(d, muslo(x, y, z), 0.03 * H)
    return hombrera(d, x, y, z)
  }
  const manga = (x, y, z) => {
    const piel = p.brazo(x, y, z) - Math.max(0.005 * H, ancha * (corta || o.suelto ? 1 : 1 - 0.75 * paso01(porElBrazo(y), 0.55, 0.9))) // hacia el puño, ceñida
    if (corta) return unir(manga1(x, y, z), piel, 0.006 * H)
    return hombrera(unir(unir(manga1(x, y, z), manga2(x, y, z), 0.016 * H), piel, 0.006 * H), x, y, z) + (o.puños && !o.suelto ? 0.0035 * H * paso01(porElBrazo(y), 0.9, 0.95) : 0) // el elastico aprieta
  }
  // Sin mangas se corta por la sisa, que por debajo de la axila ya no toca el tronco
  const sisa = y => hombro[0] * 0.9 + Math.max(0, 0.765 * H - y) * 1.5
  const f = (lado, y, z) => {
    const x = Math.abs(lado)
    let d = tronco(x, y, z)
    if (o.puños && !o.suelto) d += 0.004 * H * (1 - paso01(y / H, o.bajo + 0.022, o.bajo + 0.045)) // el elastico de abajo
    d = cortar(d, o.bajo * H - y, K)
    if (!o.manga) d = cortar(d, x - sisa(y), K)
    else d = unir(d, cortar(manga(x, y, z), -alFinal(x, y, z), K), juntaBrazo(y / H, 0.01, 0.034) * H)
    d = cortar(d, (redondo ? (0.0065 * alBies(p, z) - 0.0019) * H : 0) - hueco(x, y, z), redondo ? K / 4 : K) // el canto, tapado por la tira del cuello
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
    // La costura de la manga: arriba, la sisa; por debajo de la axila, justo donde se juntan manga y tronco
    const enTronco = o.manga ? costado(x, y, z, tela(x, y, z)) : tronco(x, y, z)
    const costura = !o.manga || alFinal(x, y, z) < -0.004 * H ? LEJOS : mezclar(enTronco - manga(x, y, z), x - hombro[0] * 0.965, paso01(y / H, 0.745, 0.785))
    const esManga = o.manga > 0 && costura > 0 && costura < LEJOS && -alFinal(x, y, z) < enTronco // pasado el puño ya no hay manga
    const borde = Math.min(esManga ? alFinal(x, y, z) : o.sinBajo ? H : y - o.bajo * H, o.manga ? H : sisa(y) - x, hueco(x, y, z) / alBies(p, z) + (o.solapa || o.capucha || conPie(o) ? H : o.puños ? 0.02 * H : 0))
    let capa = -1
    if (z > 0 && !esManga) {
      if (o.tapeta !== undefined) capa = Math.max(capa, Math.min(0.0105 * H - x, y - o.tapeta * H))
      if (enBolsillo) capa = Math.max(capa, enBolsillo(lado, y))
      if (o.solapa) { // en pico hacia arriba, hasta el cuello
        const u = paso01(y / H, o.cierre, 0.765)
        capa = Math.max(capa, Math.min(apertura(y) + o.solapa * H * u - x, y - (o.cierre - 0.002) * H, MUESCA * H - y))
      }
    }
    return [borde, costura, capa, esManga ? Math.min(1, Math.max(0.02, porElBrazo(y))) : 0]
  }
  f.tronco = tronco
  // Para la tela (ver caida.js): la prenda sin cortar, por donde se corta (positivo: fuera) y lo suelto que va cada punto
  // Por debajo de la axila la manga y el costado son dos telas, aunque se toquen: el costado se aparta hasta la piel (o hasta el pantalon), y si aun asi no caben ceden las dos
  const abajoDelBrazo = y => paso01(y / H, 0.745, 0.715)
  const raja = (o.tapada ? 0.017 : o.suelto ? 0.007 : 0.011) * H
  const tela = (x, y, z) => Math.max(manga(x, y, z), -alFinal(x, y, z) - 0.02 * H)
  const costado = (x, y, z, m) => {
    const d = tronco(x, y, z), abajo = abajoDelBrazo(y), pasa = -alFinal(x, y, z)
    if (pasa > 0) m = manga(x - dir[0] * pasa, y - dir[1] * pasa, z - dir[2] * pasa) + 0.35 * pasa // pasado el puño vuelve a su sitio poco a poco
    if (o.tapada && corta) m = Math.min(m, manga1(x, y, z), manga2(x, y, z)) // la de encima se aparta de todo el brazo, y esta con ella
    return abajo ? cortar(d, Math.min(raja - m - (1 - abajo) * 0.05 * H, p.torso(x, y, z) - mezclar(0.0125, 0.006, paso01(y / H, 0.6, 0.66)) * H), 0.012 * H) : d
  }
  const enManga = (x, y, z) => { if (!o.manga) return false; const m = tela(x, y, z); return m < costado(x, y, z, m) }
  f.entera = (lado, y, z) => {
    const x = Math.abs(lado)
    if (!o.manga) return o.tapada ? costado(x, y, z, LEJOS) : tronco(x, y, z)
    const m = tela(x, y, z), d = costado(x, y, z, m), abajo = abajoDelBrazo(y)
    return Math.max(unir(d, m, juntaBrazo(y / H, 0.007, 0.034) * H), abajo ? (raja * abajo - Math.abs(d - m)) / 2 : -LEJOS)
  }
  f.corte = (lado, y, z) => {
    const x = Math.abs(lado)
    let c = Math.max((redondo ? (0.0065 * alBies(p, z) - 0.0019) * H : 0) - hueco(x, y, z), enManga(x, y, z) ? -alFinal(x, y, z) : o.bajo * H - y)
    if (!o.manga) c = Math.max(c, x - sisa(y))
    if (o.abierta !== undefined && z > 0) c = Math.max(c, apertura(y) - x)
    return c
  }
  f.suelto = (lado, y, z) => {
    const x = Math.abs(lado), cuello = paso01(hueco(x, y, z) / alBies(p, z), 0.014 * H, 0.04 * H) // el cuello va cosido
    if (enManga(x, y, z)) return Math.min(cuello, corta ? 1 : paso01(alFinal(x, y, z), 0.02 * H, 0.1 * H)) // el puño agarra la muñeca
    return Math.min(cuello, o.puños && !o.suelto ? paso01(y - o.bajo * H, 0.032 * H, 0.1 * H) : 1)
  }
  // Una manga larga se estrecha hacia el puño, o la tela que baja se amontonaria encima
  f.sobra = (lado, y, z) => (enManga(Math.abs(lado), y, z) ? [mezclar(1, corta ? 0.96 : mezclar(0.93, o.suelto ? 0.85 : 0.75, paso01(porElBrazo(y), 0.5, 0.9)), paso01(y / H, 0.79, 0.72)), corta ? 1 : 0.985] : null)
  f.hasta = o.manga ? Math.min(o.bajo, fin[1] / H - 0.02) : o.bajo // en una corta, las mangas bajan mas
  f.manga = (lado, y, z) => (o.manga ? Math.max(manga(Math.abs(lado), y, z), -alFinal(Math.abs(lado), y, z)) : LEJOS)
  f.deBrazo = (lado, y, z) => {
    const x = Math.abs(lado)
    return o.manga ? paso01(costado(x, y, z, tela(x, y, z)) - manga(x, y, z), -0.012 * H, 0.012 * H) * paso01(alFinal(x, y, z), -0.02 * H, -0.006 * H) : 0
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
function parteCuello(p, o, tronco) {
  const H = p.H
  const hoyo = hoyoCuello(p, o)
  const raya = (r, h, [r1, h1], [r2, h2]) => {
    const dr = r2 - r1, dh = h2 - h1
    const t = Math.min(1, Math.max(0, ((r - r1) * dr + (h - h1) * dh) / (dr * dr + dh * dh)))
    return Math.hypot(r - r1 - dr * t, h - h1 - dh * t)
  }
  return (x, y, z) => {
    x = Math.abs(x)
    const h = y + z * CAE // mas alto por detras
    const r = hoyo(x, y, z)
    if (o.cuello === 'redondo') { // una tira de canale que sigue el canto de la tela
      const lejos = r / alBies(p, z), ancho = Math.max(lejos - 0.0085 * H, -0.0035 * H - lejos), grueso = Math.abs(tronco(x, y, z)) - 0.0004 * H
      return 0.6 * Math.max(Math.hypot(Math.max(0, ancho), Math.max(0, grueso)) + Math.min(0, Math.max(ancho, grueso)) - 0.002 * H, h - 0.852 * H) // 0.6: lejos crece mas que la distancia, y malla se saltaria trozos
    }
    const d = raya(r, h, [0.002 * H, 0.81 * H], [0, doblezCuello(o) * H]) - 0.0042 * H // alto
    return z > 0 ? cortar(d, (o.abierta ? 0.012 : 0.003) * H + Math.max(0, h - 0.83 * H) * 0.35 - x, 0.003 * H) : d
  }
}

/**
 * El cuello de una camisa o de una americana, en dos laminas de tela: el pie, que sube pegado al cuello, y la hoja, que se dobla
 * en lo alto y cae por encima, apoyada en el pie y en la tela del hombro. entera y corte, como en parteArriba
 */
function hojasCuello(p, o, tronco) {
  const H = p.H, hoyo = hoyoCuello(p, o), vuelto = o.cuello === 'vuelto'
  const alto = doblezCuello(o) * H
  const canto = y => (o.abierta + (y / H - o.cierre) * 0.24) * H // por donde se abre una americana
  const lamina = (entera, hasta) => {
    const corte = o.deCapucha ? (x, y, z) => Math.max(hasta(x, y, z), 0.012 * H - o.deCapucha(x, y, z)) : hasta // la capucha de debajo sale por fuera
    const f = (x, y, z) => Math.max(Math.abs(entera(x, y, z)) - 0.0014 * H, corte(x, y, z))
    return { lamina: { entera, corte }, f: Object.assign(f, { marcas: (x, y, z) => [vuelto ? LEJOS : 0.009 * H - corte(x, y, z), LEJOS, -LEJOS, 0] }, soloColor) }
  }
  const pie = lamina(hoyo, (x, y, z) => Math.max(0.81 * H - y - CAE * z, y + CAE * z - alto, vuelto && z > 0 ? canto(y) - Math.abs(x) : -H))
  const hoja = lamina(
    (x, y, z) => { // en el doblez va hueca, y se posa hacia la punta
      const baja = alto - y - CAE * z
      return unir(hoyo(x, y, z), tronco(Math.abs(x), y, z), 0.01 * H) - mezclar(o.tapada ? 0.0035 : 0.0055, vuelto ? 0.0022 : 0.003, paso01(baja, 0.01 * H, 0.03 * H)) * H * paso01(baja, 0, 0.007 * H) ** 0.5
    },
    (x, y, z) => {
      const baja = alto - y - CAE * z, delante = paso01(z, -0.01 * H, 0.03 * H)
      const largo = 0.029 + (vuelto ? 0 : 0.015) * delante * paso01(-Math.abs(x), -0.06 * H, -0.02 * H) // las dos puntas
      const cae = Math.hypot(Math.max(0, hoyo(x, y, z)), baja) - largo * H
      if (!vuelto) return Math.max(-baja, cae, z > 0 ? 0.002 * H + baja * 0.5 - Math.abs(x) : -H)
      // En una americana baja por el canto hasta la muesca, y ahi sigue la solapa
      return Math.max(-baja, mezclar(cae, Math.max(Math.abs(x) - canto(y) - o.solapa * 0.62 * H, MUESCA * H - y), paso01(z, 0, 0.03 * H)), z > 0 ? canto(y) - Math.abs(x) : -H)
    })
  pie.lamina.pegado = () => 0
  hoja.lamina.pegado = (x, y, z) => paso01(hoyo(x, y, z), 0.006 * H, 0.02 * H) // lo que ya se apoya en la prenda
  return [pie, hoja]
}

// La capucha de debajo sale por fuera, y el cuello de encima se acaba donde empieza ella
const sinCapucha = (f, o, H) => (o.deCapucha ? (x, y, z) => cortar(f(x, y, z), 0.012 * H - o.deCapucha(x, y, z), 0.003 * H) : f)

// Caida sobre la espalda: un rosco alrededor del cuello y la bolsa detras, con su hueco
function parteCapucha(p, o) {
  const H = p.H
  const [a, b, y0, z0] = p.nuca
  const r = (a + b) / 2 + (0.015 + o.gordo * 0.5) * H
  const fuera = huevo(0, 0.812 * H, -0.062 * H, 0.066 * H, 0.052 * H, 0.032 * H)
  const dentro = huevo(0, 0.866 * H, -0.05 * H, 0.046 * H, 0.04 * H, 0.03 * H)
  return (x, y, z) => {
    x = Math.abs(x)
    const atras = paso01(-z, -0.035 * H, 0.045 * H)
    if (o.tapada) z += 0.016 * H * atras // cae por encima del abrigo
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
  const funda = columna([0.435, 0.505, 0.56, 0.62].map(f => { const [a, b, c] = base.medidas(f * H); return [f * H, a * 0.92, b * 0.92, c] }))
  const muslo = tubo(p.cadera, p.rodilla, arriba, g + o.pernera * 0.7 * H)
  const pierna = tubo(p.rodilla, p.tobillo, g + o.pernera * 0.7 * H, g + o.pernera * H)
  const bota = tubo(p.tobillo, [p.tobillo[0], 0, p.tobillo[2], p.tobillo[3]], g + o.pernera * H) // por debajo del tobillo sigue recta
  const corto = o.bajo > 0.2
  const detras = p.talon[2] - p.talon[3] + 0.0185 * H // sitio para el talon del zapato (ver horma)
  const talonera = tubo([p.talon[0], 0, detras, 0.0245 * H], [p.talon[0], 0.055 * H, detras + 0.003 * H, 0.0215 * H], 0.005 * H)
  const porLaPierna = y => (corto ? 0.3 * paso01(y, 0.48 * H, o.bajo * H) : y > p.rodilla[1] ? Math.max(0.02, (0.5 * (p.cadera[1] - y)) / (p.cadera[1] - p.rodilla[1])) : 0.5 + (0.5 * (p.rodilla[1] - y)) / (p.rodilla[1] - o.bajo * H))
  const entera = (x, y, z) => {
    x = Math.abs(x)
    let d = funda(x, y, z)
    let m = unir(Math.min(muslo(x, y, z), pierna(x, y, z), bota(x, y, z)), Math.max(p.torso(tensa(x, H, paso01(y / H, 0.47, 0.51)), y, z) - mezclar(g * 0.8, arriba, paso01(y / H, 0.3, 0.46)), 0.075 * H - y), 0.012 * H) // el pie no cuenta
    if (!corto) m = unir(m, talonera(x, y, z), 0.012 * H)
    if (o.raya) m -= 0.006 * H * Math.max(0, 1 - Math.abs(x - p.rodilla[0]) / (0.012 * H)) * paso01(z, 0, 0.02 * H)
    d = unir(d, m, 0.025 * H)
    if (o.puños) d += 0.006 * H * (1 - paso01(y / H, o.bajo + 0.018, o.bajo + 0.035))
    return d
  }
  const f = (x, y, z) => cortar(Math.max(entera(x, y, z), y - cintura), o.bajo * H - y, 0.004 * H)
  f.entera = entera
  f.corte = (x, y) => Math.max(y - cintura, o.bajo * H - y)
  f.suelto = (x, y) => Math.min(paso01(cintura - y, 0.01 * H, 0.05 * H), corto ? 1 : paso01(y - o.bajo * H, 0.004 * H, 0.03 * H)) // el bajo se apoya en el zapato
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

// barriga: hasta donde llega la tela por delante en la cintura. En un vestido sin nada encima cae recta desde ahi
function parteFalda(p, o, barriga = -LEJOS) {
  const H = p.H
  const base = columna(p.tronco)
  const g = (o.gordo ?? 0.006) * H
  const cad = base.medidas(0.505 * H)
  const abajo = (o.bajo - 0.02) * H
  const hastaBarriga = ([y, a, b, c], t = 0) => { const falta = Math.max(0, barriga + t * 0.6 - b - c) / 2; return [y, a, b + falta, c + falta] }
  // Coge vuelo por debajo de la cadera, donde ya no la tapa lo de arriba, y nunca es mas estrecha que los muslos
  const secciones = [abajo / H, ...[0.41, 0.45].filter(f => f > o.bajo + 0.01), 0.49, 0.505, 0.56, 0.62].map(f => {
    const [a, b, c] = base.medidas(Math.max(f, 0.36) * H)
    if (f > 0.5) return hastaBarriga([f * H, a * 0.94 + g, b * 0.92 + g, c])
    const t = paso01(-f, -0.49, -abajo / H) * o.vuelo * H
    return hastaBarriga([f * H, Math.max(cad[0], a) + g + t, Math.max(cad[1], b) + g + t * 1.2, mezclar(cad[2], c, 0.5)], t)
  })
  const funda = columna(secciones)
  const muslo = tubo(p.cadera, p.rodilla, g * 0.5)
  const entera = (x, y, z) => {
    // Pliegues: mas hondos cuanto mas abajo
    const n = Math.max(0, 0.5 - y / H) * 0.05 * H
    const d = funda(x, y, z) + Math.cos(Math.atan2(x, z) * 14) * n * 0.5
    const cadera = unir(p.torso(tensa(x, H), y, z) - g * 0.5, muslo(Math.abs(x), y, z), 0.01 * H)
    return unir(d, Math.max(cadera, 0.38 * H - y), 0.02 * H)
  }
  const f = (x, y, z) => cortar(Math.max(entera(x, y, z), y - 0.605 * H), o.bajo * H - y, 0.004 * H)
  f.entera = entera
  f.corte = (x, y) => Math.max(y - CINTURA * H, o.bajo * H - y)
  f.suelto = (x, y) => paso01(CINTURA * H - y, 0.01 * H, 0.05 * H)
  f.marcas = (x, y) => [y - o.bajo * H, LEJOS, -1, Math.max(0.002, 0.3 * paso01(y, 0.48 * H, o.bajo * H))]
  f.foto = enElPatron(funda, o.bajo, o.arribaFoto ?? 0.605, H, 0)
  return f
}

// Una curva suave que pasa por unos puntos [t, valor], con t de 0 a 1
function curva(puntos) {
  const { medidas } = columna(puntos.map(([t, v]) => [t, v, 1, 0]))
  const tabla = Float32Array.from({ length: 202 }, (_, i) => medidas(i / 200)[0])
  return t => { const i = limitar(t, 0, 1) * 200, n = Math.floor(i); return tabla[n] + (tabla[n + 1] - tabla[n]) * (i - n) }
}

/** La horma: el zapato no sigue los dedos ni el talon. La planta va del talon al juanete y de ahi a la puntera, y el empeine baja en rampa */
function horma(p, o) {
  const H = p.H, { talon, punta } = p
  const atras = talon[2] - talon[3] - 0.006 * H
  const largo = punta[2] + punta[3] + o.punta * H - atras
  const en = t => atras + t * largo
  const a = [talon[0], 0, atras + 0.0245 * H, 0.0245 * H]
  const b = [talon[0] - 0.005 * H, 0, en(0.68), (o.fino ? 0.0305 : 0.0325) * H]
  const c = [talon[0] - (o.fino ? 0.0085 : 0.01) * H, 0, en(1) - (o.fino ? 0.018 : 0.0235) * H, (o.fino ? 0.018 : 0.0235) * H]
  const detras = tubo(a, b), alante = tubo(b, c)
  return {
    en,
    donde: z => (z - atras) / largo,
    planta: (x, z) => unir(detras(x, 0, z), alante(x, 0, z), 0.02 * H),
    centro: z => (z < b[2] ? mezclar(a[0], b[0], paso01(z, a[2], b[2])) : mezclar(b[0], c[0], paso01(z, b[2], c[2])))
  }
}

// Las sandalias son tiras pegadas al pie
function parteTiras(p) {
  const H = p.H, g = 0.0065 * H
  const pie = tubo(p.talon, p.punta, g), arriba = tubo(p.tobillo, p.empeine, g)
  const f = (x, y, z) => {
    x = Math.abs(x)
    const d = unir(unir(pie(x, y, z), arriba(x, y, z), 0.022 * H), p.torso(x, y, z) - g, 0.008 * H)
    return Math.max(d, y - 0.052 * H - Math.max(0, -z) * 0.25, 0.004 * H - y, Math.min(Math.abs(z - 0.062 * H) - 0.011 * H, Math.abs(z - 0.005 * H) - 0.008 * H))
  }
  f.marcas = (x, y) => [0.052 * H - y, LEJOS, -1, 0]
  return f
}

// pantalon: el que cae por encima. Lo que queda dentro de la pernera va mas pegado al pie
function parteZapato(p, o, pantalon) {
  if (o.tiras) return parteTiras(p)
  const H = p.H
  const { en, donde, planta, centro } = horma(p, o)
  const k = o.fino ? 0.93 : 1
  const alto = curva([[0, 0.072], [0.35, 0.071], [0.45, 0.06 * k], [0.55, 0.048 * k], [0.65, 0.0395 * k], [0.75, 0.0335 * k], [0.87, 0.0285 * k], [1, 0.0215 * k]])
  const orilla = curva([[0, 0.055], [0.12, 0.051], [0.25, 0.044], [0.36, 0.051], [0.44, 0.066], [0.6, 0.08], [1, 0.08]]) // mas baja en el tobillo, y sube en la lengüeta
  const boca = z => (o.caña ?? orilla(donde(z))) * H
  const caña = o.caña && tubo([p.tobillo[0], p.tobillo[1], p.tobillo[2], p.tobillo[3] + 0.0085 * H], [p.gemelo[0], p.gemelo[1], p.gemelo[2], p.gemelo[3] + 0.006 * H])
  const pernera = pantalon && pantalon.bajo < 0.1 && parteAbajo(p, pantalon)
  const f = (x, y, z) => {
    x = Math.abs(x)
    const t = donde(z)
    // Los lados se inclinan hacia dentro al subir, y lo de arriba es redondo
    const lado = planta(x, z) + Math.max(0, y - 0.012 * H) * mezclar(0.12, 0.42, paso01(t, 0.15, 0.6))
    let d = cortar(lado, (y - alto(t) * H) / 1.15, 0.032 * H)
    d = unir(d, p.torso(x, y, z) - 0.0035 * H, 0.006 * H)
    if (caña) d = unir(d, caña(x, y, z), 0.03 * H)
    const tope = boca(z)
    if (y > tope - 0.02 * H) {
      const entero = d
      d = cortar(d, (y - tope) / 1.1, 0.004 * H)
      d = Math.max(d, -Math.max(entero + 0.0048 * H, tope - 0.014 * H - y)) // por dentro va hueco
    }
    if (pernera && y > pantalon.bajo * H) d = Math.max(d, Math.min(p.torso(x, y, z) - 0.0075 * H, y - (pantalon.bajo + 0.006) * H, 0.001 * H - pernera(x, y, z) + (caña ? 0.01 * H + Math.max(0, y - 0.045 * H) * 0.8 : 0)))
    return Math.max(d, (o.suela - 0.004) * H - y)
  }
  f.tapa = (x, y, z) => (y < 0.03 * H && planta(Math.abs(x), z) < 0 ? -H : f(x, y, z)) // la planta del pie no se ve por el hueco del tacon
  // Las piezas: la puntera, el refuerzo de los cordones con la lengüeta en medio, y el del talon
  f.marcas = (x, y, z) => {
    const medio = Math.abs(Math.abs(x) - centro(z))
    const pala = o.cordones ? Math.min(0.0145 * H - medio, medio - 0.005 * H, en(0.69) - z, z - en(0.3)) : -LEJOS
    const talonera = Math.min(en(0.2) - z + (0.03 * H - y) * 0.5, boca(z) - 0.007 * H - y)
    const puntera = o.puntera ? z - en(0.8) - medio * 0.12 : -LEJOS
    return [boca(z) - y, Math.max(z - en(0.66) + (y - 0.02 * H) * 1.1, 0.0155 * H - medio), Math.max(pala, talonera, puntera), 0]
  }
  return f
}

// Los cordones de cada pie: cruzados por la pala, y la lazada arriba
function cordones(f, p, o) {
  const H = p.H
  const { en, centro } = horma(p, o)
  const lineas = []
  // Un punto sobre el zapato: a cuanto del centro, por donde del largo y cuanto levanta
  const sobre = (lado, medio, t, sube = 0) => {
    const z = en(t), x = centro(z) + medio * H
    let y = 0.09 * H
    for (let n = 0; n < 60 && y > 0.01 * H; n++) { const d = f(x, y, z); if (d < 0.0004 * H) break; y -= Math.max(0.0003 * H, d * 0.7) }
    return [lado * x, y + sube * H, z]
  }
  const linea = (n, fn) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
  for (const lado of [1, -1]) {
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) lineas.push(linea(8, u => sobre(lado, s * 0.0098 * (2 * u - 1), 0.475 + (i + u) * 0.048, s > 0 ? 0.0006 : 0)))
    lineas.push(linea(8, u => sobre(lado, 0.0098 * (2 * u - 1), 0.672)))
    for (const s of [1, -1]) {
      lineas.push(linea(14, u => sobre(lado, s * 0.02 * Math.sin(Math.PI * u), 0.472 + 0.03 * Math.sin(2 * Math.PI * u) + 0.02 * Math.sin(Math.PI * u), 0.0015 + 0.002 * Math.sin(Math.PI * u)))) // la lazada
      lineas.push(linea(8, u => sobre(lado, s * 0.017 * u, 0.475 + 0.085 * u * u, 0.0015 * (1 - u)))) // y la punta que cuelga
    }
  }
  return lineas
}

function parteSuela(p, o) {
  const H = p.H
  if (o.tiras) {
    const { talon, punta } = p
    const plano = tubo([talon[0], 0, talon[2], talon[3]], [punta[0], 0, punta[2], punta[3]], 0.0085 * H, 0.0105 * H)
    return (x, y, z) => Math.max(unir(plano(Math.abs(x), 0, z), p.torso(x, 0.014 * H, z) - 0.0085 * H, 0.008 * H), y - o.suela * H, -y)
  }
  const { donde, planta } = horma(p, o)
  return (x, y, z) => {
    x = Math.abs(x)
    const t = donde(z)
    const arriba = (o.suela + (o.cuña ?? 0) * paso01(-t, -0.6, -0.1)) * H
    const abajo = 0.006 * H * paso01(t, 0.78, 1.02) ** 2 // la puntera se levanta un poco del suelo
    const vuela = (0.0026 + (o.cuña ? 0.0035 * paso01(-y, -arriba, 0) : 0)) * H
    let d = cortar(unir(planta(x, z), p.torso(x, 0.012 * H, z) - 0.004 * H, 0.006 * H) - vuela, Math.max(y - arriba, abajo - y), 0.0035 * H)
    if (o.tacon) d = Math.max(d, Math.min(o.tacon * H - y, z - (p.talon[2] + 0.022 * H), 0.062 * H - z + p.talon[2] + 0.022 * H)) // el hueco de delante del tacon
    return d
  }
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
 * prenda: { tipo, largo, ajuste, manga }. debajo: lo que lleva por debajo, de dentro a fuera (en unas botas, el pantalon que las tapa). tapada: si lleva algo encima
 * lamina: es una tela suelta, sin grosor ni caida: { entera, corte }
 * abulta: capuchas y cuellos que apartan el pelo largo
 * tono: 'tela', 'clara' y 'oscura' (suelas, botones), segun el color de la prenda
 */
export function vestir(p, prenda, debajo = [], tapada = false, encima = []) {
  const { tipo } = prenda
  const H = p.H
  const lado = p.muneca[0] + 0.09 * H
  const caja = (y0, y1, x = lado, z = 0.26) => [x, y0 * H, y1 * H, z * H]
  const piezas = []
  const o = ARRIBA[tipo] && { ...porEncima(p, prenda, debajo), tapada }
  const arruga = (o?.arruga ?? 1) * (tapada ? 0.35 : 1)
  if (o) {
    const f = parteArriba(p, o)
    piezas.push({ f, caja: caja(f.hasta - 0.02, 0.9), tono: 'tela', fino: 0.8, arruga })
    if (['camisa', 'vuelto'].includes(o.cuello)) for (const hoja of hojasCuello(p, o, f.tronco)) piezas.push({ ...hoja, abulta: o.cuello === 'vuelto', caja: caja(0.76, 0.9, 0.11 * H, 0.11), tono: 'tela', fino: 0.5 })
    else if (o.cuello && !(o.cuello === 'redondo' && encima.some(q => ARRIBA[q.forma.tipo]?.capucha))) piezas.push({ abulta: o.cuello === 'alto', f: Object.assign(sinCapucha(parteCuello(p, o, f.tronco), o, H), o.cuello === 'redondo' && soloColor), caja: caja(0.76, 0.9, 0.11 * H, 0.11), tono: 'tela', fino: o.cuello === 'redondo' ? 0.24 : 0.36 }) // la tira es muy fina: con cuadros mas grandes le salen dientes
    if (o.capucha) piezas.push({ abulta: true, f: parteCapucha(p, o), caja: caja(0.74, 0.9, 0.13 * H, 0.13), tono: 'tela', fino: 0.55 })
    const baja = (x, y0, y1) => { // una linea por encima de la tela
      const linea = []
      for (let y = y1; y > y0; y -= 0.012) { const z = delante(f, y * H, H, x * H); if (z !== null) linea.push([x * H, y * H, z]) }
      return linea
    }
    const borde = o.abierta ? o.abierta + 0.012 : 0
    if (o.botones) piezas.push({ bolas: o.botones.map(y => [borde * H, y * H, delante(f, y * H, H, borde * H)]).filter(b => b[2] !== null), radio: (o.solapa ? 0.0042 : 0.003) * H, tono: 'contraste' })
    if (o.cremallera) piezas.push({ lineas: [baja(0, o.bajo + 0.004, 0.815)], radio: 0.0024 * H, tono: 'contraste' })
    if (o.cierre && !o.abierta) piezas.push({ lineas: [baja(-0.008, 0.505, o.cierre + 0.01)], radio: 0.0012 * H, tono: 'oscura' })
    if (o.cordones) piezas.push({ lineas: [baja(0.017, 0.715, 0.808), baja(-0.017, 0.705, 0.808)], radio: 0.0024 * H, tono: 'clara' })
  }
  const abajo = abajoDe(prenda)
  if (abajo) piezas.push({ f: parteAbajo(p, abajo), caja: caja(abajo.bajo - 0.02, 0.63, 0.2 * H * Math.max(1, p.cadera[3] / (0.05 * H)), 0.24), tono: 'tela', fino: 0.8, arruga: abajo.arruga })
  const falda = faldaDe(prenda)
  if (falda && tipo !== 'vestido') piezas.push({ f: parteFalda(p, falda), caja: caja(falda.bajo - 0.02, 0.63, Math.max(...p.tronco.map(t => t[1])) + 0.12 * H, 0.26), tono: 'tela', arruga: falda.arruga })
  if (tipo === 'vestido') {
    const o = { ...arribaDe(prenda), cuello: 'redondo' }, a = parteArriba(p, o), tripa = columna(p.tronco).medidas(0.6 * H), b = parteFalda(p, falda, tapada ? undefined : tripa[1] + tripa[2] + 0.012 * H)
    // De una pieza: la parte de arriba y la falda se funden en la cintura
    const f = Object.assign((x, y, z) => mezclar(b(x, y, z), a(x, y, z), paso01(y / H, 0.5, 0.595)), a, Object.fromEntries(['marcas', 'foto'].map(n => [n, (x, y, z) => (y > 0.58 * H ? a : b)[n](x, y, z)])), { entera: (x, y, z) => mezclar(b.entera(x, y, z), a.entera(x, y, z), paso01(y / H, 0.5, 0.595)), corte: (x, y, z) => (y > 0.58 * H ? a.corte(x, y, z) : falda.bajo * H - y) })
    piezas.push({ f, caja: caja(falda.bajo - 0.02, 0.87, Math.max(lado, Math.max(...p.tronco.map(t => t[1])) + 0.12 * H)), tono: 'tela', fino: 0.8, arruga: VESTIDO.arruga * (tapada ? 0.35 : 1) }, { f: Object.assign(parteCuello(p, o, a.tronco), soloColor), caja: caja(0.76, 0.9, 0.11 * H, 0.11), tono: 'tela', fino: 0.36 })
  }
  const c = CALZADO[tipo]
  if (c) {
    const x = p.tobillo[0] + 0.07 * H
    const pantalon = debajo.find(q => ABAJO[q.tipo])
    const zapato = parteZapato(p, c, pantalon && abajoDe(pantalon))
    if (c.cordones) piezas.push({ lineas: cordones(zapato, p, c), radio: 0.0015 * H, tono: c.cordones })
    piezas.push({ f: zapato, caja: caja(-0.01, (c.caña ?? 0.07) + 0.02, x, 0.15), tono: 'tela', fino: 0.4 })
    piezas.push({ f: parteSuela(p, c), caja: caja(-0.012, 0.035, x, 0.15), tono: c.claro ? 'clara' : 'oscura', fino: 0.4 })
  }
  return piezas
}

// ---------- De funcion a triangulos (surface nets) ----------

/** caja: [medio ancho, y minima, y maxima, medio fondo]. entera: las dos mitades no son iguales. Devuelve { puntos, normales, caras } */
export function malla(f, [X, Y0, Y1, Z], paso, entera = false) {
  const mx = Math.ceil(X / paso)
  const nx = 2 * mx + 1, ny = Math.ceil((Y1 - Y0) / paso) + 1, nz = 2 * Math.ceil(Z / paso) + 1
  const z0 = -Math.ceil(Z / paso) * paso
  const valores = new Float32Array(nx * ny * nz)
  const sitio = (i, j, k) => i + nx * (j + ny * k)

  // Por bloques: si el centro esta lejos de la superficie, el bloque entero se salta
  const B = 6
  const radio = paso * B * 0.87 * 1.6
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = entera ? -mx : 0; i0 <= mx; i0 += B) {
    const c = f((i0 + B / 2) * paso, Y0 + (j0 + B / 2) * paso, z0 + (k0 + B / 2) * paso)
    const lejos = Math.abs(c) > radio
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i <= Math.min(mx, i0 + B - 1); i++) {
      const v = lejos ? c : f(i * paso, Y0 + j * paso, z0 + k * paso)
      valores[sitio(mx + i, j, k)] = v
      if (!entera) valores[sitio(mx - i, j, k)] = v
    }
  }

  const indice = new Int32Array(valores.length).fill(-1)
  const puntos = [], normales = [], caras = []
  const e = paso * 0.4
  const v = new Float32Array(8)
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = entera ? 0 : mx; i < nx - 1; i++) {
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
    if (entera) continue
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
      else caras.push(a, d, c, a, c, b)
    }
  }
  return { puntos: new Float32Array(puntos), normales: new Float32Array(normales), caras: new Uint32Array(caras) }
}
