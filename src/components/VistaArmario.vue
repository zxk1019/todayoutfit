<script setup>
import { ref, computed } from 'vue'
import { db, disponible } from '../db.js'
import { useLive } from '../useLive.js'
import { TIPOS, SLOTS, nombrePrenda } from '../catalogo.js'
import { fechaLocal, sumarDias, diasEntre } from '../fechas.js'
import IconoPrenda from './IconoPrenda.vue'
import FormPrenda from './FormPrenda.vue'
import FotoPrendas from './FotoPrendas.vue'

const prendas = useLive(() => db.prendas.toArray(), [])
const editando = ref(null) // null, 'nueva', 'foto' o la prenda
const hoy = fechaLocal()

const grupos = computed(() =>
  SLOTS
    .map(s => ({ ...s, prendas: prendas.value.filter(p => TIPOS[p.tipo].slot === s.id) }))
    .filter(g => g.prendas.length)
)

function vuelve(p) {
  const dias = diasEntre(hoy, sumarDias(p.cesta, p.diasSecado))
  return dias === 1 ? 'vuelve mañana' : `vuelve en ${dias} dias`
}
</script>

<template>
  <FotoPrendas v-if="editando === 'foto'" @cerrar="editando = null" />
  <FormPrenda v-else-if="editando" :prenda="editando === 'nueva' ? null : editando" @cerrar="editando = null" />

  <template v-else>
    <div class="fila-titulo">
      <p class="nota">{{ prendas.length }} {{ prendas.length === 1 ? 'prenda' : 'prendas' }}</p>
      <div class="botones-titulo">
        <button @click="editando = 'foto'">📷 Con foto</button>
        <button class="principal" @click="editando = 'nueva'">+ Añadir</button>
      </div>
    </div>

    <p v-if="!prendas.length" class="bloque vacio">
      Todavia no hay ropa. Añade prendas con el tipo y el color, o haz una foto con varias prendas a la vez.
    </p>

    <section v-for="g in grupos" :key="g.id">
      <h3>{{ g.nombre }}</h3>
      <ul class="rejilla">
        <li v-for="p in g.prendas" :key="p.id">
          <button class="tarjeta" :class="{ apagada: !disponible(p, hoy) }" @click="editando = p">
            <IconoPrenda :prenda="p" :tam="64" />
            <span class="nombre">{{ nombrePrenda(p) }}</span>
            <span v-if="!disponible(p, hoy)" class="aviso">🧺 En la cesta, {{ vuelve(p) }}</span>
          </button>
        </li>
      </ul>
    </section>
  </template>
</template>
