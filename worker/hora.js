const formatos = new Map()

// Minutos que hay que sumar a UTC para tener la hora local de esa zona en ese momento
function desfase(zona, ms) {
  if (!formatos.has(zona)) {
    formatos.set(zona, new Intl.DateTimeFormat('en-US', {
      timeZone: zona, hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric'
    }))
  }
  const p = Object.fromEntries(formatos.get(zona).formatToParts(ms).map(x => [x.type, Number(x.value)]))
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - ms) / 60000)
}

// Proxima vez (en ms) que en esa zona seran las hora:00, siempre despues de ahora
export function proximoAviso(hora, zona, ahora) {
  const d = desfase(zona, ahora)
  const local = new Date(ahora + d * 60000)
  for (let dia = 0; ; dia++) {
    const objetivo = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + dia, hora)
    // El desfase puede ser otro ese dia (cambio de hora): se calcula con el de ese momento
    const ms = objetivo - desfase(zona, objetivo - d * 60000) * 60000
    if (ms > ahora) return ms
  }
}
