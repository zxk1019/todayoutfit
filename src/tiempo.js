// Tiempo con Open-Meteo (gratis y sin clave)
import { fechaLocal, sumarDias } from './fechas.js'
import { idioma, tr } from './idioma.js'

// En la app se dibujan (Icono.vue); en la notificacion solo cabe texto
export const EMOJIS = {
  sol: '☀️', sol_nube: '🌤️', nube: '☁️', niebla: '🌫️', lluvia: '🌧️', nieve: '❄️', tormenta: '⛈️'
}

function icono(codigo) {
  if (codigo === 0) return 'sol'
  if (codigo <= 2) return 'sol_nube'
  if (codigo === 3) return 'nube'
  if (codigo <= 48) return 'niebla'
  if (codigo <= 67 || (codigo >= 80 && codigo <= 82)) return 'lluvia'
  if (codigo <= 86) return 'nieve'
  return 'tormenta'
}

// Pide el tiempo de los proximos dias. Devuelve una funcion que da el resumen de cada fecha
export async function obtenerPronostico({ lat, lon }, dias) {
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${lat}&longitude=${lon}`
    + '&hourly=apparent_temperature,precipitation_probability,precipitation'
    + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code'
    + `&timezone=auto&past_days=1&forecast_days=${dias}` // past_days: en el destino puede ser ya mañana
  const r = await fetch(url)
  if (!r.ok) throw new Error('No se ha podido cargar el tiempo')
  const d = await r.json()
  return fecha => resumen(d, fecha)
}

export async function obtenerTiempo(sitio, fecha) {
  return (await obtenerPronostico(sitio, 3))(fecha)
}

// Resumen de un dia: sensacion termica a las 8h y de 10h a 20h, y si llueve de 8h a 21h
function resumen(d, fecha) {
  const horas = horasDe(d).filter(h => h.fecha === fecha)
  const i = d.daily.time.indexOf(fecha)
  return {
    fecha,
    ...delDia(horas),
    max: d.daily.temperature_2m_max[i],
    min: d.daily.temperature_2m_min[i],
    prob: d.daily.precipitation_probability_max[i] ?? 0,
    icono: icono(d.daily.weather_code[i])
  }
}

function horasDe(d) {
  return d.hourly.time.map((t, i) => ({
    fecha: t.slice(0, 10),
    hora: Number(t.slice(11, 13)),
    temp: d.hourly.apparent_temperature[i],
    prob: d.hourly.precipitation_probability?.[i] ?? 0, // el clima pasado no la trae
    lluvia: d.hourly.precipitation[i] ?? 0
  }))
}

function delDia(horas) {
  const dia = horas.filter(h => h.hora >= 10 && h.hora <= 20)
  const activas = horas.filter(h => h.hora >= 8 && h.hora <= 21)
  return {
    tDia: dia.reduce((s, h) => s + h.temp, 0) / dia.length,
    tManana: horas.find(h => h.hora === 8).temp,
    lluvia: Math.max(...activas.map(h => h.prob)) >= 50 || activas.reduce((s, h) => s + h.lluvia, 0) >= 1
  }
}

// El ultimo año de tu ciudad, dia a dia. Los datos llegan con unos dias de retraso
export async function obtenerClima({ lat, lon }) {
  const fin = sumarDias(fechaLocal(), -7)
  const url = 'https://archive-api.open-meteo.com/v1/archive'
    + `?latitude=${lat}&longitude=${lon}&start_date=${sumarDias(fin, -364)}&end_date=${fin}`
    + '&hourly=apparent_temperature,precipitation&timezone=auto'
  const r = await fetch(url)
  if (!r.ok) throw new Error('No se ha podido cargar el clima')
  const dias = new Map()
  for (const h of horasDe(await r.json())) dias.set(h.fecha, [...(dias.get(h.fecha) ?? []), h])
  return [...dias.values()].map(delDia)
}

export async function buscarCiudad(nombre) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nombre)}&count=5&language=${idioma}`
  const r = await fetch(url).catch(() => null) // sin conexion
  if (!r?.ok) throw new Error(tr('No se ha podido buscar la ciudad'))
  const d = await r.json()
  return (d.results ?? []).map(c => ({
    nombre: [c.name, c.admin1, c.country].filter(Boolean).join(', '),
    lat: c.latitude,
    lon: c.longitude
  }))
}
