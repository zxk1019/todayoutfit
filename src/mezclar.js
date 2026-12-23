// Junta los datos de este dispositivo con los de Dropbox. De cada registro gana el cambio mas nuevo (mod),
// y lo borrado se recuerda (borrados) para que no vuelva desde el otro dispositivo

// Campo que identifica a cada registro en todos los dispositivos
export const CAMPO = { prendas: 'id', outfits: 'fecha', valoraciones: 'id', ajustes: 'clave' }
const TABLAS = Object.keys(CAMPO)

// Texto que sale igual aunque los campos vengan en otro orden
const texto = v => JSON.stringify(v, (_, x) =>
  x && typeof x === 'object' && !Array.isArray(x)
    ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)))
    : x
)

const vacio = () => ({ prendas: [], outfits: [], valoraciones: [], ajustes: [], borrados: [] })

/**
 * local y remoto: { prendas, outfits, valoraciones, ajustes, borrados: [{ clave, mod }] }
 * Devuelve:
 *   datos: todo junto (lo que tiene que quedar en Dropbox)
 *   poner / quitar: lo que hay que cambiar en este dispositivo, por tabla
 *   subir: si Dropbox no lo tiene ya
 */
export function mezclar(local, remoto) {
  const r = remoto ?? vacio()
  const borrados = new Map()
  for (const b of [...local.borrados, ...r.borrados]) {
    borrados.set(b.clave, Math.max(b.mod, borrados.get(b.clave) ?? 0))
  }

  const datos = vacio()
  const poner = {}
  const quitar = {}
  for (const t of TABLAS) {
    poner[t] = []
    quitar[t] = []
    const porClave = lista => new Map(lista.map(x => [x[CAMPO[t]], x]))
    const locales = porClave(local[t])
    const remotos = porClave(r[t])
    for (const k of new Set([...locales.keys(), ...remotos.keys()])) {
      const a = locales.get(k)
      const b = remotos.get(k)
      // Si empatan gana Dropbox: asi todos los dispositivos acaban igual
      const gana = !b || (a && (a.mod ?? 0) > (b.mod ?? 0)) ? a : b
      const clave = `${t}:${k}`
      if (borrados.has(clave) && borrados.get(clave) > (gana.mod ?? 0)) {
        if (a) quitar[t].push(a)
        continue
      }
      borrados.delete(clave) // se ha vuelto a crear despues de borrarlo
      datos[t].push(gana)
      if (gana === b && texto(a) !== texto(b)) poner[t].push(b)
    }
    datos[t].sort((x, y) => (x[CAMPO[t]] < y[CAMPO[t]] ? -1 : 1))
  }
  datos.borrados = [...borrados].map(([clave, mod]) => ({ clave, mod })).sort((x, y) => (x.clave < y.clave ? -1 : 1))

  const actual = vacio()
  for (const t of Object.keys(actual)) actual[t] = r[t]
  return { datos, poner, quitar, subir: !remoto || texto(datos) !== texto(actual) }
}
