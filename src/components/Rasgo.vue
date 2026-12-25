<script setup>
import { ref, onMounted, watch } from 'vue'
import { pintarCara } from '../cara.js'

// Unos ojos o una boca en pequeño, recortados de la misma cara que se pinta en el muñeco
const props = defineProps({ aspecto: { type: Object, required: true }, parte: { type: String, required: true } })
const lienzo = ref(null)
const TROZOS = { ojos: [26, 42, 68, 30], boca: [38, 81, 44, 22] } // x, y, ancho y alto, sobre 120

function pintar() {
  const cara = document.createElement('canvas')
  cara.width = cara.height = 360
  pintarCara(cara, props.aspecto)
  lienzo.value.getContext('2d').drawImage(cara, ...TROZOS[props.parte].map(n => n * 3), 0, 0, lienzo.value.width, lienzo.value.height)
}
onMounted(pintar)
watch(() => JSON.stringify(props.aspecto), pintar)
</script>

<template>
  <canvas ref="lienzo" class="rasgo" :width="TROZOS[parte][2] * 3" :height="TROZOS[parte][3] * 3" aria-hidden="true"></canvas>
</template>
