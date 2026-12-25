<script setup>
import { computed } from 'vue'
import { TIPOS, nombrePrenda } from '../catalogo.js'
import { tr } from '../idioma.js'
import IconoPrenda from './IconoPrenda.vue'
import NombrePrenda from './NombrePrenda.vue'

const props = defineProps({
  prendas: { type: Array, required: true },
  extra: { type: Object, default: null },
  grande: { type: Boolean, default: false }
})

// El cuerpo (arriba y abajo, como van puestos) y lo que va aparte (abrigo, sudadera y calzado)
const partes = computed(() => {
  const por = (...slots) => slots.flatMap(s => props.prendas.filter(p => TIPOS[p.tipo].slot === s))
  return { cuerpo: por('arriba', 'completo', 'abajo'), capas: por('abrigo', 'medio', 'calzado') }
})
</script>

<template>
  <div class="outfit" :class="{ grande }">
    <div v-for="(ropa, parte) in partes" :key="parte" :class="'outfit-' + parte">
      <figure v-for="p in ropa" :key="p.id" :class="['es-' + TIPOS[p.tipo].slot, p.tipo]">
        <IconoPrenda :prenda="p" :tam="64" />
        <figcaption><NombrePrenda :prenda="p" /></figcaption>
      </figure>
    </div>
    <div v-if="extra" class="outfit-extra">
      <IconoPrenda :prenda="extra" :tam="44" />
      <span>+ {{ nombrePrenda(extra) }} <small>{{ tr('(para la mañana)') }}</small></span>
    </div>
  </div>
</template>
