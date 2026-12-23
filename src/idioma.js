// Idioma de la app. Los textos del codigo estan en español y sirven de clave para buscar los de ingles
import { db } from './db.js'
import { EN } from './en.js'

export let idioma = 'es'

// Hay que llamarla antes de enseñar nada. Si no se ha elegido idioma, el del navegador
export async function cargarIdioma() {
  const elegido = (await db.ajustes.get('idioma'))?.valor
  idioma = elegido ?? (/^(es|ca|gl|eu)\b/.test(navigator.language) ? 'es' : 'en')
}

// tr('Guardar {n}', { n: 3 })
export function tr(texto, datos = {}) {
  const s = idioma === 'en' ? EN[texto] ?? texto : texto
  return s.replace(/\{(\w+)\}/g, (_, k) => datos[k])
}
