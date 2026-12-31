// Hilo aparte que calcula las formas del muñeco y de su ropa. Uno hace a la persona y de ahi sale el molde, que se
// reparte a los demas para la ropa (ver humano.js, molde.js y muneco.js)
import { afinar, alisarNormales, cargarHumano, cargarPelillos, normalesDe } from './humano.js'
import { crearMolde, darCara, piezasPersona } from './molde.js'
import { caer, crearChoque, doblar, limpiar, recortar, seguir } from './caida.js'
import { crearCuerpo, malla, marcar, posar, vestir } from './muneco.js'

let modelo = null // los datos de MakeHuman, solo en el hilo de la persona
let molde = null
let hecho = ''
let cuerpo = null
let choques = null // la piel ya colocada, para que la ropa caiga encima: el tronco con las piernas, y los brazos

// Con capucha o un cuello alto, la melena sale entera hacia atras y cae por fuera: si se apartara punto por punto quedaria aplastada
function echarAtras(puntos, f, aire, recogido) {
  const H = cuerpo.H, paso = 0.005 * H, FILAS = 200
  const fila = y => Math.min(FILAS - 1, Math.max(0, Math.round(y / paso)))
  const cuanto = new Float32Array(FILAS)
  const entre = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)))
  // Si va recogido, el de la nuca esta pegado a la piel y no se mueve
  const nuca = []
  for (let i = 0; i < cuerpo.piel.length; i += 3) if (cuerpo.piel[i + 1] > 0.83 * H && cuerpo.piel[i + 2] < 0.01 * H) nuca.push(cuerpo.piel.subarray(i, i + 3))
  const suelto = Float32Array.from({ length: puntos.length / 3 }, (_, n) => {
    const [x, y, z] = puntos.subarray(n * 3, n * 3 + 3)
    const deAtras = entre(-z, 0, 0.04 * H)
    if (!recogido || !deAtras || y < 0.85 * H) return deAtras
    const aLaPiel = Math.sqrt(nuca.reduce((d, q) => Math.min(d, (x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2), Infinity))
    return deAtras * Math.max(entre(-y, -0.88 * H, -0.85 * H), entre(aLaPiel, 0.006 * H, 0.022 * H))
  })
  for (let i = 0; i < puntos.length; i += 3) {
    const [x, y, z] = puntos.subarray(i, i + 3)
    if (y > 0.9 * H || suelto[i / 3] < 0.9) continue
    let sale = 0
    for (let atras = 0; atras < 0.2 * H; atras += paso) if (f(x, y, z - atras) < aire) sale = atras + paso
    cuanto[fila(y)] = Math.max(cuanto[fila(y)], sale)
  }
  // Seguido: por arriba se va separando de la nuca y por abajo cuelga casi recta
  for (let n = FILAS - 2; n >= 0; n--) cuanto[n] = Math.max(cuanto[n], cuanto[n + 1] - 0.15 * paso)
  for (let n = 1; n < FILAS; n++) cuanto[n] = Math.max(cuanto[n], cuanto[n - 1] - paso)
  const suave = cuanto.map((_, n) => { let s = 0; for (let k = -5; k <= 5; k++) s += cuanto[Math.min(FILAS - 1, Math.max(0, n + k))]; return s / 11 })
  for (let i = 0; i < puntos.length; i += 3) {
    const n = Math.min(FILAS - 2, Math.max(0, puntos[i + 1] / paso)), k = Math.floor(n)
    puntos[i + 2] -= (suave[k] + (suave[k + 1] - suave[k]) * (n - k)) * suelto[i / 3]
  }
}

// Por encima de la ropa: el pelo largo que caeria por dentro de un cuello o una capucha se aparta
function apartar(puntos, ropa, recogido) {
  const H = cuerpo.H
  const formas = ropa.flatMap(r => vestir(cuerpo, r.forma, r.debajo, r.tapada)).filter(p => p.f)
  const f = (x, y, z) => formas.reduce((d, p) => Math.min(d, p.f(x, y, z)), Infinity)
  const e = 0.002 * H, aire = 0.004 * H
  if (formas.some(p => p.abulta)) echarAtras(puntos, f, aire, recogido)
  for (let i = 0; i < puntos.length; i += 3) {
    if (puntos[i + 1] > 0.9 * H) continue
    for (let vez = 0; vez < 6; vez++) {
      const [x, y, z] = puntos.subarray(i, i + 3)
      const d = f(x, y, z) - aire
      if (d >= 0) break
      const g = [f(x + e, y, z) - f(x - e, y, z), 0.3 * (f(x, y + e, z) - f(x, y - e, z)), f(x, y, z + e) - f(x, y, z - e)]
      if (z < 0) g[2] = Math.min(g[2], -e * 0.5) // la melena cae por la espalda
      const l = Math.hypot(...g) || 1
      for (let k = 0; k < 3; k++) puntos[i + k] -= (g[k] / l) * Math.max(d, -0.03 * H)
    }
  }
}

// Los pelos de las cejas y las pestañas: hacia donde va cada uno y de que punto de la piel sale, que le da la luz
function pelillos({ refs, sigue, de, uv, indices }, puntos, piel) {
  if (!modelo.vertice) { modelo.vertice = new Uint16Array(modelo.puntos.length / 3); modelo.cuerpo.de.forEach((i, n) => { modelo.vertice[i] = n }) }
  const N = de.length, r = { puntos: new Float32Array(N * 3), normales: new Float32Array(N * 3), tangente: new Float32Array(N * 3), quien: new Uint16Array(N * 3) }
  for (let v = 0; v < N; v++) {
    const i = de[v], a = sigue[i] ? i - 1 : i, b = sigue[i + 1] ? i + 1 : i
    for (let k = 0; k < 3; k++) {
      r.puntos[v * 3 + k] = puntos[i * 3 + k]
      r.normales[v * 3 + k] = piel[refs[i * 3] * 3 + k]
      r.tangente[v * 3 + k] = (puntos[b * 3 + k] - puntos[a * 3 + k]) * 100
      r.quien[v * 3 + k] = modelo.vertice[refs[i * 3 + k]]
    }
  }
  return { ...r, uv, caras: indices, de: null }
}

async function persona({ datos, cara, accesorios, ruta, encima, recogido }) {
  modelo ??= await cargarHumano(ruta)
  await Promise.all([accesorios.ceja, accesorios.pestana].map(n => modelo.accesorios[n] ?? cargarPelillos(modelo, n, ruta.replace('cuerpo.bin', n + '.bin'))))
  const nuevo = JSON.stringify(datos) !== hecho
  if (nuevo) {
    molde = crearMolde(modelo, datos)
    cuerpo = crearCuerpo(molde)
    choques = null
    hecho = JSON.stringify(datos)
  }
  const piezas = piezasPersona(modelo, molde, darCara(modelo, molde, cara), accesorios)
  let piel = null // hacia donde mira, para las cejas y las pestañas
  const hechas = Object.entries(piezas).map(([nombre, { malla: m, puntos }]) => {
    if (nombre === accesorios.pelo && encima.length) apartar(puntos, encima, recogido)
    posar(cuerpo, puntos, null, nombre === 'cuerpo' && Float32Array.from(modelo.brazo, v => v / 255))
    if (m.sigue) return { nombre, ...pelillos(m, puntos, piel) }
    const normales = normalesDe(puntos, m.indices, m.de)
    if (nombre === 'cuerpo') { alisarNormales(modelo, normales); piel = normales }
    if (nombre === 'cuerpo' && nuevo) cuerpo.puesta = molde.puesta = { puntos: puntos.slice(), normales: normales.slice(), caras: Uint32Array.from(m.indices, i => m.de[i]) }
    if (nombre === 'cuerpo') return { nombre, ...afinar(modelo, m, puntos, normales) }
    const abrir = q => { const r = new Float32Array(m.de.length * 3); m.de.forEach((i, n) => { for (let k = 0; k < 3; k++) r[n * 3 + k] = q[i * 3 + k] }); return r }
    return { nombre, puntos: abrir(puntos), normales: abrir(normales), uv: m.uv, caras: m.indices, de: null }
  })
  const { vuelta, ...resto } = molde
  return { piezas: hechas, molde: nuevo ? resto : null }
}

// Lo que queda bien dentro de la prenda de encima se quita antes de simular: ni se ve, ni puede asomar, ni gasta tiempo. Junto a las aberturas se queda
function esconder(m, encima, f) {
  const H = cuerpo.H
  const fuera = encima.flatMap(q => vestir(cuerpo, q.forma, q.debajo, q.tapada)).filter(q => q.f?.entera).map(q => q.f)
  const dentro = Uint8Array.from({ length: m.puntos.length / 3 }, (_, i) => {
    const q = m.puntos.subarray(i * 3, i * 3 + 3), lejos = (f.sobra?.(...q) ? 0.008 : 0.06) * H
    return fuera.some(g => g.corte(...q) < -lejos && g.entera(...q) < 0.004 * H) ? 1 : 0
  })
  const quedan = []
  for (let c = 0; c < m.caras.length; c += 6) { const cuadro = m.caras.subarray(c, c + 6); if (!cuadro.every(i => dentro[i])) quedan.push(...cuadro) }
  m.caras = new Uint32Array(quedan)
  limpiar(m)
}

function ropa({ molde: otro, prenda, debajo, tapada, encima = [], puntos }) {
  if (otro) { cuerpo = crearCuerpo(otro); choques = null }
  if (!choques) { // por separado: si no, la mano que cae junto a la cadera empujaria la camiseta
    const { puntos, normales, caras } = cuerpo.puesta, brazos = cuerpo.deBrazo
    const trozo = brazo => { const r = []; for (let t = 0; t < caras.length; t += 3) if (brazos[caras[t]] === brazo || cuerpo.piel[caras[t] * 3 + 1] > 0.745 * cuerpo.H) r.push(caras[t], caras[t + 1], caras[t + 2]); return r } // el hombro cuenta en los dos
    choques = [crearChoque(puntos, normales, trozo(0), cuerpo.H), crearChoque(puntos, normales, trozo(1), cuerpo.H)]
  }
  const H = cuerpo.H
  const piezas = vestir(cuerpo, prenda, debajo, tapada, encima)
  // La piel que queda dentro de la tela no se dibuja: asi no puede asomar
  const formas = piezas.filter(p => p.f).map(p => p.f)
  const alBorde = formas.filter(f => f.entera && f.marcas)
  const tapa = Uint8Array.from({ length: cuerpo.piel.length / 3 }, (_, i) => {
    const [x, y, z] = cuerpo.piel.subarray(i * 3, i * 3 + 3)
    const suelto = cuerpo.deBrazo[i] && y < cuerpo.codo[1] // el antebrazo y la mano se mueven aparte: solo los tapa la manga
    if (!formas.some(f => (suelto ? f.manga?.(x, y, z) ?? 1 : (f.tapa ?? f)(x, y, z)) < -0.003 * H)) return 0
    return alBorde.some(f => f.marcas(x, y, z)[0] < 0.045 * H) ? 0 : 1 // cerca del bajo si se dibuja: la tela va hueca y se ve por dentro
  })
  const paso = H / puntos
  let caida = null // como ha caido la tela, para lo que va cosido a ella
  return { tapa, piezas: piezas.map(({ f, lamina, caja, fino = 1, arruga, ...resto }) => {
    if (!f) {
      for (const linea of resto.bolas ? [resto.bolas] : resto.lineas) for (const q of linea) {
        posar(cuerpo, q)
        if (caida) seguir(q, caida, cuerpo.H)
      }
      return resto
    }
    if (lamina) {
      const m = malla(lamina.entera, caja, paso * fino)
      recortar(m, lamina, H)
      marcar(f, H, m)
      const pegado = Float32Array.from(m.hueco, (_, i) => lamina.pegado(...m.puntos.subarray(i * 3, i * 3 + 3)))
      posar(cuerpo, m.puntos, m.normales)
      pegado.forEach((cuanto, i) => { if (cuanto) seguir(m.puntos.subarray(i * 3, i * 3 + 3), caida, H, cuanto) })
      doblar(m, H)
      return { ...resto, malla: m }
    }
    if (!f.entera) {
      const m = malla(f, caja, paso * fino)
      marcar(f, H, m)
      posar(cuerpo, m.puntos, m.normales)
      return { ...resto, malla: m }
    }
    // De tela: se corta el patron, se coloca en la postura y se deja caer
    const m = malla(f.entera, caja, paso * fino)
    recortar(m, f, H)
    if (encima.length) esconder(m, encima, f)
    marcar(f, H, m)
    const liso = m.puntos.slice(), N = m.hueco.length
    posar(cuerpo, m.puntos, m.normales, m.deBrazo)
    const en = fn => Float32Array.from({ length: N }, (_, i) => fn(liso[i * 3], liso[i * 3 + 1], liso[i * 3 + 2], i))
    const deAbajo = !f.tronco
    const interior = deAbajo ? [] : debajo.flatMap(q => vestir(cuerpo, q)).filter(q => q.f?.entera).map(q => q.f)
    const sobra = new Float32Array(N * 2), esManga = new Uint8Array(N)
    for (let i = 0; i < N; i++) {
      const suya = f.sobra?.(liso[i * 3], liso[i * 3 + 1], liso[i * 3 + 2])
      if (suya) esManga[i] = 1
      sobra.set(suya ?? [0.975 + 0.025 * arruga, 1 + 0.015 * arruga], i * 2)
    }
    caida = caer({
      H, choques, deQuien: esManga, m, liso, sobra, dobla: 0.3, veces: (tapada ? 80 : 150) * (puntos < 150 ? 0.6 : 1), // con menos cuadros se asienta antes
      plano: Uint8Array.from({ length: N }, (_, i) => (m.marcas[i * 4 + 2] > -0.004 * H ? 1 : 0)),
      suelto: en((x, y, z) => f.suelto(x, y, z) * (tapada ? 0.3 : 1)),
      margen: en((x, y, z, i) => (esManga[i] ? 0.0025 + (f.corte(x, y, z) > -0.04 * H ? 0.005 * interior.length : 0) : deAbajo ? 0.0022 + 0.007 * Math.min(1, Math.max(0, (0.22 - y / H) / 0.04)) : 0.0025 + 0.014 * Math.min(1, Math.max(0, (0.7 - y / H) / 0.08)) + 0.004 * interior.length) * H), // sitio para la caña de una bota y, en la cintura, para el pantalon; y para cada capa de debajo
      tope: en((x, y) => (deAbajo && y > 0.47 * H ? 0.012 * H : Infinity)), // que el pantalon no se abombe mas que el sitio que le deja lo de arriba
      roce: en((x, y, z, i) => (deAbajo ? 0.6 : esManga[i] ? 0.15 + 0.45 * Math.min(1, Math.max(0, (0.79 - y / H) / 0.07)) : 0.15)), // en brazos y piernas la tela no resbala hasta abajo
      mete: en((x, y, z, i) => (interior.length && (!esManga[i] || f.corte(x, y, z) > -0.04 * H) ? Math.max(0, Math.min(...interior.map(g => g(x, y, z))) - 0.005 * H) : 1)), // la manga de debajo solo se dibuja junto al puño: que no se marque donde acaba
      saca: en((x, y) => (tapada || (deAbajo && y > 0.46 * H) ? 0 : 1))
    })
    return { ...resto, malla: m }
  }) }
}

onmessage = async ({ data }) => {
  try {
    postMessage(data.tipo === 'persona' ? await persona(data) : ropa(data))
  } catch (e) {
    setTimeout(() => { throw e }) // que llegue al onerror de la pagina
  }
}
