import { proximoAviso } from './hora.js'
import { clavePublica, crearEnvio } from './push.js'

// El plan gratis deja 50 peticiones externas por ejecucion. Los que no quepan salen al minuto siguiente
const POR_MINUTO = 40

// Solo servicios de push de verdad, para que nadie use el Worker para llamar a otras webs
const SERVICIOS = [
  /^fcm\.googleapis\.com$/,
  /\.push\.services\.mozilla\.com$/,
  /\.push\.apple\.com$/,
  /\.notify\.windows\.com$/
]

function endpointValido(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || !URL.canParse(endpoint)) return false
  const { protocol, host } = new URL(endpoint)
  return protocol === 'https:' && SERVICIOS.some(s => s.test(host))
}

function zonaValida(zona) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: zona })
    return typeof zona === 'string'
  } catch {
    return false
  }
}

const error = (texto, status) => Response.json({ error: texto }, { status })

async function avisos(request, env) {
  if (request.method === 'GET') return Response.json({ clave: clavePublica(env.VAPID) })
  if (!['PUT', 'DELETE'].includes(request.method)) return error('Metodo no permitido', 405)

  const { endpoint, hora, zona } = (await request.json().catch(() => null)) ?? {}
  if (!endpointValido(endpoint)) return error('Suscripcion no valida', 400)

  if (request.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM suscripciones WHERE endpoint = ?').bind(endpoint).run()
    return new Response(null, { status: 204 })
  }

  if (!Number.isInteger(hora) || hora < 18 || hora > 23) return error('Hora no valida', 400)
  if (!zonaValida(zona)) return error('Zona horaria no valida', 400)
  await env.DB.prepare(
    `INSERT INTO suscripciones (endpoint, hora, zona, proximo) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (endpoint) DO UPDATE SET hora = ?2, zona = ?3, proximo = ?4`
  ).bind(endpoint, hora, zona, proximoAviso(hora, zona, Date.now())).run()
  return new Response(null, { status: 204 })
}

async function enviarAvisos(env) {
  const ahora = Date.now()
  const { results } = await env.DB.prepare(
    'SELECT * FROM suscripciones WHERE proximo <= ? ORDER BY proximo LIMIT ?'
  ).bind(ahora, POR_MINUTO).all()
  if (!results.length) return

  // Primero se apunta el de mañana: si algo falla se pierde un aviso, pero nunca sale repetido
  const apuntar = env.DB.prepare('UPDATE suscripciones SET proximo = ? WHERE endpoint = ?')
  await env.DB.batch(results.map(s => apuntar.bind(proximoAviso(s.hora, s.zona, ahora), s.endpoint)))

  const enviar = await crearEnvio(env.VAPID, env.CONTACTO)
  const borrar = []
  await Promise.all(results.map(async s => {
    // Caduca a las 12 de la noche: despues ya no tiene sentido hablar de mañana
    const ttl = (24 - s.hora) * 3600 - Math.floor((ahora - s.proximo) / 1000)
    if (ttl <= 0) return
    try {
      const r = await enviar(s.endpoint, ttl)
      // 404 y 410: el usuario ha quitado el permiso o la app
      if (r.status === 404 || r.status === 410) borrar.push(s.endpoint)
      else if (!r.ok) console.error('Aviso no enviado:', new URL(s.endpoint).host, r.status, await r.text())
    } catch (e) {
      console.error('Aviso no enviado:', new URL(s.endpoint).host, e.message)
    }
  }))
  if (borrar.length) {
    const quitar = env.DB.prepare('DELETE FROM suscripciones WHERE endpoint = ?')
    await env.DB.batch(borrar.map(e => quitar.bind(e)))
  }
}

export default {
  // Los archivos de la web los sirve Cloudflare; aqui solo llega lo demas
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/api/avisos') return avisos(request, env)
    return new Response('No encontrado', { status: 404 })
  },
  async scheduled(evento, env) {
    await enviarAvisos(env)
  }
}
