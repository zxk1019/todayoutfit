import { precacheAndRoute, cleanupOutdatedCaches } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'
import { textoAviso } from './textoAviso.js'
import { tr } from './idioma.js'

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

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
