// El color de la app sale de la temperatura de mañana: azul con frio, verde suave, naranja con calor.
// Solo cambia el tono (--tono); la claridad es fija en style.css, asi que el contraste no cambia
const TONOS = [[-5, 268], [5, 245], [12, 208], [18, 152], [24, 74], [30, 48], [37, 28]]

export function tonoDe(temp) {
  if (temp <= TONOS[0][0]) return TONOS[0][1]
  for (let i = 1; i < TONOS.length; i++) {
    const [t0, h0] = TONOS[i - 1]
    const [t1, h1] = TONOS[i]
    if (temp <= t1) return Math.round(h0 + (h1 - h0) * (temp - t0) / (t1 - t0))
  }
  return TONOS.at(-1)[1]
}

export function ponerTono(tono) {
  document.documentElement.style.setProperty('--tono', tono)
}

// Se guarda para que al abrir la app ya salga con su color, sin esperar al tiempo
export function cambiarTono(temp) {
  const tono = tonoDe(temp)
  ponerTono(tono)
  localStorage.setItem('tono', tono)
}

export function tonoGuardado() {
  const tono = localStorage.getItem('tono')
  if (tono) ponerTono(tono)
}
