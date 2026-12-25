<script setup>
import { TIPOS, COLORES } from '../catalogo.js'
import { tr } from '../idioma.js'

// El nombre en dos lineas: tipo y, mas flojo, color. Si tiene nombre propio, solo ese
defineProps({ prenda: { type: Object, required: true } })
</script>

<template>
  <template v-if="prenda.nombre">{{ prenda.nombre }}</template>
  <template v-else>{{ tr(TIPOS[prenda.tipo].nombre) }} <span class="de-color">{{ tr(COLORES[prenda.color].nombre).toLowerCase() }}</span></template>
</template>
