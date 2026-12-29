import { precacheAndRoute, cleanupOutdatedCaches, addPlugins } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'
import { textoAviso } from './textoAviso.js'
import { CACHE } from './compartida.js'
import { tr } from './idioma.js'

// La version nueva espera a que se lo pida la app (ver version.js) o a que se cierre: asi no le quita los archivos a la que esta abierta
self.addEventListener('message', evento => { if (evento.data === 'activar') self.skipWaiting() })
clientsClaim()
cleanupOutdatedCaches()

// Mientras se publica, Cloudflare aun puede dar el index.html de antes, que pide archivos que ya no estan: la app se quedaria en blanco.
// Si no es el de esta version no se instala nada, sigue la de antes y se vuelve a probar la proxima vez
const archivos = self.__WB_MANIFEST
const suyos = archivos.map(a => a.url).filter(u => u.startsWith('assets/index-'))
addPlugins([{
  cacheWillUpdate: async ({ request, response }) => {
    if (!response.ok) return null
    if (new URL(request.url).pathname !== '/index.html') return response
    const html = await response.clone().text()
    return suyos.every(u => html.includes(u)) ? response : null
  }
}])
// Que /?compartida tambien se abra sin conexion
precacheAndRoute(archivos, { ignoreURLParametersMatching: [/^compartida$/] })

// El cuerpo del muñeco y sus dibujos pesan: se bajan la primera vez que hacen falta y ya se quedan
self.addEventListener('fetch', evento => {
  const { origin, pathname } = new URL(evento.request.url)
  if (evento.request.method !== 'GET' || origin !== location.origin || !pathname.startsWith('/cuerpo/')) return
  evento.respondWith((async () => {
    const guardado = await caches.open('cuerpo')
    const antes = await guardado.match(evento.request)
    if (antes) return antes
    const nuevo = await fetch(evento.request)
    if (nuevo.ok) {
      await guardado.delete(evento.request, { ignoreSearch: true }) // la version de antes
      await guardado.put(evento.request, nuevo.clone())
    }
    return nuevo
  })())
})

// Una foto enviada desde el menu Compartir (share_target del manifest)
self.addEventListener('fetch', evento => {
  if (evento.request.method !== 'POST' || new URL(evento.request.url).pathname !== '/compartir') return
  evento.respondWith((async () => {
    const foto = (await evento.request.formData()).get('foto')
    if (foto) await (await caches.open(CACHE)).put('/foto', new Response(foto))
    return Response.redirect('/?compartida', 303)
  })())
})

// El push llega vacio: el texto se monta aqui, con los datos de este dispositivo.
// Siempre hay que enseñar algo (si no, el iPhone quita el permiso), por eso el limite de tiempo
self.addEventListener('push', evento => {
  const limite = new Promise((_, ko) => setTimeout(() => ko(new Error('Tarda demasiado')), 8000))
  evento.waitUntil(
    Promise.race([textoAviso(), limite])
      .catch(() => ({ titulo: tr('¿Que te pones mañana?'), cuerpo: tr('Abre la app para verlo y apunta que va a la cesta.') }))
      .then(({ titulo, cuerpo }) => self.registration.showNotification(titulo, {
        body: cuerpo,
        icon: '/icon-192.png',
        tag: 'noche'
      }))
  )
})

self.addEventListener('notificationclick', evento => {
  evento.notification.close()
  evento.waitUntil((async () => {
    const [ventana] = await self.clients.matchAll({ type: 'window' })
    if (!ventana) return self.clients.openWindow('/')
    // Se recarga para que salga la pantalla Hoy con el dia de hoy
    await ventana.focus()
    await ventana.navigate('/')
  })())
})
