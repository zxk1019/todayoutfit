// Extra opcional: pedir el outfit a la IA de cada uno (cualquier API compatible con OpenAI, u Ollama).
// Se llama directo desde el navegador, sin pasar por ningun servidor nuestro
import { TIPOS, COLORES } from './catalogo.js'
import { diasEntre } from './fechas.js'
import { claveOutfit } from './recomendar.js'
import { idioma, tr } from './idioma.js'

// En localStorage y no en la base de datos: la clave no tiene que ir en la copia de seguridad ni a Dropbox
const GUARDADA = 'ia'
export const iaGuardada = () => JSON.parse(localStorage.getItem(GUARDADA) ?? 'null')
export const quitarIA = () => localStorage.removeItem(GUARDADA)

// ia: { url, modelo, clave }. Solo se guarda si contesta
export async function guardarIA({ url, modelo, clave }) {
  const ia = { url: url.trim().replace(/\/(chat\/completions)?\/*$/, ''), modelo: modelo.trim(), clave: clave.trim() }
  const { protocol, hostname } = URL.canParse(ia.url) ? new URL(ia.url) : {}
  // Sin https la clave viajaria a la vista de todos
  if (protocol !== 'https:' && !(protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname))) {
    throw new Error(tr('La direccion tiene que empezar por https:// (o http://localhost si la IA esta en este ordenador).'))
  }
  await llamar(ia, [{ role: 'user', content: 'Di solo: ok' }])
  localStorage.setItem(GUARDADA, JSON.stringify(ia))
  return ia
}

async function llamar({ url, modelo, clave }, messages) {
  let r, texto
  try {
    r = await fetch(`${url}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(clave && { Authorization: `Bearer ${clave}` }) },
      body: JSON.stringify({ model: modelo, messages }),
      signal: AbortSignal.timeout(120000) // la primera vez, Ollama tarda en cargar el modelo
    })
    texto = await r.text()
  } catch (e) {
    throw new Error(e.name === 'TimeoutError'
      ? tr('La IA tarda demasiado en contestar.')
      : tr('No se ha podido conectar con la IA. Revisa la direccion y la conexion.'))
  }
  let d = null
  try { d = JSON.parse(texto) } catch { /* no es JSON: se avisa abajo */ }
  if (r.status === 401 || r.status === 403) throw new Error(tr('La IA no acepta la clave.'))
  const contenido = d?.choices?.[0]?.message?.content
  if (!r.ok || typeof contenido !== 'string') {
    const detalle = d?.error?.message ?? d?.error ?? ''
    throw new Error(tr('La IA ha dado un error ({codigo}). {detalle}', { codigo: r.status, detalle: String(detalle).slice(0, 200) }))
  }
  return contenido
}

const REGLAS = `Eres estilista. Elige un outfit para mañana con la ropa de la lista.
- Lo mas importante es que vaya bien con el plan y con la temperatura.
- Tiene que llevar una prenda de "arriba" y una de "abajo", o una de "completo" en lugar de las dos.
- Si hay "calzado", pon uno. Añade una de "medio" y una de "abrigo" solo si hace falta por el frio.
- Como mucho una prenda de cada grupo.
- Si llueve, nada que vaya mal con lluvia.
- Que combinen los colores y el estilo, y mejor no repetir lo de los ultimos dias.
Contesta solo con este JSON: {"prendas": [numeros de la lista], "motivo": "una frase corta"}`

const slot = p => TIPOS[p.tipo].slot

function leer(texto) {
  // Algunos modelos piensan en voz alta o rodean el JSON de texto
  const json = texto.replace(/<think>[\s\S]*?<\/think>/g, '').match(/\{[\s\S]*\}/)?.[0]
  try {
    const d = JSON.parse(json)
    return { numeros: [...new Set(d.prendas.map(Number))], motivo: String(d.motivo ?? '').slice(0, 300) }
  } catch {
    return null
  }
}

// Que tiene de malo el outfit de la IA, o null si vale
function fallo(respuesta, prendas, excluir) {
  if (!respuesta) return 'No es el JSON que te he pedido.'
  const outfit = respuesta.numeros.map(n => prendas[n - 1])
  if (outfit.includes(undefined)) return 'Hay numeros que no estan en la lista.'
  const grupos = outfit.map(slot)
  if (new Set(grupos).size < grupos.length) return 'Hay mas de una prenda del mismo grupo.'
  const tiene = s => grupos.includes(s)
  if (tiene('completo') ? tiene('arriba') || tiene('abajo') : !tiene('arriba') || !tiene('abajo')) {
    return 'Tiene que llevar "arriba" y "abajo", o solo "completo".'
  }
  if (excluir.has(claveOutfit(outfit.map(p => p.id)))) return 'Ese outfit ya lo he descartado. Elige otro.'
  return null
}

/**
 * prendas: las disponibles ese dia. tiempo: { tDia, tManana, lluvia } (sensacion termica ya ajustada)
 * usos: outfits de dias anteriores. excluir: Set de claves de outfits descartados
 * peticion: lo que escribe el usuario ("algo para una cita"), puede estar vacio
 */
export async function pedirOutfit({ ia, prendas, tiempo, usos, excluir, fecha, peticion }) {
  // Numeros cortos en vez de los ids: los ids son largos y la IA los copia mal
  const numero = new Map(prendas.map((p, i) => [p.id, i + 1]))
  const lista = prendas.map((p, i) => [
    `${i + 1}. [${slot(p)}] ${tr(TIPOS[p.tipo].nombre)}`,
    tr(COLORES[p.color].nombre).toLowerCase(),
    p.nombre && `"${p.nombre}"`,
    p.grosor !== 'normal' && p.grosor,
    (p.evitaLluvia || TIPOS[p.tipo].evitaLluvia) && 'mal con lluvia'
  ].filter(Boolean).join(', '))
  const enNumeros = ids => ids.map(id => numero.get(id)).filter(Boolean).join(', ')
  const recientes = usos
    .filter(u => diasEntre(u.fecha, fecha) <= 7)
    .map(u => `Hace ${diasEntre(u.fecha, fecha)} dias: ${enNumeros(u.prendaIds) || 'otra ropa'}`)

  const mensajes = [
    { role: 'system', content: `${REGLAS}\nEl motivo, en ${{ es: 'español', en: 'ingles', fr: 'frances', zh: 'chino simplificado' }[idioma]}.` },
    {
      role: 'user',
      content: [
        `Plan: ${peticion.trim() || 'un dia normal'}`,
        `Tiempo (sensacion): ${Math.round(tiempo.tManana)}° a primera hora, ${Math.round(tiempo.tDia)}° durante el dia, ${tiempo.lluvia ? 'llueve' : 'no llueve'}`,
        `Ropa:\n${lista.join('\n')}`,
        recientes.length && `Lo que he llevado (contando desde mañana):\n${recientes.join('\n')}`,
        excluir.size && `Outfits descartados. No repitas el mismo conjunto entero, pero puedes usar sus prendas si son las que mejor van:\n${[...excluir].map(k => enNumeros(k.split('-').map(Number))).join('\n')}`
      ].filter(Boolean).join('\n\n')
    }
  ]

  // Si no vale, se le dice por que y tiene otra oportunidad
  for (let intento = 1; intento <= 2; intento++) {
    const texto = await llamar(ia, mensajes)
    const respuesta = leer(texto)
    const mal = fallo(respuesta, prendas, excluir)
    if (!mal) return { ids: respuesta.numeros.map(n => prendas[n - 1].id), motivo: respuesta.motivo }
    mensajes.push({ role: 'assistant', content: texto }, { role: 'user', content: `${mal} Contesta otra vez, solo con el JSON.` })
  }
  throw new Error(tr('La IA no ha dado un outfit que valga. Prueba otra vez o con otro modelo.'))
}
