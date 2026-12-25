<script setup>
import { reactive, computed, ref } from 'vue'
import { db, borrar, disponible, pedirPersistencia } from '../db.js'
import { TIPOS, COLORES, SLOTS, PRENDA_NUEVA, nombrePrenda } from '../catalogo.js'
import { fechaLocal, sumarDias } from '../fechas.js'
import { procesarFoto } from '../fotos.js'
import { contarOutfits } from '../recomendar.js'
import { useLive } from '../useLive.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'
import IconoPrenda from './IconoPrenda.vue'

const props = defineProps({ prenda: { type: Object, default: null } })
const emit = defineEmits(['cerrar', 'varias', 'manana'])
const manana = sumarDias(fechaLocal(), 1)

const f = reactive({ ...(props.prenda ?? PRENDA_NUEVA) })

const tiposPorSlot = SLOTS.map(s => ({ ...s, tipos: Object.entries(TIPOS).filter(([, t]) => t.slot === s.id) }))
// Para saber si merece la pena antes de comprarla
const otras = useLive(() => db.prendas.toArray(), [])
const combinaciones = computed(() => contarOutfits(otras.value, f))

const llevaGrosor = computed(() => ['medio', 'abrigo'].includes(TIPOS[f.tipo].slot))

async function guardar(otra) {
  const datos = { ...f, nombre: f.nombre.trim(), precio: f.precio || null }
  if (props.prenda) {
    // Solo lo que ha cambiado: lo demas puede haber llegado de otro dispositivo mientras editabas
    const cambios = Object.fromEntries(Object.entries(datos).filter(([k, v]) => v !== props.prenda[k]))
    await db.prendas.update(props.prenda.id, cambios)
  } else {
    delete datos.id
    datos.creada = new Date().toISOString()
    await db.prendas.add(datos)
    pedirPersistencia()
  }
  if (otra) {
    // Deja el tipo puesto para meter rapido varias prendas parecidas
    Object.assign(f, { ...PRENDA_NUEVA, tipo: f.tipo })
  } else {
    emit('cerrar')
  }
}

const procesando = ref('')
const errorFoto = ref('')

async function cambiarFoto(e) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (!archivo) return
  errorFoto.value = ''
  procesando.value = tr('Preparando la foto...')
  try {
    const piezas = await procesarFoto(archivo, { progreso: m => { procesando.value = m } })
    // Si salen varios trozos, la prenda es el mas grande
    const mayor = piezas.reduce((a, b) => (b.area > a.area ? b : a))
    f.foto = mayor.foto
    if (!props.prenda) f.color = mayor.color
  } catch (err) {
    console.error(err)
    errorFoto.value = err.message || tr('No se ha podido procesar la foto.')
  } finally {
    procesando.value = ''
  }
}

async function borrarPrenda() {
  if (!confirm(tr('Borrar "{nombre}"?', { nombre: nombrePrenda(f) }))) return
  await borrar('prendas', props.prenda)
  emit('cerrar')
}
</script>

<template>
  <form class="bloque form" @submit.prevent="guardar(false)">
    <div class="fila-titulo">
      <h2>{{ tr(prenda ? 'Editar prenda' : 'Nueva prenda') }}</h2>
      <button type="button" class="enlace" @click="emit('cerrar')">{{ tr('Cancelar') }}</button>
    </div>

    <button v-if="!prenda" type="button" @click="emit('varias')"><Icono nombre="percha" />{{ tr('Añadir muchas de golpe') }}</button>
    <button v-else-if="disponible(prenda, manana)" type="button" @click="emit('manana', prenda)"><Icono nombre="fijar" />{{ tr('Ponermela mañana') }}</button>

    <div class="ficha">
    <div class="ficha-vista">
    <div class="vista-previa">
      <IconoPrenda :prenda="f" :tam="96" />
      <span>{{ nombrePrenda(f) }}</span>
    </div>

    <p v-if="!prenda && otras.length" class="nota">
      {{ combinaciones === 1 ? tr('Se combina de 1 forma con tu ropa.') : tr('Se combina de {n} formas con tu ropa.', { n: combinaciones }) }}
      {{ tr('¿Aun no la has comprado? Elige el tipo y el color, miralo y no la guardes.') }}
    </p>

    <div class="botones foto-botones">
      <label class="boton" :class="{ desactivado: procesando }">
        <Icono nombre="camara" />{{ tr(f.foto ? 'Cambiar foto' : 'Añadir foto') }}
        <input type="file" accept="image/*" hidden :disabled="!!procesando" @change="cambiarFoto" />
      </label>
      <button v-if="f.foto && !procesando" type="button" class="enlace" @click="f.foto = null">{{ tr('Quitar foto') }}</button>
    </div>
    <p v-if="procesando" class="procesando" role="status"><span class="girando" aria-hidden="true"></span>{{ procesando }}</p>
    <p v-if="errorFoto" class="error">{{ errorFoto }}</p>
    </div>

    <div>

    <label>
      {{ tr('Tipo') }}
      <select v-model="f.tipo">
        <optgroup v-for="g in tiposPorSlot" :key="g.id" :label="tr(g.nombre)">
          <option v-for="[id, t] in g.tipos" :key="id" :value="id">{{ tr(t.nombre) }}</option>
        </optgroup>
      </select>
    </label>

    <fieldset>
      <legend>{{ tr('Color') }}</legend>
      <div class="colores">
        <button
          v-for="(c, id) in COLORES"
          :key="id"
          type="button"
          class="color"
          :class="{ elegido: f.color === id }"
          :style="{ background: c.hex }"
          :title="tr(c.nombre)"
          :aria-label="tr(c.nombre)"
          :aria-pressed="f.color === id"
          @click="f.color = id"
        />
      </div>
    </fieldset>

    <label>
      {{ tr('Nombre (opcional)') }}
      <input v-model="f.nombre" type="text" :placeholder="nombrePrenda({ ...f, nombre: '' })" />
    </label>

    <label>
      {{ tr('Precio (opcional)') }}
      <input v-model.number="f.precio" type="number" min="0" step="0.01" inputmode="decimal" />
    </label>

    <fieldset v-if="llevaGrosor">
      <legend>{{ tr('Grosor') }}</legend>
      <div class="opciones">
        <label v-for="g in ['fina', 'normal', 'gruesa']" :key="g" class="opcion">
          <input v-model="f.grosor" type="radio" :value="g" /> {{ tr(g[0].toUpperCase() + g.slice(1)) }}
        </label>
      </div>
    </fieldset>

    <label class="opcion">
      <input v-model="f.evitaLluvia" type="checkbox" />
      {{ tr('No ponerla si llueve (zapatillas blancas, ante...)') }}
    </label>

    <label>
      {{ tr('Despues de lavarla, vuelve a estar lista en') }}
      <select v-model.number="f.diasSecado">
        <option :value="1">{{ tr('1 dia') }}</option>
        <option :value="2">{{ tr('2 dias (tarda en secarse)') }}</option>
      </select>
    </label>

    <div class="botones">
      <button type="submit" class="principal">{{ tr('Guardar') }}</button>
      <button v-if="!prenda" type="button" @click="guardar(true)">{{ tr('Guardar y añadir otra') }}</button>
      <button v-if="prenda" type="button" class="peligro" @click="borrarPrenda">{{ tr('Borrar') }}</button>
    </div>
    </div>
    </div>
  </form>
</template>
