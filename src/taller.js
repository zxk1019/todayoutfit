// Hilo aparte que calcula las formas del muñeco y de su ropa. Uno hace a la persona y de ahi sale el molde, que se
// reparte a los demas para la ropa (ver humano.js, molde.js y muneco.js)
import { alisarNormales, cargarHumano, normalesDe } from './humano.js'
import { crearMolde, darCara, piezasPersona } from './molde.js'
import { crearCuerpo, malla, marcar, plegar, posar, subir, vestir } from './muneco.js'

let modelo = null // los datos de MakeHuman, solo en el hilo de la persona
let molde = null
let hecho = ''
let cuerpo = null

// Por encima de la ropa: el pelo largo que caeria por dentro de un cuello o una capucha se aparta
function apartar(puntos, ropa) {
  const H = cuerpo.H
  const formas = ropa.flatMap(r => vestir(cuerpo, r.forma, r.debajo, r.tapada)).filter(p => p.f)
  const f = (x, y, z) => formas.reduce((d, p) => Math.min(d, p.f(x, y, z)), Infinity)
  const e = 0.002 * H, aire = 0.004 * H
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

async function persona({ datos, cara, accesorios, ruta, encima }) {
  modelo ??= await cargarHumano(ruta)
  const nuevo = JSON.stringify(datos) !== hecho
  if (nuevo) {
    molde = crearMolde(modelo, datos)
    cuerpo = crearCuerpo(molde)
    hecho = JSON.stringify(datos)
  }
  const piezas = piezasPersona(modelo, molde, darCara(modelo, molde, cara), accesorios)
  const hechas = Object.entries(piezas).map(([nombre, { malla: m, puntos }]) => {
    if (nombre === accesorios.pelo && encima.length) apartar(puntos, encima)
    posar(cuerpo, puntos, null, nombre === 'cuerpo' && Float32Array.from(modelo.brazo, v => v / 255))
    const normales = normalesDe(puntos, m.indices, m.de)
    if (nombre === 'cuerpo') alisarNormales(modelo, normales)
    const abrir = q => { const r = new Float32Array(m.de.length * 3); m.de.forEach((i, n) => { for (let k = 0; k < 3; k++) r[n * 3 + k] = q[i * 3 + k] }); return r }
    return { nombre, puntos: abrir(puntos), normales: abrir(normales), uv: m.uv, caras: m.indices, de: nombre === 'cuerpo' ? m.de : null }
  })
  const { vuelta, ...resto } = molde
  return { piezas: hechas, molde: nuevo ? resto : null }
}

function ropa({ molde: otro, prenda, debajo, tapada, puntos }) {
  if (otro) cuerpo = crearCuerpo(otro)
  const H = cuerpo.H
  const piezas = vestir(cuerpo, prenda, debajo, tapada)
  // La piel que queda dentro de la tela no se dibuja: asi no puede asomar
  const formas = piezas.filter(p => p.f).map(p => p.f)
  const tapa = Uint8Array.from({ length: cuerpo.piel.length / 3 }, (_, i) => {
    const [x, y, z] = cuerpo.piel.subarray(i * 3, i * 3 + 3)
    const suelto = cuerpo.deBrazo[i] && y < cuerpo.codo[1] // el antebrazo y la mano se mueven aparte: solo los tapa la manga
    return formas.some(f => (suelto ? f.manga?.(x, y, z) ?? 1 : f(x, y, z)) < -0.003 * H) ? 1 : 0
  })
  const paso = H / puntos
  return { tapa, piezas: piezas.map(({ f, caja, fino = 1, arruga, elastico, ...resto }) => {
    if (!f) {
      for (const linea of resto.bolas ? [resto.bolas] : resto.lineas) for (const q of linea) {
        if (arruga) subir(H, q, arruga)
        posar(cuerpo, q)
      }
      return resto
    }
    const m = malla(f, caja, paso * fino)
    marcar(f, H, m)
    if (arruga) plegar(H, m, arruga, elastico)
    posar(cuerpo, m.puntos, m.normales, m.deBrazo)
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
