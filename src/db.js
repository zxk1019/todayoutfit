import Dexie from 'dexie'
import { sumarDias } from './fechas.js'

// No cambiar este nombre: la ropa guardada dejaria de verse
export const db = new Dexie('armario')

// prendas: { nombre, tipo, color, grosor, evitaLluvia, diasSecado, cesta: 'YYYY-MM-DD' | null, foto }
// outfits: un outfit por dia { fecha, prendaIds, extraId, notas, estado: 'plan' | 'llevado', foto }
// valoraciones: { prendaIds, valor: 1 | -1, fecha }
// ajustes: { clave, valor }
db.version(1).stores({
  prendas: '++id',
  outfits: '++id, &fecha',
  valoraciones: '++id',
  ajustes: 'clave'
})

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
