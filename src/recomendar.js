import { TIPOS, COLORES, nombrePrenda } from './catalogo.js'
import { diasEntre } from './fechas.js'
import { tr } from './idioma.js'

// Cuanto abriga una prenda
export function calor(p) {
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

export function pegaConElTiempo(p, { tDia, tManana }) {
  if (TIPOS[p.tipo].verano && (tDia < 20 || tManana < 15)) return false
  if (slot(p) === 'abrigo' && calor(p) >= 4 && tDia >= 16) return false
  return true
}

// Lo que suma o resta una prenda por el tiempo, aparte de lo que abriga
export function puntosPorTiempo(p, { tDia, lluvia }) {
  return (TIPOS[p.tipo].impermeable ? (lluvia ? 1.5 : -1) : 0) - (TIPOS[p.tipo].frio && tDia >= 20 ? 3 : 0)
}

// No mezclar deporte (bit 1) con arreglado (bit 4)
export const chocan = formales => (formales & 5) === 5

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
 * valoraciones: { prendaIds, valor }, de la mas antigua a la mas nueva
 * excluir: Set de claves de outfits que no hay que volver a sacar
 * fijadas: ids de las prendas que tienen que salir, aunque no peguen con el tiempo
 * fecha: dia para el que se recomienda
 */
export function recomendar({ prendas, tiempo, usos, valoraciones, excluir, fijadas = [], fecha }) {
  const { tDia, tManana, lluvia } = tiempo
  const notas = []
  const fija = p => fijadas.includes(p.id)

  let candidatas = prendas
  if (lluvia) {
    candidatas = prendas.filter(p => fija(p) || !(p.evitaLluvia || TIPOS[p.tipo].evitaLluvia))
    notas.push(tr('Va a llover: llevate paraguas.'))
    if (candidatas.length < prendas.length) notas.push(tr('He quitado la ropa que no va bien con lluvia.'))
  }
  // Reglas fijas: ropa de verano solo con calor, abrigo gordo solo con frio
  candidatas = candidatas.filter(p => fija(p) || pegaConElTiempo(p, tiempo))

  // Donde hay una prenda fijada no entra otra
  const fijos = new Set(candidatas.filter(fija).map(slot))
  candidatas = candidatas.filter(p => {
    if (fijos.has(slot(p))) return fija(p)
    if (slot(p) === 'completo') return !fijos.has('arriba') && !fijos.has('abajo')
    return !(fijos.has('completo') && ['arriba', 'abajo'].includes(slot(p)))
  })

  const por = s => candidatas.filter(p => slot(p) === s)
  const hayArriba = por('arriba').length > 0
  const hayAbajo = por('abajo').length > 0
  if (!(hayArriba && hayAbajo) && !por('completo').length) {
    if (hayArriba) return { error: tr('Falta algo de abajo: no hay nada limpio que vaya con este tiempo.') }
    if (hayAbajo) return { error: tr('Falta algo de arriba: no hay nada limpio que vaya con este tiempo.') }
    return { error: tr('Falta algo de arriba y algo de abajo: no hay nada limpio que vaya con este tiempo.') }
  }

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

  // Lo que ha aprendido de los 👎: por parejas de prendas y por outfit entero.
  // Un 👍 solo quita un 👎: si sumara, aceptar cada noche haria que saliera siempre la misma ropa
  const pares = new Map()
  const exactos = new Map()
  const sumar = (mapa, clave, valor) => mapa.set(clave, Math.min((mapa.get(clave) ?? 0) + valor, 0))
  for (const v of valoraciones) {
    const ids = [...v.prendaIds].sort((a, b) => a - b)
    sumar(exactos, ids.join('-'), v.valor)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        sumar(pares, ids[i] + '-' + ids[j], v.valor)
      }
    }
  }

  // Outfits descartados con "Otra": tampoco quiere uno casi igual
  const descartados = [...excluir].map(k => new Set(k.split('-').map(Number)))

  // Lo que suma cada prenda, calculado una sola vez: con mucha ropa hay millones de combinaciones
  const NADA = { prendas: [], calor: 0, formales: 0, fuertes: 0, puntos: 0, azar: 0 }
  const fichas = s => por(s).map(p => {
    const dias = ultimoUso.get(p.id)
    const tabla = REPETIR[slot(p)]
    return {
      prendas: [p],
      calor: calor(p),
      formales: 1 << TIPOS[p.tipo].formal, // un bit por nivel
      fuertes: coloresFuertes([p]),
      puntos: (dias && tabla && dias <= 6 ? -tabla[Math.min(dias, 3) - 1] : 0) + puntosPorTiempo(p, tiempo),
      azar: azar(fecha + ':' + p.id)
    }
  })
  const juntar = (a, b) => ({
    prendas: [...a.prendas, ...b.prendas],
    calor: a.calor + b.calor,
    formales: a.formales | b.formales,
    fuertes: a.fuertes + b.fuertes,
    puntos: a.puntos + b.puntos,
    azar: a.azar + b.azar
  })

  const abajos = fichas('abajo')
  const bases = [...fichas('arriba').flatMap(a => abajos.map(b => juntar(a, b))), ...fichas('completo')]
  const medios = [...(fijos.has('medio') ? [] : [NADA]), ...fichas('medio')]
  const abrigos = [...(fijos.has('abrigo') ? [] : [NADA]), ...fichas('abrigo')]
  const calzados = por('calzado').length ? fichas('calzado') : [NADA]

  const necesario = calorNecesario(tDia)
  const mejorQue = (a, b) => b.puntos - a.puntos || a.desempate - b.desempate
  const opciones = [] // las 5 mejores, en orden

  for (const base of bases) {
    const corto = base.prendas.some(p => p.tipo === 'pantalon_corto')
    for (const medio of medios) {
      const conMedio = juntar(base, medio)
      if (chocan(conMedio.formales)) continue
      for (const abrigo of abrigos) {
        const vestido = juntar(conMedio, abrigo)
        if (chocan(vestido.formales)) continue
        for (const calzado of calzados) {
          if (chocan(vestido.formales | calzado.formales)) continue

          let puntos = vestido.puntos + calzado.puntos
          puntos -= 1.5 * Math.abs(vestido.calor + calzado.calor - necesario)
          puntos -= 3 * Math.max(0, vestido.fuertes + calzado.fuertes - 1)
          if (corto && calzado.prendas[0]?.tipo === 'zapatos') puntos -= 3 // zapatos de vestir con pantalon corto, no
          const desempate = (vestido.azar + calzado.azar) % 1
          // Lo que falta solo puede restar: si ya no entra entre las 5, no hace falta seguir
          if (opciones.length === 5 && mejorQue({ puntos, desempate }, opciones[4]) >= 0) continue

          const outfit = [...vestido.prendas, ...calzado.prendas]
          const ids = outfit.map(p => p.id).sort((a, b) => a - b)
          const clave = ids.join('-')
          if (excluir.has(clave)) continue

          if (recientes.has(clave)) puntos -= 3
          for (const d of descartados) {
            const comunes = ids.filter(id => d.has(id)).length
            puntos -= 1.5 * Math.max(0, comunes - Math.floor(ids.length / 2))
          }

          // Media de las parejas
          let gustos = 0
          let numPares = 0
          for (let i = 0; i < ids.length; i++) {
            for (let j = i + 1; j < ids.length; j++) {
              const v = pares.get(ids[i] + '-' + ids[j]) ?? 0
              gustos += Math.max(v, -3)
              numPares++
            }
          }
          if (numPares) puntos += 1.5 * (gustos / numPares)
          if ((exactos.get(clave) ?? 0) < 0) puntos -= 5

          opciones.push({ outfit, clave, puntos, desempate })
          opciones.sort(mejorQue)
          if (opciones.length > 5) opciones.pop()
        }
      }
    }
  }

  if (!opciones.length) return { error: tr('No quedan mas combinaciones con la ropa disponible.') }

  // Elige entre las mejores, siempre la misma para el mismo dia
  const mejores = opciones.filter(o => o.puntos >= opciones[0].puntos - 1.5)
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
        + azar(fecha + ':' + p.id) / 10 // si empatan, que no sea siempre la misma
      if (coste < mejor) { mejor = coste; extra = p }
    }
    if (extra) notas.push(tr('Por la mañana hara {grados}°: llevate {prenda} y te la quitas luego.', { grados: Math.round(tManana), prenda: nombrePrenda(extra).toLowerCase() }))
  }

  return { prendas: elegida.outfit, extra, notas, clave: elegida.clave, puntos: elegida.puntos }
}

// De cuantas formas se combina una prenda con las demas: arriba + abajo (o vestido) + calzado,
// y ella encima si es sudadera o abrigo. Mismas reglas de formalidad y colores que al recomendar
export function contarOutfits(prendas, nueva) {
  const por = s => (slot(nueva) === s ? [nueva] : prendas.filter(p => p.id !== nueva.id && slot(p) === s))
  const bases = []
  if (slot(nueva) !== 'completo') for (const a of por('arriba')) for (const b of por('abajo')) bases.push([a, b])
  if (!['arriba', 'abajo'].includes(slot(nueva))) for (const v of por('completo')) bases.push([v])
  const calzados = por('calzado').length ? por('calzado').map(c => [c]) : [[]]
  const encima = ['medio', 'abrigo'].includes(slot(nueva)) ? [nueva] : []
  let n = 0
  for (const base of bases) {
    for (const calzado of calzados) {
      const outfit = [...base, ...calzado, ...encima]
      const formales = outfit.map(p => TIPOS[p.tipo].formal)
      if (Math.max(...formales) - Math.min(...formales) <= 1 && coloresFuertes(outfit) <= 1) n++
    }
  }
  return n
}
