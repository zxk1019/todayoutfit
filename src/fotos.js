// Fotos de ropa: todo se hace en el navegador, la foto no sale del dispositivo
import { COLORES } from './catalogo.js'
import { tr } from './idioma.js'

const LADO_PROCESAR = 1024 // lado maximo al quitar el fondo
const LADO_GUARDAR = 512 // lado maximo de la foto guardada de cada prenda
const LADO_DIARIO = 1080 // lado maximo de la foto de cada dia
const LADO_MASCARA = 256 // rejilla para separar las prendas
const AREA_MINIMA = 0.01 // trozos mas pequeños que el 1% de la foto se ignoran
const PASADAS = 3 // veces como mucho que se pasa el modelo buscando prendas
const HUECO = 6 // celdas de la rejilla que pueden separar dos trozos de la misma prenda
const FUERZA_MINIMA = 200 // en las pasadas extra, lo que el modelo ve flojo se toma por ruido

function lienzo(ancho, alto) {
  const c = document.createElement('canvas')
  c.width = ancho
  c.height = alto
  return c
}

function escala(ancho, alto, lado) {
  const f = Math.min(1, lado / Math.max(ancho, alto))
  return [Math.round(ancho * f), Math.round(alto * f)]
}

function aBlob(canvas, tipo, calidad) {
  return new Promise(ok => canvas.toBlob(ok, tipo, calidad))
}

// Foto del diario: mas pequeña y sin los datos ocultos del movil (como la ubicacion), porque se vuelve a dibujar
export async function reducirFoto(archivo) {
  const original = await createImageBitmap(archivo)
  const [ancho, alto] = escala(original.width, original.height, LADO_DIARIO)
  const c = lienzo(ancho, alto)
  c.getContext('2d').drawImage(original, 0, 0, ancho, alto)
  original.close()
  return aBlob(c, 'image/jpeg', 0.82)
}

// Color del fondo: la mediana de los pixeles del borde de arriba y de abajo
function colorFondo(canvas) {
  const { width: w, height: h } = canvas
  const d = canvas.getContext('2d').getImageData(0, 0, w, h).data
  const canales = [[], [], []]
  for (let x = 0; x < w; x += 4) {
    for (const y of [2, h - 3]) {
      const o = (y * w + x) * 4
      for (let k = 0; k < 3; k++) canales[k].push(d[o + k])
    }
  }
  const [r, g, b] = canales.map(c => c.sort((a, b2) => a - b2)[c.length >> 1])
  return `rgb(${r},${g},${b})`
}

// ---------- Arreglar la foto ----------

// Luz desigual (una ventana a un lado): se mide en el fondo, que deberia ser igual por todas partes, y se compensa.
// Se ajusta un plano al brillo del fondo; si el fondo no es liso, no se toca nada
function igualarLuz(datos, alfa) {
  const { width: w, height: h, data: d } = datos
  const puntos = []
  for (let y = 4; y < h; y += 12) for (let x = 4; x < w; x += 12) {
    const i = y * w + x
    if (alfa[i] < 10) puntos.push([x / w - 0.5, y / h - 0.5, Math.log(1 + d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11)])
  }
  if (puntos.length < 200) return
  // Minimos cuadrados, dos veces: la segunda sin lo que se sale del plano (sombras, otros objetos)
  let plano, validos = puntos
  for (let vez = 0; vez < 2; vez++) {
    const m = [0, 1, 2].map(() => [0, 0, 0, 0])
    for (const [x, y, l] of validos) {
      const f = [x, y, 1]
      for (let a = 0; a < 3; a++) { for (let b = 0; b < 3; b++) m[a][b] += f[a] * f[b]; m[a][3] += f[a] * l }
    }
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (b !== a) {
      const k = m[b][a] / m[a][a]
      for (let n = a; n < 4; n++) m[b][n] -= k * m[a][n]
    }
    plano = m.map((fila, a) => fila[3] / fila[a])
    if (!plano.every(Number.isFinite)) return
    validos = puntos.filter(([x, y, l]) => Math.abs(l - plano[0] * x - plano[1] * y - plano[2]) < 0.12)
    if (validos.length < puntos.length * 0.6) return
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = Math.exp(-Math.min(0.35, Math.max(-0.35, plano[0] * (x / w - 0.5) + plano[1] * (y / h - 0.5))))
    const o = (y * w + x) * 4
    for (let c = 0; c < 3; c++) d[o + c] *= k
  }
}

// El modelo deja un humo alrededor de la prenda y a veces agujeros dentro. El humo se quita, y un agujero
// se rellena si es de otro color que el fondo (si es del mismo, puede ser el hueco entre la manga y el cuerpo)
function limpiarBorde(alfa, { width: w, height: h, data: d }) {
  for (let i = 0; i < alfa.length; i++) alfa[i] = (alfa[i] - 70) * 2.2 // es Uint8Clamped: se queda entre 0 y 255
  // Las motas y los hilos de menos de 5 pixeles: se come el borde, y solo vuelve lo que esta junto a algo que ha quedado
  const pasar = (m, radio, junta) => {
    for (const [largo, paso, filas, salto] of [[w, 1, h, w], [h, w, w, 1]]) {
      const copia = m.slice()
      for (let f = 0; f < filas; f++) for (let n = 0; n < largo; n++) {
        const i = f * salto + n * paso
        for (let r = -radio; r <= radio; r++) if (n + r >= 0 && n + r < largo) m[i] = junta(m[i], copia[i + r * paso])
      }
    }
    return m
  }
  const firme = pasar(pasar(Uint8Array.from(alfa, a => (a >= 128 ? 1 : 0)), 2, Math.min), 4, Math.max)
  for (let i = 0; i < alfa.length; i++) if (!firme[i]) alfa[i] = 0

  const visto = new Uint8Array(alfa.length)
  const llenar = inicios => { // lo transparente conectado con esos puntos
    const zona = [], pila = inicios.filter(i => alfa[i] < 128 && !visto[i])
    for (const i of pila) visto[i] = 1
    while (pila.length) {
      const i = pila.pop(), x = i % w
      zona.push(i)
      for (const v of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (v >= 0 && v < alfa.length && !visto[v] && alfa[v] < 128) { visto[v] = 1; pila.push(v) }
      }
    }
    return zona
  }
  const color = zona => {
    const suma = [0, 0, 0]
    for (const i of zona) for (let k = 0; k < 3; k++) suma[k] += d[i * 4 + k]
    return suma.map(v => v / zona.length)
  }
  const bordes = []
  for (let x = 0; x < w; x++) bordes.push(x, (h - 1) * w + x)
  for (let y = 0; y < h; y++) bordes.push(y * w, y * w + w - 1)
  const fuera = llenar(bordes)
  if (!fuera.length) return
  const fondo = color(fuera)
  for (let i = 0; i < alfa.length; i++) {
    if (alfa[i] >= 128 || visto[i]) continue
    const hueco = llenar([i])
    const c = color(hueco)
    if (hueco.length < alfa.length * 0.0005 || Math.hypot(...c.map((v, k) => v - fondo[k])) > 25) for (const j of hueco) alfa[j] = 255
  }
}

// Cuantos grados hay que girar la prenda para que quede recta: casi toda la ropa es igual por los dos lados,
// asi que se busca el giro con el que mas se parece a su reflejo
export function torcida(canvas) {
  const N = 96
  const c = lienzo(N, N)
  const p = c.getContext('2d', { willReadFrequently: true })
  const f = (N * 0.7) / Math.max(canvas.width, canvas.height)
  const parecido = grados => {
    p.setTransform(1, 0, 0, 1, 0, 0)
    p.clearRect(0, 0, N, N)
    p.translate(N / 2, N / 2)
    p.rotate((grados * Math.PI) / 180)
    p.scale(f, f)
    p.drawImage(canvas, -canvas.width / 2, -canvas.height / 2)
    const d = p.getImageData(0, 0, N, N).data
    let suma = 0, total = 0
    for (let i = 0; i < N * N; i++) { suma += d[i * 4 + 3] * (i % N); total += d[i * 4 + 3] }
    const eje = Math.round((2 * suma) / total) // el doble de donde cae el centro
    let distinto = 0
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const otro = eje - x
      distinto += Math.abs(d[(y * N + x) * 4 + 3] - (otro >= 0 && otro < N ? d[(y * N + otro) * 4 + 3] : 0))
    }
    return 1 - distinto / (2 * total)
  }
  const recto = parecido(0)
  let mejor = 0, max = recto
  for (let g = -30; g <= 30; g += 2) { const s = parecido(g); if (s > max) { max = s; mejor = g } }
  for (const g of [mejor - 1, mejor + 1]) { const s = parecido(g); if (s > max) { max = s; mejor = g } }
  return max > 0.88 && max > recto + 0.02 ? mejor : 0 // solo si se nota y la prenda es simetrica de verdad
}

function girada(canvas, grados) {
  const r = (Math.abs(grados) * Math.PI) / 180
  const { width: w, height: h } = canvas
  const grande = lienzo(Math.ceil(w * Math.cos(r) + h * Math.sin(r)), Math.ceil(w * Math.sin(r) + h * Math.cos(r)))
  const p = grande.getContext('2d')
  p.translate(grande.width / 2, grande.height / 2)
  p.rotate((grados * Math.PI) / 180)
  p.drawImage(canvas, -w / 2, -h / 2)
  // Al girarla sobra sitio alrededor: se recorta a la prenda
  const d = p.getImageData(0, 0, grande.width, grande.height).data
  let x0 = grande.width, y0 = grande.height, x1 = 0, y1 = 0
  for (let y = 0; y < grande.height; y++) for (let x = 0; x < grande.width; x++) {
    if (d[(y * grande.width + x) * 4 + 3] < 40) continue
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
  }
  const c = lienzo(x1 - x0 + 5, y1 - y0 + 5)
  c.getContext('2d').drawImage(grande, 2 - x0, 2 - y0)
  return c
}

// ---------- Separar las prendas ----------

// Etiqueta cada trozo conectado de la mascara (4 vecinos). Devuelve etiquetas y trozos grandes
function trozos(mascara, ancho, alto) {
  const etiquetas = new Int32Array(ancho * alto)
  const lista = []
  const pila = []
  for (let inicio = 0; inicio < mascara.length; inicio++) {
    if (!mascara[inicio] || etiquetas[inicio]) continue
    const id = lista.length + 1
    const t = { id, area: 0, x0: ancho, y0: alto, x1: 0, y1: 0 }
    etiquetas[inicio] = id
    pila.push(inicio)
    while (pila.length) {
      const i = pila.pop()
      const x = i % ancho
      const y = (i - x) / ancho
      t.area++
      t.x0 = Math.min(t.x0, x); t.x1 = Math.max(t.x1, x)
      t.y0 = Math.min(t.y0, y); t.y1 = Math.max(t.y1, y)
      for (const v of [x > 0 && i - 1, x < ancho - 1 && i + 1, y > 0 && i - ancho, y < alto - 1 && i + ancho]) {
        if (v !== false && mascara[v] && !etiquetas[v]) {
          etiquetas[v] = id
          pila.push(v)
        }
      }
    }
    lista.push(t)
  }
  const grandes = lista.filter(t => t.area >= AREA_MINIMA * ancho * alto)
  return { etiquetas, grandes }
}

// Busca los trozos en una rejilla pequeña (media de la transparencia de cada celda).
// celda(x, y) dice en que celda de la rejilla cae un pixel de la foto.
// unir: celdas de distancia a las que dos trozos cuentan como uno (una prenda vista a trozos).
// Cada trozo lleva su fuerza: lo seguro que esta el modelo (media de la transparencia, 0-255)
function trozosGrandes(alfa, ancho, alto, unir = 0) {
  const [mw, mh] = escala(ancho, alto, LADO_MASCARA)
  const celda = (x, y) => Math.min(mh - 1, Math.floor((y * mh) / alto)) * mw + Math.min(mw - 1, Math.floor((x * mw) / ancho))
  const suma = new Float64Array(mw * mh)
  const cuenta = new Uint32Array(mw * mh)
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const k = celda(x, y)
      suma[k] += alfa[y * ancho + x]
      cuenta[k]++
    }
  }
  const media = new Float64Array(mw * mh)
  let mascara = new Uint8Array(mw * mh)
  for (let k = 0; k < mascara.length; k++) {
    media[k] = suma[k] / cuenta[k]
    mascara[k] = media[k] > 128 ? 1 : 0
  }
  if (unir) {
    const ancha = new Uint8Array(mascara.length)
    for (let k = 0; k < mascara.length; k++) {
      if (!mascara[k]) continue
      const cx = k % mw
      const cy = (k - cx) / mw
      for (let dy = -unir; dy <= unir; dy++) {
        for (let dx = -unir; dx <= unir; dx++) {
          const nx = cx + dx
          const ny = cy + dy
          if (nx >= 0 && ny >= 0 && nx < mw && ny < mh) ancha[ny * mw + nx] = 1
        }
      }
    }
    mascara = ancha
  }
  const res = trozos(mascara, mw, mh)
  const sumaFuerza = new Map()
  for (let k = 0; k < mascara.length; k++) {
    const e = res.etiquetas[k]
    if (e && media[k] > 128) sumaFuerza.set(e, (sumaFuerza.get(e) ?? 0) + media[k])
  }
  for (const t of res.grandes) t.fuerza = (sumaFuerza.get(t.id) ?? 0) / t.area

  // Interior: celdas de prenda rodeadas de prenda (ahi no hay borde, se puede poner opaco)
  const interior = new Uint8Array(mw * mh)
  for (let cy = 1; cy < mh - 1; cy++) {
    for (let cx = 1; cx < mw - 1; cx++) {
      let todo = true
      for (let dy = -1; dy <= 1 && todo; dy++) {
        for (let dx = -1; dx <= 1 && todo; dx++) {
          if (media[(cy + dy) * mw + cx + dx] <= 128) todo = false
        }
      }
      if (todo) interior[cy * mw + cx] = 1
    }
  }
  return { ...res, celda, mw, interior }
}

// Una manga de otro color puede salir en otra pasada, y entre las dos queda una franja sin ver: la rellena
function juntarTrozos(alfa, ancho, alto) {
  const { etiquetas, grandes, celda, mw } = trozosGrandes(alfa, ancho, alto)
  if (grandes.length < 2) return
  const ids = new Set(grandes.map(g => g.id))
  const franja = etiquetas.map((e, k) => {
    if (e) return 0
    const x = k % mw, y = (k - x) / mw
    let uno = 0
    for (let dy = -HUECO; dy <= HUECO; dy++) for (let dx = -HUECO; dx <= HUECO; dx++) {
      const v = x + dx >= 0 && x + dx < mw ? etiquetas[(y + dy) * mw + x + dx] : 0
      if (!ids.has(v)) continue
      if (uno && v !== uno) return 1
      uno = v
    }
    return 0
  })
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) if (franja[celda(x, y)]) alfa[y * ancho + x] = 255
}

// Un trozo pequeño y suelto pegado al borde de la foto es otra cosa que asoma (un cojin, un pie): fuera
function quitarLoQueAsoma(alfa, ancho, alto) {
  const mascara = Uint8Array.from(alfa, a => a > 30)
  const vistos = new Uint8Array(mascara.length)
  const lista = []
  for (let i = 0; i < mascara.length; i++) {
    if (!mascara[i] || vistos[i]) continue
    const pila = [i], puntos = []
    let borde = false
    vistos[i] = 1
    while (pila.length) {
      const k = pila.pop(), x = k % ancho, y = (k - x) / ancho
      puntos.push(k)
      if (!x || !y || x === ancho - 1 || y === alto - 1) borde = true
      for (const v of [x && k - 1, x < ancho - 1 && k + 1, y && k - ancho, y < alto - 1 && k + ancho]) if (v !== false && mascara[v] && !vistos[v]) { vistos[v] = 1; pila.push(v) }
    }
    lista.push({ puntos, borde })
  }
  const mayor = Math.max(...lista.map(t => t.puntos.length))
  for (const t of lista) if (t.borde && t.puntos.length < mayor * 0.05) for (const k of t.puntos) alfa[k] = 0
}

// ---------- Color principal ----------

function aLab(r, g, b) {
  const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047)
  const y = f(R * 0.2126 + G * 0.7152 + B * 0.0722)
  const z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

const PALETA = Object.entries(COLORES).map(([id, c]) => {
  const n = parseInt(c.hex.slice(1), 16)
  return { id, lab: aLab(n >> 16, (n >> 8) & 255, n & 255) }
})

// Cada pixel visible vota por el color de la paleta mas parecido
function colorPrincipal(datos) {
  const votos = new Map()
  const paso = Math.max(1, Math.floor(datos.data.length / 4 / 3000)) * 4
  for (let i = 0; i < datos.data.length; i += paso) {
    if (datos.data[i + 3] < 200) continue
    const lab = aLab(datos.data[i], datos.data[i + 1], datos.data[i + 2])
    let mejor = null
    let dist = Infinity
    for (const p of PALETA) {
      const d = (lab[0] - p.lab[0]) ** 2 + (lab[1] - p.lab[1]) ** 2 + (lab[2] - p.lab[2]) ** 2
      if (d < dist) { dist = d; mejor = p.id }
    }
    votos.set(mejor, (votos.get(mejor) ?? 0) + 1)
  }
  let ganador = 'negro'
  let max = 0
  for (const [id, n] of votos) if (n > max) { max = n; ganador = id }
  return ganador
}

// ---------- Tipo de prenda (opcional, con CLIP) ----------

const ETIQUETAS = {
  camiseta: 'a t-shirt',
  camiseta_larga: 'a long sleeve t-shirt',
  polo: 'a polo shirt',
  camisa: 'a button-up shirt',
  top_deporte: 'a sports jersey',
  sudadera: 'a hoodie or sweatshirt',
  jersey: 'a knitted sweater',
  chaqueta_chandal: 'a zip-up track jacket',
  chaqueta: 'a jacket',
  americana: 'a blazer',
  abrigo: 'a winter coat or puffer jacket',
  chubasquero: 'a raincoat',
  vaquero: 'a pair of jeans',
  pantalon: 'a pair of chino trousers',
  pantalon_vestir: 'a pair of dress pants',
  chandal: 'a pair of sweatpants',
  pantalon_corto: 'a pair of shorts',
  falda_corta: 'a short skirt',
  falda_larga: 'a long skirt',
  vestido: 'a dress',
  zapatillas: 'a pair of sneakers',
  zapatillas_deporte: 'a pair of running shoes',
  zapatos: 'a pair of leather dress shoes',
  botas: 'a pair of boots',
  sandalias: 'a pair of sandals'
}

let clasificador = null

async function cargarClasificador(progreso) {
  if (!clasificador) {
    const { pipeline } = await import('@huggingface/transformers')
    clasificador = await pipeline('zero-shot-image-classification', 'Xenova/clip-vit-base-patch32', {
      dtype: 'q8',
      progress_callback: e => {
        if (e.status === 'progress') progreso(tr('Descargando el detector de tipos: {n}%', { n: Math.round(e.progress) }))
      }
    })
  }
  return clasificador
}

// La prenda sobre fondo blanco (CLIP no entiende la transparencia)
async function sobreBlanco(canvas) {
  const c = lienzo(canvas.width, canvas.height)
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(canvas, 0, 0)
  return URL.createObjectURL(await aBlob(c, 'image/jpeg', 0.9))
}

async function detectarTipo(canvas, progreso) {
  const clasificar = await cargarClasificador(progreso)
  const url = await sobreBlanco(canvas)
  try {
    const ids = Object.keys(ETIQUETAS)
    const res = await clasificar(url, Object.values(ETIQUETAS))
    return ids[Object.values(ETIQUETAS).indexOf(res[0].label)]
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ---------- Todo junto ----------

/**
 * Quita el fondo de la foto y separa cada prenda.
 * Devuelve [{ foto: Blob, color, tipo, area }] (tipo es '' si no se detecta). Si falla, el mensaje del error es para el usuario
 * una: en la foto solo hay una prenda, asi que los trozos cercanos se juntan
 */
export async function procesarFoto(archivo, opciones) {
  const piezas = await separarPrendas(archivo, opciones).catch(e => {
    const bajando = e instanceof TypeError || /fetch/.test(e.message)
    throw new Error(tr(bajando ? 'No se ha podido descargar lo que hace falta para las fotos. Revisa la conexion y prueba otra vez.' : 'No se ha podido procesar la foto.'), { cause: e })
  })
  if (!piezas.length) throw new Error(tr('No se ha encontrado ropa en la foto. Prueba con un fondo liso y mas luz.'))
  return piezas
}

// La libreria se acuerda tambien de los fallos: si se corta la descarga, hay que pedirselo con otros datos
let intento = 0

async function separarPrendas(archivo, { detectar = false, una = false, progreso = () => {} } = {}) {
  // 1. Reducir la foto (las del movil son enormes)
  progreso(tr('Preparando la foto...'))
  const original = await createImageBitmap(archivo)
  const [ancho, alto] = escala(original.width, original.height, LADO_PROCESAR)
  const reducida = lienzo(ancho, alto)
  reducida.getContext('2d').drawImage(original, 0, 0, ancho, alto)
  original.close()

  // 2. Quitar el fondo (la primera vez descarga el modelo, unos 40 MB)
  progreso(tr('Quitando el fondo...'))
  const { removeBackground } = await import('@imgly/background-removal')
  const opciones = {
    intento,
    model: 'isnet_quint8',
    output: { format: 'image/png' },
    progress: (clave, actual, total) => {
      if (!clave.startsWith('fetch') || !total) return
      progreso(actual < total ? tr('Descargando el modelo: {n}%', { n: Math.round((actual / total) * 100) }) : tr('Quitando el fondo...'))
    }
  }
  // Devuelve solo la transparencia (0-255) de cada pixel
  const quitarFondo = async canvas => {
    const bmp = await createImageBitmap(await removeBackground(await aBlob(canvas, 'image/jpeg', 0.92), opciones).catch(e => { intento++; throw e }))
    const c = lienzo(ancho, alto)
    c.getContext('2d').drawImage(bmp, 0, 0, ancho, alto)
    bmp.close()
    const d = c.getContext('2d').getImageData(0, 0, ancho, alto).data
    const a = new Uint8ClampedArray(ancho * alto)
    for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]
    return a
  }
  const alfa = await quitarFondo(reducida)

  // El modelo se queda con las prendas mas visibles y a veces ignora las pequeñas.
  // Se tapan las ya encontradas con el color del fondo y se vuelve a pasar
  const fondo = colorFondo(reducida)
  for (let pasada = 2; pasada <= PASADAS; pasada++) {
    progreso(tr('Buscando mas prendas (pasada {n} de {total})...', { n: pasada, total: PASADAS }))
    const tapada = lienzo(ancho, alto)
    const tc = tapada.getContext('2d')
    tc.drawImage(reducida, 0, 0)
    tc.fillStyle = fondo
    // Solo se tapan las prendas ya encontradas (los trozos grandes, con 2 celdas de margen),
    // no los pixeles sueltos: pueden ser parte de una prenda que el modelo casi no ve.
    // Alrededor queda una zona prohibida: ahi el modelo a veces ve los parches de color como objetos
    const encontrados = trozosGrandes(alfa, ancho, alto)
    const ids = new Set(encontrados.grandes.map(g => g.id))
    const cw = encontrados.mw
    const ch = encontrados.etiquetas.length / cw
    const cerca = new Uint8Array(cw * ch)
    for (let k = 0; k < cerca.length; k++) {
      if (!ids.has(encontrados.etiquetas[k])) continue
      const cx = k % cw
      const cy = (k - cx) / cw
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = cx + dx
          const ny = cy + dy
          if (nx >= 0 && ny >= 0 && nx < cw && ny < ch) cerca[ny * cw + nx] = 1
        }
      }
    }
    const zona = lienzo(ancho, alto)
    const zc = zona.getContext('2d')
    for (let y = 0; y < alto; y += 2) {
      for (let x = 0; x < ancho; x += 2) {
        if (alfa[y * ancho + x] > 30 && cerca[encontrados.celda(x, y)]) {
          tc.fillRect(x - 6, y - 6, 14, 14)
          zc.fillRect(x - 18, y - 18, 38, 38)
        }
      }
    }
    const prohibida = zc.getImageData(0, 0, ancho, alto).data
    const nueva = await quitarFondo(tapada)
    for (let i = 0; i < nueva.length; i++) if (prohibida[i * 4 + 3]) nueva[i] = 0

    // De lo nuevo, solo valen los trozos grandes que el modelo ve con seguridad (no el ruido de la tela)
    const t = trozosGrandes(nueva, ancho, alto)
    const validos = new Set(t.grandes.filter(g => g.fuerza >= FUERZA_MINIMA).map(g => g.id))
    let nuevos = 0
    for (let y = 0; y < alto; y++) {
      for (let x = 0; x < ancho; x++) {
        const i = y * ancho + x
        if (!validos.has(t.etiquetas[t.celda(x, y)])) nueva[i] = 0
        else if (nueva[i] > 128 && alfa[i] <= 128) nuevos++
      }
    }
    if (nuevos < AREA_MINIMA * ancho * alto) break
    for (let i = 0; i < nueva.length; i++) if (nueva[i] > alfa[i]) alfa[i] = nueva[i]
  }

  quitarLoQueAsoma(alfa, ancho, alto)
  if (una) juntarTrozos(alfa, ancho, alto)

  // La foto original con la transparencia de todas las pasadas
  const sinFondo = lienzo(ancho, alto)
  const datosSinFondo = reducida.getContext('2d').getImageData(0, 0, ancho, alto)
  igualarLuz(datosSinFondo, alfa)
  limpiarBorde(alfa, datosSinFondo)
  for (let i = 0; i < alfa.length; i++) datosSinFondo.data[i * 4 + 3] = alfa[i]
  sinFondo.getContext('2d').putImageData(datosSinFondo, 0, 0)

  // 3. Separar las prendas
  progreso(tr('Separando las prendas...'))
  const { etiquetas, grandes, celda, mw, interior } = trozosGrandes(alfa, ancho, alto, 2)

  // 4. Recortar cada prenda, quitando los trozos de las otras que caigan dentro
  const datosTodo = sinFondo.getContext('2d').getImageData(0, 0, ancho, alto)
  const f = ancho / mw
  const resultado = []
  for (const [n, t] of grandes.entries()) {
    const margen = 2
    const x0 = Math.max(0, Math.floor((t.x0 - margen) * f))
    const y0 = Math.max(0, Math.floor((t.y0 - margen) * f))
    const x1 = Math.min(ancho, Math.ceil((t.x1 + 1 + margen) * f))
    const y1 = Math.min(alto, Math.ceil((t.y1 + 1 + margen) * f))
    const w = x1 - x0
    const h = y1 - y0
    const trozo = new ImageData(w, h)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const gx = x0 + x
        const gy = y0 + y
        const k = celda(gx, gy)
        if (etiquetas[k] && etiquetas[k] !== t.id) continue // es de otra prenda
        const o = (gy * ancho + gx) * 4
        const d = (y * w + x) * 4
        trozo.data.set(datosTodo.data.subarray(o, o + 4), d)
        if (interior[k]) trozo.data[d + 3] = 255 // dentro de la prenda: opaco aunque el modelo dude
      }
    }
    let c = lienzo(w, h)
    c.getContext('2d').putImageData(trozo, 0, 0)
    const grados = torcida(c)
    if (grados) c = girada(c, grados)

    const [gw, gh] = escala(c.width, c.height, LADO_GUARDAR)
    const final = lienzo(gw, gh)
    final.getContext('2d').drawImage(c, 0, 0, gw, gh)
    const color = colorPrincipal(final.getContext('2d').getImageData(0, 0, gw, gh))
    let tipo = ''
    if (detectar) {
      progreso(tr('Detectando el tipo ({n} de {total})...', { n: n + 1, total: grandes.length }))
      tipo = await detectarTipo(final, progreso)
    }
    // webp ocupa menos; si el navegador no sabe hacer webp, devuelve png
    resultado.push({ foto: await aBlob(final, 'image/webp', 0.85), color, tipo, area: t.area })
  }
  return resultado
}
