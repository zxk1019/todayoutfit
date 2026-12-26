// Tiempo y outfit de mañana. Lo usan la pantalla Hoy y la notificacion, para que digan lo mismo
import { db, borrar, setAjuste, disponible } from './db.js'
import { TIPOS } from './catalogo.js'
import { obtenerTiempo } from './tiempo.js'
import { recomendar } from './recomendar.js'
import { tr } from './idioma.js'

export async function cargarTiempo(ajustes, manana) {
  const u = ajustes.ubicacion
  try {
    const tiempo = await obtenerTiempo(u, manana)
    await setAjuste('cacheTiempo', { ...tiempo, lat: u.lat, lon: u.lon })
    return tiempo
  } catch {
    // Sin conexion: usa el ultimo tiempo guardado si es de mañana y del mismo sitio
    const c = ajustes.cacheTiempo
    if (c && c.fecha === manana && c.lat === u.lat && c.lon === u.lon) return c
    throw new Error(tr('No se ha podido cargar el tiempo. Revisa la conexion.'))
  }
}

// Prendas que se quieren llevar mañana si o si. Van en los ajustes: asi la notificacion tambien las respeta
export const fijadasDe = (ajustes, manana) => (ajustes.fijadas?.fecha === manana ? ajustes.fijadas.ids : [])

// Dos prendas que no pueden ir en el mismo outfit
function seExcluyen(a, b) {
  const [x, y] = [TIPOS[a.tipo].slot, TIPOS[b.tipo].slot]
  return x === y || (x === 'completo' && ['arriba', 'abajo'].includes(y)) || (y === 'completo' && ['arriba', 'abajo'].includes(x))
}

export async function fijar(prenda, manana) {
  const ids = fijadasDe({ fijadas: (await db.ajustes.get('fijadas'))?.valor }, manana)
  const otras = (await db.prendas.bulkGet(ids)).filter(p => p && !seExcluyen(p, prenda))
  await setAjuste('fijadas', { fecha: manana, ids: [...otras.map(p => p.id), prenda.id] })
}

export async function soltar(ids, manana, ajustes) {
  await setAjuste('fijadas', { fecha: manana, ids: fijadasDe(ajustes, manana).filter(id => !ids.includes(id)) })
}

// Lo decidido para mañana. Ya no vale si alguna prenda se ha borrado o ese dia aun estara en la cesta
export function planDe(outfits, prendas, manana) {
  const plan = outfits.find(o => o.fecha === manana)
  const lista = id => prendas.some(p => p.id === id && disponible(p, manana))
  return plan && [...plan.prendaIds, plan.extraId].filter(Boolean).every(lista) ? plan : null
}

// Desde el armario: fija la prenda y, si mañana ya estaba decidido, lo vuelve a pensar
export async function ponersela(prenda, manana) {
  await fijar(prenda, manana)
  const plan = await db.outfits.where('fecha').equals(manana).first()
  if (plan && !plan.prendaIds.includes(prenda.id)) await borrar('outfits', plan)
}

export function recomendarManana({ prendas, outfits, valoraciones, ajustes, tiempo, manana, excluir = new Set() }) {
  const ajuste = ajustes.ajusteFrio ?? 0
  return recomendar({
    prendas: prendas.filter(p => disponible(p, manana)),
    tiempo: { tDia: tiempo.tDia + ajuste, tManana: tiempo.tManana + ajuste, lluvia: tiempo.lluvia },
    usos: outfits.filter(o => o.fecha < manana),
    valoraciones,
    excluir,
    fijadas: fijadasDe(ajustes, manana),
    fecha: manana
  })
}
