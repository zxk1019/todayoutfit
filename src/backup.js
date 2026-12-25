import { db, AJUSTES_LOCALES } from './db.js'
import { fechaLocal } from './fechas.js'
import { CAMPO } from './mezclar.js'
import { tr } from './idioma.js'

const TABLAS = ['prendas', 'outfits', 'valoraciones', 'ajustes']

// Las fotos son Blob y JSON no las sabe guardar: van como texto (data URL)
export function blobATexto(blob) {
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
    for (const campo of ['foto', 'fotoDetras']) if (p[campo] instanceof Blob) p[campo] = await blobATexto(p[campo])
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
    for (const campo of ['foto', 'fotoDetras']) if (typeof p[campo] === 'string') p[campo] = await (await fetch(p[campo])).blob()
  }
  await db.transaction('rw', [...TABLAS, 'borrados'].map(t => db[t]), async () => {
    // Lo que habia queda como borrado, para que al sincronizar no vuelva desde Dropbox
    const mod = Date.now()
    for (const t of TABLAS) {
      const claves = (await db[t].toArray()).map(r => r[CAMPO[t]]).filter(k => !AJUSTES_LOCALES.includes(k))
      await db.borrados.bulkPut(claves.map(k => ({ clave: `${t}:${k}`, mod })))
      await db[t].clear()
      await db[t].bulkAdd(datos[t] ?? [])
    }
  })
}
