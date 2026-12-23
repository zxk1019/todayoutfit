<script setup>
import { computed } from 'vue'
import { TIPOS, nombrePrenda } from '../catalogo.js'
import { tr } from '../idioma.js'
import IconoPrenda from './IconoPrenda.vue'

const props = defineProps({
  prendas: { type: Array, required: true },
  extra: { type: Object, default: null }
})

// De arriba a abajo: la parte de arriba (abrigo, sudadera, camiseta), abajo y calzado
const filas = computed(() => {
  const por = s => props.prendas.filter(p => TIPOS[p.tipo].slot === s)
  return [
    [...por('abrigo'), ...por('medio'), ...por('arriba'), ...por('completo')],
    por('abajo'),
    por('calzado')
  ].filter(f => f.length)
})
</script>

<template>
  <div class="outfit">
    <div v-for="(fila, i) in filas" :key="i" class="outfit-fila">
      <figure v-for="p in fila" :key="p.id">
        <IconoPrenda :prenda="p" :tam="84" />
        <figcaption>{{ nombrePrenda(p) }}</figcaption>
      </figure>
    </div>
    <div v-if="extra" class="outfit-extra">
      <IconoPrenda :prenda="extra" :tam="48" />
      <span>+ {{ nombrePrenda(extra) }} <small>{{ tr('(para la mañana)') }}</small></span>
    </div>
  </div>
</template>
