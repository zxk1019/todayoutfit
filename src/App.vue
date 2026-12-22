<script setup>
import { ref } from 'vue'
import { fechaLocal } from './fechas.js'
import { sincronizarAvisos } from './avisos.js'
import VistaHoy from './components/VistaHoy.vue'
import VistaArmario from './components/VistaArmario.vue'
import VistaAjustes from './components/VistaAjustes.vue'

const VISTAS = [
  { id: 'hoy', nombre: 'Hoy', icono: '📅' },
  { id: 'armario', nombre: 'Armario', icono: '👕' },
  { id: 'ajustes', nombre: 'Ajustes', icono: '⚙️' }
]
const vista = ref('hoy')

// En el movil la app se queda abierta de un dia para otro: al volver, Hoy tiene que ser el dia nuevo
const dia = ref(fechaLocal())
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) dia.value = fechaLocal()
})

// Si falla (sin conexion), ya se probara la proxima vez que se abra
sincronizarAvisos().catch(() => {})
</script>

<template>
  <div class="app">
    <header class="cabecera">
      <h1>Armario</h1>
    </header>

    <main class="contenido">
      <VistaHoy v-if="vista === 'hoy'" :key="dia" @ir="vista = $event" />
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
