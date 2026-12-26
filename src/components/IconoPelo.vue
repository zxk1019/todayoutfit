<script setup>
import { computed } from 'vue'
import { COLORES_PELO, PIELES } from '../cara.js'

// Un peinado visto de frente, con la piel y el color del pelo elegidos
const props = defineProps({ aspecto: { type: Object, required: true }, pelo: { type: String, required: true } })

const bola = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
const RAPADO = 'M13.4 26C12.4 12 35.6 12 34.6 26C33.5 20 30 18 24 18C18 18 14.5 20 13.4 26Z'
const CORTO = 'M12.4 27C10.5 9 37.5 9 35.6 27C34 21 31 18.5 24 18.5C17 18.5 14 21 12.4 27Z'
const DIBUJOS = {
  ninguno: {},
  corto: { delante: CORTO },
  tupe: { delante: 'M12.5 26C11 15 12 10 17 8.5C23 3.5 36 4.5 36.5 13C36.8 17 36 22 35.5 26C34 21 31 17.5 24 17.5C17 17.5 14 21 12.5 26Z' },
  flequillo: { delante: 'M11.8 30C9.5 9 38.5 9 36.2 30L33.8 30L33.3 23L14.7 23L14.2 30Z' },
  revuelto: { delante: [[13.5, 21, 4], [17.5, 15.5, 4.8], [24, 13, 5], [30.5, 15.5, 4.8], [34.5, 21, 4], [12.8, 26.5, 2.6], [35.2, 26.5, 2.6]].map(b => bola(...b)).join('') },
  afro: { atras: bola(24, 20, 17), delante: CORTO },
  media: { atras: 'M11 37C8 6 40 6 37 37Z', delante: CORTO },
  recta: { atras: 'M10 41C7 5 41 5 38 41L31 41L31 24H17L17 41Z', delante: CORTO },
  largo: { atras: 'M9.5 47C8 3 40 3 38.5 47Z', delante: CORTO },
  coleta: { atras: 'M31 13C44 9 46 27 40.5 39C37 33 38.5 23 31 19Z', delante: RAPADO },
  trenza: { atras: [[34, 32, 4], [36, 38, 3.6], [36.5, 43.5, 3]].map(b => bola(...b)).join(''), delante: CORTO }
}
const dibujo = computed(() => DIBUJOS[props.pelo])
const color = computed(() => COLORES_PELO[props.aspecto.colorPelo].hex)
</script>

<template>
  <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
    <path v-if="dibujo.atras" :d="dibujo.atras" :fill="color" />
    <path d="M20 34H28V44H20Z" :fill="PIELES[aspecto.piel]" />
    <ellipse cx="24" cy="27" rx="10.5" ry="12.5" :fill="PIELES[aspecto.piel]" />
    <path v-if="dibujo.delante" :d="dibujo.delante" :fill="color" />
  </svg>
</template>
