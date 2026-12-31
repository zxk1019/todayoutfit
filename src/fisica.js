// La ropa y el pelo largo se mueven como en los juegos: pesan, se quedan atras al girar, se balancean y no atraviesan el cuerpo.
// La malla que se ve es muy fina para moverla punto a punto. Se agrupa en nudos, uno cada 3 cm mas o menos,
// se calcula el movimiento de los nudos y la malla fina los sigue
const GRAVEDAD = 9.8
const PASO = 1 / 120 // segundos
const CON_PERNERAS = ['vaquero', 'pantalon', 'pantalon_vestir', 'chandal', 'pantalon_corto']

// Lo que le cuesta moverse a cada tela, comparada con una camiseta
const RIGIDEZ = { vaquero: 2.6, pantalon: 1.8, pantalon_vestir: 1.8, chandal: 1.6, sudadera: 1.4, chaqueta: 1.7, chaqueta_chandal: 1.4, americana: 2.2, abrigo: 1.9, chubasquero: 1.6, vestido: 0.8, falda_larga: 0.8, falda_corta: 0.9, pelo: 0.8 }

// ---------- Buscar puntos cercanos ----------

function cajones(lado) {
  const mapa = new Map()
  const clave = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + k + 512
  return {
    meter(puntos, normales, sirve = () => true) {
      const lista = { puntos, normales }
      for (let n = 0; n < puntos.length; n += 3) {
        if (!sirve(n)) continue
        const c = clave(Math.floor(puntos[n] / lado), Math.floor(puntos[n + 1] / lado), Math.floor(puntos[n + 2] / lado))
        const suyo = mapa.get(c)
        if (suyo) suyo.push(lista, n)
        else mapa.set(c, [lista, n])
      }
    },
    // Llama a fn con los puntos que hay a menos de un cajon
    cerca(x, y, z, fn) {
      const i = Math.floor(x / lado), j = Math.floor(y / lado), k = Math.floor(z / lado)
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) {
        const suyo = mapa.get(clave(i + a, j + b, k + c))
        if (suyo) for (let n = 0; n < suyo.length; n += 2) fn(suyo[n], suyo[n + 1])
      }
    }
  }
}

// ---------- De la malla fina a los nudos ----------

// Los vertices del mismo cubo que ademas se tocan forman un nudo: asi no se pegan las dos piernas ni el brazo y el costado
function agrupar(puntos, normales, caras, lado, sueltos) {
  const total = puntos.length / 3
  const cubo = new Float64Array(total)
  for (let i = 0; i < total; i++) cubo[i] = (Math.floor(puntos[i * 3] / lado) + 512) * 1048576 + (Math.floor(puntos[i * 3 + 1] / lado) + 512) * 1024 + Math.floor(puntos[i * 3 + 2] / lado) + 512
  const jefe = Int32Array.from({ length: total }, (_, i) => i)
  const raiz = i => { while (jefe[i] !== i) i = jefe[i] = jefe[jefe[i]]; return i }
  if (sueltos) { // el pelo son tiras separadas: basta con que esten en el mismo cubo
    const primero = new Map()
    for (let i = 0; i < total; i++) { if (primero.has(cubo[i])) jefe[i] = primero.get(cubo[i]); else primero.set(cubo[i], i) }
  } else for (let n = 0; n < caras.length; n += 3) for (let e = 0; e < 3; e++) {
    const a = caras[n + e], b = caras[n + (e + 1) % 3]
    if (cubo[a] === cubo[b]) jefe[raiz(a)] = raiz(b)
  }
  const de = new Int32Array(total)
  const numero = new Map()
  for (let i = 0; i < total; i++) { const r = raiz(i); if (!numero.has(r)) numero.set(r, numero.size); de[i] = numero.get(r) }
  const N = numero.size
  const sitio = new Float32Array(N * 3), mira = new Float32Array(N * 3), cuantos = new Float32Array(N)
  for (let i = 0; i < total; i++) { cuantos[de[i]]++; for (let k = 0; k < 3; k++) { sitio[de[i] * 3 + k] += puntos[i * 3 + k]; mira[de[i] * 3 + k] += normales[i * 3 + k] } }
  for (let i = 0; i < N; i++) {
    const l = Math.hypot(mira[i * 3], mira[i * 3 + 1], mira[i * 3 + 2]) || 1
    for (let k = 0; k < 3; k++) { sitio[i * 3 + k] /= cuantos[i]; mira[i * 3 + k] /= l }
  }
  const vecinos = Array.from({ length: N }, () => new Set())
  for (let n = 0; n < caras.length; n += 3) for (let e = 0; e < 3; e++) {
    const a = de[caras[n + e]], b = de[caras[n + (e + 1) % 3]]
    if (a !== b) { vecinos[a].add(b); vecinos[b].add(a) }
  }
  if (sueltos) { // las tiras que van juntas tiran unas de otras: si no, una trenza se deshace
    const cerca = cajones(1.7 * lado)
    cerca.meter(sitio, mira)
    for (let i = 0; i < N; i++) cerca.cerca(sitio[i * 3], sitio[i * 3 + 1], sitio[i * 3 + 2], (_, n) => { if (n / 3 !== i && lejos(sitio, i, sitio, n / 3) < 1.7 * lado) vecinos[i].add(n / 3) })
  }
  return { N, sitio, mira, de, vecinos: vecinos.map(v => [...v]) }
}

const lejos = (a, i, b, j) => Math.hypot(a[i * 3] - b[j * 3], a[i * 3 + 1] - b[j * 3 + 1], a[i * 3 + 2] - b[j * 3 + 2])

// A que nudos sigue cada vertice, y cuanto a cada uno
const SIGUE = 4
function atar(puntos, nudos, lado, candidatos) {
  const total = puntos.length / 3
  const quien = new Uint16Array(total * SIGUE), cuanto = new Float32Array(total * SIGUE)
  const cual = new Int32Array(SIGUE), lejania = new Float64Array(SIGUE)
  for (let i = 0; i < total; i++) {
    // Los mas cercanos, de menos a mas
    let son = 0
    for (const n of candidatos(i)) {
      const d = lejos(puntos, i, nudos, n)
      if (son === SIGUE && d >= lejania[SIGUE - 1]) continue
      let k = son < SIGUE ? son++ : SIGUE - 1
      for (; k && lejania[k - 1] > d; k--) { lejania[k] = lejania[k - 1]; cual[k] = cual[k - 1] }
      lejania[k] = d; cual[k] = n
    }
    const ancho = Math.max(1.8 * lado, lejania[0] * 1.2)
    let suma = 0
    for (let k = 0; k < son; k++) { const w = Math.max(0, 1 - lejania[k] / ancho) ** 2; quien[i * SIGUE + k] = cual[k]; cuanto[i * SIGUE + k] = w; suma += w }
    for (let k = 0; k < SIGUE; k++) cuanto[i * SIGUE + k] /= suma
  }
  return { quien, cuanto }
}

// ---------- Una prenda ----------

function crearTelaViva({ tipo, principal, otras, dentro, fuera, H, fino }) {
  const pelo = tipo === 'pelo'
  const perneras = CON_PERNERAS.includes(tipo)
  const lado = (pelo ? 0.014 : fino ? 0.013 : 0.023) * (pelo && !fino ? 1.35 : 1) * H // en el movil, menos nudos
  const g = principal
  const reposo = g.reposo
  const { N, sitio, mira, de, vecinos } = agrupar(reposo, g.normales, g.caras, lado, pelo)

  // El hueco que hay entre la tela y lo de dentro, y el plano que no puede cruzar
  const plano = new Float32Array(N * 4)
  const hueco = new Float32Array(N).fill(0.05 * H)
  const tapado = new Uint8Array(N)
  for (let i = 0; i < N; i++) {
    const [x, y, z] = sitio.subarray(i * 3, i * 3 + 3), [nx, ny, nz] = mira.subarray(i * 3, i * 3 + 3)
    let mejor = Infinity
    dentro.cerca(x, y, z, ({ puntos: p, normales: m }, n) => {
      const dx = x - p[n], dy = y - p[n + 1], dz = z - p[n + 2]
      const d = dx * dx + dy * dy + dz * dz
      if (d >= mejor || (!pelo && m[n] * nx + m[n + 1] * ny + m[n + 2] * nz < 0.3)) return
      mejor = d
      const aire = dx * m[n] + dy * m[n + 1] + dz * m[n + 2]
      hueco[i] = Math.max(0, aire)
      plano.set([m[n], m[n + 1], m[n + 2], Math.max(0, 0.6 * aire - 0.002 * H)], i * 4) // con margen: entre nudo y nudo la tela se acerca mas
    })
    if (!pelo) fuera.cerca(x, y, z, ({ puntos: p, normales: m }, n) => {
      if (tapado[i] || m[n] * nx + m[n + 1] * ny + m[n + 2] * nz < 0.3) return
      const dx = p[n] - x, dy = p[n + 1] - y, dz = p[n + 2] - z
      const sale = dx * nx + dy * ny + dz * nz
      if (sale > -0.002 * H && dx * dx + dy * dy + dz * dz - sale * sale < (0.02 * H) ** 2) tapado[i] = 1
    })
  }

  // Donde la tela va pegada o tapada no se mueve. A partir de ahi, cuanta mas tela cuelga, mas se puede balancear
  const orden = [...hueco].sort((a, b) => a - b)
  const pegado = Math.max(0.004 * H, orden[Math.floor(N * 0.12)] * 1.2)
  const cuelga = new Float32Array(N).fill(Infinity)
  let cola = []
  for (let i = 0; i < N; i++) if (pelo ? sitio[i * 3 + 1] > 0.915 * H : tapado[i] || hueco[i] < pegado) { cuelga[i] = 0; cola.push(i) }
  while (cola.length) {
    const sigue = new Set()
    for (const i of cola) for (const j of vecinos[i]) {
      const d = cuelga[i] + lejos(sitio, i, sitio, j)
      if (d < cuelga[j] - 1e-6) { cuelga[j] = d; sigue.add(j) }
    }
    cola = [...sigue]
  }
  const rigidez = RIGIDEZ[tipo] ?? 1
  const tope = new Float32Array(N), tira = new Float32Array(N)
  let mayor = 0
  for (let i = 0; i < N; i++) {
    const l = Number.isFinite(cuelga[i]) ? cuelga[i] : 0
    // y no mas de lo ancha que va: una pernera no puede irse lejos de la pierna
    tope[i] = Math.min((pelo ? 0.55 : 0.6) * l, pelo ? Infinity : 0.007 * H + (perneras ? 1.3 : 2.4) * hueco[i], 0.16 * H) / Math.sqrt(rigidez)
    tira[i] = (GRAVEDAD * rigidez) / (l + 0.03) // un pendulo de ese largo
    mayor = Math.max(mayor, tope[i])
  }
  if (mayor < 0.004 * H) return null

  const lineas = []
  vecinos.forEach((v, i) => { for (const j of v) if (i < j && (tope[i] || tope[j])) lineas.push(i, j) })
  const largo = Float32Array.from({ length: lineas.length / 2 }, (_, n) => lejos(sitio, lineas[n * 2], sitio, lineas[n * 2 + 1]))
  const pares = Uint32Array.from(lineas, i => i * 3)
  const parte = Float32Array.from(lineas, (i, n) => (tope[i] ? 1 / (tope[lineas[n ^ 1]] ? 2 : 1) : 0)) // lo que corrige cada punta
  const libres = Uint16Array.from([...tope.keys()].filter(i => tope[i]))
  // Los vecinos de todos en una sola lista: el nudo i tiene los de desde[i] a desde[i + 1]
  const desde = new Uint32Array(N + 1)
  vecinos.forEach((v, i) => { desde[i + 1] = desde[i] + v.length })
  const juntos = Uint16Array.from(vecinos.flat())

  // La malla fina y lo que va cosido a ella (cuello, capucha, botones, cordones)
  const nudosCerca = cajones(0.035 * H)
  nudosCerca.meter(sitio, mira)
  const alrededor = (puntos, i) => { const r = []; nudosCerca.cerca(puntos[i * 3], puntos[i * 3 + 1], puntos[i * 3 + 2], (_, n) => r.push(n / 3)); return r.length ? r : [0] }
  const conVecinos = vecinos.map((v, i) => [i, ...v])
  const mallas = [{ ...g, ...atar(reposo, sitio, lado, i => (pelo ? alrededor(reposo, i) : conVecinos[de[i]])) }]
  for (const o of otras) mallas.push({ ...o, ...atar(o.reposo, sitio, lado, i => alrededor(o.reposo, i)) })
  // Lo que nunca se mueve no se vuelve a calcular
  for (const m of mallas) {
    const suelto = Uint8Array.from({ length: m.reposo.length / 3 }, (_, i) => { for (let k = i * SIGUE; k < i * SIGUE + SIGUE; k++) if (m.cuanto[k] && tope[m.quien[k]]) return 1; return 0 })
    m.sueltos = Uint32Array.from(suelto.keys()).filter(i => suelto[i])
  }

  const mueve = new Float32Array(N * 3) // lo que se aparta cada nudo de su sitio, repartido con los de al lado para que no se note la cuadricula
  const gira = new Float32Array(N * 3) // lo que se inclina la tela en cada nudo, para la luz
  const tres = new Float32Array(3)
  const donde = Float32Array.from(sitio), antes = new Float32Array(N * 3), va = new Float32Array(N * 3), corre = new Float32Array(N * 3)

  // suelta: 1, se mueve todo lo que puede; al calmarse baja hasta 0
  function paso(giro, dt, suelta) {
    const c = Math.cos(giro), s = Math.sin(giro)
    const freno = Math.exp(-dt * 0.9) // el aire
    for (const i of libres) {
      const a = i * 3
      // El cuerpo gira y la tela, por inercia, se queda donde estaba: vista desde el cuerpo, gira al reves
      const x = donde[a], z = donde[a + 2], vx = va[a] * freno, vz = va[a + 2] * freno
      antes[a] = c * x - s * z
      antes[a + 1] = donde[a + 1]
      antes[a + 2] = s * x + c * z
      va[a] = c * vx - s * vz
      va[a + 1] *= freno
      va[a + 2] = s * vx + c * vz
      const k = 1 / (1 + tira[i] * dt * dt)
      for (let e = 0; e < 3; e++) donde[a + e] = sitio[a + e] + (antes[a + e] + va[a + e] * dt - sitio[a + e]) * k
    }
    for (let vuelta = 0; vuelta < 5; vuelta++) {
      for (let n = 0; n < largo.length; n++) {
        const a = pares[n * 2], b = pares[n * 2 + 1]
        const dx = donde[b] - donde[a], dy = donde[b + 1] - donde[a + 1], dz = donde[b + 2] - donde[a + 2]
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6
        const sobra = l - largo[n]
        const f = (sobra * (sobra > 0 ? 0.9 : 0.06)) / l // la tela no se estira, pero si se arruga
        const wa = f * parte[n * 2], wb = f * parte[n * 2 + 1]
        donde[a] += dx * wa; donde[a + 1] += dy * wa; donde[a + 2] += dz * wa
        donde[b] -= dx * wb; donde[b + 1] -= dy * wb; donde[b + 2] -= dz * wb
      }
      for (const i of libres) {
        const a = i * 3, q = i * 4
        let dx = donde[a] - sitio[a], dy = donde[a + 1] - sitio[a + 1], dz = donde[a + 2] - sitio[a + 2]
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz), hasta = tope[i] * suelta
        if (l > hasta) { const f = hasta / l; dx *= f; dy *= f; dz *= f }
        // Hacia fuera, menos: la tela que rodea el cuerpo no se infla
        const sale = pelo ? 0 : dx * mira[a] + dy * mira[a + 1] + dz * mira[a + 2] - tope[i] * 0.35
        if (sale > 0) { dx -= mira[a] * sale; dy -= mira[a + 1] * sale; dz -= mira[a + 2] * sale }
        const entra = dx * plano[q] + dy * plano[q + 1] + dz * plano[q + 2] + plano[q + 3]
        if (entra < 0) { dx -= plano[q] * entra; dy -= plano[q + 1] * entra; dz -= plano[q + 2] * entra }
        donde[a] = sitio[a] + dx; donde[a + 1] = sitio[a + 1] + dy; donde[a + 2] = sitio[a + 2] + dz
      }
    }
    for (const i of libres) for (let a = i * 3; a < i * 3 + 3; a++) va[a] = (donde[a] - antes[a]) / dt
    // El roce de la tela con ella misma: los nudos vecinos tienden a ir a la vez, y todos con el cuerpo
    const w = giro / dt
    corre.set(va)
    const pega = 1 - Math.exp(-dt * 9), arrastra = 1 - Math.exp(-dt * 1.6 * Math.sqrt(rigidez))
    for (const i of libres) {
      const a = i * 3, son = desde[i + 1] - desde[i]
      let x = 0, y = 0, z = 0
      for (let n = desde[i]; n < desde[i + 1]; n++) { const b = juntos[n] * 3; x += corre[b]; y += corre[b + 1]; z += corre[b + 2] }
      va[a] += (x / son - va[a]) * pega
      va[a + 1] += (y / son - va[a + 1]) * pega
      va[a + 2] += (z / son - va[a + 2]) * pega
      va[a] += (w * donde[a + 2] - va[a]) * arrastra
      va[a + 1] -= va[a + 1] * arrastra
      va[a + 2] += (-w * donde[a] - va[a + 2]) * arrastra
    }
  }

  return {
    paso,
    // Al ponerse la ropa cae hasta su sitio
    soltar() { for (let i = 0; i < N; i++) { donde[i * 3 + 1] = sitio[i * 3 + 1] + tope[i] * 0.35; va.fill(0) } },
    parar() { donde.set(sitio); va.fill(0) },
    // Devuelve lo mas lejos de su sitio que esta algun nudo, en metros
    mover() {
      let mas = 0
      for (let i = 0; i < N * 3; i++) corre[i] = donde[i] - sitio[i]
      for (const i of libres) {
        const son = desde[i + 1] - desde[i]
        for (let k = 0; k < 3; k++) {
          let s = 0
          for (let n = desde[i]; n < desde[i + 1]; n++) s += corre[juntos[n] * 3 + k]
          tres[k] = 0.4 * corre[i * 3 + k] + (0.6 * s) / son
        }
        const q = i * 4
        const entra = Math.min(0, tres[0] * plano[q] + tres[1] * plano[q + 1] + tres[2] * plano[q + 2] + plano[q + 3])
        for (let k = 0; k < 3; k++) {
          const d = tres[k] - plano[q + k] * entra
          mas = Math.max(mas, Math.abs(d))
          mueve[i * 3 + k] = d
        }
      }
      // Cuanto se han inclinado las lineas que salen de cada nudo
      for (const i of libres) {
        const a = i * 3
        let x = 0, y = 0, z = 0, largos = 0
        for (let n = desde[i]; n < desde[i + 1]; n++) {
          const b = juntos[n] * 3
          const ex = sitio[b] - sitio[a], ey = sitio[b + 1] - sitio[a + 1], ez = sitio[b + 2] - sitio[a + 2]
          const dx = mueve[b] - mueve[a], dy = mueve[b + 1] - mueve[a + 1], dz = mueve[b + 2] - mueve[a + 2]
          x += ey * dz - ez * dy; y += ez * dx - ex * dz; z += ex * dy - ey * dx
          largos += ex * ex + ey * ey + ez * ez
        }
        gira[a] = (2 * x) / largos; gira[a + 1] = (2 * y) / largos; gira[a + 2] = (2 * z) / largos
      }
      for (const m of mallas) {
        const { reposo: r, puntos: p, normales: nr, giradas: ng, quien, cuanto, sueltos } = m
        for (let s = 0; s < sueltos.length; s++) {
          const i = sueltos[s]
          let x = 0, y = 0, z = 0, gx = 0, gy = 0, gz = 0
          for (let k = i * SIGUE; k < i * SIGUE + SIGUE; k++) {
            const w = cuanto[k], a = quien[k] * 3
            x += w * mueve[a]; y += w * mueve[a + 1]; z += w * mueve[a + 2]
            gx += w * gira[a]; gy += w * gira[a + 1]; gz += w * gira[a + 2]
          }
          const v = i * 3, nx = nr[v], ny = nr[v + 1], nz = nr[v + 2]
          p[v] = r[v] + x; p[v + 1] = r[v + 1] + y; p[v + 2] = r[v + 2] + z
          ng[v] = nx + gy * nz - gz * ny; ng[v + 1] = ny + gz * nx - gx * nz; ng[v + 2] = nz + gx * ny - gy * nx
        }
        m.listo()
      }
      return mas
    }
  }
}

/**
 * prendas, de dentro a fuera: [{ tipo, principal, otras }], y cada malla { reposo, puntos, normales, giradas, caras, listo }.
 * piel: { puntos, normales }. rigidas: mallas que solo estorban (los zapatos). pelo: la malla del pelo, si es largo
 */
export function crearFisica({ prendas, piel, rigidas, pelo, H, fino }) {
  const dentro = cajones(0.035 * H)
  dentro.meter(piel.puntos, piel.normales)
  for (const r of rigidas) dentro.meter(r.reposo, r.normales)
  const telas = []
  prendas.forEach((prenda, n) => {
    const fuera = cajones(0.03 * H)
    for (const o of prendas.slice(n + 1)) fuera.meter(o.principal.reposo, o.principal.normales)
    telas.push(crearTelaViva({ ...prenda, dentro, fuera, H, fino }))
    for (const m of [prenda.principal, ...prenda.otras]) dentro.meter(m.reposo, m.normales) // tambien la capucha y el cuello
  })
  if (pelo) telas.push(crearTelaViva({ tipo: 'pelo', principal: pelo, otras: [], dentro, H, fino }))
  const vivas = telas.filter(Boolean)
  let resto = 0
  let falta = 0 // lo girado que aun no se ha calculado
  let tarda = 0 // milisegundos por vez, de media
  let sola = 0 // segundos desde el ultimo giro
  const parar = () => { for (const t of vivas) { t.parar(); t.mover() } } // la ropa, como si no hubiera fisica
  return {
    vivas,
    soltar() { sola = 0; for (const t of vivas) t.soltar() },
    parar,
    get lenta() { return tarda > 40 },
    // giro: lo que ha girado el cuerpo en este rato, en radianes. Devuelve false cuando ya no se mueve nada
    avanzar(segundos, giro) {
      resto += segundos
      falta += giro
      sola = giro ? 0 : sola + segundos
      const dt = tarda > 12 ? PASO * 2 : PASO // en un movil lento, pasos mas largos
      const veces = Math.floor(resto / dt + 1e-6)
      if (!veces) return true
      const inicio = performance.now()
      resto -= veces * dt
      const suelta = Math.exp(-2 * Math.max(0, sola - 0.6) ** 2) // al rato de no girar se va calmando, hasta quedar justo en su sitio
      for (let n = 0; n < veces; n++) for (const t of vivas) t.paso(falta / veces, dt, suelta)
      falta = 0
      const sigue = Math.max(0, ...vivas.map(t => t.mover())) > 0.0005 || !sola
      if (!sigue) parar()
      tarda += (performance.now() - inicio - tarda) * 0.1
      return sigue
    }
  }
}
