<script setup>
import { ref } from 'vue'
import VistaHoy from './components/VistaHoy.vue'
import VistaArmario from './components/VistaArmario.vue'
import VistaAjustes from './components/VistaAjustes.vue'

const VISTAS = [
  { id: 'hoy', nombre: 'Hoy', icono: '📅' },
  { id: 'armario', nombre: 'Armario', icono: '👕' },
  { id: 'ajustes', nombre: 'Ajustes', icono: '⚙️' }
]
const vista = ref('hoy')
</script>

<template>
  <div class="app">
    <header class="cabecera">
      <h1>Armario</h1>
    </header>

    <main class="contenido">
      <VistaHoy v-if="vista === 'hoy'" @ir="vista = $event" />
      <VistaArmario v-else-if="vista === 'armario'" />
      <VistaAjustes v-else />
    </main>

    <nav class="menu">
      <button
        v-for="v in VISTAS"
        :key="v.id"
        :class="{ activo: vista === v.id }"
        :aria-current="vista === v.id ? 'page' : undefined"
        @click="vista = v.id"
      >
        <span aria-hidden="true">{{ v.icono }}</span>
        {{ v.nombre }}
      </button>
    </nav>
  </div>
</template>
