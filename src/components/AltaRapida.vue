<script setup>
import { ref, computed, nextTick } from 'vue'
import { db, borrar, pedirPersistencia } from '../db.js'
import { useLive } from '../useLive.js'
import { TIPOS, COLORES, SLOTS, PRENDA_NUEVA, nombrePrenda } from '../catalogo.js'
import { tr } from '../idioma.js'
import IconoPrenda from './IconoPrenda.vue'
import Percha from './Percha.vue'
import PerchasVacias from './PerchasVacias.vue'

// Meter muchas prendas seguidas: se elige el tipo y cada toque en un color cuelga una.
// Se guardan al momento, asi no se pierde nada si se sale a medias
const emit = defineEmits(['cerrar'])

const prendas = useLive(() => db.prendas.toArray(), [])
const orden = SLOTS.flatMap(s => Object.keys(TIPOS).filter(t => TIPOS[t].slot === s.id))
const tipo = ref(orden[0])
const siguiente = computed(() => orden[orden.indexOf(tipo.value) + 1])

const puestas = ref([]) // ids de las colgadas ahora, la ultima primero
const colgadas = computed(() => puestas.value.map(id => prendas.value.find(p => p.id === id)).filter(Boolean))
const cuantas = (t, c) => prendas.value.filter(p => p.tipo === t && (!c || p.color === c)).length

async function colgar(color) {
  const id = await db.prendas.add({ ...PRENDA_NUEVA, tipo: tipo.value, color, creada: new Date().toISOString() })
  puestas.value.unshift(id)
  if (puestas.value.length === 1) pedirPersistencia()
}

async function descolgar(p) {
  puestas.value = puestas.value.filter(id => id !== p.id)
  await borrar('prendas', p)
}

const tira = ref(null)
async function elegir(t) {
  tipo.value = t
  await nextTick()
  tira.value.querySelector('.elegido').scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' })
}
</script>

<template>
  <section class="bloque alta">
    <div class="fila-titulo">
      <h2>{{ tr('Llenar el armario') }}</h2>
      <button class="principal" @click="emit('cerrar')">{{ tr('Listo') }}</button>
    </div>

    <div class="alta-barra">
      <ul v-if="colgadas.length" class="alta-ropa">
        <li v-for="p in colgadas" :key="p.id">
          <button :aria-label="tr('Quitar {prenda}', { prenda: nombrePrenda(p) })" @click="descolgar(p)">
            <Percha :pinzas="TIPOS[p.tipo].slot === 'abajo'" />
            <IconoPrenda :prenda="p" :tam="54" />
          </button>
        </li>
      </ul>
      <PerchasVacias v-else />
    </div>
    <p class="nota" role="status">{{ colgadas.length ? tr('{n} colgadas. Si te has equivocado, tocala para quitarla.', { n: colgadas.length }) : tr('Cada toque en un color cuelga una prenda. Se guardan solas.') }}</p>

    <div ref="tira" class="alta-tipos">
      <button v-for="t in orden" :key="t" class="chip" :class="{ elegido: t === tipo }" :aria-pressed="t === tipo" @click="elegir(t)">
        <IconoPrenda :prenda="{ tipo: t, color: 'gris' }" :tam="40" aria-hidden="true" />
        <span>{{ tr(TIPOS[t].nombre) }}</span>
        <span v-if="cuantas(t)" class="cuantas">{{ cuantas(t) }}</span>
      </button>
    </div>

    <h3>{{ tr('{tipo}: ¿de que colores?', { tipo: tr(TIPOS[tipo].nombre) }) }}</h3>
    <div class="grupo-chips">
      <button v-for="(c, id) in COLORES" :key="id" class="chip" @click="colgar(id)">
        <IconoPrenda :prenda="{ tipo, color: id }" :tam="54" aria-hidden="true" />
        <span>{{ tr(c.nombre) }}</span>
        <span v-if="cuantas(tipo, id)" class="cuantas">{{ cuantas(tipo, id) }}</span>
      </button>
    </div>

    <div class="botones">
      <button v-if="siguiente" @click="elegir(siguiente)">{{ tr('Siguiente: {tipo}', { tipo: tr(TIPOS[siguiente].nombre) }) }}</button>
    </div>
  </section>
</template>
