// Como puede ser la cara del muñeco. Cada cambio mueve la forma de la cabeza de verdad (ver humano.js), no es un dibujo

export const PIELES = {
  tono1: '#f3d9c8', tono2: '#ecc5a8', tono3: '#dcaa84', tono4: '#c48c64', tono5: '#a26d49', tono6: '#7f5138', tono7: '#5d3c2b', tono8: '#40281f'
}

// De que piel de MakeHuman sale cada tono, y su color medio, para llevarlo al que se ha elegido
const MEDIAS = {
  m: { african: '#724b38', asian: '#d4a78e', caucasian: '#d2a894' },
  h: { african: '#704c37', asian: '#c0937d', caucasian: '#d79f83' }
}

export const RASGOS = {
  mezcla: { nombre: 'Mezcla', origen: { african: 1 / 3, asian: 1 / 3, caucasian: 1 / 3 } },
  europeos: { nombre: 'Europeos', origen: { caucasian: 1 } },
  asiaticos: { nombre: 'Asiaticos', origen: { asian: 1 } },
  africanos: { nombre: 'Africanos', origen: { african: 1 } },
  latinos: { nombre: 'Latinos', origen: { caucasian: 0.55, asian: 0.35, african: 0.1 } }
}

/** El dibujo de la piel y el color que hay que darle. genero: 0 mujer, 1 hombre */
export function pielDe({ piel, rasgos }, genero) {
  const sexo = genero < 0.5 ? 'm' : 'h'
  const oscura = ['tono6', 'tono7', 'tono8'].includes(piel)
  const de = oscura ? 'african' : rasgos === 'asiaticos' ? 'asian' : 'caucasian'
  return { dibujo: `piel-${sexo}-${de}`, color: PIELES[piel], media: MEDIAS[sexo][de] }
}

export const COLORES_PELO = {
  negro: { nombre: 'Negro', hex: '#1d1a1a' },
  castano_oscuro: { nombre: 'Castaño oscuro', hex: '#38261d' },
  castano: { nombre: 'Castaño', hex: '#5f3f2a' },
  rubio_oscuro: { nombre: 'Rubio oscuro', hex: '#94703f' },
  rubio: { nombre: 'Rubio', hex: '#cfab69' },
  pelirrojo: { nombre: 'Pelirrojo', hex: '#7a3b22' },
  gris: { nombre: 'Gris', hex: '#85868a' },
  blanco: { nombre: 'Blanco', hex: '#dcdad5' },
  azul: { nombre: 'Azul', hex: '#2f5c9c' },
  rosa: { nombre: 'Rosa', hex: '#cf6e96' }
}

// dibujo: el del ojo (ver public/cuerpo)
export const COLORES_OJOS = {
  marron_oscuro: { nombre: 'Marron oscuro', hex: '#3a2417', dibujo: 'brown' },
  miel: { nombre: 'Miel', hex: '#9c6f2e', dibujo: 'brownlight' },
  verde: { nombre: 'Verde', hex: '#56783f', dibujo: 'green' },
  verdeazul: { nombre: 'Verde azulado', hex: '#4b8583', dibujo: 'bluegreen' },
  azul: { nombre: 'Azul', hex: '#4a7fae', dibujo: 'blue' },
  gris: { nombre: 'Gris', hex: '#7d8a93', dibujo: 'grey' }
}

// modelo: el nombre en MakeHuman
export const PEINADOS = {
  ninguno: { nombre: 'Sin pelo' },
  corto: { nombre: 'Corto', modelo: 'short02' },
  revuelto: { nombre: 'Revuelto', modelo: 'short01' },
  tupe: { nombre: 'Hacia atras', modelo: 'short04' },
  flequillo: { nombre: 'Flequillo', modelo: 'short03', mechones: { frente: 0 } },
  afro: { nombre: 'Afro', modelo: 'afro01', mechones: { largo: 0.05, vuela: 0.012, rizo: 0.005 } },
  media: { nombre: 'Media melena', modelo: 'bob01', mechones: { largo: 0.14, vuela: 0.004, frente: 0 } },
  recta: { nombre: 'Melena recta', modelo: 'bob02', mechones: { largo: 0.14, vuela: 0.003, frente: 0 } },
  largo: { nombre: 'Largo', modelo: 'long01', mechones: { largo: 0.2, vuela: 0.005, recto: true, frente: 0.4 } },
  coleta: { nombre: 'Coleta', modelo: 'ponytail01', mechones: { largo: 0.1, vuela: 0.002 } },
  trenza: { nombre: 'Trenza', modelo: 'braid01', mechones: { largo: 0.06, vuela: 0.002, frente: 0 } }
}

export const CEJAS = 12

// La forma de la cabeza. cambio: el de MakeHuman
export const FORMAS = {
  normal: { nombre: 'Normal' },
  ovalada: { nombre: 'Ovalada', cambio: 'head-oval' },
  redonda: { nombre: 'Redonda', cambio: 'head-round' },
  cuadrada: { nombre: 'Cuadrada', cambio: 'head-square' },
  alargada: { nombre: 'Alargada', cambio: 'head-rectangular' },
  corazon: { nombre: 'Corazon', cambio: 'head-invertedtriangular' },
  diamante: { nombre: 'Diamante', cambio: 'head-diamond' },
  triangular: { nombre: 'Triangular', cambio: 'head-triangular' }
}

// Lo que se puede cambiar de cada parte: [nombre, cambio de MakeHuman, cuanto como mucho]. De -1 a 1 en la app
export const RETOQUES = {
  cara: { ancho: ['Ancho', 'head-scale-horiz', 0.8], largo: ['Longitud', 'head-scale-vert', 0.8], rellena: ['Rellena', 'head-fat', 1], frente: ['Frente', 'forehead-scale-vert', 1], pomulos: ['Pomulos', 'cheek-bones', 1], mejillas: ['Mejillas', 'cheek-volume', 1], mandibula: ['Mandibula', 'chin-bones', 1], barbilla: ['Ancho de la barbilla', 'chin-width', 1], menton: ['Largo de la barbilla', 'chin-height', 0.8] },
  ojos: { ojos_tamano: ['Tamaño', 'eye-scale', 0.8], ojos_abiertos: ['Abiertos', 'eye-height2', 1], ojos_inclinados: ['Hacia arriba', 'eye-corner2', 1], ojos_separados: ['Separados', 'eye-trans', 0.8], parpado: ['Parpado', 'eye-eyefold', 1], pliegue: ['Pliegue del parpado', 'eye-epicanthus', 1] },
  cejas: { cejas_altas: ['Altura', 'eyebrows-trans', 1], cejas_inclinadas: ['Inclinacion', 'eyebrows-angle', 1] },
  nariz: { nariz_ancha: ['Ancho', 'nose-scale-horiz', 1], nariz_larga: ['Longitud', 'nose-scale-vert', 0.8], nariz_sale: ['Cuanto sale', 'nose-scale-depth', 1], caballete: ['Caballete', 'nose-hump', 1], punta_alta: ['Punta hacia arriba', 'nose-point', 1], punta_ancha: ['Ancho de la punta', 'nose-point-width', 1], puente: ['Ancho del puente', 'nose-width1', 1] },
  boca: { boca_ancha: ['Ancho', 'mouth-scale-horiz', 1], labio_arriba: ['Labio de arriba', 'mouth-upperlip-volume', 1], labio_abajo: ['Labio de abajo', 'mouth-lowerlip-volume', 1], boca_alta: ['Altura', 'mouth-trans', 0.8], comisuras: ['Comisuras', 'mouth-angles', 1], arco: ['Arco del labio', 'mouth-cupidsbow', 1], sonrisa: ['Sonrisa', 'sonrisa', 0.8, 0] }
}

// La cara de quien aun no ha elegido la suya. retoques: lo que se ha cambiado de RETOQUES, de -1 a 1
export const ASPECTO = { piel: 'tono3', rasgos: 'mezcla', pelo: 'corto', colorPelo: 'castano_oscuro', colorOjos: 'marron_oscuro', ceja: 1, forma: 'normal', retoques: { sonrisa: 0.5 } }

// Los nombres de cuando la cara era un dibujo
const ANTES = { maniqui: 'tono3', marron: 'marron_oscuro', rapado: 'ninguno', rizado: 'revuelto', mono: 'coleta' }

/** El aspecto guardado, con lo que le falte y sin lo que ya no existe */
export function aspectoDe(guardado) {
  const a = { ...ASPECTO, ...guardado }
  for (const [campo, lista] of [['piel', PIELES], ['pelo', PEINADOS], ['colorOjos', COLORES_OJOS]]) {
    a[campo] = ANTES[a[campo]] ?? a[campo]
    if (!lista[a[campo]]) a[campo] = ASPECTO[campo]
  }
  return { piel: a.piel, rasgos: a.rasgos, pelo: a.pelo, colorPelo: a.colorPelo, colorOjos: a.colorOjos, ceja: a.ceja, forma: a.forma, retoques: { ...a.retoques } }
}

/** Los cambios de MakeHuman que hacen esa cara */
export function cambiosDeCara({ forma, retoques }) {
  const r = {}
  if (FORMAS[forma].cambio) r[FORMAS[forma].cambio] = 0.8
  for (const grupo of Object.values(RETOQUES)) for (const [id, [, cambio, maximo]] of Object.entries(grupo)) if (retoques[id]) r[cambio] = retoques[id] * maximo
  return r
}
