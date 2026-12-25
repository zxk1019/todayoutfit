// Extra: probarse la ropa en una foto propia, con el programa de probador/ abierto en este mismo ordenador
import { TIPOS } from './catalogo.js'
import { reducirFoto } from './fotos.js'
import { blobATexto } from './backup.js'
import { tr } from './idioma.js'

const PROGRAMA = 'http://localhost:8123'

// La foto va en una cache y no en la base de datos: no tiene que ir en la copia de seguridad ni a Dropbox
const CACHE = 'probador'

export async function miFoto() {
  if (!('caches' in window)) return null
  const r = await caches.match('/persona', { cacheName: CACHE })
  return r ? r.blob() : null
}

export async function guardarMiFoto(archivo) {
  const foto = await reducirFoto(archivo)
  await (await caches.open(CACHE)).put('/persona', new Response(foto))
  return foto
}

export const quitarMiFoto = () => caches.delete(CACHE)

export async function programaAbierto() {
  try {
    return (await fetch(PROGRAMA)).ok
  } catch {
    return false
  }
}

// El programa solo sabe poner la parte de arriba y la de abajo, y necesita la foto de la prenda
export function sePuedenProbar(prendas) {
  return ['arriba', 'abajo'].map(parte => prendas.find(p => p.foto && TIPOS[p.tipo].slot === parte)).filter(Boolean)
}

// Devuelve la foto (Blob) con las prendas puestas. Tarda uno o dos minutos
export async function probar(prendas, signal) {
  const cuerpo = {
    persona: await blobATexto(await miFoto()),
    prendas: await Promise.all(prendas.map(async p => ({ parte: TIPOS[p.tipo].slot, foto: await blobATexto(p.foto) })))
  }
  let r
  try {
    r = await fetch(PROGRAMA, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(cuerpo),
      signal
    })
  } catch {
    throw new Error(tr('No se ha podido conectar con el programa del probador. Mira si sigue abierto.'))
  }
  if (r.status === 507) throw new Error(tr('A la grafica no le queda memoria. Cierra juegos u otros programas y prueba otra vez.'))
  if (!r.ok) throw new Error(tr('El probador ha fallado. Prueba con otra foto.'))
  return r.blob()
}
