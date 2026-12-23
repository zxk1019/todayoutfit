// Tiempo con Open-Meteo (gratis y sin clave)
import { idioma, tr } from './idioma.js'

function icono(codigo) {
  if (codigo === 0) return '☀️'
  if (codigo <= 2) return '🌤️'
  if (codigo === 3) return '☁️'
  if (codigo <= 48) return '🌫️'
  if (codigo <= 67 || (codigo >= 80 && codigo <= 82)) return '🌧️'
  if (codigo <= 86) return '❄️'
  return '⛈️'
}

// Resumen del tiempo de un dia: sensacion termica a las 8h y de 10h a 20h, y si llueve de 8h a 21h
export async function obtenerTiempo({ lat, lon }, fecha) {
  const url = 'https://api.open-meteo.com/v1/forecast'
    + `?latitude=${lat}&longitude=${lon}`
    + '&hourly=apparent_temperature,precipitation_probability,precipitation'
    + '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code'
    + '&timezone=auto&forecast_days=3'
  const r = await fetch(url)
  if (!r.ok) throw new Error('No se ha podido cargar el tiempo')
  const d = await r.json()

  const horas = d.hourly.time
    .map((t, i) => ({
      fecha: t.slice(0, 10),
      hora: Number(t.slice(11, 13)),
      temp: d.hourly.apparent_temperature[i],
      prob: d.hourly.precipitation_probability[i] ?? 0,
      lluvia: d.hourly.precipitation[i] ?? 0
    }))
    .filter(h => h.fecha === fecha)
  const dia = horas.filter(h => h.hora >= 10 && h.hora <= 20)
  const activas = horas.filter(h => h.hora >= 8 && h.hora <= 21)
  const i = d.daily.time.indexOf(fecha)

  return {
    fecha,
    tDia: dia.reduce((s, h) => s + h.temp, 0) / dia.length,
    tManana: horas.find(h => h.hora === 8).temp,
    lluvia: Math.max(...activas.map(h => h.prob)) >= 50 || activas.reduce((s, h) => s + h.lluvia, 0) >= 1,
    max: d.daily.temperature_2m_max[i],
    min: d.daily.temperature_2m_min[i],
    prob: d.daily.precipitation_probability_max[i] ?? 0,
    icono: icono(d.daily.weather_code[i])
  }
}

export async function buscarCiudad(nombre) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(nombre)}&count=5&language=${idioma}`
  const r = await fetch(url)
  if (!r.ok) throw new Error(tr('No se ha podido buscar la ciudad'))
  const d = await r.json()
  return (d.results ?? []).map(c => ({
    nombre: [c.name, c.admin1, c.country].filter(Boolean).join(', '),
    lat: c.latitude,
    lon: c.longitude
  }))
}
