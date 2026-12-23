// Conexion con el Dropbox del usuario, directa desde el navegador (OAuth con PKCE, sin clave secreta)
import { tr } from './idioma.js'

const APP_KEY = import.meta.env.VITE_DROPBOX_KEY
const API = 'https://api.dropboxapi.com'
const CONTENIDO = 'https://content.dropboxapi.com/2/files'

// En localStorage y no en la base de datos: es de este dispositivo y no tiene que ir en la copia de seguridad
const PERMISO = 'dropbox'
const PENDIENTE = 'dropboxPendiente'

export const dropboxDisponible = !!APP_KEY
export const conectado = () => localStorage.getItem(PERMISO) !== null

export class Conflicto extends Error {} // otro dispositivo ha subido datos a la vez
export class SinPermiso extends Error {} // el usuario ha quitado el permiso en Dropbox

const base64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '')
const alAzar = () => base64url(crypto.getRandomValues(new Uint8Array(32)))
const vuelta = () => `${location.origin}/`

// ---------- Conectar ----------

export async function conectar() {
  const pendiente = { verificador: alAzar(), estado: alAzar() }
  localStorage.setItem(PENDIENTE, JSON.stringify(pendiente))
  const reto = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pendiente.verificador))
  location.href = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({
    client_id: APP_KEY,
    response_type: 'code',
    token_access_type: 'offline',
    code_challenge: base64url(new Uint8Array(reto)),
    code_challenge_method: 'S256',
    state: pendiente.estado,
    redirect_uri: vuelta()
  })
}

// Si se vuelve de Dropbox, acaba de conectar. Devuelve null si no se viene de alli, o { error }
export async function volverDeDropbox() {
  const q = new URLSearchParams(location.search)
  const pendiente = JSON.parse(localStorage.getItem(PENDIENTE) ?? 'null')
  if (!pendiente || !q.has('state')) return null
  history.replaceState(null, '', '/')
  localStorage.removeItem(PENDIENTE)
  if (q.get('state') !== pendiente.estado || !q.has('code')) return { error: tr('No se ha conectado con Dropbox.') }
  try {
    const r = await pedirToken({
      grant_type: 'authorization_code',
      code: q.get('code'),
      code_verifier: pendiente.verificador,
      redirect_uri: vuelta()
    })
    localStorage.setItem(PERMISO, r.refresh_token)
    return {}
  } catch (e) {
    console.error(e)
    return { error: tr('No se ha conectado con Dropbox.') }
  }
}

export async function desconectar() {
  // Si falla (sin conexion), el permiso se puede quitar desde la web de Dropbox
  await pedir(`${API}/2/auth/token/revoke`, {}).catch(() => {})
  olvidar()
}

function olvidar() {
  localStorage.removeItem(PERMISO)
  token = null
}

// ---------- Peticiones ----------

let token = null // { valor, caduca }: dura unas horas, se renueva con el permiso guardado

async function pedirToken(datos) {
  const r = await fetch(`${API}/oauth2/token`, { method: 'POST', body: new URLSearchParams({ ...datos, client_id: APP_KEY }) })
  if (r.status === 400 || r.status === 401) throw new SinPermiso()
  if (!r.ok) throw new Error(`Dropbox ${r.status}`)
  const d = await r.json()
  token = { valor: d.access_token, caduca: Date.now() + (d.expires_in - 60) * 1000 }
  return d
}

async function pedir(url, { headers, body }, repetir = true) {
  if (!token || token.caduca < Date.now()) {
    try {
      await pedirToken({ grant_type: 'refresh_token', refresh_token: localStorage.getItem(PERMISO) })
    } catch (e) {
      if (e instanceof SinPermiso) olvidar()
      throw e
    }
  }
  const r = await fetch(url, { method: 'POST', headers: { ...headers, Authorization: `Bearer ${token.valor}` }, body })
  if (r.status === 401 && repetir) {
    token = null
    return pedir(url, { headers, body }, false)
  }
  return r
}

const falla = async r => new Error(`Dropbox ${r.status}: ${(await r.text()).slice(0, 200)}`)

// Devuelve { blob, rev }, o null si el archivo no existe
export async function bajar(ruta) {
  const r = await pedir(`${CONTENIDO}/download`, { headers: { 'Dropbox-API-Arg': JSON.stringify({ path: ruta }) } })
  if (r.status === 409) {
    if ((await r.clone().text()).includes('not_found')) return null
    throw await falla(r)
  }
  if (!r.ok) throw await falla(r)
  return { blob: await r.blob(), rev: JSON.parse(r.headers.get('Dropbox-API-Result')).rev }
}

// modo: 'add' (no tiene que existir), 'overwrite' o { '.tag': 'update', update: rev } (tiene que seguir igual)
export async function subir(ruta, contenido, modo) {
  const r = await pedir(`${CONTENIDO}/upload`, {
    headers: {
      'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': JSON.stringify({ path: ruta, mode: modo, mute: true })
    },
    body: contenido
  })
  if (r.status === 409 && (await r.clone().text()).includes('conflict')) throw new Conflicto()
  if (!r.ok) throw await falla(r)
}

export async function borrarArchivo(ruta) {
  const r = await pedir(`${API}/2/files/delete_v2`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: ruta }) })
  if (!r.ok && r.status !== 409) throw await falla(r) // 409: ya no estaba
}
