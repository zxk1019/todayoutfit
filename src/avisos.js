// Activar y quitar la notificacion de la noche en este dispositivo.
// Lo ultimo enviado al servidor va en localStorage y no en la base de datos:
// es de este dispositivo y no tiene que ir en la copia de seguridad
import { tr } from './idioma.js'

const CLAVE = 'avisos'

export const avisosSoportados =
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const guardado = () => JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
const zonaActual = () => Intl.DateTimeFormat().resolvedOptions().timeZone

async function api(metodo, datos) {
  const r = await fetch('/api/avisos', { method: metodo, body: datos && JSON.stringify(datos) }).catch(() => null) // sin conexion
  if (!r?.ok) throw new Error(tr('El servidor de avisos no responde. Prueba mas tarde.'))
  return r
}

async function suscribir(hora) {
  const registro = await navigator.serviceWorker.ready
  let suscripcion = await registro.pushManager.getSubscription()
  if (!suscripcion) {
    const { clave } = await (await api('GET')).json()
    suscripcion = await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: clave })
  }
  const datos = { endpoint: suscripcion.endpoint, hora, zona: zonaActual() }
  const antes = guardado()
  if (antes && antes.endpoint === datos.endpoint && antes.hora === hora && antes.zona === datos.zona) return
  await api('PUT', datos)
  localStorage.setItem(CLAVE, JSON.stringify(datos))
}

// Hora del aviso, o null si esta desactivado
export function horaAviso() {
  return avisosSoportados && Notification.permission === 'granted' ? guardado()?.hora ?? null : null
}

export async function activarAvisos(hora) {
  // Lo primero, pedir permiso: el iPhone solo deja justo despues de pulsar
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error(tr('Has bloqueado las notificaciones. Activalas en los ajustes del navegador para esta web.'))
  }
  await suscribir(hora)
}

export async function quitarAvisos() {
  const registro = await navigator.serviceWorker.ready
  const suscripcion = await registro.pushManager.getSubscription()
  if (suscripcion) {
    await api('DELETE', { endpoint: suscripcion.endpoint })
    await suscripcion.unsubscribe()
  }
  localStorage.removeItem(CLAVE)
}

// Al abrir la app: si has cambiado de zona horaria o el navegador ha renovado la suscripcion, avisa al servidor
export async function sincronizarAvisos() {
  const hora = horaAviso()
  if (hora !== null) await suscribir(hora)
}
