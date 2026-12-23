<script setup>
import { ref, computed } from 'vue'
import { db, disponible } from '../db.js'
import { useLive } from '../useLive.js'
import { TIPOS, SLOTS, nombrePrenda } from '../catalogo.js'
import { fechaLocal, sumarDias, diasEntre } from '../fechas.js'
import { hayCompartida } from '../compartida.js'
import { tr } from '../idioma.js'
import IconoPrenda from './IconoPrenda.vue'
import FormPrenda from './FormPrenda.vue'
import FotoPrendas from './FotoPrendas.vue'

const prendas = useLive(() => db.prendas.toArray(), [])
const editando = ref(hayCompartida ? 'foto' : null) // null, 'nueva', 'foto' o la prenda
const hoy = fechaLocal()

const grupos = computed(() =>
  SLOTS
    .map(s => ({ ...s, prendas: prendas.value.filter(p => TIPOS[p.tipo].slot === s.id) }))
    .filter(g => g.prendas.length)
)

function vuelve(p) {
  const dias = diasEntre(hoy, sumarDias(p.cesta, p.diasSecado))
  return dias === 1 ? tr('🧺 En la cesta, vuelve mañana') : tr('🧺 En la cesta, vuelve en {n} dias', { n: dias })
}
</script>

<template>
  <FotoPrendas v-if="editando === 'foto'" @cerrar="editando = null" />
  <FormPrenda v-else-if="editando" :prenda="editando === 'nueva' ? null : editando" @cerrar="editando = null" />

  <template v-else>
    <div class="fila-titulo">
      <p class="nota">{{ prendas.length === 1 ? tr('1 prenda') : tr('{n} prendas', { n: prendas.length }) }}</p>
      <div class="botones-titulo">
        <button @click="editando = 'foto'">{{ tr('📷 Con foto') }}</button>
        <button class="principal" @click="editando = 'nueva'">{{ tr('+ Añadir') }}</button>
      </div>
    </div>

    <p v-if="!prendas.length" class="bloque vacio">
      {{ tr('Todavia no hay ropa. Añade prendas con el tipo y el color, o haz una foto con varias prendas a la vez.') }}
    </p>

    <section v-for="g in grupos" :key="g.id">
      <h3>{{ tr(g.nombre) }}</h3>
      <ul class="rejilla">
        <li v-for="p in g.prendas" :key="p.id">
          <button class="tarjeta" :class="{ apagada: !disponible(p, hoy) }" @click="editando = p">
            <IconoPrenda :prenda="p" :tam="64" />
            <span class="nombre">{{ nombrePrenda(p) }}</span>
            <span v-if="!disponible(p, hoy)" class="aviso">{{ vuelve(p) }}</span>
          </button>
        </li>
      </ul>
    </section>
  </template>
</template>
