// Plancha la foto de una prenda, ya sin fondo: quita las sombras y las arrugas y endereza las hechas desde los pies.
// Va por reglas, sin IA. La foto de antes se guarda en fotoOriginal, para poder volver a ella
import { TIPOS } from './catalogo.js'

const LADO = 512 // lado maximo de la foto que sale
const GRANO = 8 // para que el ruido de lo casi negro no cuente
const MUCHO_DIBUJO = 0.25 // con mas parte de dibujo que esto (cuadros, flores, encaje) no se sabe que es arruga
const QUEDA = 0.2 // lo que se deja de cada arruga, para que siga pareciendo tela

const mediana = v => v.sort((a, b) => a - b)[v.length >> 1]
const limitar = (v, a, b) => Math.min(b, Math.max(a, v))

// Lo que se plancha solo. En los vaqueros se iria el lavado; en lo de punto y los abrigos, el relieve, y en faldas y vestidos,
// los volantes. Eso, solo si se pide. El calzado, nunca
export const sePlancha = tipo => TIPOS[tipo].slot !== 'calzado'
export const sePlanchaSolo = tipo => TIPOS[tipo].slot === 'arriba' || ['sudadera', 'chaqueta_chandal', 'pantalon', 'pantalon_vestir', 'chandal', 'pantalon_corto'].includes(tipo)

// Suma los cambios de brillo de punto a punto (gx a la derecha, gy abajo; NaN si por ahi no hay tela) y da el brillo de cada uno.
// Primero en pequeño y luego en grande: asi llega enseguida de una punta a otra
function sumarCambios(gx, gy, w, h) {
  const r = new Float32Array(w * h)
  const W = w >> 1, H = h >> 1
  if (Math.min(W, H) > 3) {
    const GX = new Float32Array(W * H), GY = new Float32Array(W * H)
    const doble = (g, i, sigue, otro) => { // dos pasos seguidos, la media de las dos filas
      const t = [i, i + otro].map(k => g[k] + g[k + sigue]).filter(v => v === v)
      return t.length ? t.reduce((c, v) => c + v, 0) / t.length : NaN
    }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * 2 * w + x * 2
      GX[y * W + x] = x < W - 1 ? doble(gx, i, 1, w) : NaN
      GY[y * W + x] = y < H - 1 ? doble(gy, i, w, 1) : NaN
    }
    const chico = sumarCambios(GX, GY, W, H)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) r[y * w + x] = chico[Math.min(H - 1, y >> 1) * W + Math.min(W - 1, x >> 1)]
  }
  for (let v = 0; v < 50; v++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x
    let suma = 0, vecinos = 0
    const mira = (g, k, signo) => { if (g === g) { suma += r[k] + signo * g; vecinos++ } }
    if (x < w - 1) mira(gx[i], i + 1, -1)
    if (x) mira(gx[i - 1], i - 1, 1)
    if (y < h - 1) mira(gy[i], i + w, -1)
    if (y) mira(gy[i - w], i - w, 1)
    if (vecinos) r[i] += 1.7 * (suma / vecinos - r[i])
  }
  return r
}

// Una foto hecha desde los pies: el bajo esta mas cerca y sale mas ancho que el pecho. Se deshace, fila a fila.
// Solo en lo que tiene los lados rectos: un vestido o una falda pueden ser asi
function enderezar(c) {
  const { width: w, height: h } = c
  const d = c.getContext('2d').getImageData(0, 0, w, h).data
  const tela = (x, y) => d[(y * w + x) * 4 + 3] > 128
  let y0 = -1, y1 = 0, suma = 0, total = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (tela(x, y)) { if (y0 < 0) y0 = y; y1 = y; suma += x; total++ }
  const centro = Math.round(suma / total), alto = y1 - y0
  const ancho = (desde, hasta) => { // el del trozo del medio, sin las mangas
    const lista = []
    for (let y = Math.round(y0 + alto * desde); y < y0 + alto * hasta; y++) {
      let a = centro, b = centro
      while (a > 0 && tela(a - 1, y)) a--
      while (b < w - 1 && tela(b + 1, y)) b++
      lista.push(b - a + 1)
    }
    return mediana(lista)
  }
  const crece = Math.min(0.35, Math.log(ancho(0.85, 0.95) / ancho(0.5, 0.6)) / 0.35) // el logaritmo, de arriba abajo
  if (!(crece > 0.12)) return c
  const escala = y => Math.exp(crece * (0.5 - (y - y0) / alto))
  // A lo alto, igual: lo de abajo tambien sale mas largo de la cuenta
  const donde = [0]
  for (let y = y0; y <= y1; y++) donde.push(donde.at(-1) + escala(y))
  const f = Math.min(1, LADO / Math.max(w * escala(y0), donde.at(-1)))
  const r = document.createElement('canvas')
  r.width = Math.ceil(w * escala(y0) * f)
  r.height = Math.ceil(donde.at(-1) * f)
  const sale = new ImageData(r.width, r.height)
  for (let j = 0, n = 0; j < r.height; j++) {
    while (n < alto && donde[n + 1] < j / f) n++
    const y = Math.min(h - 1.001, y0 + n + (j / f - donde[n]) / (donde[n + 1] - donde[n]))
    const s = escala(y) * f
    for (let i = 0; i < r.width; i++) {
      const x = centro + (i - r.width / 2) / s
      if (x < 0 || x >= w - 1) continue
      // Entre los cuatro puntos de alrededor. Lo transparente no pone color
      const k = (Math.floor(y) * w + Math.floor(x)) * 4, tx = x % 1, ty = y % 1, color = [0, 0, 0]
      let alfa = 0
      for (const [o, q] of [[k, (1 - tx) * (1 - ty)], [k + 4, tx * (1 - ty)], [k + w * 4, (1 - tx) * ty], [k + w * 4 + 4, tx * ty]]) {
        const a = d[o + 3] * q
        alfa += a
        for (let v = 0; v < 3; v++) color[v] += d[o + v] * a
      }
      if (alfa) sale.data.set([...color.map(v => v / alfa), alfa], (j * r.width + i) * 4)
    }
  }
  r.getContext('2d').putImageData(sale, 0, 0)
  return r
}

// Quita las sombras y deja una luz pareja. El borde de una sombra o de una arruga es difuso y el de un dibujo es nitido:
// se suman solo los cambios suaves de brillo (Retinex), y eso es la luz. Devuelve false si hay demasiado dibujo
function igualarLuz(d, ancho, alto) {
  const w = ancho >> 1, h = alto >> 1 // a la mitad de tamaño
  const l = new Float32Array(w * h).fill(NaN) // logaritmo del brillo
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let suma = 0, vale = true
    for (const i of [0, 1, ancho, ancho + 1]) {
      const o = (y * 2 * ancho + x * 2 + i) * 4
      suma += d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11
      vale &&= d[o + 3] > 200
    }
    if (vale) l[y * w + x] = Math.log(suma / 4 + GRANO)
  }
  // Dibujo: el cambio pasa casi todo entre dos puntos. En una sombra o una arruga se reparte entre muchos.
  // En lo oscuro cuenta menos: ahi la trama y las arrugas finas cambian mucho en proporcion
  const dibujo = new Uint8Array(w * h)
  for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) {
    const i = y * w + x
    for (const q of [1, w]) {
      const cerca = Math.abs(l[i + q] - l[i - q])
      if (cerca * (1 - 16 / (Math.exp(l[i]) + 16)) > 0.16 && cerca > Math.abs(l[i + 4 * q] - l[i - 4 * q]) * 0.7) dibujo[i] = dibujo[i - q] = dibujo[i + q] = 1
    }
  }
  const cambio = sigue => l.map((v, i) => ((l[i + sigue] - v) * (dibujo[i] || dibujo[i + sigue] ? 0 : 1)))
  const luz = sumarCambios(cambio(1), cambio(w), w, h)
  const orden = luz.filter((_, i) => l[i] === l[i]).sort()
  if (!orden.length || dibujo.reduce((t, v) => t + v, 0) > orden.length * MUCHO_DIBUJO) return false
  const plena = orden[Math.floor(orden.length * 0.7)]
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) {
    // La luz en ese punto, entre los cuatro de alrededor
    const fx = limitar((x - 0.5) / 2, 0, w - 1.001), fy = limitar((y - 0.5) / 2, 0, h - 1.001)
    const i = Math.floor(fy) * w + Math.floor(fx), tx = fx % 1, ty = fy % 1
    let suma = 0, peso = 0
    for (const [k, q] of [[i, (1 - tx) * (1 - ty)], [i + 1, tx * (1 - ty)], [i + w, (1 - tx) * ty], [i + w + 1, tx * ty]]) if (l[k] === l[k]) { suma += luz[k] * q; peso += q }
    if (!peso) continue
    const sube = Math.exp(plena - suma / peso)
    for (let k = (y * ancho + x) * 4, fin = k + 3; k < fin; k++) d[k] = (d[k] + GRANO) * sube - GRANO
  }
  return true
}

// Lo que se aparta poco del color de su tela es arruga y casi se borra; lo que se aparta mucho es dibujo y se queda.
// Puede haber varias telas (las mangas de otro color): cada una con al menos el 8% de la prenda
function alisar(d) {
  const lejos = (i, c) => Math.hypot(d[i] - c[0], d[i + 1] - c[1], d[i + 2] - c[2])
  const margen = c => 16 + (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * 0.09
  let resto = []
  for (let i = 0; i < d.length; i += 4 * 5) if (d[i + 3] > 200) resto.push(i)
  const minimo = resto.length * 0.08
  const telas = []
  while (telas.length < 4) {
    // El color que mas se repite, y la mediana de los que se le parecen
    const votos = new Map()
    for (const i of resto) { const k = (d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4); votos.set(k, (votos.get(k) ?? 0) + 1) }
    let mejor = null
    for (const [k, n] of votos) if (!mejor || n > mejor[1]) mejor = [k, n]
    if (!mejor) break
    let c = [mejor[0] >> 8, (mejor[0] >> 4) & 15, mejor[0] & 15].map(v => v * 16 + 8)
    const suyos = resto.filter(i => lejos(i, c) < margen(c) * 2)
    if (suyos.length < minimo) break
    c = [0, 1, 2].map(k => mediana(suyos.map(i => d[i + k])))
    telas.push(c)
    resto = resto.filter(i => lejos(i, c) >= margen(c) * 2)
  }
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue
    for (const c of telas) {
      const t = limitar(lejos(i, c) / margen(c) - 1, 0, 1)
      if (t === 1) continue
      const deja = QUEDA + (1 - QUEDA) * t * t * (3 - 2 * t)
      for (let k = 0; k < 3; k++) d[i + k] = c[k] + (d[i + k] - c[k]) * deja
      break
    }
  }
}

// La foto planchada, o null si la tela tiene demasiado dibujo
async function plancharFoto(foto, tipo) {
  const imagen = await createImageBitmap(foto)
  let c = document.createElement('canvas')
  c.width = imagen.width
  c.height = imagen.height
  c.getContext('2d').drawImage(imagen, 0, 0)
  imagen.close()
  if (['arriba', 'medio'].includes(TIPOS[tipo].slot)) c = enderezar(c)
  const p = c.getContext('2d')
  const datos = p.getImageData(0, 0, c.width, c.height)
  if (!igualarLuz(datos.data, c.width, c.height)) return null
  alisar(datos.data)
  p.putImageData(datos, 0, 0)
  return new Promise(ok => c.toBlob(ok, 'image/webp', 0.85))
}

/**
 * Plancha (o deja como estaban, con si = false) las fotos de la prenda. Cada original se queda en su campo acabado en Original.
 * Devuelve false si se ha pedido y no se puede
 */
export async function planchar(prenda, si) {
  const { tipo } = prenda
  const original = campo => prenda[campo + 'Original'] ?? prenda[campo]
  const hechas = []
  for (const campo of ['foto', 'fotoDetras']) {
    const antes = original(campo)
    if (antes) hechas.push({ campo, antes, nueva: si ? await plancharFoto(antes, tipo) : null })
  }
  for (const { campo, antes, nueva } of hechas) {
    // Si mientras tanto se ha quitado o cambiado la foto, esta ya no vale
    if (original(campo) === antes) Object.assign(prenda, { [campo]: nueva ?? antes, [campo + 'Original']: nueva && antes })
  }
  return !si || !!prenda.fotoOriginal
}
