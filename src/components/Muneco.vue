<script setup>
import { ref, reactive, computed, watch, nextTick, onUnmounted } from 'vue'
import { setAjuste } from '../db.js'
import { nombrePrenda } from '../catalogo.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'

// Un muñeco 3D con tu altura y tu peso, vestido con un outfit
const props = defineProps({
  prendas: { type: Array, required: true },
  cuerpo: { type: Object, default: null } // { altura, peso, forma }
})

const abierto = ref(false)
const midiendo = ref(false)
const vistiendo = ref(false)
const error = ref('')
const lienzo = ref(null)
const datos = reactive({ altura: null, peso: null, forma: 0 })
const descripcion = computed(() => tr('Muñeco con: {ropa}', { ropa: props.prendas.map(nombrePrenda).join(', ') }))

let escena = null
let observador = null
let angulo = -0.35

function abrir() {
  abierto.value = true
  if (!props.cuerpo) medir()
}

function medir() {
  Object.assign(datos, { altura: null, peso: null, forma: 0 }, props.cuerpo)
  midiendo.value = true
}

async function guardar() {
  await setAjuste('cuerpo', { altura: datos.altura, peso: datos.peso, forma: datos.forma })
  midiendo.value = false
}

function soltar() {
  observador?.disconnect()
  escena?.cerrar()
  escena = null
}
onUnmounted(soltar)

function cerrar() {
  abierto.value = midiendo.value = false // al cerrarse, dibujar() suelta la escena
}

async function dibujar() {
  if (!abierto.value || !props.cuerpo) return soltar()
  error.value = ''
  vistiendo.value = true
  try {
    const { crearEscena } = await import('../escena.js')
    await nextTick()
    if (!lienzo.value) return
    if (!escena) {
      escena = crearEscena(lienzo.value, matchMedia('(pointer: fine)').matches)
      observador = new ResizeObserver(() => escena?.pintar())
      observador.observe(lienzo.value)
      escena.girar(angulo)
    }
    if (!await escena.poner({ ...props.cuerpo }, props.prendas)) return // ya hay otro outfit en camino
  } catch (e) {
    console.error(e)
    error.value = tr('Este navegador no puede enseñar el muñeco 3D.')
  }
  vistiendo.value = false
}
watch(() => [abierto.value, JSON.stringify(props.cuerpo), props.prendas.map(p => p.tipo + p.color).join()], dibujar)

function girar(cuanto) {
  angulo += cuanto
  escena?.girar(angulo)
}

let x = 0
function agarrar(e) {
  e.target.setPointerCapture(e.pointerId)
  x = e.clientX
}

function arrastrar(e) {
  if (!e.buttons) return
  girar((e.clientX - x) * 0.012)
  x = e.clientX
}
</script>

<template>
  <div class="muneco" :class="{ cerrado: !abierto }">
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
          @keydown.left.prevent="girar(-0.3)"
          @keydown.right.prevent="girar(0.3)"
        ></canvas>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <p v-else class="nota" role="status">{{ tr(vistiendo ? 'Vistiendo al muñeco...' : 'Arrastra para girarlo. La ropa sale con su tipo y su color, sin dibujos.') }}</p>
      </template>
      <form v-if="midiendo" class="form" @submit.prevent="guardar">
        <label>
          {{ tr('Altura (cm)') }}
          <input v-model.number="datos.altura" type="number" inputmode="numeric" min="120" max="220" required />
        </label>
        <label>
          {{ tr('Peso (kg)') }}
          <input v-model.number="datos.peso" type="number" inputmode="decimal" min="30" max="200" step="0.1" required />
        </label>
        <label>
          {{ tr('Hombros y cadera') }}
          <select v-model="datos.forma">
            <option :value="0">{{ tr('Parecidos') }}</option>
            <option :value="1">{{ tr('Mas hombros que cadera') }}</option>
            <option :value="-1">{{ tr('Mas cadera que hombros') }}</option>
          </select>
        </label>
        <p class="nota">{{ tr('Solo sirven para dibujar el muñeco. Se guardan con tus datos: en este dispositivo y, si lo has conectado, en tu Dropbox.') }}</p>
        <button class="principal">{{ tr('Guardar') }}</button>
      </form>
      <div class="botones">
        <button v-if="!midiendo" @click="medir">{{ tr('Cambiar medidas') }}</button>
        <button class="enlace" @click="cerrar">{{ tr('Cerrar') }}</button>
      </div>
    </template>
  </div>
</template>
