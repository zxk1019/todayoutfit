<script setup>
import { reactive, computed } from 'vue'
import { db, pedirPersistencia } from '../db.js'
import { TIPOS, COLORES, SLOTS, nombrePrenda } from '../catalogo.js'
import IconoPrenda from './IconoPrenda.vue'

const props = defineProps({ prenda: { type: Object, default: null } })
const emit = defineEmits(['cerrar'])

const NUEVA = { nombre: '', tipo: 'camiseta', color: 'negro', grosor: 'normal', evitaLluvia: false, diasSecado: 1, cesta: null }
const f = reactive(props.prenda ? { ...props.prenda } : { ...NUEVA })

const tiposPorSlot = SLOTS.map(s => ({ ...s, tipos: Object.entries(TIPOS).filter(([, t]) => t.slot === s.id) }))
const llevaGrosor = computed(() => ['medio', 'abrigo'].includes(TIPOS[f.tipo].slot))

async function guardar(otra) {
  const datos = { ...f, nombre: f.nombre.trim() }
  if (props.prenda) {
    await db.prendas.put(datos)
  } else {
    delete datos.id
    datos.creada = new Date().toISOString()
    await db.prendas.add(datos)
    pedirPersistencia()
  }
  if (otra) {
    // Deja el tipo puesto para meter rapido varias prendas parecidas
    Object.assign(f, { ...NUEVA, tipo: f.tipo })
  } else {
    emit('cerrar')
  }
}

async function borrar() {
  if (!confirm(`Borrar "${nombrePrenda(f)}"?`)) return
  await db.prendas.delete(props.prenda.id)
  emit('cerrar')
}
</script>

<template>
  <form class="bloque form" @submit.prevent="guardar(false)">
    <div class="fila-titulo">
      <h2>{{ prenda ? 'Editar prenda' : 'Nueva prenda' }}</h2>
      <button type="button" class="enlace" @click="emit('cerrar')">Cancelar</button>
    </div>

    <div class="vista-previa">
      <IconoPrenda :prenda="f" :tam="96" />
      <span>{{ nombrePrenda(f) }}</span>
    </div>

    <label>
      Tipo
      <select v-model="f.tipo">
        <optgroup v-for="g in tiposPorSlot" :key="g.id" :label="g.nombre">
          <option v-for="[id, t] in g.tipos" :key="id" :value="id">{{ t.nombre }}</option>
        </optgroup>
      </select>
    </label>

    <fieldset>
      <legend>Color</legend>
      <div class="colores">
        <button
          v-for="(c, id) in COLORES"
          :key="id"
          type="button"
          class="color"
          :class="{ elegido: f.color === id }"
          :style="{ background: c.hex }"
          :title="c.nombre"
          :aria-label="c.nombre"
          :aria-pressed="f.color === id"
          @click="f.color = id"
        />
      </div>
    </fieldset>

    <label>
      Nombre (opcional)
      <input v-model="f.nombre" type="text" :placeholder="nombrePrenda({ ...f, nombre: '' })" />
    </label>

    <fieldset v-if="llevaGrosor">
      <legend>Grosor</legend>
      <div class="opciones">
        <label v-for="g in ['fina', 'normal', 'gruesa']" :key="g" class="opcion">
          <input v-model="f.grosor" type="radio" :value="g" /> {{ g[0].toUpperCase() + g.slice(1) }}
        </label>
      </div>
    </fieldset>

    <label class="opcion">
      <input v-model="f.evitaLluvia" type="checkbox" />
      No ponerla si llueve (zapatillas blancas, ante...)
    </label>

    <label>
      Despues de lavarla, vuelve a estar lista en
      <select v-model.number="f.diasSecado">
        <option :value="1">1 dia</option>
        <option :value="2">2 dias (tarda en secarse)</option>
      </select>
    </label>

    <div class="botones">
      <button type="submit" class="principal">Guardar</button>
      <button v-if="!prenda" type="button" @click="guardar(true)">Guardar y añadir otra</button>
      <button v-if="prenda" type="button" class="peligro" @click="borrar">Borrar</button>
    </div>
  </form>
</template>
