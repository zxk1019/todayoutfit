import { TIPOS, COLORES, nombrePrenda } from './catalogo.js'
import { diasEntre } from './fechas.js'
import { tr } from './idioma.js'

// Cuanto abriga una prenda
function calor(p) {
  const t = TIPOS[p.tipo]
  let c = t.calor
  if (t.slot === 'medio' || t.slot === 'abrigo') {
    if (p.grosor === 'fina') c -= 1
    if (p.grosor === 'gruesa') c += 1
  }
  return Math.max(c, 0)
}

// Cuanto tiene que abrigar el outfit segun la sensacion termica
export function calorNecesario(temp) {
  return Math.min(Math.max((22 - temp) / 2.5, 0), 9)
}

export function claveOutfit(ids) {
  return [...ids].sort((a, b) => a - b).join('-')
}

const slot = p => TIPOS[p.tipo].slot

// Penalizacion por haberla llevado hace 1, 2 o 3-6 dias
const REPETIR = { arriba: [3, 2, 1], completo: [3, 2, 1], abajo: [1, 0.5, 0] }

// Numero entre 0 y 1 que sale siempre igual para el mismo texto
function azar(texto) {
  let h = 2166136261
  for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) / 4294967296
}

function coloresFuertes(prendas) {
  return prendas.filter(p => !COLORES[p.color].neutro).length
}

/**
 * prendas: las disponibles ese dia
 * tiempo: { tDia, tManana, lluvia } (sensacion termica ya ajustada)
 * usos: outfits de dias anteriores { fecha, prendaIds }
 * valoraciones: { prendaIds, valor }
 * excluir: Set de claves de outfits que no hay que volver a sacar
 * fecha: dia para el que se recomienda
 */
export function recomendar({ prendas, tiempo, usos, valoraciones, excluir, fecha }) {
  const { tDia, tManana, lluvia } = tiempo
  const notas = []

  let candidatas = prendas
  if (lluvia) {
    candidatas = prendas.filter(p => !p.evitaLluvia && !TIPOS[p.tipo].evitaLluvia)
    notas.push(tr('Va a llover: llevate paraguas.'))
    if (candidatas.length < prendas.length) notas.push(tr('He quitado la ropa que no va bien con lluvia.'))
  }
  // Reglas fijas: ropa de verano solo con calor, abrigo gordo solo con frio
  candidatas = candidatas.filter(p => {
    if (TIPOS[p.tipo].verano && (tDia < 20 || tManana < 15)) return false
    if (slot(p) === 'abrigo' && calor(p) >= 4 && tDia >= 16) return false
    return true
  })

  const por = s => candidatas.filter(p => slot(p) === s)
  const bases = []
  for (const a of por('arriba')) for (const b of por('abajo')) bases.push([a, b])
  for (const v of por('completo')) bases.push([v])
  if (!bases.length) {
    return { error: tr('Hace falta al menos una prenda de arriba y una de abajo disponibles (o un vestido).') }
  }
  const medios = [null, ...por('medio')]
  const abrigos = [null, ...por('abrigo')]
  const calzados = por('calzado').length ? por('calzado') : [null]

  // Cuando se llevo cada prenda por ultima vez, y que outfits se llevaron hace poco
  const ultimoUso = new Map()
  const recientes = new Set()
  for (const u of usos) {
    const dias = diasEntre(u.fecha, fecha)
    if (dias < 1) continue
    for (const id of u.prendaIds) {
      if (!ultimoUso.has(id) || dias < ultimoUso.get(id)) ultimoUso.set(id, dias)
    }
    if (dias <= 14) recientes.add(claveOutfit(u.prendaIds))
  }

  // Lo que ha aprendido de los 👍/👎: por parejas de prendas y por outfit entero
  const pares = new Map()
  const exactos = new Map()
  for (const v of valoraciones) {
    const ids = [...v.prendaIds].sort((a, b) => a - b)
    exactos.set(ids.join('-'), (exactos.get(ids.join('-')) ?? 0) + v.valor)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const k = ids[i] + '-' + ids[j]
        pares.set(k, (pares.get(k) ?? 0) + v.valor)
      }
    }
  }

  // Outfits descartados con "Otra": tampoco quiere uno casi igual
  const descartados = [...excluir].map(k => new Set(k.split('-').map(Number)))

  const necesario = calorNecesario(tDia)
  const opciones = []

  for (const base of bases) {
    for (const medio of medios) {
      for (const abrigo of abrigos) {
        for (const calzado of calzados) {
          const outfit = [...base, medio, abrigo, calzado].filter(Boolean)
          const formales = outfit.map(p => TIPOS[p.tipo].formal)
          if (Math.max(...formales) - Math.min(...formales) > 1) continue
          const ids = outfit.map(p => p.id).sort((a, b) => a - b)
          const clave = ids.join('-')
          if (excluir.has(clave)) continue

          let puntos = 0
          const total = outfit.reduce((s, p) => s + calor(p), 0)
          puntos -= 1.5 * Math.abs(total - necesario)
          puntos -= 3 * Math.max(0, coloresFuertes(outfit) - 1)
          if (lluvia && abrigo && TIPOS[abrigo.tipo].impermeable) puntos += 1.5

          for (const p of outfit) {
            const dias = ultimoUso.get(p.id)
            const tabla = REPETIR[slot(p)]
            if (dias && tabla && dias <= 6) puntos -= tabla[Math.min(dias, 3) - 1]
          }
          if (recientes.has(clave)) puntos -= 3
          for (const d of descartados) {
            const comunes = ids.filter(id => d.has(id)).length
            puntos -= 1.5 * Math.max(0, comunes - Math.floor(ids.length / 2))
          }

          // Media de las parejas: asi un solo 👍 no hace que salga siempre casi el mismo outfit
          let gustos = 0
          let numPares = 0
          for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
              const v = pares.get(ids[i] + '-' + ids[j]) ?? 0
              gustos += Math.min(Math.max(v, -3), 3)
              numPares++
            }
          }
          if (numPares) puntos += 1.5 * (gustos / numPares)
          if ((exactos.get(clave) ?? 0) < 0) puntos -= 5

          opciones.push({ outfit, clave, puntos, desempate: azar(fecha + ':' + clave) })
        }
      }
    }
  }

  if (!opciones.length) return { error: tr('No quedan mas combinaciones con la ropa disponible.') }

  // Elige entre las mejores, siempre la misma para el mismo dia
  opciones.sort((a, b) => b.puntos - a.puntos || a.desempate - b.desempate)
  const mejores = opciones.filter(o => o.puntos >= opciones[0].puntos - 1.5).slice(0, 5)
  const elegida = mejores[Math.floor(azar(fecha + ':' + excluir.size) * mejores.length)]

  // Si por la mañana hace bastante mas frio, una prenda extra que te puedas quitar
  let extra = null
  const diferencia = calorNecesario(tManana) - necesario
  if (diferencia >= 1.6) {
    const ocupados = new Set(elegida.outfit.map(slot))
    const formales = elegida.outfit.map(p => TIPOS[p.tipo].formal)
    const posibles = candidatas.filter(p => {
      if (ocupados.has(slot(p)) || !['medio', 'abrigo'].includes(slot(p))) return false
      const f = TIPOS[p.tipo].formal
      return Math.max(...formales, f) - Math.min(...formales, f) <= 1
    })
    let mejor = Infinity
    for (const p of posibles) {
      const coste = Math.abs(calor(p) - diferencia) + 3 * Math.max(0, coloresFuertes([...elegida.outfit, p]) - 1)
      if (coste < mejor) { mejor = coste; extra = p }
    }
    if (extra) notas.push(tr('Por la mañana hara {grados}°: llevate {prenda} y te la quitas luego.', { grados: Math.round(tManana), prenda: nombrePrenda(extra).toLowerCase() }))
  }

  return { prendas: elegida.outfit, extra, notas, clave: elegida.clave }
}
