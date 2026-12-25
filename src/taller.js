// Hilo aparte que calcula las formas del muñeco y de su ropa (ver muneco.js)
import { crearCuerpo, malla, marcar, piezasCuerpo, piezasPelo, plegar, posar, sitioEnLaCara, subir, vestir } from './muneco.js'

let cuerpo = null
let hecho = ''

onmessage = ({ data: { medidas, tipo, prenda, debajo, tapada, estilo, puntos } }) => {
  if (JSON.stringify(medidas) !== hecho) {
    cuerpo = crearCuerpo(medidas)
    hecho = JSON.stringify(medidas)
  }
  const H = cuerpo.H
  const paso = H / puntos
  const piezas = tipo === 'cuerpo' ? piezasCuerpo(cuerpo) : tipo === 'pelo' ? piezasPelo(cuerpo, estilo, tapada) : vestir(cuerpo, prenda, debajo, tapada)
  postMessage(piezas.map(({ f, caja, fino = 1, arruga, elastico, cara, ...resto }) => {
    if (!f) {
      for (const linea of resto.bolas ? [resto.bolas] : resto.lineas) for (const q of linea) {
        if (arruga) subir(H, q, arruga)
        posar(cuerpo, q)
      }
      return resto
    }
    const m = malla(f, caja, paso * fino)
    marcar(f, H, m)
    if (cara) m.uv = sitioEnLaCara(H, m.puntos)
    if (arruga) plegar(H, m, arruga, elastico)
    posar(cuerpo, m.puntos, m.normales)
    return { ...resto, malla: m }
  }))
}
