import { db } from './db.js'
import { fechaLocal } from './fechas.js'

const TABLAS = ['prendas', 'outfits', 'valoraciones', 'ajustes']

export async function exportar() {
  const datos = { app: 'armario', version: 1, exportado: new Date().toISOString() }
  for (const t of TABLAS) datos[t] = await db[t].toArray()
  const blob = new Blob([JSON.stringify(datos)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `armario-${fechaLocal()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// Sustituye todos los datos por los del archivo
export async function importar(archivo) {
  const datos = JSON.parse(await archivo.text())
  if (datos.app !== 'armario' || !Array.isArray(datos.prendas)) {
    throw new Error('Este archivo no es una copia de Armario')
  }
  await db.transaction('rw', TABLAS.map(t => db[t]), async () => {
    for (const t of TABLAS) {
      await db[t].clear()
      await db[t].bulkAdd(datos[t] ?? [])
    }
  })
}
