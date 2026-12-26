<script setup>
import { ref, computed, onMounted } from 'vue'
import { disponible } from '../db.js'
import { nombrePrenda } from '../catalogo.js'
import { fechaLocal, sumarDias, diasEntre, fechaLarga } from '../fechas.js'
import { obtenerPronostico } from '../tiempo.js'
import { prepararMaleta } from '../maleta.js'
import { tr } from '../idioma.js'
import BuscarCiudad from './BuscarCiudad.vue'
import Icono from './Icono.vue'
import IconoPrenda from './IconoPrenda.vue'
import Outfit from './Outfit.vue'

const props = defineProps({
  prendas: { type: Array, required: true },
  valoraciones: { type: Array, required: true },
  ajustes: { type: Object, required: true }
})
const emit = defineEmits(['cerrar'])

// El boton que la abre esta al final de Hoy
onMounted(() => window.scrollTo(0, 0))

const hoy = fechaLocal()
const ultimo = sumarDias(hoy, 13) // mas alla el pronostico ya no sirve
const destino = ref(null)
const desde = ref(sumarDias(hoy, 1))
const hasta = ref(sumarDias(hoy, 3))
const cargando = ref(false)
const error = ref('')
const maleta = ref(null)
const listo = computed(() => destino.value && desde.value >= hoy && hasta.value >= desde.value && hasta.value <= ultimo)

// Lo que se esta calculando deja de valer si se cambia algo
let cambios = 0
function cambiar() {
  cambios++
  maleta.value = null
}

async function preparar() {
  const antes = cambios
  error.value = ''
  maleta.value = null
  cargando.value = true
  try {
    const ajuste = props.ajustes.ajusteFrio ?? 0
    const pronostico = await obtenerPronostico(destino.value, diasEntre(hoy, hasta.value) + 2)
    const fechas = Array.from({ length: diasEntre(desde.value, hasta.value) + 1 }, (_, i) => sumarDias(desde.value, i))
    const tiempos = new Map(fechas.map(f => [f, pronostico(f)]))
    const r = prepararMaleta({
      prendas: props.prendas.filter(p => disponible(p, desde.value)),
      dias: fechas.map(f => {
        const t = tiempos.get(f)
        return { fecha: f, tDia: t.tDia + ajuste, tManana: t.tManana + ajuste, lluvia: t.lluvia }
      }),
      valoraciones: props.valoraciones
    })
    if (antes === cambios) maleta.value = { ...r, dias: r.dias.map(d => ({ ...d, tiempo: tiempos.get(d.fecha) })) }
  } catch (e) {
    console.error(e)
    error.value = tr('No se ha podido cargar el tiempo. Revisa la conexion.')
  }
  cargando.value = false
}
</script>

<template>
  <div class="filas">
  <section class="bloque maleta">
    <div class="fila-titulo">
      <h2>{{ tr('Maleta') }}</h2>
      <button class="enlace" @click="emit('cerrar')">{{ tr('Cerrar') }}</button>
    </div>
    <p v-if="destino">{{ tr('Destino:') }} <strong>{{ destino.nombre }}</strong></p>
    <p v-else>{{ tr('¿A donde vas?') }}</p>
    <BuscarCiudad @elegir="destino = $event; cambiar()" />
    <div class="fechas">
      <label>{{ tr('Desde') }} <input v-model="desde" type="date" :min="hoy" :max="ultimo" @change="cambiar" /></label>
      <label>{{ tr('Hasta') }} <input v-model="hasta" type="date" :min="desde" :max="ultimo" @change="cambiar" /></label>
    </div>
    <p class="nota">{{ tr('Hasta 14 dias desde hoy, que es lo que llega el pronostico. Cuanto mas lejos, menos fiable.') }}</p>
    <div class="botones">
      <button class="principal" :disabled="!listo || cargando" @click="preparar">{{ tr(cargando ? 'Cargando el tiempo...' : 'Preparar maleta') }}</button>
    </div>
    <p v-if="error" class="error">{{ error }}</p>
  </section>

  <template v-if="maleta">
    <section v-if="maleta.prendas.length" class="bloque">
      <h2>{{ tr('Que llevarte') }}</h2>
      <ul class="lista-cesta">
        <li v-for="p in maleta.prendas" :key="p.id">
          <IconoPrenda :prenda="p" :tam="40" />
          <span class="nombre">{{ nombrePrenda(p) }}</span>
        </li>
      </ul>
      <p v-if="maleta.dias.some(d => d.tiempo.lluvia)" class="nota">{{ tr('Algun dia llueve: mete tambien un paraguas.') }}</p>
    </section>
    <section v-for="d in maleta.dias" :key="d.fecha" class="bloque dia">
      <h2>{{ fechaLarga(d.fecha) }}</h2>
      <p class="con-icono"><Icono :nombre="d.tiempo.icono" />{{ Math.round(d.tiempo.min) }}° / {{ Math.round(d.tiempo.max) }}°, {{ tr('lluvia {n}%', { n: d.tiempo.prob }) }}</p>
      <p v-if="d.error" class="error">{{ d.error }}</p>
      <Outfit v-else :prendas="d.prendas" :extra="d.extra" />
    </section>
  </template>
  </div>
</template>
