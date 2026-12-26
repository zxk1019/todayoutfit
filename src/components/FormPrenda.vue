<script setup>
import { reactive, computed, ref, watch } from 'vue'
import { db, borrar, disponible, pedirPersistencia } from '../db.js'
import { TIPOS, COLORES, SLOTS, PRENDA_NUEVA, formasDe, nombrePrenda } from '../catalogo.js'
import { hoy } from '../dia.js'
import { sumarDias } from '../fechas.js'
import { procesarFoto } from '../fotos.js'
import { planchar, sePlancha, sePlanchaSolo } from '../planchar.js'
import { contarOutfits } from '../recomendar.js'
import { useLive } from '../useLive.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'
import IconoPrenda from './IconoPrenda.vue'

const props = defineProps({ prenda: { type: Object, default: null } })
const emit = defineEmits(['cerrar', 'varias', 'manana'])
const manana = computed(() => sumarDias(hoy.value, 1))

const f = reactive({ ...(props.prenda ?? PRENDA_NUEVA) })

const tiposPorSlot = SLOTS.map(s => ({ ...s, tipos: Object.entries(TIPOS).filter(([, t]) => t.slot === s.id) }))
// Para saber si merece la pena antes de comprarla
const otras = useLive(() => db.prendas.toArray(), [])
const combinaciones = computed(() => contarOutfits(otras.value, f))

// Como es en el muñeco 3D. Cada tipo tiene sus opciones: al cambiarlo, lo que no vale vuelve a lo normal
const formas = computed(() => formasDe(f.tipo))
const conForma = ref(['largo', 'ajuste', 'manga'].some(campo => f[campo]))
watch(() => f.tipo, () => {
  f.manga = 0
  for (const { campo, opciones } of formas.value) if (!opciones.some(([v]) => v === (f[campo] ?? 0))) f[campo] = 0
  if (f.foto) ponerPlancha()
})

const llevaGrosor = computed(() => ['medio', 'abrigo'].includes(TIPOS[f.tipo].slot))

const guardando = ref(false)
async function guardar(otra) {
  if (guardando.value) return // doble toque
  guardando.value = true
  try {
    await trabajo
    await guardarPrenda()
  } finally {
    guardando.value = false
  }
  if (otra) {
    // Deja el tipo puesto para meter rapido varias prendas parecidas
    Object.assign(f, { ...PRENDA_NUEVA, tipo: f.tipo })
  } else {
    emit('cerrar')
  }
}

async function guardarPrenda() {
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
}

const procesando = ref('')
const errorFoto = ref('')

// Quitar sombras y arrugas. planchada: lo que ha elegido el usuario; null, lo que toque segun el tipo
let planchada = props.prenda?.foto ? !!props.prenda.fotoOriginal : null
let trabajo = Promise.resolve() // de una en una
const noSePlancha = ref(false)
function ponerPlancha() {
  trabajo = trabajo.then(async () => {
    const si = sePlancha(f.tipo) && (planchada ?? sePlanchaSolo(f.tipo))
    noSePlancha.value = !(await planchar(f, si))
  }).catch(e => console.error(e))
  return trabajo
}

// campo: 'foto' o 'fotoDetras'
async function cambiarFoto(e, campo) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (!archivo) return
  errorFoto.value = ''
  procesando.value = tr('Preparando la foto...')
  try {
    const piezas = await procesarFoto(archivo, { una: true, progreso: m => { procesando.value = m } })
    // Si salen varios trozos, la prenda es el mas grande
    const mayor = piezas.reduce((a, b) => (b.area > a.area ? b : a))
    f[campo] = mayor.foto
    f[campo + 'Original'] = null
    if (campo === 'foto') planchada = null
    await ponerPlancha()
    if (!props.prenda && campo === 'foto') f.color = mayor.color
  } catch (err) {
    console.error(err)
    errorFoto.value = err.message
  } finally {
    procesando.value = ''
  }
}

function quitarFoto() {
  // sin la de delante, la de detras no sirve
  for (const campo of ['foto', 'fotoOriginal', 'fotoDetras', 'fotoDetrasOriginal']) if (f[campo]) f[campo] = null
  noSePlancha.value = false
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
      <label class="boton" :class="{ desactivado: procesando }" tabindex="0" @keydown.enter="$event.currentTarget.click()">
        <Icono nombre="camara" />{{ tr(f.foto ? 'Cambiar foto' : 'Añadir foto') }}
        <input type="file" accept="image/*" hidden :disabled="!!procesando" @change="cambiarFoto($event, 'foto')" />
      </label>
      <button v-if="f.foto && !procesando" type="button" class="enlace" @click="quitarFoto">{{ tr('Quitar foto') }}</button>
    </div>
    <template v-if="f.foto && sePlancha(f.tipo)">
      <p v-if="noSePlancha" class="nota">{{ tr('Esta tela tiene demasiado dibujo para plancharla: se queda como estaba.') }}</p>
      <label v-else class="opcion">
        <input type="checkbox" :checked="!!f.fotoOriginal" :disabled="!!procesando" @change="planchada = $event.target.checked; ponerPlancha()" />
        {{ tr('Quitar sombras y arrugas') }}
      </label>
    </template>
    <template v-if="f.foto && formas.length">
      <div class="botones foto-botones">
        <IconoPrenda v-if="f.fotoDetras" :prenda="{ ...f, foto: f.fotoDetras }" :tam="64" />
        <label class="boton" :class="{ desactivado: procesando }" tabindex="0" @keydown.enter="$event.currentTarget.click()">
          <Icono nombre="camara" />{{ tr(f.fotoDetras ? 'Cambiar foto por detras' : 'Añadir foto por detras') }}
          <input type="file" accept="image/*" hidden :disabled="!!procesando" @change="cambiarFoto($event, 'fotoDetras')" />
        </label>
        <button v-if="f.fotoDetras && !procesando" type="button" class="enlace" @click="f.fotoDetras = f.fotoDetrasOriginal = null">{{ tr('Quitar foto por detras') }}</button>
      </div>
      <p v-if="!f.fotoDetras" class="nota">{{ tr('Opcional: para que el muñeco 3D lleve la espalda de verdad.') }}</p>
    </template>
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

    <details v-if="formas.length" :open="conForma" @toggle="conForma = $event.target.open">
      <summary>{{ tr('Forma en el muñeco 3D') }}</summary>
      <fieldset v-for="{ campo, nombre, opciones } in formas" :key="campo">
        <legend>{{ tr(nombre) }}</legend>
        <div class="opciones">
          <label v-for="[valor, texto] in opciones" :key="valor" class="opcion">
            <input type="radio" :name="campo" :value="valor" :checked="(f[campo] ?? 0) === valor" @change="f[campo] = valor" /> {{ tr(texto) }}
          </label>
        </div>
      </fieldset>
    </details>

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
      <button type="submit" class="principal" :disabled="!!procesando">{{ tr('Guardar') }}</button>
      <button v-if="!prenda" type="button" :disabled="!!procesando" @click="guardar(true)">{{ tr('Guardar y añadir otra') }}</button>
      <button v-if="prenda" type="button" class="peligro" @click="borrarPrenda">{{ tr('Borrar') }}</button>
    </div>
    </div>
    </div>
  </form>
</template>
