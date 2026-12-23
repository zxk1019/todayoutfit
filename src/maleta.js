import { TIPOS } from './catalogo.js'
import { recomendar } from './recomendar.js'

const slot = p => TIPOS[p.tipo].slot
// Dias que se puede repetir cada cosa en un viaje, sin lavar. Lo que no esta aqui, todos los que haga falta
const REPETIR = { arriba: 1, completo: 1, abajo: 3 }
// Se repite lo que ya va en la maleta aunque no sea lo ideal, mientras no pierda mas de estos puntos
const MARGEN = 4

/**
 * Un outfit para cada dia, llevando la menor ropa posible.
 * dias: [{ fecha, tDia, tManana, lluvia }]
 * Devuelve { dias: [{ fecha, prendas, extra } | { fecha, error }], prendas: las que van en la maleta }
 */
export function prepararMaleta({ prendas, dias, valoraciones }) {
  const veces = new Map()
  const res = []
  for (const dia of dias) {
    const quedan = prendas.filter(p => (veces.get(p.id) ?? 0) < (REPETIR[slot(p)] ?? Infinity))
    const pedir = ropa => recomendar({ prendas: ropa, tiempo: dia, usos: [], valoraciones, excluir: new Set(), fecha: dia.fecha })

    // Si ya hay algo de ese grupo en la maleta, primero se intenta solo con eso
    const llevados = new Set(quedan.filter(p => veces.has(p.id)).map(slot))
    const libre = pedir(quedan)
    const repitiendo = pedir(quedan.filter(p => veces.has(p.id) || !llevados.has(slot(p))))
    const r = !repitiendo.error && (libre.error || repitiendo.puntos >= libre.puntos - MARGEN) ? repitiendo : libre
    if (r.error) {
      res.push({ fecha: dia.fecha, error: r.error })
      continue
    }
    for (const p of [...r.prendas, r.extra].filter(Boolean)) veces.set(p.id, (veces.get(p.id) ?? 0) + 1)
    res.push({ fecha: dia.fecha, prendas: r.prendas, extra: r.extra })
  }
  return { dias: res, prendas: prendas.filter(p => veces.has(p.id)) }
}
