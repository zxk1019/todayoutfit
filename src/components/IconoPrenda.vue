<script setup>
import { computed, ref, watch } from 'vue'
import { TIPOS, COLORES, nombrePrenda } from '../catalogo.js'

const props = defineProps({
  prenda: { type: Object, required: true },
  tam: { type: Number, default: 64 }
})

// Si la prenda tiene foto, se enseña la foto en vez del icono
const urlFoto = ref(null)
watch(() => props.prenda.foto, (foto, _, alLimpiar) => {
  urlFoto.value = null
  if (!foto) return
  const url = URL.createObjectURL(foto)
  urlFoto.value = url
  alLimpiar(() => URL.revokeObjectURL(url))
}, { immediate: true })

const MANGA_LARGA = 'M32 14 L42 10 Q50 18 58 10 L68 14 L84 26 L94 82 L82 84 L72 44 L72 90 L28 90 L28 44 L18 84 L6 82 L16 26 Z'

// cuerpo: la forma que se pinta del color de la prenda. detalle: lineas encima
const FORMAS = {
  camiseta: { cuerpo: 'M32 14 L42 10 Q50 18 58 10 L68 14 L90 30 L80 44 L72 38 L72 90 L28 90 L28 38 L20 44 L10 30 Z' },
  manga_larga: { cuerpo: MANGA_LARGA },
  sudadera: { cuerpo: MANGA_LARGA, detalle: 'M40 11 Q50 0 60 11 M38 66 L62 66 L66 80 L34 80 Z' },
  camisa: { cuerpo: MANGA_LARGA, detalle: 'M42 10 L50 22 L58 10 M50 22 L50 90' },
  chaqueta: { cuerpo: MANGA_LARGA, detalle: 'M50 18 L50 90 M42 10 L46 30 M58 10 L54 30' },
  abrigo: {
    cuerpo: 'M32 12 L42 8 Q50 14 58 8 L68 12 L84 24 L94 84 L82 86 L72 44 L74 96 L26 96 L28 44 L18 86 L6 84 L16 24 Z',
    detalle: 'M50 14 L50 96 M42 8 L46 28 M58 8 L54 28'
  },
  pantalon: { cuerpo: 'M28 8 L72 8 L78 94 L56 94 L50 36 L44 94 L22 94 Z', detalle: 'M28 16 L72 16' },
  corto: { cuerpo: 'M26 22 L74 22 L80 66 L55 66 L50 44 L45 66 L20 66 Z', detalle: 'M26 30 L74 30' },
  falda: { cuerpo: 'M32 22 L68 22 L82 66 L18 66 Z', detalle: 'M32 30 L68 30' },
  falda_larga: { cuerpo: 'M34 12 L66 12 L84 92 L16 92 Z', detalle: 'M34 20 L66 20' },
  vestido: { cuerpo: 'M38 6 L44 6 Q50 14 56 6 L62 6 L64 32 L58 42 L82 94 L18 94 L42 42 L36 32 Z', detalle: 'M40 42 L60 42' },
  zapatilla: {
    cuerpo: 'M8 70 L8 48 Q10 40 20 40 L38 42 Q48 52 64 54 L84 58 Q94 61 94 70 L94 76 L8 76 Z',
    detalle: 'M8 68 L94 68 M30 44 L36 54 M38 46 L44 56'
  },
  zapato: { cuerpo: 'M8 72 L10 54 Q14 48 26 50 L44 52 Q60 54 80 58 Q94 62 94 72 L94 76 L8 76 Z', detalle: 'M8 70 L94 70' },
  bota: { cuerpo: 'M24 12 L50 12 L52 50 Q70 52 84 58 Q94 62 94 72 L94 80 L24 80 Z', detalle: 'M24 74 L94 74 M24 20 L50 20' },
  sandalia: {
    cuerpo: 'M8 74 Q8 66 20 66 L84 66 Q94 66 94 74 L94 78 L8 78 Z',
    detalle: 'M30 66 Q40 44 52 66 M56 66 Q68 48 80 66'
  }
}

const forma = computed(() => FORMAS[TIPOS[props.prenda.tipo].icono])
const color = computed(() => COLORES[props.prenda.color].hex)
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
  <svg v-else :width="tam" :height="tam" viewBox="0 0 100 100" role="img" :aria-label="nombrePrenda(prenda)">
    <path :d="forma.cuerpo" :fill="color" stroke="var(--trazo)" stroke-width="3" stroke-linejoin="round" />
    <path
      v-if="forma.detalle"
      :d="forma.detalle"
      fill="none"
      stroke="var(--trazo)"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  </svg>
</template>
