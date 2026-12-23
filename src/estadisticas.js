import { diasEntre } from './fechas.js'

const CUANTAS = 5
const DIAS_SIN_USAR = 60

// Resumen de lo que te pones. outfits: solo los llevados
export function estadisticas(prendas, outfits, hoy) {
  const usos = new Map()
  const ultimo = new Map()
  for (const o of outfits) {
    for (const id of o.prendaIds) {
      usos.set(id, (usos.get(id) ?? 0) + 1)
      if (!(ultimo.get(id) > o.fecha)) ultimo.set(id, o.fecha)
    }
  }
  const lista = prendas.map(p => ({ prenda: p, veces: usos.get(p.id) ?? 0 }))
  return {
    masUsadas: lista.filter(x => x.veces).sort((a, b) => b.veces - a.veces).slice(0, CUANTAS),
    // Las recien metidas no cuentan: aun no ha dado tiempo a ponerselas
    sinUsar: lista.filter(({ prenda: p }) =>
      diasEntre(ultimo.get(p.id) ?? (p.creada ?? hoy).slice(0, 10), hoy) >= DIAS_SIN_USAR
    ),
    masCaras: lista
      .filter(x => x.prenda.precio)
      .map(x => ({ ...x, porUso: x.prenda.precio / Math.max(x.veces, 1) }))
      .sort((a, b) => b.porUso - a.porUso)
      .slice(0, CUANTAS)
  }
}
