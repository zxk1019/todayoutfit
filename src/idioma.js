// Idioma de la app. Los textos del codigo estan en español sin acentos y sirven de clave para buscar la traduccion
import { db } from './db.js'
import { ES } from './es.js'
import { EN } from './en.js'
import { FR } from './fr.js'
import { ZH } from './zh.js'

const TEXTOS = { es: ES, en: EN, fr: FR, zh: ZH }

export let idioma = 'es'

// Hay que llamarla antes de enseñar nada. Si no se ha elegido idioma, el del navegador
export async function cargarIdioma() {
  const elegido = (await db.ajustes.get('idioma'))?.valor
  const suyo = navigator.language.split('-')[0]
  idioma = elegido ?? (['ca', 'gl', 'eu'].includes(suyo) ? 'es' : TEXTOS[suyo] ? suyo : 'en')
}

// tr('Guardar {n}', { n: 3 })
export function tr(texto, datos = {}) {
  const s = TEXTOS[idioma]?.[texto] ?? texto
  return s.replace(/\{(\w+)\}/g, (_, k) => datos[k])
}
