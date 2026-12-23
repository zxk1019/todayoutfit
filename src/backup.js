import { db } from './db.js'
import { fechaLocal } from './fechas.js'
import { tr } from './idioma.js'

const TABLAS = ['prendas', 'outfits', 'valoraciones', 'ajustes']

// Las fotos son Blob y JSON no las sabe guardar: van como texto (data URL)
function blobATexto(blob) {
  return new Promise((ok, ko) => {
    const lector = new FileReader()
    lector.onload = () => ok(lector.result)
    lector.onerror = () => ko(lector.error)
    lector.readAsDataURL(blob)
  })
}

export async function exportar() {
  const datos = { app: 'armario', version: 1, exportado: new Date().toISOString() }
  for (const t of TABLAS) datos[t] = await db[t].toArray()
  for (const p of [...datos.prendas, ...datos.outfits]) {
    if (p.foto) p.foto = await blobATexto(p.foto)
  }
  const blob = new Blob([JSON.stringify(datos)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `todayoutfit-${fechaLocal()}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// Sustituye todos los datos por los del archivo
export async function importar(archivo) {
  const datos = JSON.parse(await archivo.text())
  if (datos.app !== 'armario' || !Array.isArray(datos.prendas)) {
    throw new Error(tr('Este archivo no es una copia de TODAYOUTFIT'))
  }
  for (const p of [...datos.prendas, ...(datos.outfits ?? [])]) {
    if (typeof p.foto === 'string') p.foto = await (await fetch(p.foto)).blob()
  }
  await db.transaction('rw', TABLAS.map(t => db[t]), async () => {
    for (const t of TABLAS) {
      await db[t].clear()
      await db[t].bulkAdd(datos[t] ?? [])
    }
  })
}
