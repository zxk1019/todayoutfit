// La luz del muñeco, como la de un estudio de fotos: de donde viene, cuanta llega a cada rincon y, al quedarse quieto,
// las sombras blandas de una luz grande de verdad
import {
  AddEquation, BackSide, ConstantAlphaFactor, CustomBlending, DepthTexture, DoubleSide, FloatType, FramebufferTexture, HalfFloatType, Mesh, MeshBasicMaterial, NearestFilter, NoBlending, OneFactor, OneMinusConstantAlphaFactor,
  OrthographicCamera, PlaneGeometry, PMREMGenerator, Points, BufferGeometry, Scene, ShaderChunk, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget, GLSL3
} from 'three'

/** Lo que se refleja y alumbra desde todos lados: una sala en penumbra con paneles de luz */
export function crearEstudio(pintor) {
  const sala = new Scene()
  const cosas = []
  const poner = (forma, material) => { const m = new Mesh(forma, material); cosas.push(forma, material); sala.add(m); return m }
  poner(new SphereGeometry(8, 32, 16), new ShaderMaterial({
    side: BackSide,
    vertexShader: 'varying vec3 v; void main() { v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 v; void main() {
      float y = normalize(v).y;
      gl_FragColor = vec4(mix(mix(vec3(0.34, 0.325, 0.31), vec3(0.4, 0.41, 0.42), smoothstep(-0.25, 0.1, y)), vec3(0.62, 0.64, 0.66), smoothstep(0.1, 1.0, y)), 1.0);
    }`
  }))
  // [donde, ancho, alto, cuanta luz, color]
  for (const [donde, ancho, alto, luz, color] of [
    [[3.6, 3.4, 3.4], 2.6, 3.2, 7, '#fff4e6'], // la grande, por donde entra el foco
    [[-4.6, 1.6, 2.6], 3, 4.5, 1.5, '#eef4ff'], // relleno, al otro lado
    [[-3.4, 2.4, -3.8], 1.1, 5, 6, '#e6efff'], // por detras, que marca el contorno
    [[4.4, 1.6, -3], 0.8, 4.5, 3, '#ffffff']
  ]) {
    const m = poner(new PlaneGeometry(ancho, alto), new MeshBasicMaterial({ color, side: DoubleSide }))
    m.material.color.multiplyScalar(luz)
    m.position.set(...donde)
    m.lookAt(0, 0.4, 0)
  }
  const pmrem = new PMREMGenerator(pintor)
  const textura = pmrem.fromScene(sala, 0.02).texture
  pmrem.dispose()
  for (const c of cosas) c.dispose()
  return textura
}

const LADO = 512 // puntos por fila en la textura de la luz
const luz = { value: null } // la comparten todos los materiales
const pasada = { value: 0 } // de la foto: el grano del filtro de las sombras cambia en cada una, y la media lo borra

/**
 * Cuanta luz de alrededor llega a cada punto y de que lado, sin contar lo que tapa el propio muñeco: es lo que oscurece el
 * cuello, las axilas o los pliegues. Se mira el muñeco desde muchos lados y se apunta desde cuantos se ve cada punto.
 * Va con el cuerpo, asi que al girar no hay que repetirlo
 */
export function crearSombras(pintor, fino) {
  const DESDE = fino ? 96 : 56
  const profundidad = new WebGLRenderTarget(fino ? 768 : 512, fino ? 768 : 512, { depthTexture: new DepthTexture(1, 1, FloatType), minFilter: NearestFilter, magFilter: NearestFilter })
  const camara = new OrthographicCamera()
  const deFondo = new MeshBasicMaterial({ side: DoubleSide, colorWrite: false })
  const suma = new ShaderMaterial({
    glslVersion: GLSL3,
    uniforms: { tapa: { value: profundidad.depthTexture }, uVista: { value: null }, uHacia: { value: new Vector3() }, uDesde: { value: 0 }, uAlto: { value: 1 }, uH: { value: 1 }, uParte: { value: 4 / DESDE } },
    vertexShader: /* glsl */ `
      uniform highp sampler2D tapa;
      uniform mat4 uVista;
      uniform vec3 uHacia;
      uniform int uDesde;
      uniform float uAlto, uH, uParte;
      out vec4 vSuma;
      void main() {
        int n = gl_VertexID + uDesde;
        vec3 q = (uVista * vec4(position + normal * 0.0035 * uH, 1.0)).xyz * 0.5 + 0.5;
        float ve = 0.0;
        vec2 e = 0.75 / vec2(textureSize(tapa, 0));
        for (int i = 0; i < 4; i++) ve += step(q.z - 0.0018, textureLod(tapa, q.xy + e * vec2(i & 1, i >> 1) * 2.0 - e, 0.0).r) * 0.25;
        float w = max(0.0, dot(normal, uHacia)) * ve * uParte;
        vSuma = vec4(uHacia * w, w);
        gl_Position = vec4((float(n % ${LADO}) + 0.5) / ${LADO}.0 * 2.0 - 1.0, (float(n / ${LADO}) + 0.5) / uAlto * 2.0 - 1.0, 0.0, 1.0);
        gl_PointSize = 1.0;
      }`,
    fragmentShader: 'in vec4 vSuma; out vec4 sale; void main() { sale = vSuma; }',
    blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor, depthTest: false, depthWrite: false, transparent: true
  })
  let guardada = null
  const desde = new Map() // geometria: por donde empieza en la textura

  return {
    desde: g => desde.get(g) ?? 0,
    /** piezas: [{ g, tapa }]. tapa: si quita luz a las demas */
    calcular(piezas, H) {
      desde.clear()
      let n = 0
      for (const { g } of piezas) if (!desde.has(g)) { desde.set(g, n); n += g.attributes.position.count }
      const alto = Math.ceil(n / LADO)
      if (guardada?.height !== alto) {
        guardada?.dispose()
        guardada = new WebGLRenderTarget(LADO, alto, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false })
      }
      const bultos = new Scene(), puntos = new Scene(), sueltas = []
      for (const { g, tapa } of piezas) if (tapa) bultos.add(new Mesh(g, deFondo))
      for (const [g, donde] of desde) {
        const q = new BufferGeometry() // sin los triangulos: cada punto una vez
        q.setAttribute('position', g.attributes.position)
        q.setAttribute('normal', g.attributes.normal)
        const p = new Points(q, suma)
        p.frustumCulled = false
        p.onBeforeRender = () => { suma.uniforms.uDesde.value = donde; suma.uniformsNeedUpdate = true }
        sueltas.push(q)
        puntos.add(p)
      }
      const antes = { destino: pintor.getRenderTarget(), solo: pintor.autoClear, alfa: pintor.getClearAlpha(), sombras: pintor.shadowMap.autoUpdate }
      pintor.shadowMap.autoUpdate = false
      pintor.setClearAlpha(0)
      pintor.setRenderTarget(guardada)
      pintor.clear()
      pintor.autoClear = false
      Object.assign(camara, { left: -0.58 * H, right: 0.58 * H, top: 0.58 * H, bottom: -0.58 * H, near: 0, far: 1.3 * H })
      camara.updateProjectionMatrix()
      suma.uniforms.uAlto.value = alto
      suma.uniforms.uH.value = H
      for (let i = 0; i < DESDE; i++) {
        const y = 1 - (2 * i + 1) / DESDE, r = Math.sqrt(1 - y * y), a = i * 2.399963
        const hacia = suma.uniforms.uHacia.value.set(r * Math.cos(a), y, r * Math.sin(a))
        camara.position.copy(hacia).multiplyScalar(0.65 * H)
        camara.position.y += 0.5 * H
        camara.up.set(0, Math.abs(y) > 0.9 ? 0 : 1, Math.abs(y) > 0.9 ? 1 : 0)
        camara.lookAt(0, 0.5 * H, 0)
        camara.updateMatrixWorld()
        suma.uniforms.uVista.value = camara.projectionMatrix.clone().multiply(camara.matrixWorldInverse)
        pintor.setRenderTarget(profundidad)
        pintor.clear()
        pintor.render(bultos, camara)
        pintor.setRenderTarget(guardada)
        pintor.render(puntos, camara)
      }
      pintor.setRenderTarget(antes.destino)
      pintor.autoClear = antes.solo
      pintor.setClearAlpha(antes.alfa)
      pintor.shadowMap.autoUpdate = antes.sombras
      for (const q of sueltas) q.dispose()
      luz.value = guardada.texture
    },
    cerrar() {
      guardada?.dispose()
      profundidad.depthTexture.dispose()
      profundidad.dispose()
      suma.dispose()
      deFondo.dispose()
    }
  }
}

/** Para que un material use lo que ha calculado crearSombras. desde: por donde empieza su geometria. punto: cual de ella es cada vertice */
export function conSombras(material, desde, punto = 'gl_VertexID') {
  const propio = material.onBeforeCompile, clave = punto + propio.toString()
  material.customProgramCacheKey = () => clave
  material.onBeforeCompile = (s, p) => {
    propio.call(material, s, p)
    s.uniforms.uLuz = luz
    s.uniforms.uDesde = { value: desde }
    s.uniforms.uPasada = pasada
    s.vertexShader = 'uniform highp sampler2D uLuz;\nuniform int uDesde;\nvarying vec4 vLuz;\n' + s.vertexShader.replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
      { int n = ${punto} + uDesde; vec4 l = texelFetch(uLuz, ivec2(n % ${LADO}, n / ${LADO}), 0); vLuz = vec4(normalMatrix * l.xyz, l.w); }`)
    s.fragmentShader = 'varying vec4 vLuz;\nuniform float uPasada;\n' + s.fragmentShader
      .replace('#include <shadowmap_pars_fragment>', ShaderChunk.shadowmap_pars_fragment.replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'fract( interleavedGradientNoise( gl_FragCoord.xy ) + uPasada )'))
      .replace('#include <lights_fragment_maps>', 'vec3 abierto = normalize(geometryNormal * 0.35 + vLuz.xyz);\n' + ShaderChunk.lights_fragment_maps.replace('getIBLIrradiance( geometryNormal )', 'getIBLIrradiance( abierto )'))
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
      {
        float llega = clamp(vLuz.w, 0.0, 1.0);
        reflectedLight.indirectDiffuse *= computeMultiBounceOcclusion(llega, material.diffuseContribution);
        reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), llega, material.roughness);
        reflectedLight.directSpecular *= smoothstep(0.0, 0.5, llega);
      }`)
  }
  return material
}

const VECES = 48
const CARTEL = 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

/**
 * La foto: con el muñeco quieto se pinta muchas veces, cada una con el foco un poco movido, y se hace la media. Salen
 * sombras blandas, como las de una luz grande, y bordes sin dientes
 */
export function crearFoto(pintor, escena, camara, foco) {
  // Se pinta en el lienzo y se copia: en otro sitio harian falta otros programas, y prepararlos tarda segundos
  let una = null
  const media = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false })
  const juntar = new ShaderMaterial({
    uniforms: { foto: { value: null } }, vertexShader: CARTEL,
    fragmentShader: 'varying vec2 v; uniform sampler2D foto; void main() { gl_FragColor = texture2D(foto, v); }',
    depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: ConstantAlphaFactor, blendDst: OneMinusConstantAlphaFactor
  })
  const revelar = juntar.clone()
  revelar.blending = NoBlending
  revelar.uniforms.foto.value = media.texture
  const papel = new Scene(), plano = new OrthographicCamera(-1, 1, 1, -1, 0, 1), hoja = new Mesh(new PlaneGeometry(2, 2), juntar)
  hoja.frustumCulled = false
  papel.add(hoja)
  const sitio = new Vector3(), lado = new Vector3(), alto = new Vector3()
  let cuadro = 0

  function otra(n) {
    const { width, height } = pintor.domElement
    if (una?.image.width !== width || una.image.height !== height) {
      una?.dispose()
      una = juntar.uniforms.foto.value = new FramebufferTexture(width, height)
      media.setSize(width, height)
    }
    const a = n * 2.399963, r = Math.sqrt((n + 0.5) / VECES) * sitio.length() * 0.085
    foco.position.copy(sitio).addScaledVector(lado, r * Math.cos(a)).addScaledVector(alto, r * Math.sin(a))
    camara.setViewOffset(width, height, ((n * 0.754877) % 1) - 0.5, ((n * 0.569840) % 1) - 0.5, width, height)
    pasada.value = (n * 0.618034) % 1
    pintor.render(escena, camara)
    pintor.copyFramebufferToTexture(una)
    foco.position.copy(sitio)
    pasada.value = 0
    camara.clearViewOffset()
    hoja.material = juntar
    juntar.blendAlpha = 1 / (n + 1)
    pintor.autoClear = false
    pintor.setRenderTarget(media)
    pintor.render(papel, plano)
    pintor.setRenderTarget(null)
    pintor.autoClear = true
  }

  return {
    parar() {
      cancelAnimationFrame(cuadro)
      cuadro = 0
    },
    hacer(deGolpe = false) {
      this.parar()
      sitio.copy(foco.position)
      lado.crossVectors(sitio, foco.up).normalize()
      alto.crossVectors(lado, sitio).normalize()
      let n = 0
      const seguir = () => {
        do otra(n++); while (deGolpe && n < VECES)
        hoja.material = revelar
        pintor.render(papel, plano)
        cuadro = n < VECES ? requestAnimationFrame(seguir) : 0
      }
      if (deGolpe) seguir()
      else cuadro = requestAnimationFrame(seguir)
    },
    cerrar() {
      this.parar()
      una?.dispose()
      for (const c of [media, juntar, revelar, hoja.geometry]) c.dispose()
    }
  }
}
