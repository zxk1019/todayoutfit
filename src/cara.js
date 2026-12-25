// Como puede ser la cara del muñeco. Los ojos, las cejas y la boca se pintan en un dibujo que se proyecta sobre la cabeza.
// El pelo es una forma 3D (ver PELOS en muneco.js)

export const PIELES = {
  maniqui: '#c9b7a6', tono1: '#f3d9c8', tono2: '#ecc5a8', tono3: '#dcaa84', tono4: '#c48c64', tono5: '#a26d49', tono6: '#7f5138', tono7: '#5d3c2b', tono8: '#40281f'
}

export const COLORES_PELO = {
  negro: { nombre: 'Negro', hex: '#1d1a1a' },
  castano_oscuro: { nombre: 'Castaño oscuro', hex: '#38261d' },
  castano: { nombre: 'Castaño', hex: '#5f3f2a' },
  rubio_oscuro: { nombre: 'Rubio oscuro', hex: '#94703f' },
  rubio: { nombre: 'Rubio', hex: '#cfab69' },
  pelirrojo: { nombre: 'Pelirrojo', hex: '#93431f' },
  gris: { nombre: 'Gris', hex: '#85868a' },
  blanco: { nombre: 'Blanco', hex: '#dcdad5' },
  azul: { nombre: 'Azul', hex: '#2f5c9c' },
  rosa: { nombre: 'Rosa', hex: '#cf6e96' }
}

export const COLORES_OJOS = {
  marron_oscuro: { nombre: 'Marron oscuro', hex: '#3a2417' },
  marron: { nombre: 'Marron', hex: '#6b4426' },
  miel: { nombre: 'Miel', hex: '#9c6f2e' },
  verde: { nombre: 'Verde', hex: '#56783f' },
  azul: { nombre: 'Azul', hex: '#4a7fae' },
  gris: { nombre: 'Gris', hex: '#7d8a93' }
}

export const PEINADOS = {
  ninguno: 'Sin pelo', rapado: 'Rapado', corto: 'Corto', tupe: 'Tupe', flequillo: 'Flequillo', rizado: 'Rizado', afro: 'Afro',
  media: 'Media melena', largo: 'Largo', coleta: 'Coleta', mono: 'Moño'
}

// Medidas en milesimas de la altura. arriba y abajo: lo que se abre el parpado. sube: lo que sube la punta de fuera
export const OJOS = {
  ninguno: { nombre: 'Sin ojos' },
  redondos: { nombre: 'Redondos', ancho: 8.8, arriba: 5.6, abajo: 4.2, sube: 0 },
  almendrados: { nombre: 'Almendrados', ancho: 9.6, arriba: 4.7, abajo: 3.2, sube: 1.1 },
  alargados: { nombre: 'Alargados', ancho: 9.8, arriba: 3.5, abajo: 2.5, sube: 1.5, liso: true },
  grandes: { nombre: 'Grandes', ancho: 10.4, arriba: 7, abajo: 5, sube: 0.4 },
  caidos: { nombre: 'Caidos', ancho: 9.4, arriba: 4.7, abajo: 3.4, sube: -1.5 },
  pestanas: { nombre: 'Con pestañas', ancho: 9.8, arriba: 5.6, abajo: 3.6, sube: 1.2, pestanas: true },
  risueños: { nombre: 'Risueños', ancho: 9.2, cerrado: true, sube: 0 }
}

// arriba y abajo: grosor de cada labio. curva: lo que suben las puntas. abre: lo que se ven los dientes
export const BOCAS = {
  ninguna: { nombre: 'Sin boca' },
  seria: { nombre: 'Seria', ancho: 11, arriba: 2.3, abajo: 3, curva: 0 },
  sonrisa: { nombre: 'Sonrisa', ancho: 13, arriba: 2, abajo: 2.8, curva: 2.6 },
  dientes: { nombre: 'Con dientes', ancho: 13, arriba: 2.4, abajo: 3.2, curva: 2.6, abre: 3.4 },
  fina: { nombre: 'Labios finos', ancho: 11.5, arriba: 1.1, abajo: 1.4, curva: 0.7 },
  gruesa: { nombre: 'Labios gruesos', ancho: 11.5, arriba: 3.7, abajo: 4.7, curva: 0.6 },
  ladeada: { nombre: 'De lado', ancho: 12, arriba: 1.9, abajo: 2.6, curva: 0.8, lado: 2 }
}

export const ASPECTO = { piel: 'maniqui', pelo: 'ninguno', colorPelo: 'castano_oscuro', ojos: 'ninguno', colorOjos: 'marron_oscuro', boca: 'ninguna' }
// Con lo que se empieza al ponerle cara
export const ASPECTO_INICIAL = { ...ASPECTO, piel: 'tono3', pelo: 'corto', ojos: 'almendrados', boca: 'sonrisa' }

const mezclado = (a, b, t) => {
  const n = [a, b].map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)))
  return `rgb(${n[0].map((v, i) => Math.round(v + (n[1][i] - v) * t)).join(' ')})`
}

function pintarOjo(p, lado, o, a) {
  const { ancho: w, arriba, abajo, sube } = o
  const piel = PIELES[a.piel]
  p.lineCap = 'round'
  // La ceja, del color del pelo
  p.fillStyle = mezclado(COLORES_PELO[a.colorPelo].hex, piel, 0.25)
  p.beginPath()
  p.moveTo(-w * 0.9, -10.6)
  p.quadraticCurveTo(w * 0.2, -13.4 - sube, w * 1.25, -8.4 - sube)
  p.quadraticCurveTo(w * 0.2, -11 - sube, -w * 0.88, -8.1)
  p.closePath()
  p.fill()

  const linea = mezclado(piel, '#1a0f0a', 0.82)
  if (o.cerrado) {
    p.strokeStyle = linea
    p.lineWidth = 1.2
    p.beginPath()
    p.moveTo(-w, 1.6)
    p.quadraticCurveTo(0, -5.6, w, 1.6)
    p.stroke()
    return
  }
  const parpado = () => p.bezierCurveTo(-w * 0.45, -arriba * 1.25, w * 0.45, -arriba * 1.35 - sube * 0.6, w, -sube)
  p.save()
  p.beginPath()
  p.moveTo(-w, 0.7)
  parpado()
  p.bezierCurveTo(w * 0.5, abajo * 1.3, -w * 0.5, abajo * 1.3, -w, 0.7)
  p.closePath()
  p.fillStyle = '#f3f0ec'
  p.fill()
  p.clip()
  const r = 4.5
  const iris = COLORES_OJOS[a.colorOjos].hex
  p.translate(0, -0.5)
  const d = p.createRadialGradient(0, 0, 0.6, 0, 0, r)
  d.addColorStop(0, mezclado(iris, '#ffffff', 0.12))
  d.addColorStop(0.7, iris)
  d.addColorStop(1, mezclado(iris, '#000000', 0.55))
  p.fillStyle = d
  p.beginPath()
  p.arc(0, 0, r, 0, 7)
  p.fill()
  p.fillStyle = '#0b0808'
  p.beginPath()
  p.arc(0, 0, r * 0.44, 0, 7)
  p.fill()
  p.fillStyle = 'rgb(255 255 255 / 0.9)'
  p.beginPath()
  p.arc(1.5 * lado, -1.6, 0.95, 0, 7) // el brillo, al mismo lado en los dos ojos
  p.fill()
  const sombra = p.createLinearGradient(0, -arriba, 0, -arriba + 3.4) // la que echa el parpado
  sombra.addColorStop(0, 'rgb(30 15 10 / 0.5)')
  sombra.addColorStop(1, 'rgb(30 15 10 / 0)')
  p.fillStyle = sombra
  p.fillRect(-w, -9, 2 * w, 18)
  p.restore()

  p.strokeStyle = linea
  p.lineWidth = 1.05
  p.beginPath()
  p.moveTo(-w, 0.7)
  parpado()
  p.stroke()
  if (o.pestanas) {
    p.lineWidth = 0.75
    for (const [x, y, dx, dy] of [[0.35, -0.98, 1.6, -2.6], [0.62, -0.78, 2.3, -2.3], [0.85, -0.45, 2.8, -1.7], [1, -0.05, 2.9, -0.9]]) {
      p.beginPath()
      p.moveTo(w * x, arriba * y - sube)
      p.lineTo(w * x + dx, arriba * y - sube + dy)
      p.stroke()
    }
  }
  p.strokeStyle = mezclado(piel, '#3a1a10', 0.4)
  p.lineWidth = 0.55
  if (!o.liso) { // el pliegue del parpado
    p.beginPath()
    p.moveTo(-w * 0.8, -arriba * 0.75)
    p.bezierCurveTo(-w * 0.4, -arriba * 1.5 - 0.6, w * 0.45, -arriba * 1.6 - 0.6 - sube * 0.6, w * 0.98, -arriba * 0.5 - sube)
    p.stroke()
  }
  p.beginPath()
  p.moveTo(-w * 0.8, abajo * 0.55)
  p.bezierCurveTo(-w * 0.4, abajo * 1.2, w * 0.45, abajo * 1.2, w, 0.4 - sube)
  p.stroke()
}

function pintarBoca(p, o, a) {
  const { ancho: w, arriba, abajo, curva, abre = 0, lado = 0 } = o
  const piel = PIELES[a.piel]
  const izq = -curva + lado, der = -curva - lado
  const centro = curva * 0.35
  // El corte entre los labios: del centro a las puntas
  const corte = baja => {
    p.moveTo(-w, izq)
    p.bezierCurveTo(-w * 0.5, centro + 0.5 + baja, w * 0.5, centro + 0.5 + baja, w, der)
  }
  p.fillStyle = mezclado(piel, '#a02c34', 0.42)
  p.beginPath()
  corte(abre * 1.3)
  p.bezierCurveTo(w * 0.5, centro - arriba * 1.5, w * 0.2, centro - arriba * 1.5, 0, centro - arriba * 0.75) // con el arco del centro
  p.bezierCurveTo(-w * 0.2, centro - arriba * 1.5, -w * 0.5, centro - arriba * 1.5, -w, izq)
  p.fill()
  p.fillStyle = mezclado(piel, '#b23c42', 0.38)
  p.beginPath()
  corte(abre * 1.3)
  p.bezierCurveTo(w * 0.55, centro + (abajo + abre) * 1.45, -w * 0.55, centro + (abajo + abre) * 1.45, -w, izq)
  p.fill()
  if (abre) {
    p.save()
    p.beginPath()
    corte(0)
    p.bezierCurveTo(w * 0.5, centro + 0.5 + abre * 1.3, -w * 0.5, centro + 0.5 + abre * 1.3, -w, izq)
    p.clip()
    p.fillStyle = '#5a1c1f'
    p.fillRect(-w, -9, 2 * w, 24)
    p.fillStyle = '#f6f3ee'
    p.beginPath()
    p.ellipse(0, centro - 2.2, w * 0.86, abre * 0.95, 0, 0, 7)
    p.fill()
    p.restore()
    return
  }
  p.strokeStyle = mezclado(piel, '#4a0f14', 0.68)
  p.lineWidth = 0.8
  p.lineCap = 'round'
  p.beginPath()
  corte(0)
  p.stroke()
}

/** Pinta la cara de frente en un lienzo cuadrado, que abarca 0,12 veces la altura (ver sitioEnLaCara en muneco.js) */
export function pintarCara(lienzo, a) {
  const p = lienzo.getContext('2d')
  const k = lienzo.width / 120
  p.setTransform(1, 0, 0, 1, 0, 0)
  p.fillStyle = PIELES[a.piel]
  p.fillRect(0, 0, lienzo.width, lienzo.height)
  if (OJOS[a.ojos].ancho) {
    for (const lado of [1, -1]) {
      p.setTransform(k * lado, 0, 0, k, (60 + 18.5 * lado) * k, 59 * k)
      pintarOjo(p, lado, OJOS[a.ojos], a)
    }
  }
  if (BOCAS[a.boca].ancho) {
    p.setTransform(k, 0, 0, k, 60 * k, 91.5 * k)
    pintarBoca(p, BOCAS[a.boca], a)
  }
}
