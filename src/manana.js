// Tiempo y outfit de mañana. Lo usan la pantalla Hoy y la notificacion, para que digan lo mismo
import { setAjuste, disponible } from './db.js'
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

export function recomendarManana({ prendas, outfits, valoraciones, ajustes, tiempo, manana, excluir = new Set() }) {
  const ajuste = ajustes.ajusteFrio ?? 0
  return recomendar({
    prendas: prendas.filter(p => disponible(p, manana)),
    tiempo: { tDia: tiempo.tDia + ajuste, tManana: tiempo.tManana + ajuste, lluvia: tiempo.lluvia },
    usos: outfits.filter(o => o.fecha < manana),
    valoraciones,
    excluir,
    fecha: manana
  })
}
