<script setup>
import { ref, computed, watch } from 'vue'
import { fechaLocal, fechaCorta } from './fechas.js'
import { sincronizarAvisos } from './avisos.js'
import { hayCompartida } from './compartida.js'
import { tr } from './idioma.js'
import Icono from './components/Icono.vue'
import VistaHoy from './components/VistaHoy.vue'
import VistaArmario from './components/VistaArmario.vue'
import VistaDiario from './components/VistaDiario.vue'
import VistaAjustes from './components/VistaAjustes.vue'

const props = defineProps({ vistaInicial: { type: String, default: 'hoy' } })

const VISTAS = [
  { id: 'hoy', nombre: 'Hoy', icono: 'M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v10a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5zM4 10h16M8 3v4M16 3v4' },
  { id: 'armario', nombre: 'Armario', icono: 'M9 4 4 6.5 2.5 11 6 12v8h12v-8l3.5-1L20 6.5 15 4a3 3 0 0 1-6 0z' },
  { id: 'diario', nombre: 'Diario', icono: 'M6 4h12a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM9 4v16M12 9h4M12 13h4' },
  { id: 'ajustes', nombre: 'Ajustes', icono: 'M4 7h9M19 7h1M4 17h1M11 17h9M13 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0' }
]
const vista = ref(hayCompartida ? 'armario' : props.vistaInicial)
const titulo = computed(() => tr(VISTAS.find(v => v.id === vista.value).nombre))
watch(vista, () => window.scrollTo(0, 0), { flush: 'post' })

// Al bajar, el titulo grande se va y aparece en la barra de cristal
const bajado = ref(false)
window.addEventListener('scroll', () => { bajado.value = window.scrollY > 48 }, { passive: true })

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
    <div class="barra cristal" :class="{ visible: bajado }" aria-hidden="true">{{ titulo }}</div>

    <main class="contenido">
      <h1>{{ titulo }} <small v-if="vista === 'hoy'">{{ fechaCorta(dia) }}</small></h1>
      <VistaHoy v-if="vista === 'hoy'" :key="dia" @ir="vista = $event" />
      <VistaArmario v-else-if="vista === 'armario'" @ir="vista = $event" />
      <VistaDiario v-else-if="vista === 'diario'" @ir="vista = $event" />
      <VistaAjustes v-else />
    </main>

    <nav class="menu cristal">
      <p class="marca" aria-hidden="true"><Icono nombre="percha" />TODAYOUTFIT</p>
      <button
        v-for="v in VISTAS"
        :key="v.id"
        :class="{ activo: vista === v.id }"
        :aria-current="vista === v.id ? 'page' : undefined"
        @click="vista = v.id"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path :d="v.icono" />
        </svg>
        {{ tr(v.nombre) }}
      </button>
    </nav>
  </div>
</template>
