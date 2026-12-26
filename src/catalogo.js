import { tr } from './idioma.js'

// Grupos de prendas. Un outfit lleva: arriba + abajo (o un vestido), calzado,
// y si hace frio una sudadera/jersey (medio) y/o una chaqueta/abrigo
export const SLOTS = [
  { id: 'arriba', nombre: 'Arriba' },
  { id: 'medio', nombre: 'Sudaderas y jerseis' },
  { id: 'abrigo', nombre: 'Chaquetas y abrigos' },
  { id: 'abajo', nombre: 'Abajo' },
  { id: 'completo', nombre: 'Vestidos' },
  { id: 'calzado', nombre: 'Calzado' }
]

// formal: 0 deporte, 1 casual, 2 arreglado
// calor: cuanto abriga
// verano: solo si hace calor
// frio: mejor no si hace calor
export const TIPOS = {
  camiseta: { nombre: 'Camiseta', slot: 'arriba', formal: 1, calor: 0, icono: 'camiseta' },
  camiseta_larga: { nombre: 'Camiseta manga larga', slot: 'arriba', formal: 1, calor: 1, icono: 'manga_larga' },
  polo: { nombre: 'Polo', slot: 'arriba', formal: 1, calor: 0, icono: 'polo' },
  camisa: { nombre: 'Camisa', slot: 'arriba', formal: 2, calor: 1, icono: 'camisa' },
  top_deporte: { nombre: 'Camiseta de deporte', slot: 'arriba', formal: 0, calor: 0, icono: 'deporte' },

  sudadera: { nombre: 'Sudadera', slot: 'medio', formal: 1, calor: 2, icono: 'sudadera' },
  jersey: { nombre: 'Jersey', slot: 'medio', formal: 1, calor: 2, icono: 'jersey' },
  chaqueta_chandal: { nombre: 'Chaqueta de chandal', slot: 'medio', formal: 0, calor: 1, icono: 'chaqueta' },

  chaqueta: { nombre: 'Chaqueta', slot: 'abrigo', formal: 1, calor: 2, icono: 'chaqueta' },
  americana: { nombre: 'Americana', slot: 'abrigo', formal: 2, calor: 2, icono: 'americana' },
  abrigo: { nombre: 'Abrigo / plumifero', slot: 'abrigo', formal: 1, calor: 4, icono: 'abrigo' },
  chubasquero: { nombre: 'Chubasquero', slot: 'abrigo', formal: 1, calor: 1, icono: 'chubasquero', impermeable: true },

  vaquero: { nombre: 'Vaqueros', slot: 'abajo', formal: 1, calor: 1, icono: 'vaquero' },
  pantalon: { nombre: 'Pantalon', slot: 'abajo', formal: 1, calor: 1, icono: 'pantalon' },
  pantalon_vestir: { nombre: 'Pantalon de vestir', slot: 'abajo', formal: 2, calor: 1, icono: 'pantalon' },
  chandal: { nombre: 'Pantalon de chandal', slot: 'abajo', formal: 0, calor: 1, icono: 'chandal' },
  pantalon_corto: { nombre: 'Pantalon corto', slot: 'abajo', formal: 1, calor: 0, icono: 'corto', verano: true },
  falda_corta: { nombre: 'Falda corta', slot: 'abajo', formal: 1, calor: 0, icono: 'falda', verano: true },
  falda_larga: { nombre: 'Falda larga', slot: 'abajo', formal: 1, calor: 1, icono: 'falda_larga' },

  vestido: { nombre: 'Vestido', slot: 'completo', formal: 1, calor: 1, icono: 'vestido', verano: true },

  zapatillas: { nombre: 'Zapatillas', slot: 'calzado', formal: 1, calor: 0, icono: 'zapatilla' },
  zapatillas_deporte: { nombre: 'Zapatillas de deporte', slot: 'calzado', formal: 0, calor: 0, icono: 'zapatilla' },
  zapatos: { nombre: 'Zapatos', slot: 'calzado', formal: 2, calor: 0, icono: 'zapato' },
  botas: { nombre: 'Botas', slot: 'calzado', formal: 1, calor: 0, icono: 'bota', frio: true },
  sandalias: { nombre: 'Sandalias', slot: 'calzado', formal: 1, calor: 0, icono: 'sandalia', verano: true, evitaLluvia: true }
}

// neutro: combina con todo. En un outfit, como mucho un color que no sea neutro
export const COLORES = {
  negro: { nombre: 'Negro', hex: '#1f1f1f', neutro: true },
  gris_oscuro: { nombre: 'Gris oscuro', hex: '#4a4a4a', neutro: true },
  gris: { nombre: 'Gris', hex: '#9a9a9a', neutro: true },
  blanco: { nombre: 'Blanco', hex: '#f7f7f5', neutro: true },
  beige: { nombre: 'Beige', hex: '#d9c7a7', neutro: true },
  marron: { nombre: 'Marron', hex: '#7a5235', neutro: true },
  azul_marino: { nombre: 'Azul marino', hex: '#22304f', neutro: true },
  vaquero: { nombre: 'Vaquero', hex: '#4a6d96', neutro: true },
  vaquero_claro: { nombre: 'Vaquero claro', hex: '#8fb0d1', neutro: true },
  verde_oliva: { nombre: 'Verde oliva', hex: '#6b6b3a', neutro: true },
  azul: { nombre: 'Azul', hex: '#2f6fd6', neutro: false },
  azul_claro: { nombre: 'Azul claro', hex: '#9ccbf0', neutro: false },
  verde: { nombre: 'Verde', hex: '#2e8b57', neutro: false },
  rojo: { nombre: 'Rojo', hex: '#c8312f', neutro: false },
  granate: { nombre: 'Granate', hex: '#7b1e2b', neutro: false },
  rosa: { nombre: 'Rosa', hex: '#f2a0b8', neutro: false },
  morado: { nombre: 'Morado', hex: '#6d3fa0', neutro: false },
  amarillo: { nombre: 'Amarillo', hex: '#f2c230', neutro: false },
  naranja: { nombre: 'Naranja', hex: '#e8772e', neutro: false }
}

// Las formas que se pueden elegir para el muñeco (lo que hace cada una esta en muneco.js)
const MANGA_CORTA = ['camiseta', 'polo', 'top_deporte', 'vestido']
export function formasDe(tipo) {
  const { slot } = TIPOS[tipo]
  if (slot === 'calzado') return []
  const pantalonLargo = slot === 'abajo' && tipo !== 'pantalon_corto' && !tipo.startsWith('falda')
  const formas = [
    { campo: 'largo', nombre: 'Largo de la prenda', opciones: pantalonLargo ? [[-1, 'Tobillero'], [0, 'Normal']] : [[-1, 'Corta'], [0, 'Normal'], [1, 'Larga']] },
    { campo: 'ajuste', nombre: 'Ajuste', opciones: [[-1, 'Ceñida'], [0, 'Normal'], [1, 'Ancha']] }
  ]
  if (slot !== 'abajo') formas.push({ campo: 'manga', nombre: 'Mangas', opciones: MANGA_CORTA.includes(tipo) ? [[-1, 'Sin mangas'], [0, 'Normal'], [1, 'Por el codo']] : [[-2, 'Por el codo'], [-1, 'Tres cuartos'], [0, 'Normal']] })
  return formas
}

export const PRENDA_NUEVA = { nombre: '', tipo: 'camiseta', color: 'negro', foto: null, fotoDetras: null, fotoOriginal: null, fotoDetrasOriginal: null, largo: 0, ajuste: 0, manga: 0, grosor: 'normal', evitaLluvia: false, diasSecado: 1, cesta: null, precio: null }

export function nombrePrenda(p) {
  return p.nombre || `${tr(TIPOS[p.tipo].nombre)} - ${tr(COLORES[p.color].nombre).toLowerCase()}`
}
