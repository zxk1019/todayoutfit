// La tela de verdad: la prenda sale de muneco.js como un molde liso y aqui se deja caer sobre el cuerpo ya colocado.
// Cada vertice pesa y tira de los de al lado, choca con la piel y roza con ella. Las arrugas no se dibujan: salen de que
// sobra tela y de que el cuerpo la dobla (codos, cintura, bajos)

const CAMPOS = [['normales', 3], ['puntos', 3], ['marcas', 4], ['hueco', 1], ['foto', 4], ['brazo', 3]] // lo que lleva cada vertice
const CORRE = 0.0012 // metros por pasada, como mucho: cae despacio y sin rebotar

// ---------- El cuerpo, como una caja de distancias ----------

/** p, m y caras: los puntos y las normales de la piel ya en su postura, y los triangulos que cuentan. Devuelve la caja con lo lejos que esta cada punto de la piel (negativo dentro) */
export function crearChoque(p, m, caras, H) {
  const paso = 0.006 * H, R = 3
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  for (const i of caras) for (let k = 0; k < 3; k++) { const v = p[i * 3 + k]; if (v < min[k]) min[k] = v; if (v > max[k]) max[k] = v }
  for (let k = 0; k < 3; k++) min[k] -= (R + 2) * paso
  const [nx, ny, nz] = [0, 1, 2].map(k => Math.ceil((max[k] - min[k]) / paso) + R + 3)
  const d = new Float32Array(nx * ny * nz).fill((R + 1) * paso), cerca = new Float32Array(nx * ny * nz).fill(Infinity)
  const lleno = new Uint8Array(nx * ny * nz)
  const poner = (x, y, z, a, b, c) => {
    const i0 = Math.round((x - min[0]) / paso), j0 = Math.round((y - min[1]) / paso), k0 = Math.round((z - min[2]) / paso), suyo = i0 + nx * (j0 + ny * k0)
    if (lleno[suyo]) return // con un punto por cuadro basta
    lleno[suyo] = 1
    for (let k = Math.max(0, k0 - R); k <= k0 + R; k++) for (let j = Math.max(0, j0 - R); j <= j0 + R; j++) for (let i = Math.max(0, i0 - R); i <= i0 + R; i++) {
      const dx = min[0] + i * paso - x, dy = min[1] + j * paso - y, dz = min[2] + k * paso - z
      const l = dx * dx + dy * dy + dz * dz, s = i + nx * (j + ny * k)
      if (l < cerca[s]) { cerca[s] = l; d[s] = dx * a + dy * b + dz * c }
    }
  }
  // La piel, llena de puntos: los triangulos grandes se parten
  for (let t = 0; t < caras.length; t += 3) {
    const [a, b, c] = [caras[t] * 3, caras[t + 1] * 3, caras[t + 2] * 3]
    const largo = Math.max(Math.hypot(p[a] - p[b], p[a + 1] - p[b + 1], p[a + 2] - p[b + 2]), Math.hypot(p[a] - p[c], p[a + 1] - p[c + 1], p[a + 2] - p[c + 2]))
    const n = Math.max(1, Math.ceil(largo / (1.6 * paso)))
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      const u = (i + 1 / 3) / n, v = (j + 1 / 3) / n, w = 1 - u - v
      const q = k => p[a + k] * w + p[b + k] * u + p[c + k] * v, r = k => m[a + k] * w + m[b + k] * u + m[c + k] * v
      const l = Math.hypot(r(0), r(1), r(2)) || 1
      poner(q(0), q(1), q(2), r(0) / l, r(1) / l, r(2) / l)
    }
  }
  return { d, nx, ny, nz, nxy: nx * ny, x0: min[0], y0: min[1], z0: min[2], paso }
}

// ---------- La malla: que es tela y quien tira de quien ----------

/** Recorta la malla de la prenda entera por donde diga corte (positivo: fuera). El borde cae justo en la linea: asi el bajo no sale con dientes */
export function recortar(m, f, H) {
  const N = m.puntos.length / 3, p = m.puntos, e = 0.0008 * H
  const fuera = Float32Array.from({ length: N }, (_, i) => f.corte(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]))
  const caras = []
  const mover = new Set()
  for (let q = 0; q < m.caras.length; q += 6) {
    const c = [m.caras[q], m.caras[q + 1], m.caras[q + 2], m.caras[q + 5]]
    const dentro = c.filter(i => fuera[i] <= 0).length
    if (!dentro || (dentro === 1 && c.every(i => fuera[i] > -0.3 * e))) continue
    for (const i of c) if (fuera[i] > 0) mover.add(i)
    for (let k = q; k < q + 6; k++) caras.push(m.caras[k])
  }
  const cuesta = (g, x, y, z) => { const d = [g(x + e, y, z) - g(x - e, y, z), g(x, y + e, z) - g(x, y - e, z), g(x, y, z + e) - g(x, y, z - e)], l = Math.hypot(...d) || 1; return [d.map(v => v / l), l / (2 * e)] }
  for (const i of mover) {
    let q = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]]
    for (let vez = 0; vez < 4; vez++) {
      const [n] = cuesta(f.entera, ...q), [c, sube] = cuesta(f.corte, ...q)
      const alo = c[0] * n[0] + c[1] * n[1] + c[2] * n[2], va = c.map((v, k) => v - n[k] * alo), l2 = va[0] ** 2 + va[1] ** 2 + va[2] ** 2
      const falta = Math.max(-0.01 * H, Math.min(0.01 * H, f.corte(...q) / Math.max(0.2, sube) / Math.max(0.1, l2)))
      q = q.map((v, k) => v - va[k] * falta)
      const d = f.entera(...q)
      q = q.map((v, k) => v - n[k] * Math.max(-0.004 * H, Math.min(0.004 * H, d)))
    }
    p.set(q, i * 3)
  }
  m.caras = new Uint32Array(caras)
  limpiar(m)
  // Dos puntos del borde que han ido a parar casi al mismo sitio pueden quedar cruzados, y haria un diente: se pone entre los de al lado
  const n = m.puntos.length / 3, q = m.puntos, vecinos = new Map()
  for (const [a, b] of coser(m.caras, n).borde) for (const [i, j] of [[a, b], [b, a]]) vecinos.has(i) ? vecinos.get(i).push(j) : vecinos.set(i, [j])
  for (let vez = 0; vez < 3; vez++) for (const [i, v] of vecinos) {
    if (v.length !== 2) continue
    const [a, b] = v.map(j => [0, 1, 2].map(k => q[j * 3 + k] - q[i * 3 + k])), la = Math.hypot(...a), lb = Math.hypot(...b)
    if (Math.min(la, lb) > 0.0025 * H || a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < -0.9 * la * lb) continue
    const t = la + lb ? la / (la + lb) : 0
    for (let k = 0; k < 3; k++) q[i * 3 + k] += a[k] + (b[k] - a[k]) * t
  }
}

// Lineas entre vecinos (no se estiran), en diagonal (dejan torcer algo) y de dos en dos (lo que le cuesta doblarse).
// borde: los lados que solo tienen tela a una mano
function coser(caras, N) {
  const lados = new Map(), hilos = [], cruces = [], dobles = []
  for (let q = 0; q < caras.length; q += 6) {
    const c = [caras[q], caras[q + 1], caras[q + 2], caras[q + 5]]
    cruces.push(c[0], c[2], c[1], c[3])
    for (let e = 0; e < 4; e++) {
      const a = c[e], b = c[(e + 1) % 4], sigue = c[(e + 3) % 4], clave = a < b ? a * N + b : b * N + a
      const otro = lados.get(clave)
      if (!otro) { lados.set(clave, [a, sigue, c[(e + 2) % 4], b, 1]); hilos.push(a, b); continue }
      otro[4]++
      dobles.push(otro[0] === a ? otro[1] : otro[2], sigue)
    }
  }
  return { hilos, cruces, dobles, borde: [...lados.values()].filter(l => l[4] === 1).map(l => [l[0], l[3]]) }
}

// Devuelve cada linea, de la primera a la ultima, a lo que mide
function estirar(p, { pares, largo, wa, wb }, primera, ultima) {
  for (let n = primera; n < ultima; n++) {
    const a = pares[n * 2], b = pares[n * 2 + 1]
    const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2]
    const l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9
    const f = (l - largo[n]) / l, u = f * wa[n], v = f * wb[n]
    p[a] += dx * u; p[a + 1] += dy * u; p[a + 2] += dz * u
    p[b] -= dx * v; p[b + 1] -= dy * v; p[b + 2] -= dz * v
  }
}

/**
 * Deja caer la tela. m: la malla de muneco.js ya colocada en la postura; liso: sus puntos antes de colocarla (de ahi sale lo que mide la tela).
 * suelto: de 0 (cosido, no se mueve) a 1.
 * choques y deQuien: con cual de las cajas choca cada vertice. margen y tope: lo que hay como poco y como mucho hasta la piel. roce: lo que se agarra a ella, de 0 a 1. mete y saca: lo que se puede mover como mucho hacia dentro y hacia fuera, por lo que lleva debajo o encima
 * plano: los vertices que van con dos telas (bolsillos, tapeta), donde los pliegues se quedan en nada.
 * sobra: [ancho, alto] de tela que sobra en cada vertice. dobla: lo que le cuesta doblarse
 */
export function caer({ H, choques, deQuien, m, liso, suelto, margen, tope, roce, mete, saca, sobra, dobla, veces, plano }) {
  const N = suelto.length, p = m.puntos, inicio = p.slice(), n0 = m.normales.slice()
  const { hilos, cruces, dobles, borde } = coser(m.caras, N)
  // De arriba abajo y con el de arriba delante: asi, en cada pasada, los hombros aguantan el peso de toda la prenda y no se estira
  const lineas = []
  for (const [lista, cuanto] of [[hilos, 1], [cruces, 0.45], [dobles, dobla]]) for (let n = 0; n < lista.length; n += 2) {
    const a = lista[n], b = lista[n + 1]
    lineas.push(inicio[a * 3 + 1] > inicio[b * 3 + 1] ? [a, b, cuanto] : [b, a, cuanto])
  }
  // Lo que cuesta torcerse y doblarse cambia poco: va aparte, y se mira una vez de cada dos
  const tirantes = hilos.length / 2
  // Cada fila se recorre unas veces de izquierda a derecha y otras al reves: si no, la tela se iria poco a poco hacia un lado
  const ordenar = sentido => {
    // En un solo numero, que se ordena mucho mas rapido: si es tirante, la fila, lo que toca dentro de ella y cual es
    const claves = Float64Array.from(lineas, ([a, , cuanto], n) => {
      const fila = Math.round((1.2 * H - inicio[a * 3 + 1]) / (0.005 * H)), columna = Math.round((sentido * inicio[a * 3]) / H * 2000) + 2048
      return (((cuanto === 1 ? 0 : 1024) + fila) * 4096 + columna) * lineas.length + n
    }).sort()
    const orden = Uint32Array.from(claves, v => v % lineas.length)
    const pares = Uint32Array.from({ length: lineas.length * 2 }, (_, n) => lineas[orden[n >> 1]][n & 1] * 3)
    const largo = new Float32Array(pares.length / 2), wa = new Float32Array(largo.length), wb = new Float32Array(largo.length)
    for (let n = 0; n < largo.length; n++) {
      const a = pares[n * 2], b = pares[n * 2 + 1]
      const dx = liso[b] - liso[a], dy = liso[b + 1] - liso[a + 1], dz = liso[b + 2] - liso[a + 2]
      const l2 = dx * dx + dy * dy + dz * dz, v = (dy * dy) / (l2 || 1), w1 = 0.7 * suelto[a / 3], w2 = suelto[b / 3], w = w1 + w2, cuanto = Math.min(w1 / 0.7, w2)
      const ancho = (sobra[a / 3 * 2] + sobra[b / 3 * 2]) / 2, alto = (sobra[a / 3 * 2 + 1] + sobra[b / 3 * 2 + 1]) / 2
      largo[n] = Math.sqrt(l2) * (1 + (Math.sqrt(ancho * ancho * (1 - v) + alto * alto * v) - 1) * cuanto)
      wa[n] = w ? (lineas[orden[n]][2] * w1) / w : 0
      wb[n] = w ? (lineas[orden[n]][2] * w2) / w : 0
    }
    return { pares, largo, wa, wb }
  }
  const pasadas = [ordenar(1), ordenar(-1)]
  const libres = Uint32Array.from(suelto.keys()).filter(i => suelto[i] > 0)
  const antes = p.slice()
  const cae = 0.00005 // lo que cae en cada pasada
  const chocar = (roza, cuales = libres) => {
    for (let s = 0; s < cuales.length; s++) {
      const i = cuales[s], a = i * 3
      let x = p[a], y = p[a + 1], z = p[a + 2]
      // Junto a lo que va cosido no se puede ir lejos, o se montaria encima del puño
      if (suelto[i] < 1) {
        const dx = x - inicio[a], dy = y - inicio[a + 1], dz = z - inicio[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz), hasta = suelto[i] * 0.025 * H
        if (l > hasta) { const f = hasta / l; x = inicio[a] + dx * f; y = inicio[a + 1] + dy * f; z = inicio[a + 2] + dz * f }
      }
      // Lo de debajo y lo de encima
      const nX = n0[a], nY = n0[a + 1], nZ = n0[a + 2]
      const sale = (x - inicio[a]) * nX + (y - inicio[a + 1]) * nY + (z - inicio[a + 2]) * nZ
      const mal = sale < -mete[i] ? -mete[i] - sale : sale > saca[i] ? saca[i] - sale : 0
      if (mal) { x += nX * mal; y += nY * mal; z += nZ * mal }
      const { d, nx, ny, nz, nxy, x0, y0, z0, paso } = choques[deQuien[i]]
      const u = (x - x0) / paso, v = (y - y0) / paso, w = (z - z0) / paso
      const I = Math.floor(u), J = Math.floor(v), K = Math.floor(w)
      if (I >= 0 && J >= 0 && K >= 0 && I < nx - 1 && J < ny - 1 && K < nz - 1) {
        const f = u - I, g = v - J, h = w - K, q = I + nx * J + nxy * K
        const a0 = d[q], a1 = d[q + 1], b0 = d[q + nx], b1 = d[q + nx + 1], c0 = d[q + nxy], c1 = d[q + nxy + 1], e0 = d[q + nxy + nx], e1 = d[q + nxy + nx + 1]
        const r0 = a0 + (a1 - a0) * f, r1 = b0 + (b1 - b0) * f, r2 = c0 + (c1 - c0) * f, r3 = e0 + (e1 - e0) * f
        const t0 = r0 + (r1 - r0) * g, t1 = r2 + (r3 - r2) * g
        const lejos = t0 + (t1 - t0) * h, falta = lejos > tope[i] ? tope[i] - lejos : margen[i] - lejos
        if (falta > 0 || lejos > tope[i]) {
          let gx = ((a1 - a0) * (1 - g) + (b1 - b0) * g) * (1 - h) + ((c1 - c0) * (1 - g) + (e1 - e0) * g) * h
          let gy = (r1 - r0) * (1 - h) + (r3 - r2) * h, gz = t1 - t0
          const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1
          gx /= l; gy /= l; gz /= l
          x += gx * falta; y += gy * falta; z += gz * falta
          // El roce: lo que resbala por la piel se queda casi donde estaba
          const mx = x - antes[a], my = y - antes[a + 1], mz = z - antes[a + 2], k = mx * gx + my * gy + mz * gz
          const r = roce[i] * roza
          x -= (mx - gx * k) * r; y -= (my - gy * k) * r; z -= (mz - gz * k) * r
        }
      }
      p[a] = x; p[a + 1] = y; p[a + 2] = z
    }
  }
  for (let vez = 0; vez < veces; vez++) {
    const freno = vez < veces * 0.7 ? 0.9 : 0.8
    for (let s = 0; s < libres.length; s++) {
      const a = libres[s] * 3
      for (let k = a; k < a + 3; k++) { // sigue con lo que llevaba
        const v = p[k] - antes[k]
        antes[k] = p[k]
        p[k] += (v > CORRE ? CORRE : v < -CORRE ? -CORRE : v) * freno
      }
      p[a + 1] -= cae * suelto[libres[s]]
    }
    const pasada = pasadas[(vez >> 1) & 1]
    if (vez & 1) estirar(p, pasada, tirantes, lineas.length)
    estirar(p, pasada, 0, tirantes)
    chocar(1)
  }
  const delCanto = new Set(borde.flat()), interiores = libres.filter(i => !delCanto.has(i)) // el borde va aparte: tiene tela a un solo lado, y se meteria hacia dentro
  // Un repaso: quita el temblor de cuadro a cuadro sin borrar las arrugas
  const suma = new Float32Array(N * 3), cuantos = new Float32Array(N), lado = 0.8 * pasadas[0].largo.subarray(0, tirantes).reduce((a, b) => a + b, 0) / tirantes
  const juntar = pares => { for (let n = 0; n < pares.length; n += 2) for (const [a, b] of [[pares[n], pares[n + 1]], [pares[n + 1], pares[n]]]) { cuantos[a]++; for (let k = 0; k < 3; k++) suma[a * 3 + k] += p[b * 3 + k] } }
  for (let vez = 0; vez < 2; vez++) {
    suma.fill(0); cuantos.fill(0)
    juntar(hilos)
    for (const i of interiores) for (let k = 0; k < 3; k++) p[i * 3 + k] += (suma[i * 3 + k] / cuantos[i] - p[i * 3 + k]) * 0.4 * suelto[i]
  }
  // Donde se dobla de golpe, mas: un doblez mas cerrado que los cuadros de la malla sale en zigzag
  for (let vez = 0; vez < 16; vez++) {
    suma.fill(0); cuantos.fill(0)
    juntar(hilos)
    for (const i of interiores) {
      const va = [0, 1, 2].map(k => suma[i * 3 + k] / cuantos[i] - p[i * 3 + k]), l = Math.hypot(...va) / lado
      if (l > 0.08) for (let k = 0; k < 3; k++) p[i * 3 + k] += va[k] * Math.min(0.5, (l - 0.08) * 4)
    }
  }
  // Un bolsillo o la tapeta son dos telas cosidas: los pliegues de alrededor no los cruzan
  const tiesos = interiores.filter(i => plano[i])
  if (tiesos.length) {
    for (let k = 0; k < N * 3; k++) p[k] -= inicio[k]
    for (let vez = 0; vez < 60; vez++) {
      suma.fill(0); cuantos.fill(0)
      juntar(hilos)
      for (const i of tiesos) for (let k = 0; k < 3; k++) p[i * 3 + k] += (suma[i * 3 + k] / cuantos[i] - p[i * 3 + k]) * 0.9
    }
    for (let k = 0; k < N * 3; k++) p[k] += inicio[k]
  }
  // Y el borde de la tela, a lo largo. Se suaviza lo que se ha movido y no donde esta: asi el corte sigue siendo el del patron
  // Los que estan mas cerca cuentan mas: hay puntos casi juntos, y si no la linea se torceria
  const vecinos = new Map([...delCanto].map(i => [i, []]))
  for (const [a, b] of borde) {
    const w = 1 / Math.max(0.0005, Math.hypot(...[0, 1, 2].map(k => inicio[a * 3 + k] - inicio[b * 3 + k])))
    vecinos.get(a).push([b, w])
    vecinos.get(b).push([a, w])
  }
  const alisarCanto = () => {
    for (let k = 0; k < N * 3; k++) p[k] -= inicio[k]
    for (let vez = 0; vez < 8; vez++) {
      const media = [...vecinos].map(([i, v]) => { const t = v.reduce((s, [, w]) => s + w, 0); return [i, [0, 1, 2].map(k => v.reduce((s, [j, w]) => s + p[j * 3 + k] * w, 0) / t)] })
      for (const [i, q] of media) for (let k = 0; k < 3; k++) p[i * 3 + k] += (q[k] - p[i * 3 + k]) * 0.6
    }
    for (let k = 0; k < N * 3; k++) p[k] += inicio[k]
  }
  alisarCanto()
  chocar(0, Uint32Array.from(suelto.keys()).filter(i => suelto[i] > 0 || deQuien[i])) // tambien el puño, que va cosido: que no asome la muñeca
  alisarCanto() // cada punto choca por su cuenta, y dejaria dientes

  // Hacia donde mira la tela, ya con sus arrugas
  const normales = new Float32Array(N * 3)
  for (let t = 0; t < m.caras.length; t += 3) {
    const a = m.caras[t] * 3, b = m.caras[t + 1] * 3, c = m.caras[t + 2] * 3
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx
    for (const i of [a, b, c]) { normales[i] += x; normales[i + 1] += y; normales[i + 2] += z }
  }
  // En el borde hay triangulos tan finos que no se sabe hacia donde miran: se mira tambien a los de al lado
  for (let vez = 0; vez < 2; vez++) {
    const media = [...vecinos].map(([i, v]) => [i, [0, 1, 2].map(k => normales[i * 3 + k] + v.reduce((s, [j]) => s + normales[j * 3 + k], 0))])
    for (const [i, n] of media) normales.set(n, i * 3)
  }
  for (let a = 0; a < N * 3; a += 3) {
    const l = Math.hypot(normales[a], normales[a + 1], normales[a + 2])
    for (let k = a; k < a + 3; k++) normales[k] = l ? normales[k] / l : n0[k]
  }
  m.normales = normales
  doblar(m, H, borde)
  return { inicio, puntos: m.puntos.slice(0, N * 3) } // para que los botones y las cremalleras sigan a la tela
}

/** El dobladillo: en el borde la tela tiene grosor, asi que se le pone un canto hacia dentro */
export function doblar(m, H, borde = coser(m.caras, m.puntos.length / 3).borde) {
  const N = m.puntos.length / 3
  const nuevo = new Map()
  for (const lado of borde) for (const i of lado) if (!nuevo.has(i)) nuevo.set(i, N + nuevo.size)
  for (const [que, por] of CAMPOS) {
    const r = new Float32Array((N + nuevo.size) * por)
    r.set(m[que])
    for (const [i, j] of nuevo) for (let k = 0; k < por; k++) r[j * por + k] = m[que][i * por + k] - (que === 'puntos' ? m.normales[i * 3 + k] * 0.0016 * H : 0)
    m[que] = r
  }
  const caras = [...m.caras]
  for (const [a, b] of borde) caras.push(b, a, nuevo.get(a), b, nuevo.get(a), nuevo.get(b))
  m.caras = new Uint32Array(caras)
}

/** Quita de la malla los vertices que ya no usa ninguna cara */
export function limpiar(m) {
  const nuevo = new Int32Array(m.puntos.length / 3).fill(-1)
  let n = 0
  for (const i of m.caras) if (nuevo[i] < 0) nuevo[i] = n++
  for (const [que, por] of CAMPOS) {
    if (!m[que]) continue
    const r = new Float32Array(n * por)
    nuevo.forEach((a, i) => { if (a >= 0) for (let k = 0; k < por; k++) r[a * por + k] = m[que][i * por + k] })
    m[que] = r
  }
  m.caras = m.caras.map(i => nuevo[i])
}

/** Mueve un punto suelto (un boton, la cremallera, el cuello) lo mismo que la tela que tiene debajo. cuanto: de 0 a 1 */
export function seguir(q, caida, H, cuanto = 1) {
  const { inicio, puntos } = caida, radio = 0.018 * H, va = [0, 0, 0]
  const casilla = (x, y, z) => (Math.floor(x / radio) + 512) * 1048576 + (Math.floor(y / radio) + 512) * 1024 + Math.floor(z / radio) + 512
  if (!caida.casillas) { // la tela por casillas, para no mirarla entera cada vez
    caida.casillas = new Map()
    for (let i = 0; i < inicio.length; i += 3) {
      const c = casilla(inicio[i], inicio[i + 1], inicio[i + 2])
      if (caida.casillas.has(c)) caida.casillas.get(c).push(i); else caida.casillas.set(c, [i])
    }
  }
  const lejos = i => (inicio[i] - q[0]) ** 2 + (inicio[i + 1] - q[1]) ** 2 + (inicio[i + 2] - q[2]) ** 2
  let total = 0
  for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const i of caida.casillas.get(casilla(q[0] + a * radio, q[1] + b * radio, q[2] + c * radio)) ?? []) {
    const l = lejos(i)
    if (l > radio * radio) continue
    const w = Math.exp((-4.5 * l) / (radio * radio))
    total += w
    for (let k = 0; k < 3; k++) va[k] += (puntos[i + k] - inicio[i + k]) * w
  }
  if (total < 0.05) { // no hay tela cerca: como el punto que menos lejos este
    let de = 0
    for (let i = 3; i < inicio.length; i += 3) if (lejos(i) < lejos(de)) de = i
    for (let k = 0; k < 3; k++) va[k] = puntos[de + k] - inicio[de + k]
    total = 1
  }
  for (let k = 0; k < 3; k++) q[k] += (va[k] / total) * cuanto
}
