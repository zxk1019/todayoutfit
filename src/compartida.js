// Foto que llega desde el menu Compartir del movil. La recoge el service worker (sw.js),
// la deja en esta cache y abre la app con ?compartida
export const CACHE = 'compartida'

export let hayCompartida = false
if (typeof window !== 'undefined' && new URLSearchParams(location.search).has('compartida')) {
  hayCompartida = true
  history.replaceState(null, '', '/')
}

// Devuelve la foto una sola vez
export async function recogerCompartida() {
  hayCompartida = false
  const cache = await caches.open(CACHE)
  const r = await cache.match('/foto')
  await cache.delete('/foto')
  return r ? r.blob() : null
}
