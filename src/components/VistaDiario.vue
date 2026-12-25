<script setup>
import { computed } from 'vue'
import { db } from '../db.js'
import { useLive } from '../useLive.js'
import { fechaLarga } from '../fechas.js'
import { estado } from '../sincronizar.js'
import { tr } from '../idioma.js'
import Outfit from './Outfit.vue'
import FotoDia from './FotoDia.vue'
import Estadisticas from './Estadisticas.vue'

const emit = defineEmits(['ir'])

const prendas = useLive(() => db.prendas.toArray(), null)
// Del mas nuevo al mas antiguo
const dias = useLive(() => db.outfits.orderBy('fecha').reverse().filter(o => o.estado === 'llevado').toArray(), null)
const porId = computed(() => new Map((prendas.value ?? []).map(p => [p.id, p])))
const buscar = ids => ids.map(id => porId.value.get(id)).filter(Boolean)
</script>

<template>
  <p v-if="prendas === null || dias === null" class="vacio">{{ tr('Cargando...') }}</p>

  <section v-else-if="!dias.length" class="bloque vacio">
    <p>{{ tr('Aqui saldra lo que llevas cada dia. Apunta tu ropa en Hoy y, si quieres, hazte una foto.') }}</p>
    <button class="principal" @click="emit('ir', 'hoy')">{{ tr('Ir a Hoy') }}</button>
  </section>

  <template v-else>
    <p class="nota">{{ tr(estado.conectado ? 'Las fotos se guardan en este dispositivo y en tu Dropbox.' : 'Las fotos se guardan solo en este dispositivo.') }}</p>
    <Estadisticas :prendas="prendas" :outfits="dias" />
    <div class="filas">
    <section v-for="d in dias" :key="d.id" class="bloque dia">
      <h2>{{ fechaLarga(d.fecha) }}</h2>
      <Outfit v-if="buscar(d.prendaIds).length" :prendas="buscar(d.prendaIds)" />
      <p v-else class="nota">{{ tr('La ropa de este dia ya no esta en tu armario.') }}</p>
      <FotoDia :outfit="d" />
    </section>
    </div>
  </template>
</template>
