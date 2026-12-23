<script setup>
import { computed } from 'vue'
import { nombrePrenda } from '../catalogo.js'
import { fechaLocal } from '../fechas.js'
import { estadisticas } from '../estadisticas.js'
import { idioma, tr } from '../idioma.js'
import IconoPrenda from './IconoPrenda.vue'

const props = defineProps({
  prendas: { type: Array, required: true },
  outfits: { type: Array, required: true }
})

const numero = n => n.toLocaleString(idioma, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const veces = n => (n === 1 ? tr('1 vez') : tr('{n} veces', { n }))

const grupos = computed(() => {
  const e = estadisticas(props.prendas, props.outfits, fechaLocal())
  return [
    { titulo: 'Lo que mas te pones', filas: e.masUsadas.map(x => ({ prenda: x.prenda, dato: veces(x.veces) })) },
    { titulo: 'Sin usar desde hace 60 dias o mas', filas: e.sinUsar.map(x => ({ prenda: x.prenda, dato: veces(x.veces) })) },
    { titulo: 'Lo que mas te cuesta por uso', filas: e.masCaras.map(x => ({ prenda: x.prenda, dato: tr('{precio} por uso', { precio: numero(x.porUso) }) })) }
  ].filter(g => g.filas.length)
})
</script>

<template>
  <details class="bloque">
    <summary>{{ tr('Estadisticas') }}</summary>
    <template v-for="g in grupos" :key="g.titulo">
      <h4>{{ tr(g.titulo) }}</h4>
      <ul class="lista-cesta">
        <li v-for="f in g.filas" :key="f.prenda.id">
          <IconoPrenda :prenda="f.prenda" :tam="40" />
          <span class="nombre">{{ nombrePrenda(f.prenda) }}</span>
          <span class="nota">{{ f.dato }}</span>
        </li>
      </ul>
    </template>
    <p class="nota">{{ tr('Para ver el coste por uso, pon el precio al editar cada prenda.') }}</p>
  </details>
</template>
