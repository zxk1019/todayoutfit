<script setup>
import { computed, ref, watch } from 'vue'
import { TIPOS, COLORES, nombrePrenda } from '../catalogo.js'
import { DIBUJOS } from '../dibujos.js'

const props = defineProps({
  prenda: { type: Object, required: true },
  tam: { type: Number, default: 64 }
})

// Si la prenda tiene foto, se enseña la foto en vez del dibujo
const urlFoto = ref(null)
watch(() => props.prenda.foto, (foto, _, alLimpiar) => {
  urlFoto.value = null
  if (!foto) return
  const url = URL.createObjectURL(foto)
  urlFoto.value = url
  alLimpiar(() => URL.revokeObjectURL(url))
}, { immediate: true })

const dibujo = computed(() => DIBUJOS[TIPOS[props.prenda.tipo].icono])

// Mezcla dos colores: parte es cuanto lleva del segundo (0 a 1)
const partes = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
function mezcla(a, b, parte) {
  const [x, y] = [partes(a), partes(b)]
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * parte)).join(' ')})`
}

// Las costuras salen del color de la prenda: mas oscuras, o mas claras si es oscura.
// Asi se ven la ropa blanca en claro y la negra en oscuro sin un borde negro alrededor
const colores = computed(() => {
  const { hex } = COLORES[props.prenda.color]
  const [r, g, b] = partes(hex)
  const oscura = r * 0.3 + g * 0.59 + b * 0.11 < 75
  return {
    cuerpo: hex,
    linea: oscura ? mezcla(hex, '#ffffff', 0.42) : mezcla(hex, '#000000', 0.38),
    atras: oscura ? mezcla(hex, '#ffffff', 0.14) : mezcla(hex, '#000000', 0.2),
    dentro: oscura ? mezcla(hex, '#000000', 0.45) : mezcla(hex, '#000000', 0.4),
    clara: '#f4f4f1',
    oscura: '#3a2f28'
  }
})
</script>

<template>
  <img
    v-if="urlFoto"
    :src="urlFoto"
    :width="tam"
    :height="tam"
    class="foto-prenda"
    :alt="nombrePrenda(prenda)"
  />
  <svg
    v-else
    :width="tam"
    :height="tam"
    viewBox="0 0 100 100"
    role="img"
    :aria-label="nombrePrenda(prenda)"
    :stroke="colores.linea"
    stroke-width="1.5"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path v-if="dibujo.atras" :d="dibujo.atras" :fill="colores.atras" />
    <path v-if="dibujo.dentro" :d="dibujo.dentro" :fill="colores.dentro" />
    <path v-if="dibujo.suela" :d="dibujo.suela[1]" :fill="colores[dibujo.suela[0]]" stroke="#8b8a84" />
    <path :d="dibujo.cuerpo" :fill="colores.cuerpo" />
    <path v-if="dibujo.sombra" :d="dibujo.sombra" fill="#000000" fill-opacity="0.13" stroke="none" />
    <path :d="dibujo.lineas" fill="none" stroke-width="1.2" />
    <circle v-for="([x, y], i) in dibujo.botones" :key="i" :cx="x" :cy="y" r="1.3" :fill="colores.linea" stroke="none" />
  </svg>
</template>
