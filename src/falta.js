// Que prenda te daria mas juego, segun el clima de un año en tu ciudad y la ropa que ya tienes.
// Usa las mismas reglas que al recomendar
import { TIPOS, COLORES } from './catalogo.js'
import { calor, calorNecesario, chocan, pegaConElTiempo, puntosPorTiempo } from './recomendar.js'

const POCOS = 3 // con menos outfits que estos para un dia, te quedas corto
const SOBRAN = 15 // a partir de aqui, tener mas ya no aporta
const CUANTAS = 3

const slot = p => TIPOS[p.tipo].slot
const DE_FALDA = ['falda_corta', 'falda_larga', 'vestido']

// Colores neutros que van bien en cada sitio, por orden
const NEUTROS = {
  arriba: ['blanco', 'negro', 'gris', 'azul_marino'],
  medio: ['gris', 'azul_marino', 'beige', 'negro'],
  abrigo: ['negro', 'azul_marino', 'verde_oliva', 'beige'],
  abajo: ['negro', 'beige', 'azul_marino', 'gris'],
  vaquero: ['vaquero', 'negro', 'vaquero_claro', 'gris_oscuro'],
  completo: ['negro', 'azul_marino'],
  calzado: ['blanco', 'negro', 'marron']
}

const NADA = { calor: 0, formales: 0, fuertes: 0, puntos: 0, n: 1 }

// Las prendas que cuentan igual se juntan: asi hay pocas combinaciones que mirar
function juntarIguales(prendas, tiempo) {
  const grupos = {}
  for (const p of prendas) {
    if (tiempo.lluvia && (p.evitaLluvia || TIPOS[p.tipo].evitaLluvia)) continue
    if (!pegaConElTiempo(p, tiempo)) continue
    const g = {
      calor: calor(p), formales: 1 << TIPOS[p.tipo].formal, fuertes: COLORES[p.color].neutro ? 0 : 1,
      puntos: puntosPorTiempo(p, tiempo), corto: p.tipo === 'pantalon_corto', vestir: p.tipo === 'zapatos'
    }
    const clave = Object.values(g).join()
    const delSlot = (grupos[slot(p)] ??= new Map())
    if (delSlot.has(clave)) delSlot.get(clave).n++
    else delSlot.set(clave, { ...g, n: 1 })
  }
  return s => [...(grupos[s]?.values() ?? [])]
}

// Cuantos outfits buenos hay para un tiempo. Con nueva, solo los que la llevan
function contar(prendas, tiempo, nueva) {
  const ropa = juntarIguales(prendas, tiempo)
  const suya = nueva && juntarIguales([nueva], tiempo)
  const sitio = nueva && slot(nueva)
  const de = s => (s === sitio ? suya(s) : ropa(s))
  const juntar = (a, b) => ({ calor: a.calor + b.calor, formales: a.formales | b.formales, fuertes: a.fuertes + b.fuertes, puntos: a.puntos + b.puntos, corto: a.corto || b.corto, n: a.n * b.n })

  const bases = []
  if (sitio !== 'completo') for (const a of de('arriba')) for (const b of de('abajo')) bases.push(juntar(a, b))
  if (sitio !== 'arriba' && sitio !== 'abajo') bases.push(...de('completo'))
  const encima = s => (s === sitio ? de(s) : [NADA, ...de(s)])
  const calzados = de('calzado').length || sitio === 'calzado' ? de('calzado') : [NADA]

  const necesario = calorNecesario(tiempo.tDia)
  let total = 0
  for (const base of bases) {
    for (const medio of encima('medio')) {
      for (const abrigo of encima('abrigo')) {
        const v = juntar(juntar(base, medio), abrigo)
        for (const c of calzados) {
          if (v.fuertes + c.fuertes > 1 || chocan(v.formales | c.formales) || (v.corto && c.vestir)) continue
          if (v.puntos + c.puntos - 1.5 * Math.abs(v.calor + c.calor - necesario) >= -1.5) total += v.n * c.n
        }
      }
    }
  }
  return total
}

const valor = n => Math.log(1 + Math.min(n, SOBRAN))

/**
 * dias: [{ tDia, tManana, lluvia }] de un año
 * Devuelve el año por franjas de 5 grados y las prendas que mas ayudarian (cada una cuenta con la anterior)
 */
export function queFalta(prendas, dias) {
  // Los dias parecidos se miran una sola vez
  const climas = new Map()
  const franjas = new Map()
  for (const d of dias) {
    const k = Math.max(Math.min(Math.round((22 - d.tDia) / 2.5), 9), -2)
    const tiempo = { tDia: 22 - 2.5 * k, tManana: d.tManana >= 15 ? 15 : 0, lluvia: d.lluvia }
    const clave = Object.values(tiempo).join()
    if (!climas.has(clave)) climas.set(clave, { tiempo, dias: 0, hay: contar(prendas, tiempo) })
    const clima = climas.get(clave)
    clima.dias++
    const grados = Math.floor(d.tDia / 5) * 5
    if (!franjas.has(grados)) franjas.set(grados, { grados, dias: 0, cortos: 0 })
    franjas.get(grados).dias++
    if (clima.hay < POCOS) franjas.get(grados).cortos++
  }

  const llevaFalda = prendas.some(p => DE_FALDA.includes(p.tipo))
  const tipos = Object.keys(TIPOS).filter(t => llevaFalda || !DE_FALDA.includes(t))
  const tuyas = [...prendas]
  const sugerencias = []
  while (sugerencias.length < CUANTAS) {
    let mejor = null
    for (const tipo of tipos) {
      const deEse = NEUTROS[tipo] ?? NEUTROS[TIPOS[tipo].slot]
      const tienes = c => tuyas.filter(p => p.color === c && slot(p) === TIPOS[tipo].slot).length
      const color = [...deEse].sort((a, b) => tienes(a) - tienes(b))[0]
      const prenda = { tipo, color, grosor: 'normal' }
      let gana = 0
      let utiles = 0
      let antes = 0
      let ahora = 0
      const nuevos = []
      for (const c of climas.values()) {
        const mas = contar(tuyas, c.tiempo, prenda)
        nuevos.push(mas)
        if (!mas) continue
        gana += c.dias * (valor(c.hay + mas) - valor(c.hay))
        utiles += c.dias
        antes += c.dias * c.hay
        ahora += c.dias * (c.hay + mas)
      }
      if (!mejor || gana > mejor.gana + 1e-9) mejor = { prenda, gana, dias: utiles, antes: Math.round(antes / utiles), ahora: Math.round(ahora / utiles), nuevos }
    }
    if (mejor.gana / dias.length < 0.05) break // ya no se nota
    ;[...climas.values()].forEach((c, i) => { c.hay += mejor.nuevos[i] })
    tuyas.push(mejor.prenda)
    sugerencias.push(mejor)
  }

  return { franjas: [...franjas.values()].sort((a, b) => a.grados - b.grados), sugerencias }
}
