<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { nombrePrenda } from '../catalogo.js'
import { miFoto, programaAbierto, probar, sePuedenProbar } from '../probador.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'

// Boton para verse con un outfit puesto. Solo sale con el programa abierto y una foto tuya guardada
const props = defineProps({ prendas: { type: Array, required: true } })

const piezas = computed(() => sePuedenProbar(props.prendas))
const listo = ref(false)
const probando = ref(false)
const url = ref(null)
const error = ref('')
const aborto = new AbortController()

// Tambien al volver a la app, por si acaba de abrir el programa
async function mirar() {
  if (document.hidden || probando.value) return
  listo.value = !!(await miFoto()) && await programaAbierto()
}
onMounted(() => {
  mirar()
  window.addEventListener('focus', mirar)
})
onUnmounted(() => {
  window.removeEventListener('focus', mirar)
  aborto.abort()
  if (url.value) URL.revokeObjectURL(url.value)
})

async function empezar() {
  error.value = ''
  probando.value = true
  try {
    url.value = URL.createObjectURL(await probar(piezas.value, aborto.signal))
  } catch (e) {
    error.value = e.message
  }
  probando.value = false
}
</script>

<template>
  <div v-if="piezas.length && (listo || probando || url)" class="probador" :class="{ cerrado: !url && !probando && !error }">
    <template v-if="url">
      <img :src="url" class="foto-dia" :alt="tr('Tu con esta ropa puesta')" />
      <p class="nota">{{ tr('Solo salen: {ropa}. Es una idea aproximada: no sirve para saber la talla.', { ropa: piezas.map(nombrePrenda).join(', ') }) }}</p>
    </template>
    <p v-else-if="probando" class="procesando" role="status"><span class="girando" aria-hidden="true"></span>{{ tr('Probandote la ropa. Tarda uno o dos minutos: no salgas de esta pantalla.') }}</p>
    <button v-else @click="empezar"><Icono nombre="espejo" />{{ tr('Pruebamelo') }}</button>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </div>
</template>
