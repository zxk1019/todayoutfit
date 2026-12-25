// Dibuja el muñeco con three.js. Va aparte para que la app solo lo cargue al abrirlo
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Group, Mesh, BufferGeometry, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3, CircleGeometry, CanvasTexture, SRGBColorSpace, Color
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { ASPECTO, COLORES_PELO, PIELES, pintarCara } from './cara.js'
import { COLORES, TIPOS } from './catalogo.js'
import { leerEstampado } from './estampado.js'
import { crearTela } from './tela.js'
import Taller from './taller.js?worker'

const claro = c => c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.35

function colorDe(tono, prenda) {
  if (tono === 'clara') return new Color('#ecebe6')
  const tela = new Color(COLORES[prenda.color].hex)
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
  g.setAttribute('marcas', new BufferAttribute(m.marcas, 4))
  g.setAttribute('hueco', new BufferAttribute(m.hueco, 1))
  g.setAttribute('foto', new BufferAttribute(m.foto, 4))
  g.setAttribute('brazo', new BufferAttribute(m.brazo, 3))
  if (m.uv) g.setAttribute('uv', new BufferAttribute(m.uv, 2))
  g.setIndex(new BufferAttribute(m.caras, 1))
  return g
}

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
  const tapada = capa(prenda) > 0 && deTela.some(p => capa(p) > capa(prenda))
  const mia = forma(prenda, tapada)
  return { tipo: prenda.tipo, forma: mia, debajo, tapada, clave: JSON.stringify([mia, debajo, tapada]) }
}

export function crearEscena(lienzo, fino) {
  const pintor = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true })
  pintor.setPixelRatio(Math.min(devicePixelRatio, 2))
  pintor.shadowMap.enabled = true

  const escena = new Scene()
  const camara = new PerspectiveCamera(24, 1, 0.1, 20)
  // Luz de estudio: un foco que marca los pliegues, dos flojos por los lados y la de la sala
  escena.add(new HemisphereLight('#ffffff', '#b8b2a9', 1.85))
  const foco = new DirectionalLight('#fffaf2', 2.05)
  foco.castShadow = true
  foco.shadow.mapSize.set(2048, 2048)
  foco.shadow.radius = 5
  foco.shadow.bias = -0.0006
  foco.shadow.normalBias = 0.012
  escena.add(foco, foco.target)
  const contra = new DirectionalLight('#dfe8ff', 0.8)
  contra.position.set(-2, 2, -2)
  const lateral = new DirectionalLight('#ffffff', 0.55)
  lateral.position.set(-2, 0.8, 1.6)
  escena.add(contra, lateral)

  // Sombra en el suelo
  const s = document.createElement('canvas')
  s.width = s.height = 128
  const pincel = s.getContext('2d')
  const degradado = pincel.createRadialGradient(64, 64, 4, 64, 64, 64)
  degradado.addColorStop(0, 'rgb(0 0 0 / 0.38)')
  degradado.addColorStop(1, 'rgb(0 0 0 / 0)')
  pincel.fillStyle = degradado
  pincel.fillRect(0, 0, 128, 128)
  const suelo = new Mesh(new CircleGeometry(0.42, 40), new MeshBasicMaterial({ map: new CanvasTexture(s), transparent: true, depthWrite: false }))
  suelo.rotation.x = -Math.PI / 2
  suelo.scale.y = 0.75
  escena.add(suelo)

  const grupo = new Group()
  escena.add(grupo)

  function pintar() {
    const { clientWidth: w, clientHeight: h } = lienzo
    if (!w || !h) return
    pintor.setSize(w, h, false)
    camara.aspect = w / h
    camara.updateProjectionMatrix()
    pintor.render(escena, camara)
  }

  // La cara se pinta en este dibujo
  const papel = document.createElement('canvas')
  papel.width = papel.height = 1024
  const cara = new CanvasTexture(papel)
  cara.colorSpace = SRGBColorSpace
  cara.anisotropy = 4

  // Calcular cada forma cuesta: se guardan por tipo de prenda y lo que lleva debajo, y al cambiar de cuerpo se tiran
  const formas = new Map()
  let cuerpo = '' // las medidas del que esta calculado

  // Preparar la tela le cuesta a la tarjeta grafica: se le encarga ya, mientras se calculan las formas
  // Las muestras no se ven, pero se quedan en la escena: si se quitan, hay que prepararla otra vez
  const muestras = [crearTela('camiseta', '#ffffff', 1), new MeshStandardMaterial(), new MeshStandardMaterial({ map: cara })].map(material => new Mesh(new BufferGeometry(), material))
  for (const m of muestras) m.receiveShadow = true
  escena.add(...muestras)
  pintor.compile(escena, camara)

  // Las formas se calculan en otros hilos, para no dejar la pantalla parada: el cuerpo en uno y la ropa repartida
  const talleres = Array.from({ length: Math.min(4, Math.max(2, (navigator.hardwareConcurrency || 2) - 1)) }, () => ({ hilo: new Taller(), cola: Promise.resolve() }))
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
  lienzo.addEventListener('webglcontextrestored', () => pintar())

  function quitarRopa() {
    for (const m of [...grupo.children]) {
      m.material.dispose()
      grupo.remove(m)
    }
  }

  function vaciar() {
    quitarRopa()
    for (const piezas of formas.values()) for (const { g } of piezas) g.dispose()
    formas.clear()
  }

  // cuanto: 0 se ve entero, 1 solo la cabeza
  let H = 1.7
  let cerca = 0
  function acercar(cuanto) {
    cerca = cuanto
    const entre = (a, b) => H * (a + (b - a) * cuanto)
    camara.position.set(0, entre(0.56, 0.925), entre(2.72, 0.86))
    camara.lookAt(0, entre(0.492, 0.905), 0)
    pintar()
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

  // Devuelve false si mientras tanto se ha pedido otra cosa
  async function poner(medidas, prendas, aspecto = ASPECTO) {
    const mia = ++vez
    await Promise.allSettled(talleres.map(t => t.cola)) // lo ultimo que se pidio, para no mezclar respuestas
    if (mia !== vez) return false
    if (JSON.stringify(medidas) !== cuerpo) {
      vaciar()
      cuerpo = JSON.stringify(medidas)
    }
    const conCuello = prendas.some(p => ['medio', 'abrigo'].includes(TIPOS[p.tipo].slot) && p.tipo !== 'jersey')
    const pelo = { clave: ['pelo', aspecto.pelo, conCuello].join(), tipo: 'pelo', estilo: aspecto.pelo, tapada: conCuello }
    const pedidos = [{ clave: 'cuerpo', tipo: 'cuerpo' }, pelo, ...prendas.map(prenda => ({ prenda, ...capaDe(prenda, prendas) }))]
    const faltan = pedidos.filter((q, i) => !formas.has(q.clave) && pedidos.findIndex(o => o.clave === q.clave) === i)
    await Promise.all([traerPatrones(prendas), ...faltan.map(async ({ clave, tipo, forma, debajo, tapada, estilo }, i) => {
      const piezas = await calcular(talleres[i % talleres.length], { medidas, tipo, prenda: forma, debajo, tapada, estilo, puntos: fino ? 170 : 130 })
      formas.set(clave, piezas.map(p => ({ g: geometria(p), tono: p.tono, aspereza: p.malla ? 0.75 : 0.5 })))
    })])
    if (mia !== vez) return false
    quitarRopa()
    H = medidas.altura / 100
    pintarCara(papel, aspecto)
    cara.needsUpdate = true
    for (const { clave, tipo, prenda } of pedidos) {
      const patron = prenda?.foto ? patrones.get(claveFoto(prenda)) : null
      for (const { g, tono, aspereza } of formas.get(clave)) {
        if (patron && !g.attributes.foto) continue // los botones y los cordones ya salen en la foto
        let material
        if (tipo === 'cuerpo') material = new MeshStandardMaterial(g.attributes.uv ? { map: cara, roughness: aspereza } : { color: PIELES[aspecto.piel], roughness: aspereza })
        else if (tono === 'tela') material = crearTela(tipo, prenda ? colorDe(tono, prenda) : COLORES_PELO[aspecto.colorPelo].hex, H, patron)
        else material = new MeshStandardMaterial({ color: colorDe(tono, prenda), roughness: aspereza })
        const m = new Mesh(g, material)
        m.castShadow = m.receiveShadow = true
        grupo.add(m)
      }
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
      grupo.rotation.y = angulo
      pintar()
    },
    cerrar() {
      vez++
      for (const t of talleres) t.hilo.terminate()
      vaciar()
      for (const m of muestras) m.material.dispose()
      cara.dispose()
      for (const t of patrones.values()) soltarPatron(t)
      pintor.dispose()
      pintor.forceContextLoss()
    }
  }
}
