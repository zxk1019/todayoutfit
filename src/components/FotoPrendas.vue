<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { db, setAjuste, pedirPersistencia } from '../db.js'
import { useLive } from '../useLive.js'
import { TIPOS, COLORES, SLOTS } from '../catalogo.js'
import { procesarFoto } from '../fotos.js'
import { planchar, sePlancha, sePlanchaSolo } from '../planchar.js'
import { hayCompartida, recogerCompartida } from '../compartida.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'
import IconoPrenda from './IconoPrenda.vue'

const emit = defineEmits(['cerrar'])

const listaAjustes = useLive(() => db.ajustes.toArray(), [])
const detectar = computed(() => listaAjustes.value.find(a => a.clave === 'detectarTipo')?.valor ?? false)

const estado = ref('inicio') // inicio | procesando | revisar
watch(estado, () => window.scrollTo(0, 0), { flush: 'post' })
const mensaje = ref('')
const error = ref('')
const piezas = ref([]) // { foto, tipo, color, guardar }

const tiposPorSlot = SLOTS.map(s => ({ ...s, tipos: Object.entries(TIPOS).filter(([, t]) => t.slot === s.id) }))
const aGuardar = computed(() => piezas.value.filter(p => p.guardar))
const faltaTipo = computed(() => aGuardar.value.some(p => !p.tipo))

function elegirFoto(e) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (archivo) procesar(archivo)
}

// Pegar una foto copiada (por ejemplo, la del producto en la web de la tienda)
function pegar(e) {
  const archivo = [...e.clipboardData.files].find(f => f.type.startsWith('image/'))
  if (archivo && estado.value === 'inicio') procesar(archivo)
}

onMounted(async () => {
  window.addEventListener('paste', pegar)
  if (!hayCompartida) return
  const foto = await recogerCompartida()
  if (foto) procesar(foto)
})
onUnmounted(() => window.removeEventListener('paste', pegar))

async function procesar(archivo) {
  estado.value = 'procesando'
  error.value = ''
  try {
    const res = await procesarFoto(archivo, { detectar: detectar.value, progreso: m => { mensaje.value = m } })
    piezas.value = res.map(p => ({ ...p, guardar: true }))
    if (detectar.value) for (const p of piezas.value) await ponerPlancha(p)
    estado.value = 'revisar'
  } catch (err) {
    console.error(err)
    error.value = err.message
    estado.value = 'inicio'
  }
}

// Quitar sombras y arrugas. planchada: lo que ha elegido el usuario; si no, lo que toque segun el tipo
let trabajo = Promise.resolve()
function ponerPlancha(p) {
  const si = sePlancha(p.tipo) && (p.planchada ?? sePlanchaSolo(p.tipo))
  trabajo = trabajo.then(async () => { p.noSePlancha = !(await planchar(p, si)) }).catch(e => console.error(e))
  return trabajo
}

const guardando = ref(false)
async function guardar() {
  if (guardando.value) return // doble toque
  guardando.value = true
  try {
    await trabajo
    await guardarPrendas()
  } finally {
    guardando.value = false
  }
  pedirPersistencia()
  emit('cerrar')
}

async function guardarPrendas() {
  const creada = new Date().toISOString()
  await db.prendas.bulkAdd(aGuardar.value.map(p => ({
    nombre: '',
    tipo: p.tipo,
    color: p.color,
    foto: p.foto,
    fotoOriginal: p.fotoOriginal ?? null,
    grosor: 'normal',
    evitaLluvia: false,
    diasSecado: 1,
    cesta: null,
    creada
  })))
}
</script>

<template>
  <section class="bloque estrecho">
    <div class="fila-titulo">
      <h2>{{ tr('Añadir con foto') }}</h2>
      <button type="button" class="enlace" @click="emit('cerrar')">{{ tr('Cancelar') }}</button>
    </div>

    <template v-if="estado === 'inicio'">
      <p>{{ tr('Puedes meter varias prendas con una sola foto:') }}</p>
      <ul class="consejos">
        <li>{{ tr('Extiende la ropa en la cama o en el suelo,') }} <strong>{{ tr('sin que se toquen') }}</strong>.</li>
        <li>{{ tr('Haz la foto desde arriba, con buena luz.') }}</li>
        <li>{{ tr('Mejor un fondo liso que contraste con la ropa.') }}</li>
      </ul>
      <p>
        {{ tr('¿La has comprado por internet? Usa la foto de la tienda en la que salga') }} <strong>{{ tr('solo la prenda') }}</strong>{{ tr(', sin modelo. En el ordenador, copiala y pegala aqui. En Android, con la app instalada, compartela con TODAYOUTFIT.') }}
      </p>
      <p class="nota">{{ tr('La foto se procesa en tu dispositivo y no se sube a ningun sitio. La primera vez se descarga el modelo (unos 40 MB).') }}</p>

      <label class="opcion">
        <input type="checkbox" :checked="detectar" @change="setAjuste('detectarTipo', $event.target.checked)" />
        {{ tr('Detectar el tipo de prenda solo (descarga unos 150 MB mas la primera vez)') }}
      </label>

      <div class="botones">
        <label class="boton principal" tabindex="0" @keydown.enter="$event.currentTarget.click()">
          <Icono nombre="camara" />{{ tr('Hacer o elegir foto') }}
          <input type="file" accept="image/*" hidden @change="elegirFoto" />
        </label>
      </div>
      <p v-if="error" class="error">{{ error }}</p>
    </template>

    <p v-else-if="estado === 'procesando'" class="procesando" role="status">
      <span class="girando" aria-hidden="true"></span>{{ mensaje }}
    </p>

    <template v-else>
      <p>
        {{ piezas.length === 1 ? tr('He encontrado 1 prenda.') : tr('He encontrado {n} prendas.', { n: piezas.length }) }}
        {{ tr(detectar ? 'Revisa el tipo y el color (pueden fallar).' : 'Revisa el tipo y el color.') }}
      </p>
      <ul class="piezas">
        <li v-for="(p, i) in piezas" :key="i" :class="{ apagada: !p.guardar }">
          <IconoPrenda :prenda="{ ...p, tipo: p.tipo || 'camiseta' }" :tam="96" />
          <div class="campos">
            <select v-model="p.tipo" @change="ponerPlancha(p)" :aria-label="tr('Tipo de la prenda {n}', { n: i + 1 })">
              <option value="" disabled>{{ tr('Elige el tipo') }}</option>
              <optgroup v-for="g in tiposPorSlot" :key="g.id" :label="tr(g.nombre)">
                <option v-for="[id, t] in g.tipos" :key="id" :value="id">{{ tr(t.nombre) }}</option>
              </optgroup>
            </select>
            <select v-model="p.color" :aria-label="tr('Color de la prenda {n}', { n: i + 1 })">
              <option v-for="(c, id) in COLORES" :key="id" :value="id">{{ tr(c.nombre) }}</option>
            </select>
            <p v-if="p.noSePlancha" class="nota">{{ tr('Esta tela tiene demasiado dibujo para plancharla: se queda como estaba.') }}</p>
            <label v-else-if="p.tipo && sePlancha(p.tipo)" class="opcion">
              <input type="checkbox" :checked="!!p.fotoOriginal" @change="p.planchada = $event.target.checked; ponerPlancha(p)" /> {{ tr('Quitar sombras y arrugas') }}
            </label>
            <label class="opcion">
              <input v-model="p.guardar" type="checkbox" /> {{ tr('Guardar') }}
            </label>
          </div>
        </li>
      </ul>
      <div class="botones">
        <button class="principal" :disabled="!aGuardar.length || faltaTipo" @click="guardar">
          {{ tr('Guardar {n}', { n: aGuardar.length }) }}
        </button>
        <button @click="estado = 'inicio'">{{ tr('Otra foto') }}</button>
      </div>
      <p v-if="faltaTipo" class="nota">{{ tr('Elige el tipo de cada prenda que vayas a guardar.') }}</p>
    </template>
  </section>
</template>
