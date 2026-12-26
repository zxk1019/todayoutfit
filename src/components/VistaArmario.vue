<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { db, disponible } from '../db.js'
import { useLive } from '../useLive.js'
import { TIPOS, SLOTS } from '../catalogo.js'
import { hoy } from '../dia.js'
import { sumarDias, diasEntre } from '../fechas.js'
import { hayCompartida } from '../compartida.js'
import { ponersela } from '../manana.js'
import { tr } from '../idioma.js'
import AltaRapida from './AltaRapida.vue'
import QueFalta from './QueFalta.vue'
import IconoPrenda from './IconoPrenda.vue'
import NombrePrenda from './NombrePrenda.vue'
import Icono from './Icono.vue'
import Percha from './Percha.vue'
import PerchasVacias from './PerchasVacias.vue'
import FormPrenda from './FormPrenda.vue'
import FotoPrendas from './FotoPrendas.vue'

const emit = defineEmits(['ir'])
const prendas = useLive(() => db.prendas.toArray(), [])
const editando = ref(hayCompartida ? 'foto' : null) // null, 'nueva', 'varias', 'foto' o la prenda

// Al abrir una prenda se ve desde arriba, y al cerrarla se vuelve al mismo sitio de la lista
let altura = 0
watch(editando, async ahora => {
  if (ahora) altura = window.scrollY
  await nextTick()
  window.scrollTo(0, ahora ? 0 : altura)
})

const grupos = computed(() =>
  SLOTS
    .map(s => ({ ...s, prendas: prendas.value.filter(p => TIPOS[p.tipo].slot === s.id) }))
    .filter(g => g.prendas.length)
)

async function paraManana(p) {
  await ponersela(p, sumarDias(hoy.value, 1))
  emit('ir', 'hoy')
}

function vuelve(p) {
  const dias = diasEntre(hoy.value, sumarDias(p.cesta, p.diasSecado))
  return dias === 1 ? tr('En la cesta, vuelve mañana') : tr('En la cesta, vuelve en {n} dias', { n: dias })
}
</script>

<template>
  <FotoPrendas v-if="editando === 'foto'" @cerrar="editando = null" />
  <AltaRapida v-else-if="editando === 'varias'" @cerrar="editando = null" />
  <FormPrenda
    v-else-if="editando"
    :prenda="editando === 'nueva' ? null : editando"
    @cerrar="editando = null"
    @varias="editando = 'varias'"
    @manana="paraManana"
  />

  <template v-else>
    <div class="fila-titulo armario-cabeza">
      <p class="nota">{{ prendas.length === 1 ? tr('1 prenda') : tr('{n} prendas', { n: prendas.length }) }}</p>
      <div class="botones-titulo">
        <button @click="editando = 'foto'"><Icono nombre="camara" />{{ tr('Con foto') }}</button>
        <button class="principal" @click="editando = 'nueva'"><Icono nombre="mas" />{{ tr('Añadir') }}</button>
      </div>
    </div>

    <section v-if="!prendas.length" class="bloque vacio">
      <PerchasVacias />
      <h2>{{ tr('Llena tu armario en un minuto') }}</h2>
      <p>{{ tr('Elige un tipo de prenda y toca los colores que tengas. Cada toque cuelga una prenda.') }}</p>
      <button class="principal" @click="editando = 'varias'"><Icono nombre="percha" />{{ tr('Empezar') }}</button>
    </section>

    <section v-for="g in grupos" :key="g.id" class="perchero">
      <h3>{{ tr(g.nombre) }}</h3>
      <ul class="rejilla" :class="{ estante: g.id === 'calzado' }">
        <li v-for="p in g.prendas" :key="p.id">
          <button class="tarjeta" :class="{ apagada: !disponible(p, hoy) }" @click="editando = p">
            <span class="colgada">
              <Percha v-if="g.id !== 'calzado'" :pinzas="g.id === 'abajo'" />
              <IconoPrenda :prenda="p" :tam="88" />
            </span>
            <span class="nombre"><NombrePrenda :prenda="p" /></span>
            <span v-if="!disponible(p, hoy)" class="aviso">{{ vuelve(p) }}</span>
          </button>
        </li>
      </ul>
    </section>

    <QueFalta v-if="prendas.length" :prendas="prendas" />
  </template>
</template>
