<script setup>
import { ref } from 'vue'
import { buscarCiudad } from '../tiempo.js'
import { tr } from '../idioma.js'

const emit = defineEmits(['elegir']) // { nombre, lat, lon }

const texto = ref('')
const resultados = ref([])
const mensaje = ref('')

async function buscar() {
  mensaje.value = ''
  try {
    resultados.value = await buscarCiudad(texto.value.trim())
    if (!resultados.value.length) mensaje.value = tr('No se ha encontrado ninguna ciudad con ese nombre.')
  } catch (e) {
    mensaje.value = e.message
  }
}

function elegir({ nombre, lat, lon }) {
  // Copia normal: IndexedDB no puede guardar los objetos reactivos de Vue
  emit('elegir', { nombre, lat, lon })
  resultados.value = []
  texto.value = ''
}
</script>

<template>
  <form class="buscador" @submit.prevent="buscar">
    <input v-model="texto" type="search" :placeholder="tr('Nombre de la ciudad')" :aria-label="tr('Nombre de la ciudad')" required />
    <button type="submit">{{ tr('Buscar') }}</button>
  </form>
  <ul v-if="resultados.length" class="resultados">
    <li v-for="c in resultados" :key="c.lat + ',' + c.lon">
      <button class="enlace" @click="elegir(c)">{{ c.nombre }}</button>
    </li>
  </ul>
  <p v-if="mensaje" class="error">{{ mensaje }}</p>
</template>
