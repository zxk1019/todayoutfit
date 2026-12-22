// Web Push sin contenido: solo despierta al service worker, que monta el aviso en el dispositivo.
// Al no llevar datos no hay que cifrar nada, solo firmar con la clave VAPID.
// VAPID = "x.y.d" en base64url (lo crea worker/claves.js)

const base64url = bytes =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const deBase64url = t => Uint8Array.from(atob(t.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))
const texto = t => new TextEncoder().encode(t)

export function clavePublica(vapid) {
  const [x, y] = vapid.split('.')
  return base64url([4, ...deBase64url(x), ...deBase64url(y)])
}

// Devuelve una funcion enviar(endpoint, ttl). Firma una sola vez por cada servicio de push
export async function crearEnvio(vapid, contacto) {
  const [x, y, d] = vapid.split('.')
  const algoritmo = { name: 'ECDSA', namedCurve: 'P-256' }
  const clave = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, d }, algoritmo, false, ['sign'])
  const publica = clavePublica(vapid)
  const firmas = new Map()

  async function firmar(aud) {
    const exp = Math.floor(Date.now() / 1000) + 12 * 3600
    const datos = [{ typ: 'JWT', alg: 'ES256' }, { aud, exp, sub: contacto }]
      .map(o => base64url(texto(JSON.stringify(o)))).join('.')
    const firma = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, clave, texto(datos))
    return `${datos}.${base64url(new Uint8Array(firma))}`
  }

  return async (endpoint, ttl) => {
    const { origin } = new URL(endpoint)
    if (!firmas.has(origin)) firmas.set(origin, firmar(origin))
    return fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `vapid t=${await firmas.get(origin)}, k=${publica}`,
        TTL: String(ttl),
        Urgency: 'high'
      }
    })
  }
}
