// De la foto de una prenda, ya sin fondo, saca un patron plano para envolver con el la prenda 3D:
// un cuadrado que va de costura a costura (u) y del bajo a los hombros o la cintura (v)
import { COLORES, TIPOS } from './catalogo.js'
import { medidasPrenda } from './muneco.js'

const LADO = 512
const ANCHO_MANGA = LADO / 2
const mediana = v => v.sort((a, b) => a - b)[v.length >> 1]
const limitar = (v, a, b) => Math.min(b, Math.max(a, v))
const mezclar = (a, b, t) => a + (b - a) * t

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
  // En una foto hecha desde los pies el bajo sale mas ancho que el pecho: los lados van en diagonal hasta las axilas
  const mitad = abajo.length >> 1
  const sube = [0, 1].map(k => (sobra > 0 ? 0 : limitar((mediana(abajo.slice(0, mitad).map(t => t[k])) - mediana(abajo.slice(mitad).map(t => t[k]))) / mitad, -0.25, 0.25)))
  const medio = y0 + alto * 0.75
  const recta = y => [izq, der].map((x, k) => x + sube[k] * (medio - Math.max(y, y0 + alto * 0.38)))
  const margen = (der - izq) * 0.08
  return y => {
    const [izq, der] = recta(y)
    if (y < y0 + alto * 0.5) return [izq, der]
    if (!filas[y].length) return null
    const [a, b] = centro(y)
    return [limitar(a, izq - margen, izq + margen), limitar(b, der - margen, der + margen)]
  }
}

// Saca una manga de la foto y la pone recta: de arriba abajo, del hombro al puño; de izquierda a derecha, de lo de fuera
// del brazo a lo de dentro. lado: -1 la de la izquierda de la foto, 1 la de la derecha. borde: por donde va su costura.
// Se buscan sus cuatro esquinas: hombro, axila y las dos del puño. Si no se ve la axila (va pegada al cuerpo), null
function leerManga({ d, w, h, alfa, filas, luz }, lado, borde, ancho) {
  const opaco = (x, y) => x >= 0 && y >= 0 && x < w && y < h && alfa(x, y) > 200
  const costura = limitar(Math.round(borde + lado * ancho * 0.02), 0, w - 1)
  let arriba = 0
  while (arriba < h && !opaco(costura, arriba)) arriba++
  // La axila: donde empieza el hueco entre la manga y el tronco
  const suelta = f => f.find(([a, b]) => (lado < 0 ? b < borde + ancho * 0.05 : a > borde - ancho * 0.05))
  let axila = arriba + 5
  while (axila < h && opaco(costura, axila) && !(filas[axila].length > 1 && suelta(filas[axila]))) axila++
  if (axila >= h - 1 || axila - arriba < ancho * 0.1 || axila - arriba > ancho * 1.1) return null

  // Lo que sale del tronco por ese lado. Una manga empieza por encima de la axila; el vuelo de una falda, no
  const paso = 2
  const visto = new Set()
  let puntos = []
  for (let y = 0; y < h; y += paso) for (let x = lado < 0 ? 0 : Math.ceil((borde + ancho * 0.07) / paso) * paso; x < (lado < 0 ? borde - ancho * 0.07 : w); x += paso) {
    if (visto.has(y * w + x) || !opaco(x, y)) continue
    const trozo = [], pila = [[x, y]]
    visto.add(y * w + x)
    while (pila.length) {
      const q = pila.pop()
      trozo.push(q)
      for (const [dx, dy] of [[paso, 0], [-paso, 0], [0, paso], [0, -paso]]) {
        const [a, b] = [q[0] + dx, q[1] + dy]
        if ((a - borde) * lado < ancho * 0.07 || visto.has(b * w + a) || !opaco(a, b)) continue
        visto.add(b * w + a)
        pila.push([a, b])
      }
    }
    if (trozo.length > puntos.length && trozo.some(q => q[1] < axila)) puntos = trozo
  }
  if (puntos.length * paso * paso < ancho * ancho * 0.02) return null

  // Las esquinas del puño son lo mas lejano en diagonal, por fuera y por dentro
  let hombro = [costura, arriba], sobaco = [costura, axila]
  const medio = [costura, (arriba + axila) / 2]
  const lejos = puntos.map(q => [Math.hypot(q[0] - medio[0], q[1] - medio[1]), q]).sort((a, b) => b[0] - a[0]).slice(0, Math.ceil(puntos.length * 0.12))
  const punta = [0, 1].map(k => lejos.reduce((s, q) => s + q[1][k], 0) / lejos.length)
  const l = Math.hypot(punta[0] - medio[0], punta[1] - medio[1])
  if (l < ancho * 0.16) return null // un tirante, o lo que sobresale el hombro
  const dir = [(punta[0] - medio[0]) / l, (punta[1] - medio[1]) / l]
  const esquina = signo => puntos.reduce((mejor, q) => {
    const x = q[0] - medio[0], y = q[1] - medio[1]
    const v = x * dir[0] + y * dir[1] + signo * lado * (x * dir[1] - y * dir[0])
    return v > mejor[0] ? [v, q] : mejor
  }, [-Infinity])[1]
  const fuera = esquina(1), dentro = esquina(-1)
  // Si la manga cuelga, la costura va casi a lo largo: entonces se empieza con un corte a escuadra
  if (dir[1] > 2 * dir[0] * lado) {
    const afuera = [lado * dir[1], -lado * dir[0]]
    let n = 0
    while (n < ancho && opaco(Math.round(costura + afuera[0] * n), Math.round(axila + afuera[1] * n))) n++
    const sube = (axila - arriba) * dir[1] * 0.7
    sobaco = [costura, axila - dir[1] * sube]
    hombro = [costura - dir[0] * sube + afuera[0] * n, axila - dir[1] * sube + afuera[1] * n]
  }

  const manga = new ImageData(ANCHO_MANGA, LADO)
  for (let j = 0; j < LADO; j++) {
    const t = (0.98 * (j + 0.5)) / LADO
    const extremos = [[hombro, fuera], [sobaco, dentro]].map(([a, b]) => [mezclar(a[0], b[0], t), mezclar(a[1], b[1], t)])
    const eje = [0, 1].map(k => (extremos[0][k] + extremos[1][k]) / 2)
    // Los bordes no son del todo rectos: se acaba donde acaba la tela
    const [a, b] = extremos.map(([x, y]) => {
      const r = Math.hypot(x - eje[0], y - eje[1])
      const u = [(x - eje[0]) / r, (y - eje[1]) / r]
      let n = 0
      while (n < r * 1.12 && opaco(Math.round(eje[0] + u[0] * n), Math.round(eje[1] + u[1] * n))) n++
      const hasta = Math.max(0, (n > r * 0.3 ? n : r) * 0.97 - 3)
      return [eje[0] + u[0] * hasta, eje[1] + u[1] * hasta]
    })
    for (let i = 0; i < ANCHO_MANGA; i++) {
      const s = (i + 0.5) / ANCHO_MANGA
      const x = Math.round(mezclar(a[0], b[0], s)), y = Math.round(mezclar(a[1], b[1], s))
      const o = (j * ANCHO_MANGA + i) * 4
      if (opaco(x, y)) for (let c = 0; c < 3; c++) manga.data[o + c] = d[(y * w + x) * 4 + c] * luz[c]
      else if (i || j) manga.data.copyWithin(o, o - 4 * (i ? 1 : ANCHO_MANGA), o - 4 * (i ? 1 : ANCHO_MANGA) + 3) // como lo de al lado
      manga.data[o + 3] = 255
    }
  }
  return manga
}

function nuevoLienzo(ancho) {
  const c = document.createElement('canvas')
  c.width = ancho
  c.height = LADO
  return c
}

/**
 * Devuelve null si con ese tipo de prenda no se puede (el calzado). Si no:
 * cuerpo: el patron de delante y, a su derecha, el de detras. detras: si hay foto de la espalda
 * mangas: las cuatro caras, de izquierda a derecha: manga izquierda y derecha por delante, y las mismas por detras. null si no se ven
 * base: el color de la tela. lisa: si lo es por los lados (la espalda sin foto va de ese color; si no, repite la tela)
 */
export async function leerEstampado(prenda) {
  if (TIPOS[prenda.tipo].slot === 'calzado') return null
  const delante = await leerLado(prenda.foto, prenda)
  if (!delante) return null
  const detras = prenda.fotoDetras ? await leerLado(prenda.fotoDetras, prenda, delante.tela).catch(e => console.error(e)) : null
  const cuerpo = nuevoLienzo(LADO * 2)
  const p = cuerpo.getContext('2d')
  p.putImageData(delante.patron, 0, 0)
  p.putImageData(detras?.patron ?? sinEscote(delante), LADO, 0)

  // Si solo se ve una manga, la otra es igual. En la foto de la espalda estan cambiadas de lado
  let [a, b] = delante.mangas
  a ??= b
  b ??= a
  const [d, c] = detras?.mangas ?? []
  const caras = [a, b, c ?? d ?? a, d ?? c ?? b]
  const mangas = a && nuevoLienzo(ANCHO_MANGA * 4)
  if (mangas) caras.forEach((cara, i) => mangas.getContext('2d').putImageData(cara, i * ANCHO_MANGA, 0))
  return { cuerpo, mangas: mangas ?? null, detras: !!detras, base: `rgb(${delante.tela.map(v => Math.min(255, Math.round(v))).join()})`, lisa: delante.lisa }
}

// comoEsta: el color de la tela en la otra foto, para que las dos queden igual aunque la luz no lo fuera
// Sin foto de la espalda vale la de delante, pero alli no hay escote: en su sitio sigue la tela de los lados
function sinEscote({ patron, conEscote }) {
  if (!conEscote) return patron
  const r = new ImageData(new Uint8ClampedArray(patron.data), LADO, LADO)
  const a = Math.round(LADO * 0.29), b = LADO - 1 - a
  for (let j = 0; j < LADO * 0.24; j++) for (let i = a + 1; i < b; i++) {
    const de = (j * LADO + (i < LADO / 2 ? 2 * a - i : 2 * b - i)) * 4
    r.data.copyWithin((j * LADO + i) * 4, de, de + 4)
  }
  return r
}

// La etiqueta de dentro del cuello se ve en la foto, pero puesta no: una mancha pequeña de otro color, suelta y arriba en el centro
function quitarEtiqueta({ data }, puesto, tela) {
  const otro = i => puesto[i] === 1 && Math.hypot(...tela.map((v, k) => v - data[i * 4 + k])) > 45
  const visto = new Uint8Array(puesto.length)
  for (let j = 0; j < LADO * 0.12; j++) for (let i = Math.round(LADO * 0.28); i < LADO * 0.72; i++) {
    const mancha = [], pila = [j * LADO + i]
    let x0 = LADO, x1 = 0, abajo = 0
    while (pila.length) {
      const k = pila.pop(), x = k % LADO
      if (visto[k] || !otro(k)) continue
      visto[k] = 1
      mancha.push(k)
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); abajo = Math.max(abajo, Math.floor(k / LADO))
      for (const v of [x && k - 1, x < LADO - 1 && k + 1, k - LADO, k + LADO]) if (v > 0 && v < visto.length) pila.push(v)
    }
    // Un cuello de otro color va de lado a lado, y un dibujo baja mas
    if (mancha.length && x1 - x0 < LADO * 0.15 && abajo < LADO * 0.14) for (const k of mancha) for (let c = 0; c < 3; c++) data[k * 4 + c] = tela[c]
  }
}

async function leerLado(foto, prenda, comoEsta) {
  const { tipo, color } = prenda
  const { slot } = TIPOS[tipo]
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
  const medidas = medidasPrenda(prenda)
  let lados, cruce // cruce: la fila de la entrepierna
  let mangas = () => []
  let ocupa = 1 // que parte del ancho del patron es foto, para no ensanchar el dibujo
  if (piernas) {
    cruce = filas.findIndex((f, y) => y > y0 + (y1 - y0) * 0.15 && f.length > 1 && filas[Math.min(y1, y + 8)].length > 1)
  } else {
    lados = ladosTronco(filas, y0, y1, tipo)
    if (!esFalda) { // arriba del todo esta el cuello: el patron acaba en los hombros
      const [a, b] = lados(Math.round(y0 + (y1 - y0) * 0.6)) ?? [0, w]
      const [izq, der] = lados(y0) ?? [a, b]
      mangas = luz => [leerManga({ d, w, h, alfa, filas, luz }, -1, izq, der - izq), leerManga({ d, w, h, alfa, filas, luz }, 1, der, der - izq)]
      const hombro = x => { for (let y = y0; y < y1; y++) if (alfa(Math.round(x), y) > 128) return y; return y0 }
      y0 = Math.min(y0 + (y1 - y0) * 0.2, (hombro(a + (b - a) * 0.22) + hombro(b - (b - a) * 0.22)) / 2)
      ocupa = limitar(((b - a) / (y1 - y0)) * (medidas.largo / medidas.vuelta), 0.6, 1.2)
    }
  }

  // El color de la tela, y cuanto hay que corregir la luz: si has dicho que es blanca o gris, tiene que salir blanca o gris
  const canales = [[], [], []]
  for (let i = 0; i < d.length; i += 4 * 7) if (d[i + 3] > 200) for (let k = 0; k < 3; k++) canales[k].push(d[i + k])
  const base = canales.map(mediana)
  const deberia = ['blanco', 'gris'].includes(color) ? parseInt(COLORES[color].hex.slice(1), 16) : null
  const parecida = comoEsta && Math.hypot(...base.map((v, k) => v - comoEsta[k])) < 90
  const luz = base.map((v, k) => {
    if (parecida) return limitar(comoEsta[k] / v, 0.75, 1.5)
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

  const tela = base.map((v, k) => v * luz[k])
  const sale = new ImageData(LADO, LADO)
  const puesto = new Uint8Array(LADO * LADO)
  const partido = medidas.entrepierna // a que altura del patron queda la entrepierna del muñeco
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
        if (lisa && (u < 0 || u > 1)) {
          lado = null
          sale.data.set(tela, (j * LADO + i) * 4)
          puesto[j * LADO + i] = 2
        }
        if (u < 0) u = Math.min(1, -u) // mas alla de la costura, la tela del lado del reves
        if (u > 1) u = Math.max(0, 2 - u)
      }
      const o = (j * LADO + i) * 4
      if (lado) {
        const x = Math.round(lado[0] + (lado[1] - lado[0]) * (0.025 + 0.95 * u)) // sin el borde, que coge algo del fondo
        const n = (y * w + x) * 4
        if (d[n + 3] > 200 && alfa(x, Math.max(0, y - 4)) > 200 && (piernas || alfa(x, Math.min(h - 1, y + 6)) > 200)) { // los cantos de arriba y de abajo tambien cogen fondo
          for (let k = 0; k < 3; k++) sale.data[o + k] = d[n + k] * luz[k]
          puesto[j * LADO + i] = 1
        }
      }
    }
  }
  if (lisa && !piernas && !esFalda) quitarEtiqueta(sale, puesto, tela)
  // Donde la foto no llega (el cuello, la caida del hombro) sigue la tela de al lado
  for (let j = 0; j < LADO; j++) {
    const llenos = []
    for (let i = 0; i < LADO; i++) if (puesto[j * LADO + i] === 1) llenos.push(i)
    if (llenos.length < LADO * 0.12 || llenos.length === LADO) continue
    for (let i = 0, n = 0; i < LADO; i++) {
      if (puesto[j * LADO + i]) continue
      while (n < llenos.length - 1 && Math.abs(llenos[n + 1] - i) <= Math.abs(llenos[n] - i)) n++
      const reflejo = 2 * llenos[n] - i
      const de = (j * LADO + (puesto[j * LADO + reflejo] === 1 && reflejo >= 0 && reflejo < LADO ? reflejo : llenos[n])) * 4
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
  return { patron: sale, mangas: mangas(luz), tela, lisa, conEscote: !piernas && !esFalda }
}
