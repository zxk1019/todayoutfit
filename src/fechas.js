import { idioma } from './idioma.js'

// Fechas en formato 'YYYY-MM-DD' segun la hora local

export function fechaLocal(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dia}`
}

export function sumarDias(fecha, n) {
  const [y, m, d] = fecha.split('-').map(Number)
  return fechaLocal(new Date(y, m - 1, d + n))
}

// 'lunes, 21 de diciembre de 2026'
export function fechaLarga(fecha) {
  const [y, m, d] = fecha.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString(idioma, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

// 'viernes 26'
export function fechaCorta(fecha) {
  const [y, m, d] = fecha.split('-').map(Number)
  const semana = new Date(y, m - 1, d).toLocaleDateString(idioma, { weekday: 'long' })
  return idioma === 'zh' ? `${d}日 ${semana}` : `${semana} ${d}`
}

// Dias que van de a hasta b (b - a)
export function diasEntre(a, b) {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}
