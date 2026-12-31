// Prepara las cejas y las pestañas de public/cuerpo, pelo a pelo, y el relieve de la cara, con lo de Mindfront para MakeHuman (CC0).
// En el modelo cada pelo es un tubo de tres lados: aqui queda solo la linea del centro, y el ancho lo pone mechones.js.
// Uso, con playwright-core instalado: node herramientas/hacer-cejas.mjs <carpeta con eyebrows01, eyelashes01 y skins02 descomprimidos> <public/cuerpo>
// https://static.makehumancommunity.org/assets/assetpacks/eyebrows01.html, eyelashes01.html y skins02.html
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'

const [pack, salida] = process.argv.slice(2)
const CEJAS = [9, 3, 4, 1, 2, 10, 5, 6, 11, 12, 13, 14] // las de la app, en orden
const PESTANAS = [3, 2] // de hombre y de mujer

const lineas = ruta => readFileSync(ruta, 'utf8').split('\n').map(l => l.trim().split(/\s+/))

function leer(que, n) {
  const dos = String(n).padStart(2, '0'), carpeta = join(pack, que, `mindfront_${que}_${dos}`)
  const obj = lineas(join(carpeta, `mind_${que}_${dos}.obj`)), v = obj.filter(l => l[0] === 'v').map(l => l.slice(1, 4).map(Number))
  const sujeto = lineas(join(carpeta, `mindfront_${que}_${dos}.mhclo`)), refs = sujeto.slice(sujeto.findIndex(l => l[0] === 'verts') + 1).filter(l => l.length === 9).map(l => l.map(Number))
  if (refs.length !== v.length || v.length % 3) throw new Error(`${que} ${n}: ${refs.length} puntos de ${v.length}`)
  const unidos = new Set() // anillos que siguen al de antes
  for (const l of obj) if (l[0] === 'f') { const a = [...new Set(l.slice(1).map(e => Math.floor((parseInt(e) - 1) / 3)))].sort((a, b) => a - b); if (a.length === 2 && a[1] === a[0] + 1) unidos.add(a[1]) }
  const centros = Array.from({ length: v.length / 3 }, (_, i) => [0, 1, 2].map(k => (v[i * 3][k] + v[i * 3 + 1][k] + v[i * 3 + 2][k]) / 3))
  return { v, refs, unidos, centros }
}

/** Cuantos puntos; de cada uno, los tres del cuerpo a los que va pegado, si sigue al anterior, cuanto de los dos primeros y cuanto se separa */
function guardar(nombre, { v, refs, unidos, centros }) {
  const n = centros.length, b = Buffer.alloc(4 + n * 18)
  b.writeUInt32LE(n)
  centros.forEach((c, i) => {
    const r = refs[i * 3]
    for (let k = 0; k < 3; k++) b.writeUInt16LE(r[k], 4 + i * 6 + k * 2)
    b.writeUInt16LE(unidos.has(i) ? 1 : 0, 4 + n * 6 + i * 2)
    for (let k = 0; k < 2; k++) b.writeInt16LE(Math.round(r[3 + k] * 4096), 4 + n * 8 + i * 4 + k * 2)
    for (let k = 0; k < 3; k++) b.writeInt16LE(Math.round((r[6 + k] + c[k] - v[i * 3][k]) * 1e4), 4 + n * 12 + i * 6 + k * 2) // en micras
  })
  const todo = gzipSync(b, { level: 9 })
  writeFileSync(join(salida, nombre + '.bin'), todo)
  console.log(nombre, n - unidos.size, 'pelos', (todo.length / 1024).toFixed(0), 'KB')
}

const navegador = await chromium.launch({ channel: 'chrome' })
const pagina = await navegador.newPage()
await pagina.setContent('<canvas id="lienzo" width="192" height="72"></canvas>')
for (const [i, n] of CEJAS.entries()) {
  const ceja = leer('eyebrows', n)
  guardar('ceja-' + (i + 1), ceja)
  // El dibujo del boton de la app
  const url = await pagina.evaluate(({ centros, unidos }) => {
    const x = lienzo.getContext('2d'), sigue = new Set(unidos)
    const lado = centros.map(([a, b]) => [Math.abs(a), b])
    const [x0, x1] = [Math.min(...lado.map(p => p[0])), Math.max(...lado.map(p => p[0]))], y = lado.reduce((s, p) => s + p[1], 0) / lado.length, e = 180 / (x1 - x0)
    x.clearRect(0, 0, 192, 72)
    x.lineWidth = 1
    x.beginPath()
    centros.forEach(([a, b], i) => { if (a > 0) x[sigue.has(i) ? 'lineTo' : 'moveTo'](6 + (a - x0) * e, 36 - (b - y) * e) })
    x.stroke()
    return lienzo.toDataURL('image/webp', 0.85)
  }, { centros: ceja.centros, unidos: [...ceja.unidos] })
  writeFileSync(join(salida, `dibujo-ceja-${i + 1}.webp`), Buffer.from(url.split(',')[1], 'base64'))
}
for (const [i, n] of PESTANAS.entries()) guardar('pestana-' + (i + 1), leer('eyelashes', n))

// El relieve de los parpados, los labios y las arrugas finas: solo el trozo de la cara (CARA, en piel.js), que en los bordes se queda en nada
const relieve = join(pack, 'skins', 'mindfront_skin_male_african_middleage', 'skin_male_african_middleage_NRM.png')
const url = await pagina.evaluate(async src => {
  const imagen = new Image()
  imagen.src = src
  await imagen.decode()
  lienzo.width = 560
  lienzo.height = 760
  const x = lienzo.getContext('2d')
  x.drawImage(imagen, -1390, -700)
  const datos = x.getImageData(0, 0, 560, 760), d = datos.data
  const suave = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
  for (let b = 0; b < 760; b++) for (let a = 0; a < 560; a++) {
    const o = (b * 560 + a) * 4, k = suave(225, 300, a) * suave(560, 520, a) * suave(30, 110, b) * suave(730, 650, b)
    d[o] = 128 + (d[o] - 128) * k
    d[o + 1] = 128 + (d[o + 1] - 128) * k
    d[o + 2] = 128
  }
  x.putImageData(datos, 0, 0)
  return lienzo.toDataURL('image/webp', 0.92)
}, 'data:image/png;base64,' + readFileSync(relieve).toString('base64'))
writeFileSync(join(salida, 'relieve-cara.webp'), Buffer.from(url.split(',')[1], 'base64'))
await navegador.close()
