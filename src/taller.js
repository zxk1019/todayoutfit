// Hilo aparte que calcula las formas del muñeco y de su ropa (ver muneco.js)
import { crearCuerpo, malla, vestir } from './muneco.js'

let cuerpo = null
let hecho = ''

onmessage = ({ data: { medidas, tipo, puntos } }) => {
  if (JSON.stringify(medidas) !== hecho) {
    cuerpo = crearCuerpo(medidas)
    hecho = JSON.stringify(medidas)
  }
  const H = cuerpo.H
  const paso = H / puntos
  const piezas = tipo === 'cuerpo'
    ? [{ f: cuerpo.cuerpo, caja: [cuerpo.muneca[0] + 0.09 * H, -0.02 * H, 1.02 * H, 0.26 * H] }]
    : vestir(cuerpo, tipo)
  postMessage(piezas.map(({ f, caja, fino, ...resto }) => (f ? { ...resto, malla: malla(f, caja, fino ? paso * 0.6 : paso) } : resto)))
}
