// Dibuja el muñeco con three.js. Va aparte para que la app solo lo cargue al abrirlo
import {
  AdditiveBlending, WebGLRenderer, Scene, PerspectiveCamera, DirectionalLight, Group, Mesh, BufferGeometry, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, NeutralToneMapping, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3, CircleGeometry, PlaneGeometry, Texture, CanvasTexture, SRGBColorSpace, Color
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { crearMechones, materialDePelo, ponerPelillos } from './mechones.js'
import { crearCornea, crearOjo, crearPelo, crearPiel, rutaCuerpo, traerDibujo } from './piel.js'
import { ASPECTO, aspectoDe, cambiosDeCara, COLORES_OJOS, COLORES_PELO, PEINADOS, pielDe, RASGOS } from './cara.js'
import { COLORES, TIPOS } from './catalogo.js'
import { leerEstampado } from './estampado.js'
import { crearFisica } from './fisica.js'
import { conSombras, crearEstudio, crearFoto, crearSombras } from './luz.js'
import { crearTela } from './tela.js'
import Taller from './taller.js?worker'

const claro = c => c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.35

function colorDe(tono, prenda) {
  if (tono === 'clara') return new Color('#d9d8d3')
  const tela = new Color(COLORES[prenda.color].hex)
  // El color de la pantalla no es el de una tela: ni el algodon mas blanco devuelve toda la luz, ni el mas vivo es tan puro
  const gris = tela.r * 0.3 + tela.g * 0.59 + tela.b * 0.11
  tela.lerp(new Color(gris, gris, gris), 0.24).multiplyScalar(0.8)
  if (tono === 'oscura') return tela.multiplyScalar(0.45)
  if (tono === 'contraste') return tela.lerp(new Color(claro(tela) ? '#000000' : '#ffffff'), 0.45)
  return tela
}

function geometria({ malla: m, bolas, lineas, radio }) {
  if (lineas) return mergeGeometries(lineas.map(l => new TubeGeometry(new CatmullRomCurve3(l.map(q => new Vector3(...q))), l.length * 4, radio, 6)))
  if (bolas) return mergeGeometries(bolas.map(q => new SphereGeometry(radio, 12, 8).scale(1, 1, 0.5).translate(...q)))
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(m.puntos, 3))
  g.setAttribute('normal', new BufferAttribute(m.normales, 3))
  g.setAttribute('sitio', new BufferAttribute(m.puntos.slice(), 3)) // el dibujo de la tela va por aqui, para que no patine al moverse
  g.setAttribute('marcas', new BufferAttribute(m.marcas, 4))
  g.setAttribute('hueco', new BufferAttribute(m.hueco, 1))
  g.setAttribute('foto', new BufferAttribute(m.foto, 4))
  g.setAttribute('brazo', new BufferAttribute(m.brazo, 3))
  g.setIndex(new BufferAttribute(m.caras, 1))
  return g
}

const PELO_LARGO = ['largo', 'trenza', 'coleta', 'media', 'recta']

// Lo que lleva una prenda por debajo y por encima, para calcular su forma
const CAPAS = ['abajo', 'arriba', 'completo', 'medio', 'abrigo']
const capa = p => CAPAS.indexOf(TIPOS[p.tipo].slot)
function capaDe(prenda, prendas) {
  const deTela = prendas.filter(p => capa(p) >= 0).sort((a, b) => capa(a) - capa(b))
  // Debajo de otra cosa, una prenda ancha se aplasta
  const forma = ({ tipo, largo = 0, ajuste = 0, manga = 0 }, tapada) => ({ tipo, largo, ajuste: tapada ? Math.min(0, ajuste) : ajuste, manga })
  // de abajo solo importan las faldas, que tienen vuelo, o si alguna de las dos no es de la forma normal
  const cambiada = p => p.largo || p.ajuste
  const debajo = capa(prenda) > 0 ? deTela.filter(p => capa(p) < capa(prenda) && (capa(p) > 0 || p.tipo.startsWith('falda') || deTela.some(cambiada))).map(p => forma(p, capa(p) > 0)) : []
  if (prenda.tipo === 'botas') debajo.push(...deTela.filter(p => capa(p) === 0 && !p.tipo.startsWith('falda')).map(p => forma(p)))
  const tapada = capa(prenda) > 0 && deTela.some(p => capa(p) > capa(prenda))
  const encima = tapada ? deTela.filter(p => capa(p) > capa(prenda)).map(p => capaDe(p, prendas)).map(({ forma, debajo, tapada }) => ({ forma, debajo, tapada })) : []
  const mia = forma(prenda, tapada)
  return { tipo: prenda.tipo, forma: mia, debajo, tapada, encima, clave: JSON.stringify([mia, debajo, encima]) }
}

// Lo que necesita la fisica de una malla: como es quieta (se guarda la primera vez) y donde escribir como queda
function paraFisica(g) {
  const { position, normal } = g.attributes
  const q = (g.userData.quieta ??= { reposo: position.array.slice(), normales: normal.array.slice() })
  position.array.set(q.reposo)
  normal.array.set(q.normales)
  const listo = () => { position.needsUpdate = normal.needsUpdate = true }
  listo()
  return { ...q, puntos: position.array, giradas: normal.array, caras: g.index.array, listo }
}

const PUNTO_PELO = 'int(quien.x)' // los mechones cogen la luz del punto del peinado del que salen

export function crearEscena(lienzo, fino) {
  const pintor = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true })
  pintor.setPixelRatio(Math.min(devicePixelRatio, 2))
  pintor.shadowMap.enabled = true
  pintor.toneMapping = NeutralToneMapping // apaga los blancos quemados sin cambiar el color de la ropa

  const escena = new Scene()
  const camara = new PerspectiveCamera(24, 1, 0.1, 20)
  // Luz de estudio: la de la sala (ver luz.js) y dos focos, uno calido de delante y otro frio que separa la figura del fondo
  function iluminar() {
    escena.environment?.dispose()
    escena.environment = crearEstudio(pintor)
  }
  iluminar()
  const foco = new DirectionalLight('#fff6ea', 1.9)
  foco.castShadow = true
  foco.shadow.mapSize.set(2048, 2048)
  foco.shadow.radius = 5
  foco.shadow.bias = -0.0004
  foco.shadow.normalBias = 0.008
  escena.add(foco, foco.target)
  const contra = new DirectionalLight('#dbe7ff', 0.9)
  contra.position.set(-1.8, 1.8, -2)
  escena.add(contra)

  // La sombra de los pies en el suelo
  const s = document.createElement('canvas')
  s.width = s.height = 128
  const pincel = s.getContext('2d')
  const degradado = pincel.createRadialGradient(64, 64, 4, 64, 64, 64)
  degradado.addColorStop(0, 'rgb(0 0 0 / 0.6)')
  degradado.addColorStop(0.45, 'rgb(0 0 0 / 0.42)')
  degradado.addColorStop(1, 'rgb(0 0 0 / 0)')
  pincel.fillStyle = degradado
  pincel.fillRect(0, 0, 128, 128)
  const roce = new MeshBasicMaterial({ map: new CanvasTexture(s), transparent: true, depthWrite: false })
  const pisadas = new Group()
  for (let i = 0; i < 2; i++) {
    const m = new Mesh(new CircleGeometry(1, 40), roce)
    m.rotation.x = -Math.PI / 2
    m.position.y = 0.002
    pisadas.add(m)
  }
  // Y la que hace el foco
  const suelo = new Mesh(new CircleGeometry(1.6, 48), new ShadowMaterial({ opacity: 0.24, depthWrite: false }))
  suelo.material.onBeforeCompile = s => { // cuanto mas lejos de los pies, menos se ve
    s.vertexShader = 'varying vec2 vLejos;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLejos = position.xy;')
    s.fragmentShader = 'varying vec2 vLejos;\n' + s.fragmentShader.replace('opacity * (', '(1.0 - smoothstep(0.1, 1.1, length(vLejos))) * opacity * (')
  }
  suelo.rotation.x = -Math.PI / 2
  suelo.position.y = 0.001
  suelo.receiveShadow = true
  escena.add(suelo)

  const grupo = new Group()
  let mechones = null
  const pixel = { value: 0.001 } // lo que mide un pixel a un metro
  escena.add(grupo, pisadas)

  const sombras = crearSombras(pintor, fino)
  const foto = crearFoto(pintor, escena, camara, foco)

  let ancho = 0, alto = 0
  function pintar() {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    if (w !== ancho || h !== alto) {
      pintor.setSize(ancho = w, alto = h, false)
      camara.aspect = w / h
      camara.updateProjectionMatrix()
      pixel.value = 2 * Math.tan((camara.fov * Math.PI) / 360) / lienzo.height
    }
    foto.parar()
    pintor.render(escena, camara)
    if (!cuadro && gente) foto.hacer()
  }

  // La ropa se mueve al girar y al ponersela. Cuando se queda quieta se deja de calcular, para no gastar bateria
  let fisica = null
  let puedeFisica = !matchMedia('(prefers-reduced-motion: reduce)').matches
  let destino = 0 // hacia donde mira
  let cuadro = 0
  let ultimo = 0
  function mover(ahora) {
    const segundos = Math.min(0.05, Math.max(0.001, (ahora - ultimo) / 1000))
    ultimo = ahora
    const giro = destino - grupo.rotation.y
    pisadas.rotation.y = grupo.rotation.y = destino
    const sigue = fisica.avanzar(segundos, giro) && !fisica.lenta
    mechones?.seguir()
    if (fisica.lenta) { // este aparato no puede: mejor sin fisica que a tirones
      fisica.parar()
      fisica = null
      puedeFisica = false
    }
    cuadro = fisica && (sigue || giro) ? requestAnimationFrame(mover) : 0
    pintar()
  }
  function despertar() {
    if (cuadro) return
    ultimo = performance.now() - 16
    cuadro = requestAnimationFrame(mover)
  }

  // Los dibujos de la piel, el pelo y los ojos: se bajan la primera vez que hacen falta
  const dibujos = new Map()
  const dibujo = nombre => {
    if (!dibujos.has(nombre)) dibujos.set(nombre, traerDibujo(nombre, nombre !== 'relieve-cara').catch(e => { dibujos.delete(nombre); throw e }))
    return dibujos.get(nombre)
  }

  // Calcular cada forma cuesta: se guardan por tipo de prenda y lo que lleva debajo, y al cambiar de cuerpo se tiran
  const formas = new Map()
  let cuerpo = '' // las medidas del que esta calculado
  let molde = null // y su molde, para cortar la ropa
  let gente = null // la persona que se ve: { clave, piezas }

  // Preparar la tela le cuesta a la tarjeta grafica: se le encarga ya, mientras se calculan las formas
  // Las muestras no se ven, pero se quedan en la escena: si se quitan, hay que prepararla otra vez
  // Con normales, aunque no se dibuje nada: sin ellas prepara otra distinta
  const nada = new PlaneGeometry()
  nada.setDrawRange(0, 0)
  const muestras = [crearTela('camiseta', '#ffffff', 1), new MeshStandardMaterial(), crearPiel(new Texture(), pielDe(ASPECTO))].map(material => new Mesh(nada, conSombras(material, 0)))
  muestras.push(new Mesh(nada, conSombras(materialDePelo(pixel), 0, PUNTO_PELO)))
  for (const m of muestras) m.receiveShadow = true
  escena.add(...muestras)
  pintor.compile(escena, camara)

  // Las formas se calculan en otros hilos, para no dejar la pantalla parada: la persona en el primero y la ropa repartida
  const talleres = Array.from({ length: Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 2) - 1)) }, () => ({ hilo: new Taller(), cola: Promise.resolve(), molde: null }))
  const calcular = (taller, pedido) => {
    const hecho = taller.cola.catch(() => {}).then(() => new Promise((ok, mal) => {
      taller.hilo.onmessage = e => ok(e.data)
      taller.hilo.onerror = mal
      taller.hilo.postMessage(pedido)
    }))
    taller.cola = hecho
    return hecho
  }

  // El movil puede quitarle la tarjeta grafica a la pagina mientras esta en segundo plano
  lienzo.addEventListener('webglcontextrestored', () => {
    iluminar()
    ensombrecer()
    pintar()
  })

  function quitarRopa() {
    mechones?.cerrar()
    mechones = null
    for (const m of [...grupo.children]) {
      m.material.dispose()
      grupo.remove(m)
    }
  }

  // Las piezas medio transparentes no quitan luz a las demas
  const ensombrecer = () => sombras.calcular(grupo.children.filter(m => !m.geometry.attributes.quien).map(m => ({ g: m.geometry, tapa: !m.material.transparent })), H)

  // Cada mancha, debajo de su pie: lo que hay pegado al suelo a cada lado
  function pisar() {
    pisadas.children.forEach((mancha, i) => {
      const caja = [Infinity, -Infinity, Infinity, -Infinity]
      for (const m of grupo.children) {
        const p = m.geometry.attributes.position.array
        for (let k = 0; k < p.length; k += 3) {
          if (p[k + 1] > 0.02 * H || p[k] > 0 !== !i) continue
          caja[0] = Math.min(caja[0], p[k]); caja[1] = Math.max(caja[1], p[k])
          caja[2] = Math.min(caja[2], p[k + 2]); caja[3] = Math.max(caja[3], p[k + 2])
        }
      }
      const [a, b, c, d] = caja
      mancha.position.x = (a + b) / 2
      mancha.position.z = (c + d) / 2
      mancha.scale.set((b - a) * 0.85, (d - c) * 0.72, 1)
    })
  }

  function vaciar() {
    quitarRopa()
    for (const { piezas } of formas.values()) for (const { g } of piezas) g.dispose()
    formas.clear()
  }

  // cuanto: 0 se ve entero, 1 solo la cabeza
  let H = 1.7
  let cerca = 0
  function acercar(cuanto) {
    cerca = cuanto
    const entre = (a, b) => H * (a + (b - a) * cuanto)
    camara.position.set(0, entre(0.56, 0.945), entre(2.72, 0.72))
    camara.lookAt(0, entre(0.492, 0.925), 0)
    if (!cuadro) pintar()
  }

  // Los patrones sacados de las fotos: se guardan los del outfit que se ve
  const patrones = new Map()
  const soltarPatron = t => {
    t?.cuerpo.dispose()
    t?.mangas?.dispose()
  }
  const claveFoto = p => [p.id, p.foto.size, p.fotoDetras?.size, p.tipo, p.color, p.largo, p.ajuste].join()
  async function traerPatrones(prendas) {
    const conFoto = prendas.filter(p => p.foto)
    const claves = conFoto.map(claveFoto)
    for (const [clave, t] of patrones) {
      if (claves.includes(clave)) continue
      soltarPatron(t)
      patrones.delete(clave)
    }
    await Promise.all(conFoto.map(async (p, i) => {
      if (patrones.has(claves[i])) return
      const patron = await leerEstampado(p).catch(e => console.error(e)) // si la foto falla, sale con su color
      for (const parte of ['cuerpo', 'mangas']) {
        if (!patron?.[parte]) continue
        patron[parte] = new CanvasTexture(patron[parte])
        patron[parte].colorSpace = SRGBColorSpace
      }
      patrones.set(claves[i], patron)
    }))
  }

  let vez = 0

  // La persona: se vuelve a calcular entera con otras medidas, y solo la cabeza si cambia la cara
  async function traerPersona(medidas, aspecto, encima) {
    const { altura, peso, forma = 0, genero = (forma + 1) / 2, musculo = 0.5, medidas: cinta } = medidas // forma es de versiones de antes
    const datos = { altura, peso, genero, musculo, medidas: cinta, origen: RASGOS[aspecto.rasgos].origen }
    const largo = PELO_LARGO.includes(aspecto.pelo)
    const accesorios = { ojos: 'ojos', cornea: 'cornea', ceja: 'ceja-' + aspecto.ceja, pestana: genero < 0.5 ? 'pestana-2' : 'pestana-1', pelo: PEINADOS[aspecto.pelo].modelo }
    const pedido = { tipo: 'persona', datos, cara: cambiosDeCara(aspecto), accesorios, encima: largo ? encima.map(({ forma, debajo, tapada }) => ({ forma, debajo, tapada })) : [], recogido: aspecto.pelo === 'coleta' }
    const clave = JSON.stringify(pedido)
    if (gente?.clave === clave) return
    if (JSON.stringify(datos) !== cuerpo) vaciar()
    const r = await calcular(talleres[0], { ...pedido, ruta: new URL(rutaCuerpo('cuerpo.bin'), location.href).href })
    if (r.molde) molde = r.molde
    cuerpo = JSON.stringify(datos)
    for (const { g } of gente?.piezas ?? []) g.dispose()
    const nombres = Object.fromEntries(Object.entries(accesorios).map(([que, n]) => [n, que]))
    gente = {
      clave,
      piezas: r.piezas.map(({ nombre, puntos, normales, uv, caras, de, tangente, quien }) => {
        const g = new BufferGeometry()
        g.setAttribute('position', new BufferAttribute(puntos, 3))
        g.setAttribute('normal', new BufferAttribute(normales, 3))
        g.setAttribute('uv', new BufferAttribute(uv, 2))
        g.setIndex(new BufferAttribute(caras, 1))
        if (tangente) ponerPelillos(g, tangente, quien)
        return { que: nombres[nombre] ?? nombre, g, caras, de }
      })
    }
  }

  // Quita de la piel los triangulos que quedan dentro de la ropa
  function destapar({ g, caras, de }, tapas) {
    const tapado = i => tapas.some(t => t[de[i]])
    const quedan = []
    for (let n = 0; n < caras.length; n += 3) if (!tapado(caras[n]) || !tapado(caras[n + 1]) || !tapado(caras[n + 2])) quedan.push(caras[n], caras[n + 1], caras[n + 2])
    g.setIndex(new BufferAttribute(new Uint16Array(quedan), 1))
  }

  // Devuelve false si mientras tanto se ha pedido otra cosa
  async function poner(medidas, prendas, guardado) {
    const mia = ++vez
    await Promise.allSettled(talleres.map(t => t.cola)) // lo ultimo que se pidio, para no mezclar respuestas
    if (mia !== vez) return false
    const aspecto = aspectoDe(guardado)
    const pedidos = prendas.map(prenda => ({ prenda, ...capaDe(prenda, prendas) }))
    const { dibujo: piel, ...tono } = pielDe(aspecto, medidas.genero ?? ((medidas.forma ?? 0) + 1) / 2)
    const nombres = [piel, 'relieve-cara', 'ojo-' + COLORES_OJOS[aspecto.colorOjos].dibujo, aspecto.pelo !== 'ninguno' && 'pelo-' + PEINADOS[aspecto.pelo].modelo]
    const bajando = Promise.all(nombres.map(n => n && dibujo(n)))
    bajando.catch(() => {}) // si falla, se avisa abajo
    await traerPersona(medidas, aspecto, pedidos.filter(({ tipo }) => ['arriba', 'medio', 'abrigo', 'completo'].includes(TIPOS[tipo].slot)))
    if (mia !== vez) return false
    const faltan = pedidos.filter((q, i) => !formas.has(q.clave) && pedidos.findIndex(o => o.clave === q.clave) === i)
    await Promise.all([bajando, traerPatrones(prendas), ...faltan.map(async ({ clave, forma, debajo, tapada, encima }, i) => {
      const taller = talleres[i % talleres.length]
      const suyo = taller === talleres[0] || taller.molde === molde // el primero ya lo tiene: lo ha hecho el
      taller.molde = molde
      const { piezas, tapa } = await calcular(taller, { tipo: 'ropa', molde: suyo ? null : molde, prenda: forma, debajo, tapada, encima, puntos: fino ? 170 : 130 })
      formas.set(clave, { tapa, piezas: piezas.map(p => ({ g: geometria(p), tono: p.tono, aspereza: p.malla ? 0.75 : 0.5 })) })
    })])
    if (mia !== vez) return false
    quitarRopa()
    H = medidas.altura / 100
    const poner = (g, material, sombra = true) => {
      const m = new Mesh(g, material)
      m.castShadow = sombra
      m.receiveShadow = true
      grupo.add(m)
    }
    const [mapaPiel, relieve, mapaOjo, mapaPelo] = await bajando
    const pelo = COLORES_PELO[aspecto.colorPelo].hex
    for (const p of gente.piezas) {
      if (p.que === 'cuerpo') {
        destapar(p, pedidos.map(q => formas.get(q.clave).tapa))
        poner(p.g, crearPiel(mapaPiel, tono, relieve))
      } else if (p.que === 'ojos') poner(p.g, crearOjo(mapaOjo))
      else if (p.que === 'cornea') { poner(p.g, crearCornea(), false); grupo.children.at(-1).receiveShadow = false } // el reflejo se ve aunque la ceja haga sombra
      else if (p.que === 'ceja') poner(p.g, materialDePelo(pixel, pelo, null, H / 1.7, true, 0.00005), false)
      else if (p.que === 'pestana') poner(p.g, materialDePelo(pixel, '#15100e', null, H / 1.7, true, 0.00006), false)
      else {
        crearPelo(mapaPelo, pelo).forEach((material, i) => poner(p.g, material, !i))
        mechones = crearMechones(p.g, mapaPelo.image, pelo, H, fino, PEINADOS[aspecto.pelo].mechones, pixel)
      }
    }
    for (const { clave, tipo, prenda } of pedidos) {
      const patron = prenda.foto ? patrones.get(claveFoto(prenda)) : null
      for (const { g, tono, aspereza } of formas.get(clave).piezas) {
        if (patron && !g.attributes.foto) continue // los botones y los cordones ya salen en la foto
        poner(g, tono === 'tela' ? crearTela(tipo, colorDe(tono, prenda), H, patron) : new MeshStandardMaterial({ color: colorDe(tono, prenda), roughness: aspereza }))
      }
    }
    ensombrecer()
    pisar()
    const deLaPiel = sombras.desde(gente.piezas.find(p => p.que === 'cuerpo').g)
    for (const m of grupo.children) m.geometry.attributes.quien ? conSombras(m.material, deLaPiel, PUNTO_PELO) : m.material.blending !== AdditiveBlending && conSombras(m.material, sombras.desde(m.geometry))
    if (mechones) {
      const deCabeza = gente.piezas.find(p => p.que === 'pelo').g
      conSombras(mechones.malla.material, sombras.desde(deCabeza), PUNTO_PELO)
      mechones.malla.receiveShadow = true
      grupo.add(mechones.malla)
    }
    if (puedeFisica) {
      const deTela = pedidos.filter(q => capa(q.prenda) >= 0).sort((a, b) => capa(a.prenda) - capa(b.prenda))
      const piezas = q => formas.get(q.clave).piezas.map(p => paraFisica(p.g))
      const cuerpo = gente.piezas.find(p => p.que === 'cuerpo').g.attributes
      const pelo = gente.piezas.find(p => p.que === 'pelo')
      fisica = crearFisica({
        prendas: deTela.map(q => { const [principal, ...otras] = piezas(q); return { tipo: q.tipo, principal, otras } }),
        piel: { puntos: cuerpo.position.array, normales: cuerpo.normal.array },
        rigidas: pedidos.filter(q => TIPOS[q.tipo].slot === 'calzado').flatMap(piezas),
        pelo: pelo && PELO_LARGO.includes(aspecto.pelo) && paraFisica(pelo.g),
        H,
        fino
      })
      fisica.soltar()
      despertar()
    }
    foco.position.set(H * 1.5, H * 1.9, H * 1.35)
    foco.target.position.set(0, H * 0.5, 0)
    Object.assign(foco.shadow.camera, { left: -0.6 * H, right: 0.6 * H, top: 0.65 * H, bottom: -0.65 * H, near: 0.2, far: 5 * H })
    foco.shadow.camera.updateProjectionMatrix()
    acercar(cerca)
    return true
  }

  return {
    poner,
    pintar,
    acercar,
    girar(angulo) {
      destino = angulo
      if (fisica) return despertar()
      pisadas.rotation.y = grupo.rotation.y = angulo
      pintar()
    },
    cerrar() {
      vez++
      cancelAnimationFrame(cuadro)
      for (const t of talleres) t.hilo.terminate()
      vaciar()
      for (const { g } of gente?.piezas ?? []) g.dispose()
      for (const d of dibujos.values()) d.then(t => t.dispose(), () => {})
      for (const m of muestras) m.material.dispose()
      for (const t of patrones.values()) soltarPatron(t)
      foto.cerrar()
      sombras.cerrar()
      escena.environment.dispose()
      pintor.dispose()
      pintor.forceContextLoss()
    }
  }
}
