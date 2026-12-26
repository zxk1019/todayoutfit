// Prepara los dibujos de public/cuerpo (pieles, pelo, cejas, pestañas y ojos) con los de MakeHuman (CC0), en webp.
// En la piel va pintada la ropa interior, para que el muñeco no salga nunca sin ella. Va de verde para poder cambiarle el
// color luego (ver piel.js).
// Uso, despues de hacer-cuerpo.mjs y con playwright-core instalado: node herramientas/hacer-texturas.mjs <carpeta de makehuman_system_assets> <public/cuerpo>
import { ropaInterior } from './ropa-interior.mjs'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'

const [pack, salida] = process.argv.slice(2)
const PIELES = {
  'm-african': 'young_african_female', 'h-african': 'young_african_male',
  'm-asian': 'young_asian_female', 'h-asian': 'young_asian_male',
  'm-caucasian': 'young_caucasian_female', 'h-caucasian': 'young_caucasian_male'
}
const PELOS = ['short01', 'short02', 'short03', 'short04', 'bob01', 'bob02', 'long01', 'ponytail01', 'braid01', 'afro01']
const OJOS = ['brown', 'brownlight', 'green', 'blue', 'grey', 'bluegreen']

// El cuerpo ya preparado: donde esta cada punto (de 0 a 1 de altura, y cuanto es de brazo) y donde cae en el dibujo
const bruto = gunzipSync(readFileSync(join(salida, 'cuerpo.bin')))
const largo = bruto.readUInt32LE(0), cab = JSON.parse(bruto.subarray(4, 4 + largo))
const leer = (Tipo, [desde, n]) => new Tipo(bruto.buffer.slice(bruto.byteOffset + 4 + largo + desde, bruto.byteOffset + 4 + largo + desde + n * Tipo.BYTES_PER_ELEMENT))
const v = leer(Float32Array, cab.puntos), huesosDe = leer(Uint8Array, cab.huesosDe), pesos = leer(Uint8Array, cab.pesos), de = leer(Uint16Array, cab.cuerpo.de)
const alturas = Array.from(de, i => v[i * 3 + 1]), suelo = Math.min(...alturas), alto = Math.max(...alturas) - suelo
const esBrazo = cab.huesos.map(h => /arm|hand|index|middle|ring|pinky|thumb/.test(h.nombre))
const cuerpo = {
  puntos: Array.from(de, i => [v[i * 3] / alto, (v[i * 3 + 1] - suelo) / alto, v[i * 3 + 2] / alto, [0, 1, 2, 3].reduce((s, k) => s + (esBrazo[huesosDe[i * 4 + k]] ? pesos[i * 4 + k] / 255 : 0), 0)]),
  uv: [...leer(Float32Array, cab.cuerpo.uv)],
  indices: [...leer(Uint16Array, cab.cuerpo.indices)]
}

const navegador = await chromium.launch({ channel: 'chrome' })
const pagina = await navegador.newPage()
await pagina.setContent('<canvas id="lienzo"></canvas>')
const enUrl = ruta => 'data:image/png;base64,' + readFileSync(ruta).toString('base64')
const pngDe = (carpeta, patron = /png$/) => enUrl(join(carpeta, readdirSync(carpeta).find(f => patron.test(f))))
const guardar = (nombre, url) => { writeFileSync(join(salida, nombre + '.webp'), Buffer.from(url.split(',')[1], 'base64')); console.log(nombre) }

// Pinta la ropa interior triangulo a triangulo. Devuelve tambien el color medio de la piel, para MEDIAS (cara.js)
const pintarPiel = async ([url, { puntos, uv, indices }, codigo]) => {
  const L = 2048, ropa = eval('(' + codigo + ')')
  const imagen = new Image()
  imagen.src = url
  await imagen.decode()
  lienzo.width = lienzo.height = L
  const x = lienzo.getContext('2d', { willReadFrequently: true })
  x.drawImage(imagen, 0, 0, L, L)
  const datos = x.getImageData(0, 0, L, L), d = datos.data
  const suave = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t) }
  for (let t = 0; t < indices.length; t += 3) {
    const q = [0, 1, 2].map(k => indices[t + k])
    if (q.every(n => ropa(...puntos[n]) < -0.03)) continue
    const [A, B, C] = q.map(n => [uv[n * 2] * L, (1 - uv[n * 2 + 1]) * L])
    const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
    if (Math.abs(det) < 1e-6) continue
    const margen = 2.5 / Math.sqrt(Math.abs(det)) // un poco por fuera, para que no asome la piel entre triangulos
    const [x0, y0] = [0, 1].map(k => Math.max(0, Math.floor(Math.min(A[k], B[k], C[k])) - 2))
    const [x1, y1] = [0, 1].map(k => Math.min(L - 1, Math.ceil(Math.max(A[k], B[k], C[k])) + 2))
    for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
      const px = X + 0.5 - A[0], py = Y + 0.5 - A[1]
      const u = (px * (C[1] - A[1]) - (C[0] - A[0]) * py) / det, w = ((B[0] - A[0]) * py - px * (B[1] - A[1])) / det
      if (u < -margen || w < -margen || u + w > 1 + margen) continue
      const r = ropa(...[0, 1, 2, 3].map(k => puntos[q[0]][k] * (1 - u - w) + puntos[q[1]][k] * u + puntos[q[2]][k] * w))
      const a = suave(-0.0006, 0.0006, r)
      if (!a) continue
      const verde = 220 * (1 - 0.18 * (1 - suave(0.001, 0.006, r))) // el borde, algo mas oscuro
      const o = (Y * L + X) * 4
      for (let k = 0; k < 3; k++) d[o + k] = d[o + k] * (1 - a) + (k === 1 ? verde : 0) * a
    }
  }
  const media = [0, 0, 0]
  let cuantos = 0
  for (let t = 0; t < indices.length; t += 30) {
    const n = indices[t], alto = puntos[n][1]
    if (alto > 0.7 || alto < 0.1 || ropa(...puntos[n]) > -0.02) continue
    const o = (Math.floor((1 - uv[n * 2 + 1]) * L) * L + Math.floor(uv[n * 2] * L)) * 4
    for (let k = 0; k < 3; k++) media[k] += d[o + k]
    cuantos++
  }
  x.putImageData(datos, 0, 0)
  return [lienzo.toDataURL('image/webp', 0.86), '#' + media.map(m => Math.round(m / cuantos).toString(16).padStart(2, '0')).join('')]
}

// Lo demas solo se achica. El pelo y las cejas quedan en gris, para teñirlos; los ojos marrones salian rojizos
const achicar = ([url, L, calidad, cambio]) => (async () => {
  const imagen = new Image()
  imagen.src = url
  await imagen.decode()
  lienzo.width = L
  lienzo.height = Math.round((L * imagen.height) / imagen.width)
  const x = lienzo.getContext('2d')
  x.clearRect(0, 0, lienzo.width, lienzo.height)
  x.drawImage(imagen, 0, 0, lienzo.width, lienzo.height)
  if (cambio) {
    const datos = x.getImageData(0, 0, lienzo.width, lienzo.height), d = datos.data
    const luz = o => d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11
    let suma = 0, cuantos = 0
    for (let o = 0; o < d.length; o += 4) if (d[o + 3] > 60) { suma += luz(o); cuantos++ }
    for (let o = 0; o < d.length; o += 4) {
      if (cambio === 'marron') {
        const rojo = d[o] - Math.max(d[o + 1], d[o + 2]), k = Math.min(1, Math.max(0, (rojo - 12) / 30))
        d[o] -= rojo * 0.35 * k
        d[o + 1] += rojo * 0.3 * k
        d[o + 2] += rojo * 0.06 * k
      } else d[o] = d[o + 1] = d[o + 2] = Math.min(255, 150 * (cambio === 'ceja' ? 1 : (luz(o) / (suma / cuantos)) ** 0.75))
    }
    x.putImageData(datos, 0, 0)
  }
  return lienzo.toDataURL('image/webp', calidad)
})()

for (const [nombre, carpeta] of Object.entries(PIELES)) {
  const [url, media] = await pagina.evaluate(pintarPiel, [pngDe(join(pack, 'skins', carpeta)), cuerpo, ropaInterior.toString()])
  guardar('piel-' + nombre, url)
  console.log('  color medio', media)
}
for (const n of PELOS) guardar('pelo-' + n, await pagina.evaluate(achicar, [pngDe(join(pack, 'hair', n), /diffuse.*png/), 1024, 0.84, 'pelo']))
for (let i = 1; i <= 12; i++) guardar('ceja-' + i, await pagina.evaluate(achicar, [pngDe(join(pack, 'eyebrows', 'eyebrow' + String(i).padStart(3, '0'))), 512, 0.84, 'ceja']))
guardar('pestana-1', await pagina.evaluate(achicar, [pngDe(join(pack, 'eyelashes', 'eyelashes01')), 512, 0.86, null]))
for (const c of OJOS) guardar('ojo-' + c, await pagina.evaluate(achicar, [enUrl(join(pack, 'eyes', 'materials', c + '_eye.png')), 512, 0.9, /brown/.test(c) ? 'marron' : null]))
await navegador.close()
