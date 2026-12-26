import Dexie from 'dexie'
import { sumarDias } from './fechas.js'

// No cambiar este nombre: la ropa guardada dejaria de verse
// strict: cada cambio se escribe en el disco al momento. Si no, un apagon puede romper la base de datos y Chrome la borra entera
export const db = new Dexie('armario', { chromeTransactionDurability: 'strict' })

// prendas: { nombre, tipo, color, grosor, evitaLluvia, diasSecado, cesta: 'YYYY-MM-DD' | null, precio, foto, fotoDetras }
//   si la foto esta planchada (ver planchar.js), la de antes: fotoOriginal, fotoDetrasOriginal
//   y para el muñeco: largo, ajuste, manga (ver muneco.js)
// outfits: un outfit por dia { fecha, prendaIds, extraId, notas, estado: 'plan' | 'llevado', foto }
// valoraciones: { prendaIds, valor: 1 | -1, fecha }
// ajustes: { clave, valor }
db.version(1).stores({
  prendas: '++id',
  outfits: '++id, &fecha',
  valoraciones: '++id',
  ajustes: 'clave'
})

// ---------- Para sincronizar (sincronizar.js) ----------
// mod: cuando se cambio cada registro. fotoHash, fotoDetrasHash...: nombre de cada foto en Dropbox, null si aun no se ha calculado
// borrados: { clave: 'prendas:12', mod }

// Los ids tienen que ser distintos en cada dispositivo: salen de la hora, y asi siguen en orden
let ultimoId = 0
export function nuevoId() {
  ultimoId = Math.max(ultimoId + 1, Date.now() * 1000 + Math.floor(Math.random() * 1000))
  return ultimoId
}

db.version(2).stores({ borrados: 'clave' }).upgrade(async tx => {
  // Antes los ids eran 1, 2, 3... en todos los dispositivos. El nuevo sale de la fecha en que se creo:
  // si la misma ropa se paso a otro con una copia de seguridad, alli sale el mismo id
  const id = (fecha, viejo) => (Date.parse(fecha) || 0) * 1000 + viejo
  const nuevos = new Map()
  for (const p of await tx.prendas.toArray()) {
    nuevos.set(p.id, id(p.creada, p.id))
    await tx.prendas.delete(p.id)
    await tx.prendas.add({ ...p, id: nuevos.get(p.id) })
  }
  const cambiar = ids => ids.map(x => nuevos.get(x) ?? x)
  await tx.outfits.toCollection().modify(o => {
    o.prendaIds = cambiar(o.prendaIds)
    if (o.extraId) o.extraId = nuevos.get(o.extraId) ?? o.extraId
  })
  for (const v of await tx.valoraciones.toArray()) {
    await tx.valoraciones.delete(v.id)
    await tx.valoraciones.add({ ...v, id: id(v.fecha, v.id), prendaIds: cambiar(v.prendaIds) })
  }
})

// Ajustes que son de cada dispositivo y no se sincronizan
export const AJUSTES_LOCALES = ['cacheTiempo', 'clima', 'idioma', 'detectarTipo']

// Los campos con fotos de cada tabla
export const FOTOS = { prendas: ['foto', 'fotoDetras', 'fotoOriginal', 'fotoDetrasOriginal'], outfits: ['foto'] }

let alCambiar = () => {}
export function escucharCambios(fn) { alCambiar = fn }

// Cada cambio queda apuntado solo. Los que hace la propia sincronizacion no cuentan (tx.sinc)
for (const t of ['prendas', 'outfits', 'valoraciones', 'ajustes']) {
  const propio = (clave, tx) => tx.sinc || (t === 'ajustes' && AJUSTES_LOCALES.includes(clave))
  db[t].hook('creating', (clave, obj, tx) => {
    if (propio(clave ?? obj.clave, tx)) return
    obj.mod = Date.now()
    for (const campo of FOTOS[t] ?? []) obj[`${campo}Hash`] = null
    alCambiar()
    if (clave === undefined && t !== 'ajustes') return nuevoId()
  })
  db[t].hook('updating', (cambios, clave, obj, tx) => {
    if (propio(clave, tx)) return
    alCambiar()
    return { mod: Date.now(), ...Object.fromEntries((FOTOS[t] ?? []).filter(campo => campo in cambios).map(campo => [`${campo}Hash`, null])) }
  })
}

// Borrar una prenda o un outfit. Siempre con esta funcion: si no, volveria al sincronizar
export async function borrar(tabla, registro) {
  const clave = `${tabla}:${tabla === 'outfits' ? registro.fecha : registro.id}`
  await db.transaction('rw', db[tabla], db.borrados, async () => {
    await db[tabla].delete(registro.id)
    await db.borrados.put({ clave, mod: Date.now() })
  })
  alCambiar()
}

// ---------- Comun ----------

export async function setAjuste(clave, valor) {
  await db.ajustes.put({ clave, valor })
}

// La ropa de la cesta vuelve a estar disponible al cabo de diasSecado dias
export function disponible(prenda, fecha) {
  return !prenda.cesta || sumarDias(prenda.cesta, prenda.diasSecado) <= fecha
}

// Pide al navegador que no borre los datos solo
export async function pedirPersistencia() {
  if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
    await navigator.storage.persist()
  }
}
