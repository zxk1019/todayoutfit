// De la foto de una prenda, ya sin fondo, saca un patron plano para envolver con el la prenda 3D:
// un cuadrado que va de costura a costura (u) y del bajo a los hombros o la cintura (v)
import { COLORES, TIPOS } from './catalogo.js'

const LADO = 512
const mediana = v => v.sort((a, b) => a - b)[v.length >> 1]
const limitar = (v, a, b) => Math.min(b, Math.max(a, v))

// Los tramos de prenda de una fila: [desde, hasta]. Los huecos de un par de pixeles no cuentan
function tramos(alfa, w, y) {
  const lista = []
  for (let x = 0; x < w; x++) {
    if (alfa(x, y) < 128) continue
    const t = lista.at(-1)
    if (t && x - t[1] < 4) t[1] = x
    else lista.push([x, x])
  }
  return lista.filter(([a, b]) => b - a > w * 0.03)
}

// Por donde pasan las costuras en cada fila. Devuelve [izquierda, derecha] para todo menos los pantalones
function ladosTronco(filas, y0, y1, tipo) {
  const alto = y1 - y0
  const centro = y => { // el tramo del medio
    const c = filas[y].reduce((s, [a, b]) => s + (a + b) * (b - a), 0) / (2 * filas[y].reduce((s, [a, b]) => s + b - a, 0) || 1)
    return filas[y].find(([a, b]) => a <= c && b >= c) ?? filas[y][0]
  }
  const entero = y => filas[y].length && [filas[y][0][0], filas[y].at(-1)[1]]
  if (tipo.startsWith('falda')) return entero
  if (tipo === 'vestido') { // la cintura dice lo ancho que es el cuerpo, sin las mangas
    let cintura = null
    for (let y = Math.round(y0 + alto * 0.3); y < y0 + alto * 0.5; y++) { const t = entero(y); if (t && (!cintura || t[1] - t[0] < cintura[1] - cintura[0])) cintura = t }
    if (!cintura) return entero
    const mas = (cintura[1] - cintura[0]) * 0.12
    return y => (y < y0 + alto * 0.4 ? [cintura[0] - mas, cintura[1] + mas] : entero(y))
  }
  // Debajo de las mangas solo hay tronco: de ahi sale el ancho, y por encima se cortan las mangas a esa altura
  const abajo = []
  for (let y = Math.round(y0 + alto * 0.55); y < y0 + alto * 0.95; y++) if (filas[y].length) abajo.push(centro(y))
  let izq = mediana(abajo.map(t => t[0])), der = mediana(abajo.map(t => t[1]))
  const sobra = (der - izq - alto * 0.95) / 2 // mas ancha que alta: son las mangas, pegadas al cuerpo
  if (sobra > 0) { izq += sobra; der -= sobra }
  const margen = (der - izq) * 0.08
  return y => {
    if (y < y0 + alto * 0.5) return [izq, der]
    if (!filas[y].length) return null
    const [a, b] = centro(y)
    return [limitar(a, izq - margen, izq + margen), limitar(b, der - margen, der + margen)]
  }
}

// Lo largas que son en el muñeco, en tanto por uno de la altura. Y lo que mide media vuelta al cuerpo
const LARGO = { americana: 0.39, chubasquero: 0.39, abrigo: 0.485, vestido: 0.485 }
const MEDIA_VUELTA = 0.3

/**
 * Devuelve { lienzo, base, lisa }: el patron, el color de la tela y si es lisa por los lados (entonces la espalda y las
 * mangas van de ese color; si no, repiten la tela). O null si con ese tipo de prenda no se puede (el calzado)
 */
export async function leerEstampado({ foto, tipo, color }) {
  const { slot } = TIPOS[tipo]
  if (slot === 'calzado') return null
  const imagen = await createImageBitmap(foto)
  const { width: w, height: h } = imagen
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const p = c.getContext('2d', { willReadFrequently: true })
  p.drawImage(imagen, 0, 0)
  imagen.close()
  const d = p.getImageData(0, 0, w, h).data
  const alfa = (x, y) => d[(y * w + x) * 4 + 3]
  const filas = Array.from({ length: h }, (_, y) => tramos(alfa, w, y))
  let y0 = filas.findIndex(f => f.length), y1 = filas.findLastIndex(f => f.length)
  if (y1 - y0 < 30) return null

  const esFalda = tipo.startsWith('falda')
  const piernas = slot === 'abajo' && !esFalda
  let lados, cruce // cruce: la fila de la entrepierna
  let ocupa = 1 // que parte del ancho del patron es foto, para no ensanchar el dibujo
  if (piernas) {
    cruce = filas.findIndex((f, y) => y > y0 + (y1 - y0) * 0.15 && f.length > 1 && filas[Math.min(y1, y + 8)].length > 1)
  } else {
    lados = ladosTronco(filas, y0, y1, tipo)
    if (!esFalda) { // arriba del todo esta el cuello: el patron acaba en los hombros
      const [a, b] = lados(Math.round(y0 + (y1 - y0) * 0.6)) ?? [0, w]
      const hombro = x => { for (let y = y0; y < y1; y++) if (alfa(Math.round(x), y) > 128) return y; return y0 }
      y0 = Math.min(y0 + (y1 - y0) * 0.2, (hombro(a + (b - a) * 0.22) + hombro(b - (b - a) * 0.22)) / 2)
      ocupa = limitar(((b - a) / (y1 - y0)) * ((LARGO[tipo] ?? 0.343) / MEDIA_VUELTA), 0.6, 1.2)
    }
  }

  // El color de la tela, y cuanto hay que corregir la luz: si has dicho que es blanca o gris, tiene que salir blanca o gris
  const canales = [[], [], []]
  for (let i = 0; i < d.length; i += 4 * 7) if (d[i + 3] > 200) for (let k = 0; k < 3; k++) canales[k].push(d[i + k])
  const base = canales.map(mediana)
  const deberia = ['blanco', 'gris'].includes(color) ? parseInt(COLORES[color].hex.slice(1), 16) : null
  const luz = base.map((v, k) => {
    if (deberia === null) return 1
    const meta = color === 'blanco' ? (deberia >> (16 - 8 * k)) & 255 : base.reduce((a, b) => a + b) / 3
    return limitar(meta / v, 0.75, 1.5)
  })

  // Lisa: casi nada de los lados se aparta del color de la tela
  let distintos = 0, mirados = 0
  if (lados) for (let y = Math.round(y0 + (y1 - y0) * 0.1); y < y1 - 4; y += 3) {
    const l = lados(y)
    for (const u of l ? [0.04, 0.07, 0.1, 0.9, 0.93, 0.96] : []) {
      const n = (y * w + Math.round(l[0] + (l[1] - l[0]) * u)) * 4
      if (d[n + 3] < 200) continue
      mirados++
      if (Math.hypot(...base.map((v, k) => v - d[n + k])) > 45) distintos++
    }
  }
  const lisa = distintos < mirados * 0.2

  const patron = document.createElement('canvas')
  patron.width = patron.height = LADO
  const q = patron.getContext('2d')
  const sale = q.createImageData(LADO, LADO)
  const puesto = new Uint8Array(LADO * LADO)
  const partido = tipo === 'pantalon_corto' ? 0.47 : 0.73 // a que altura del patron queda la entrepierna del muñeco
  for (let j = 0; j < LADO; j++) {
    const v = 1 - (j + 0.5) / LADO
    let y
    if (piernas && cruce > 0) y = v > partido ? cruce - ((v - partido) / (1 - partido)) * (cruce - y0) : y1 - (v / partido) * (y1 - cruce)
    else y = y1 - v * (y1 - y0)
    y = limitar(Math.round(y), 0, h - 1)
    const f = filas[y]
    for (let i = 0; i < LADO; i++) {
      let u = (i + 0.5) / LADO
      let lado
      if (piernas && f.length) {
        const izq = f[0][0], der = f.at(-1)[1], medio = (izq + der) / 2
        const hueco = f.length > 1 && f.findIndex((t, n) => n && t[0] >= medio * 0.85) // entre las dos perneras
        const [fin, principio] = hueco > 0 ? [f[hueco - 1][1], f[hueco][0]] : [medio, medio]
        lado = u < 0.5 ? [izq, fin] : [principio, der]
        u = (u % 0.5) * 2
      } else {
        lado = lados?.(y)
        u = 0.5 + (u - 0.5) / ocupa
        if (lisa && (u < 0 || u > 1)) lado = null
        if (u < 0) u = Math.min(1, -u) // mas alla de la costura, la tela del lado del reves
        if (u > 1) u = Math.max(0, 2 - u)
      }
      const o = (j * LADO + i) * 4
      if (lado) {
        const x = Math.round(lado[0] + (lado[1] - lado[0]) * (0.025 + 0.95 * u)) // sin el borde, que coge algo del fondo
        const n = (y * w + x) * 4
        if (d[n + 3] > 200 && alfa(x, Math.max(0, y - 4)) > 200) { // el canto de arriba tambien coge fondo
          for (let k = 0; k < 3; k++) sale.data[o + k] = d[n + k] * luz[k]
          puesto[j * LADO + i] = 1
        }
      }
    }
  }
  const tela = base.map((v, k) => v * luz[k])
  // Donde la foto no llega (el cuello, la caida del hombro) va el color de la tela si es lisa y, si no, la tela de al lado
  for (let j = 0; j < LADO; j++) {
    const llenos = []
    for (let i = 0; i < LADO; i++) if (puesto[j * LADO + i]) llenos.push(i)
    if (llenos.length < LADO * 0.12 || llenos.length === LADO) continue
    for (let i = 0, n = 0; i < LADO; i++) {
      if (puesto[j * LADO + i]) continue
      if (lisa) {
        sale.data.set(tela, (j * LADO + i) * 4)
        continue
      }
      while (n < llenos.length - 1 && Math.abs(llenos[n + 1] - i) <= Math.abs(llenos[n] - i)) n++
      const reflejo = 2 * llenos[n] - i
      const de = (j * LADO + (puesto[j * LADO + reflejo] && reflejo >= 0 && reflejo < LADO ? reflejo : llenos[n])) * 4
      sale.data.copyWithin((j * LADO + i) * 4, de, de + 3)
    }
    puesto.fill(2, j * LADO, (j + 1) * LADO)
  }
  // Y si en esa fila no hay casi nada, la de debajo, reflejada
  for (let i = 0; i < LADO; i++) {
    let ultima = -1
    for (let j = LADO - 1; j >= 0; j--) {
      const o = (j * LADO + i) * 4
      if (puesto[j * LADO + i]) ultima = j
      else {
        const de = Math.min(LADO - 1, 2 * ultima - j)
        const vale = ultima >= 0 && puesto[de * LADO + i]
        for (let k = 0; k < 3; k++) sale.data[o + k] = vale ? sale.data[(de * LADO + i) * 4 + k] : tela[k]
      }
      sale.data[o + 3] = 255
    }
  }
  q.putImageData(sale, 0, 0)
  return { lienzo: patron, base: `rgb(${tela.map(v => Math.min(255, Math.round(v))).join()})`, lisa }
}
