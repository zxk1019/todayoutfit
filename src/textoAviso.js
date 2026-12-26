import { db } from './db.js'
import { fechaLocal, sumarDias } from './fechas.js'
import { cargarTiempo, planDe, recomendarManana } from './manana.js'
import { nombrePrenda } from './catalogo.js'
import { EMOJIS } from './tiempo.js'
import { cargarIdioma, tr } from './idioma.js'

// Lo que dice la notificacion de la noche: { titulo, cuerpo }
export async function textoAviso() {
  await cargarIdioma()
  const cesta = tr('¿Que has puesto hoy en la cesta?')
  const manana = sumarDias(fechaLocal(), 1)
  const [prendas, outfits, valoraciones, lista] = await Promise.all([
    db.prendas.toArray(), db.outfits.toArray(), db.valoraciones.toArray(), db.ajustes.toArray()
  ])
  const ajustes = Object.fromEntries(lista.map(a => [a.clave, a.valor]))
  if (!prendas.length) return { titulo: tr('Tu armario esta vacio'), cuerpo: tr('Añade tu ropa y te dire que ponerte.') }
  if (!ajustes.ubicacion) return { titulo: cesta, cuerpo: tr('Elige tu ciudad y te dire que ponerte mañana.') }

  const tiempo = await cargarTiempo(ajustes, manana)
  const titulo = `${tr('Mañana')} ${EMOJIS[tiempo.icono]} ${Math.round(tiempo.min)}° / ${Math.round(tiempo.max)}°`

  const plan = planDe(outfits, prendas, manana)
  let ropa
  if (plan) {
    ropa = [...plan.prendaIds, plan.extraId].map(id => prendas.find(p => p.id === id)).filter(Boolean)
  } else {
    const rec = recomendarManana({ prendas, outfits, valoraciones, ajustes, tiempo, manana })
    if (rec.error) return { titulo, cuerpo: `${rec.error}\n${cesta}` }
    ropa = [...rec.prendas, rec.extra].filter(Boolean)
  }
  return { titulo, cuerpo: `${ropa.map(nombrePrenda).join(', ')}\n${cesta}` }
}
