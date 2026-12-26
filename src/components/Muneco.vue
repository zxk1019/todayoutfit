<script setup>
import { ref, reactive, computed, watch, nextTick, onUnmounted } from 'vue'
import { setAjuste } from '../db.js'
import { nombrePrenda } from '../catalogo.js'
import { tr } from '../idioma.js'
import ElegirCara from './ElegirCara.vue'
import Icono from './Icono.vue'

// Un muñeco 3D con tu cuerpo y tu cara, mas o menos, vestido con un outfit
const props = defineProps({
  prendas: { type: Array, required: true },
  cuerpo: { type: Object, default: null }, // { altura, peso, genero, musculo, medidas }
  aspecto: { type: Object, default: undefined } // ver cara.js
})

const abierto = ref(false)
const midiendo = ref(false)
const cambiandoCara = ref(false)
const vistiendo = ref(false)
const error = ref('')
const lienzo = ref(null)
const datos = reactive({ altura: null, peso: null, genero: '', musculo: 0.5, medidas: {} })
// Las que se toman con una cinta metrica: nombre, minimo y maximo
const CON_CINTA = {
  cuello: ['Cuello (cm)', 25, 60],
  pecho: ['Pecho (cm)', 60, 170],
  cintura: ['Cintura (cm)', 50, 170],
  cadera: ['Cadera (cm)', 60, 170],
  hombros: ['Hombros (cm)', 28, 65],
  pierna: ['Entrepierna (cm)', 45, 115]
}
const descripcion = computed(() => tr('Muñeco con: {ropa}', { ropa: props.prendas.map(nombrePrenda).join(', ') }))

let escena = null
let observador = null
let angulo = -0.35
let impulso = 0 // lo rapido que gira solo, en radianes por segundo
let cuadro = 0
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches

function abrir() {
  abierto.value = true
  if (!props.cuerpo) medir()
}

function medir() {
  const { altura = null, peso = null, forma, genero = forma === undefined ? '' : (forma + 1) / 2, musculo = 0.5, medidas } = props.cuerpo ?? {} // forma es de versiones de antes
  Object.assign(datos, { altura, peso, genero, musculo, medidas: { ...medidas } })
  if (cambiandoCara.value) alternarCara()
  midiendo.value = true
}

async function guardar() {
  const medidas = Object.fromEntries(Object.entries(datos.medidas).filter(([, cm]) => cm)) // las que se dejan en blanco se calculan
  await setAjuste('cuerpo', { altura: datos.altura, peso: datos.peso, genero: datos.genero, musculo: datos.musculo, medidas })
  midiendo.value = false
}

function soltar() {
  parar()
  cerca = 0
  observador?.disconnect()
  escena?.cerrar()
  escena = null
}
onUnmounted(soltar)

function cerrar() {
  abierto.value = midiendo.value = cambiandoCara.value = false // al cerrarse, dibujar() suelta la escena
}

async function dibujar() {
  if (!abierto.value || !props.cuerpo) return soltar()
  error.value = ''
  vistiendo.value = true
  try {
    const { crearEscena } = await import('../escena.js')
    await nextTick()
    if (!lienzo.value) return
    const nueva = !escena
    if (nueva) {
      escena = crearEscena(lienzo.value, matchMedia('(pointer: fine)').matches)
      observador = new ResizeObserver(() => escena?.pintar())
      observador.observe(lienzo.value)
      escena.girar(angulo)
      escena.acercar(cerca)
    }
    if (!await escena.poner(JSON.parse(JSON.stringify(props.cuerpo)), props.prendas, props.aspecto)) return // ya hay otro outfit en camino
    if (nueva) entrar()
  } catch (e) {
    console.error(e)
    // Con la escena ya hecha, lo que falla es bajar el cuerpo
    error.value = tr(escena ? 'No se ha podido descargar el muñeco. Revisa la conexion.' : 'Este navegador no puede enseñar el muñeco 3D.')
  }
  vistiendo.value = false
}
watch(() => [abierto.value, JSON.stringify(props.cuerpo), JSON.stringify(props.aspecto), props.prendas.map(p => [p.id, p.tipo, p.color, p.foto?.size, p.fotoDetras?.size, p.largo, p.ajuste, p.manga]).join()], dibujar)

function girar(cuanto) {
  angulo += cuanto
  escena?.girar(angulo)
}

function parar() {
  cancelAnimationFrame(cuadro)
  impulso = 0
}

// Sigue girando solo, cada vez mas despacio
function rodar(antes) {
  cuadro = requestAnimationFrame(ahora => {
    const queda = Math.exp((-4 * Math.max(0, ahora - antes)) / 1000) // la hora del cuadro puede ser anterior a la del reloj
    girar((impulso * (1 - queda)) / 4)
    impulso *= queda
    if (Math.abs(impulso) > 0.03) rodar(ahora)
  })
}

// Al abrirlo entra girando hasta quedarse casi de frente
function entrar() {
  if (quieto) return
  girar(-1)
  impulso = 4 // con ese freno, un giro de 1 en total
  rodar(performance.now())
}

// Al cambiar la cara, la camara se acerca y el muñeco se pone casi de frente
let cerca = 0
function alternarCara() {
  parar()
  cambiandoCara.value = !cambiandoCara.value
  midiendo.value = false
  const desde = cerca, hasta = cambiandoCara.value ? 1 : 0
  const giro = Math.atan2(Math.sin(-0.15 - angulo), Math.cos(-0.15 - angulo)) * hasta // por el lado mas corto
  let hecho = 0
  const mover = t => {
    const suave = t * t * (3 - 2 * t)
    girar(giro * (suave - hecho))
    hecho = suave
    cerca = desde + (hasta - desde) * suave
    escena?.acercar(cerca)
  }
  if (quieto) return mover(1)
  const inicio = performance.now()
  const paso = ahora => {
    const t = Math.min(1, Math.max(0, ahora - inicio) / 450)
    mover(t)
    if (t < 1) cuadro = requestAnimationFrame(paso)
  }
  cuadro = requestAnimationFrame(paso)
}

let x = 0
let momento = 0
function agarrar(e) {
  parar()
  e.target.setPointerCapture(e.pointerId)
  x = e.clientX
  momento = e.timeStamp
}

function arrastrar(e) {
  if (!e.buttons) return
  const giro = (e.clientX - x) * 0.012
  girar(giro)
  impulso = Math.max(-9, Math.min(9, (giro * 1000) / Math.max(4, e.timeStamp - momento)))
  x = e.clientX
  momento = e.timeStamp
}

function dejar(e) {
  if (quieto || e.timeStamp - momento > 60) return parar() // estaba parado al soltarlo
  rodar(performance.now())
}
</script>

<template>
  <div class="muneco" :class="{ cerrado: !abierto, cara: cambiandoCara }">
    <button v-if="!abierto" @click="abrir"><Icono nombre="muneco" />{{ tr('Ver en el muñeco') }}</button>
    <template v-else>
      <template v-if="cuerpo">
        <canvas
          ref="lienzo"
          tabindex="0"
          role="img"
          :aria-label="descripcion"
          @pointerdown="agarrar"
          @pointermove="arrastrar"
          @pointerup="dejar"
          @keydown.left.prevent="girar(-0.3)"
          @keydown.right.prevent="girar(0.3)"
        ></canvas>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-else-if="!cambiandoCara" class="nota" role="status">{{ tr(vistiendo ? 'Vistiendo al muñeco...' : 'Arrastra para girarlo. La ropa con foto sale con su dibujo; la demas, solo con su color.') }}</p>
      </template>
      <form v-if="midiendo" class="form" @submit.prevent="guardar">
        <label>
          {{ tr('Genero') }}
          <select v-model="datos.genero" required>
            <option value="" disabled>{{ tr('Elige') }}</option>
            <option :value="0">{{ tr('Mujer') }}</option>
            <option :value="1">{{ tr('Hombre') }}</option>
            <option :value="0.5">{{ tr('Intermedio') }}</option>
          </select>
        </label>
        <label>
          {{ tr('Altura (cm)') }}
          <input v-model.number="datos.altura" type="number" inputmode="numeric" min="120" max="220" required />
        </label>
        <label>
          {{ tr('Peso (kg)') }}
          <input v-model.number="datos.peso" type="number" inputmode="decimal" min="30" max="200" step="0.1" required />
        </label>
        <label>
          {{ tr('Musculo') }}
          <select v-model="datos.musculo">
            <option :value="0.2">{{ tr('Poco') }}</option>
            <option :value="0.5">{{ tr('Normal') }}</option>
            <option :value="0.85">{{ tr('Mucho') }}</option>
          </select>
        </label>
        <fieldset>
          <legend>{{ tr('Medidas con cinta (opcional)') }}</legend>
          <div class="con-cinta">
            <label v-for="([nombre, min, max], id) in CON_CINTA" :key="id">
              {{ tr(nombre) }}
              <input v-model.number="datos.medidas[id]" type="number" inputmode="decimal" :min="min" :max="max" step="0.5" />
            </label>
          </div>
          <p class="nota">{{ tr('Cuantas mas pongas, mas se parecera a ti. Cuello: por la base. Hombros: de punta a punta, por detras. Entrepierna: descalzo y hasta el suelo.') }}</p>
        </fieldset>
        <p class="nota">{{ tr('Solo sirven para dibujar el muñeco. Se guardan con tus datos: en este dispositivo y, si lo has conectado, en tu Dropbox.') }}</p>
        <button class="principal">{{ tr('Guardar') }}</button>
      </form>
      <ElegirCara v-if="cambiandoCara" :aspecto="aspecto" />
      <div class="botones">
        <button v-if="cuerpo && !midiendo" :class="{ principal: cambiandoCara }" @click="alternarCara">{{ tr(cambiandoCara ? 'Listo' : 'Cambiar cara') }}</button>
        <button v-if="!midiendo && !cambiandoCara" @click="medir">{{ tr('Cambiar medidas') }}</button>
        <button class="enlace" @click="cerrar">{{ tr('Cerrar') }}</button>
      </div>
    </template>
  </div>
</template>
