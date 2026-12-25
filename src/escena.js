// Dibuja el muñeco con three.js. Va aparte para que la app solo lo cargue al abrirlo
import {
  WebGLRenderer, Scene, PerspectiveCamera, HemisphereLight, DirectionalLight, Group, Mesh, BufferGeometry, BufferAttribute,
  MeshStandardMaterial, MeshBasicMaterial, SphereGeometry, TubeGeometry, CatmullRomCurve3, Vector3, CircleGeometry, CanvasTexture, Color
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { COLORES } from './catalogo.js'
import Taller from './taller.js?worker'

const PIEL = '#c9b7a6'

const claro = c => c.r * 0.3 + c.g * 0.59 + c.b * 0.11 > 0.35

function colorDe(tono, prenda) {
  if (tono === 'clara') return new Color('#ecebe6')
  const tela = new Color(COLORES[prenda.color].hex)
  if (tono === 'oscura') return tela.multiplyScalar(0.45)
  if (tono === 'contraste') return tela.lerp(new Color(claro(tela) ? '#000000' : '#ffffff'), 0.45)
  return tela
}

function geometria({ malla: m, bolas, linea, radio }) {
  if (linea) return new TubeGeometry(new CatmullRomCurve3(linea.map(q => new Vector3(...q))), 60, radio, 6)
  if (bolas) return mergeGeometries(bolas.map(q => new SphereGeometry(radio, 12, 8).scale(1, 1, 0.5).translate(...q)))
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(m.puntos, 3))
  g.setAttribute('normal', new BufferAttribute(m.normales, 3))
  g.setIndex(new BufferAttribute(m.caras, 1))
  return g
}

export function crearEscena(lienzo, fino) {
  const pintor = new WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true })
  pintor.setPixelRatio(Math.min(devicePixelRatio, 2))
  pintor.shadowMap.enabled = true

  const escena = new Scene()
  const camara = new PerspectiveCamera(24, 1, 0.1, 20)
  escena.add(new HemisphereLight('#ffffff', '#a9a49c', 1.9))
  const foco = new DirectionalLight('#ffffff', 2.1)
  foco.castShadow = true
  foco.shadow.mapSize.set(1024, 1024)
  foco.shadow.radius = 5
  foco.shadow.bias = -0.0006
  foco.shadow.normalBias = 0.012
  escena.add(foco, foco.target)
  const contra = new DirectionalLight('#dfe8ff', 0.7)
  contra.position.set(-2, 2, -2)
  escena.add(contra)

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

  // Calcular cada forma cuesta: se guardan por tipo de prenda, y al cambiar de cuerpo se tiran
  const formas = new Map()
  let cuerpo = '' // las medidas del que esta calculado

  // Las formas se calculan en otro hilo, para no dejar la pantalla parada
  const taller = new Taller()
  const calcular = pedido => new Promise((ok, mal) => {
    taller.onmessage = e => ok(e.data)
    taller.onerror = mal
    taller.postMessage(pedido)
  })
  let cola = Promise.resolve()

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

  let vez = 0

  // Devuelve false si mientras tanto se ha pedido otra cosa
  async function poner(medidas, prendas) {
    const mia = ++vez
    await cola.catch(() => {}) // lo ultimo que se pidio, para no mezclar respuestas
    if (mia !== vez) return false
    if (JSON.stringify(medidas) !== cuerpo) {
      vaciar()
      cuerpo = JSON.stringify(medidas)
    }
    for (const tipo of ['cuerpo', ...prendas.map(p => p.tipo)]) {
      if (formas.has(tipo)) continue
      cola = calcular({ medidas, tipo, puntos: fino ? 170 : 130 })
      const piezas = await cola
      formas.set(tipo, piezas.map(p => ({ g: geometria(p), tono: p.tono, aspereza: p.malla ? 0.9 : 0.5 })))
      if (mia !== vez) return false
    }
    quitarRopa()
    const anadir = (piezas, color) => {
      for (const { g, tono, aspereza } of piezas) {
        const m = new Mesh(g, new MeshStandardMaterial({ color: color(tono), roughness: aspereza }))
        m.castShadow = m.receiveShadow = true
        grupo.add(m)
      }
    }
    anadir(formas.get('cuerpo'), () => PIEL)
    for (const prenda of prendas) anadir(formas.get(prenda.tipo), tono => colorDe(tono, prenda))
    const H = medidas.altura / 100
    camara.position.set(0, H * 0.56, H * 2.72)
    camara.lookAt(0, H * 0.492, 0)
    foco.position.set(H * 0.9, H * 1.7, H * 1.6)
    foco.target.position.set(0, H * 0.5, 0)
    Object.assign(foco.shadow.camera, { left: -0.6 * H, right: 0.6 * H, top: 0.65 * H, bottom: -0.65 * H, near: 0.2, far: 5 * H })
    foco.shadow.camera.updateProjectionMatrix()
    pintar()
    return true
  }

  return {
    poner,
    pintar,
    girar(angulo) {
      grupo.rotation.y = angulo
      pintar()
    },
    cerrar() {
      vez++
      taller.terminate()
      vaciar()
      pintor.dispose()
      pintor.forceContextLoss()
    }
  }
}
