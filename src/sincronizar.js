// Mantiene los mismos datos en todos los dispositivos conectados al mismo Dropbox.
// Alli hay un datos.json con todo menos las fotos, y cada foto en fotos/ con su huella como nombre
import { reactive } from 'vue'
import { db, nuevoId, escucharCambios, AJUSTES_LOCALES } from './db.js'
import { mezclar } from './mezclar.js'
import { tr } from './idioma.js'
import { conectado, desconectar, bajar, subir, borrarArchivo, Conflicto, SinPermiso } from './dropbox.js'

const DATOS = '/datos.json'
const VERSION = 1
const TABLAS = ['prendas', 'outfits', 'valoraciones', 'ajustes', 'borrados']
// Las fotos de cada tabla. La huella de cada una esta en el mismo campo acabado en Hash
const FOTOS = { prendas: ['foto', 'fotoDetras'], outfits: ['foto'] }
const TODAS = Object.entries(FOTOS).flatMap(([t, campos]) => campos.map(campo => [t, campo, `${campo}Hash`]))
const rutaFoto = hash => `/fotos/${hash}`

export const estado = reactive({ conectado: conectado(), trabajando: false, error: '', ultima: null })

class Repetir extends Error {}

// Transaccion que no cuenta como cambio del usuario (ver los hooks de db.js)
function transaccion(tablas, fn) {
  return db.transaction('rw', tablas.map(t => db[t]), tx => {
    tx.sinc = true
    return fn()
  })
}

// ---------- Fotos ----------

async function huella(foto) {
  const h = await crypto.subtle.digest('SHA-256', await foto.arrayBuffer())
  const hex = [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 32)}.${foto.type.split('/')[1]}`
}

async function ponerHuellas() {
  for (const [t, campo, conHash] of TODAS) {
    for (const r of await db[t].filter(x => x[campo] && !x[conHash]).toArray()) {
      // Una version antigua de la app guarda la huella de la foto de detras tal como viene de Dropbox, sin bajar la foto
      const cambios = typeof r[campo] === 'string' ? { [campo]: null, [conHash]: r[campo] } : { [conHash]: await huella(r[campo]) }
      await transaccion([t], async () => {
        // Si mientras tanto ha cambiado, se hara en la siguiente vuelta
        if ((await db[t].get(r.id))?.mod === r.mod) await db[t].update(r.id, cambios)
      })
    }
  }
}

const fotosDe = datos => new Set(TODAS.flatMap(([t, campo]) => (datos?.[t] ?? []).map(r => r[campo])).filter(Boolean))

async function buscarFoto(hash) {
  for (const [t, campo, conHash] of TODAS) {
    const r = await db[t].filter(x => x[campo] && x[conHash] === hash).first()
    if (r) return r[campo]
  }
  return null
}

// Las que aqui solo tienen la huella porque vienen de otro dispositivo
async function bajarFotos() {
  for (const [t, campo, conHash] of TODAS) {
    for (const { id, [conHash]: hash } of await db[t].filter(x => !x[campo] && x[conHash]).toArray()) {
      let foto = await buscarFoto(hash)
      if (!foto) {
        const r = await bajar(rutaFoto(hash))
        if (!r) continue // otro dispositivo la acaba de quitar
        foto = new Blob([r.blob], { type: `image/${hash.split('.')[1]}` })
      }
      await transaccion([t], async () => {
        if ((await db[t].get(id))?.[conHash] === hash) await db[t].update(id, { [campo]: foto })
      })
    }
  }
}

// ---------- Datos ----------

// Como va cada registro en datos.json: la huella en vez de la foto. El id de un outfit no sale: lo identifica la fecha
function paraSubir(tabla, { foto, fotoHash, fotoDetras, fotoDetrasHash, ...r }) {
  if (tabla === 'outfits') delete r.id
  if (!FOTOS[tabla]) return r
  // Sin foto de detras no se pone el campo: asi las prendas de antes siguen iguales
  return { ...r, foto: fotoHash ?? null, ...(fotoDetrasHash && { fotoDetras: fotoDetrasHash }) }
}

function aplicar(remoto) {
  return transaccion(TABLAS, async () => {
    const local = {}
    for (const t of TABLAS) local[t] = await db[t].toArray()
    if (TODAS.some(([t, campo, conHash]) => local[t].some(r => r[campo] && !r[conHash]))) throw new Repetir()
    local.ajustes = local.ajustes.filter(a => !AJUSTES_LOCALES.includes(a.clave))

    const res = mezclar(Object.fromEntries(TABLAS.map(t => [t, local[t].map(r => paraSubir(t, r))])), remoto)
    const outfits = new Map(local.outfits.map(o => [o.fecha, o]))
    const prendas = new Map(local.prendas.map(p => [p.id, p]))

    for (const p of res.quitar.prendas) await db.prendas.delete(p.id)
    for (const o of res.quitar.outfits) await db.outfits.delete(outfits.get(o.fecha).id)
    for (const v of res.quitar.valoraciones) await db.valoraciones.delete(v.id)
    for (const a of res.quitar.ajustes) await db.ajustes.delete(a.clave)

    // La foto se conserva si es la misma; si no, la baja despues bajarFotos
    const conFotos = (t, r, antes) => {
      const fotos = {}
      for (const campo of FOTOS[t]) {
        const hash = r[campo] ?? null
        fotos[`${campo}Hash`] = hash
        fotos[campo] = hash && antes?.[`${campo}Hash`] === hash ? antes[campo] : null
      }
      return { ...r, ...fotos }
    }
    await db.prendas.bulkPut(res.poner.prendas.map(p => conFotos('prendas', p, prendas.get(p.id))))
    await db.outfits.bulkPut(res.poner.outfits.map(o => ({ ...conFotos('outfits', o, outfits.get(o.fecha)), id: outfits.get(o.fecha)?.id ?? nuevoId() })))
    await db.valoraciones.bulkPut(res.poner.valoraciones)
    await db.ajustes.bulkPut(res.poner.ajustes)
    await db.borrados.clear()
    await db.borrados.bulkPut(res.datos.borrados)
    return res
  })
}

async function unaVuelta() {
  const archivo = await bajar(DATOS)
  const remoto = archivo && JSON.parse(await archivo.blob.text())
  if (remoto && remoto.version > VERSION) throw new Error(tr('Otro dispositivo tiene una version mas nueva de la app. Recarga esta para actualizarla.'))

  await ponerHuellas()
  const { datos, subir: haySubida } = await aplicar(remoto)
  if (haySubida) {
    // Primero las fotos: asi datos.json nunca nombra una que no esta
    const antes = fotosDe(remoto)
    const ahora = fotosDe(datos)
    for (const hash of ahora) {
      const foto = !antes.has(hash) && await buscarFoto(hash)
      if (foto) await subir(rutaFoto(hash), foto, 'overwrite')
    }
    const contenido = new Blob([JSON.stringify({ app: 'todayoutfit', version: VERSION, ...datos })])
    await subir(DATOS, contenido, archivo ? { '.tag': 'update', update: archivo.rev } : 'add')
    for (const hash of antes) if (!ahora.has(hash)) await borrarArchivo(rutaFoto(hash))
  }
  await bajarFotos()
}

// ---------- Cuando se sincroniza ----------

let espera = null
let otraVez = false

export async function sincronizar() {
  clearTimeout(espera)
  espera = null
  if (!estado.conectado) return
  if (estado.trabajando) {
    otraVez = true
    return
  }
  estado.trabajando = true
  estado.error = ''
  try {
    // Con la app abierta en dos pestañas, solo trabaja una a la vez
    await navigator.locks.request('sincronizar', async () => {
      for (let intento = 1; ; intento++) {
        try {
          return await unaVuelta()
        } catch (e) {
          if (intento === 5 || !(e instanceof Conflicto || e instanceof Repetir)) throw e
        }
      }
    })
    estado.ultima = new Date()
  } catch (e) {
    console.error(e)
    if (e instanceof SinPermiso) estado.error = tr('Dropbox ya no da permiso. Vuelve a conectar.')
    else if (!navigator.onLine || e instanceof TypeError) estado.error = tr('Sin conexion. Se sincronizara mas tarde.')
    else estado.error = tr('No se ha podido sincronizar: {error}', { error: e.message })
  }
  estado.conectado = conectado()
  estado.trabajando = false
  if (otraVez) {
    otraVez = false
    sincronizar()
  }
}

export async function dejarDeSincronizar() {
  await desconectar()
  Object.assign(estado, { conectado: false, error: '', ultima: null })
}

// Al abrir la app, al volver a ella o a tener conexion, y unos segundos despues de cada cambio
export function empezarASincronizar() {
  sincronizar()
  window.addEventListener('online', sincronizar)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || espera) sincronizar()
  })
  escucharCambios(() => {
    clearTimeout(espera)
    espera = setTimeout(sincronizar, 3000)
  })
}
