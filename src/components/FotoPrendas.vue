<script setup>
import { ref, computed } from 'vue'
import { db, setAjuste, pedirPersistencia } from '../db.js'
import { useLive } from '../useLive.js'
import { TIPOS, COLORES, SLOTS } from '../catalogo.js'
import { procesarFoto } from '../fotos.js'
import IconoPrenda from './IconoPrenda.vue'

const emit = defineEmits(['cerrar'])

const listaAjustes = useLive(() => db.ajustes.toArray(), [])
const detectar = computed(() => listaAjustes.value.find(a => a.clave === 'detectarTipo')?.valor ?? false)

const estado = ref('inicio') // inicio | procesando | revisar
const mensaje = ref('')
const error = ref('')
const piezas = ref([]) // { foto, tipo, color, guardar }

const tiposPorSlot = SLOTS.map(s => ({ ...s, tipos: Object.entries(TIPOS).filter(([, t]) => t.slot === s.id) }))
const aGuardar = computed(() => piezas.value.filter(p => p.guardar))
const faltaTipo = computed(() => aGuardar.value.some(p => !p.tipo))

async function elegirFoto(e) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (!archivo) return
  estado.value = 'procesando'
  error.value = ''
  try {
    const res = await procesarFoto(archivo, { detectar: detectar.value, progreso: m => { mensaje.value = m } })
    piezas.value = res.map(p => ({ ...p, guardar: true }))
    estado.value = 'revisar'
  } catch (err) {
    console.error(err)
    error.value = err.message || 'No se ha podido procesar la foto.'
    estado.value = 'inicio'
  }
}

async function guardar() {
  const creada = new Date().toISOString()
  await db.prendas.bulkAdd(aGuardar.value.map(p => ({
    nombre: '',
    tipo: p.tipo,
    color: p.color,
    foto: p.foto,
    grosor: 'normal',
    evitaLluvia: false,
    diasSecado: 1,
    cesta: null,
    creada
  })))
  pedirPersistencia()
  emit('cerrar')
}
</script>

<template>
  <section class="bloque">
    <div class="fila-titulo">
      <h2>Añadir con foto</h2>
      <button type="button" class="enlace" @click="emit('cerrar')">Cancelar</button>
    </div>

    <template v-if="estado === 'inicio'">
      <p>Puedes meter varias prendas con una sola foto:</p>
      <ul class="consejos">
        <li>Extiende la ropa en la cama o en el suelo, <strong>sin que se toquen</strong>.</li>
        <li>Haz la foto desde arriba, con buena luz.</li>
        <li>Mejor un fondo liso que contraste con la ropa.</li>
      </ul>
      <p class="nota">La foto se procesa en tu dispositivo y no se sube a ningun sitio. La primera vez se descarga el modelo (unos 40 MB).</p>

      <label class="opcion">
        <input type="checkbox" :checked="detectar" @change="setAjuste('detectarTipo', $event.target.checked)" />
        Detectar el tipo de prenda solo (descarga unos 150 MB mas la primera vez)
      </label>

      <div class="botones">
        <label class="boton principal">
          📷 Hacer o elegir foto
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
        He encontrado {{ piezas.length }} {{ piezas.length === 1 ? 'prenda' : 'prendas' }}.
        Revisa el tipo y el color{{ detectar ? ' (pueden fallar)' : '' }}.
      </p>
      <ul class="piezas">
        <li v-for="(p, i) in piezas" :key="i" :class="{ apagada: !p.guardar }">
          <IconoPrenda :prenda="{ ...p, tipo: p.tipo || 'camiseta' }" :tam="96" />
          <div class="campos">
            <select v-model="p.tipo" :aria-label="`Tipo de la prenda ${i + 1}`">
              <option value="" disabled>Elige el tipo</option>
              <optgroup v-for="g in tiposPorSlot" :key="g.id" :label="g.nombre">
                <option v-for="[id, t] in g.tipos" :key="id" :value="id">{{ t.nombre }}</option>
              </optgroup>
            </select>
            <select v-model="p.color" :aria-label="`Color de la prenda ${i + 1}`">
              <option v-for="(c, id) in COLORES" :key="id" :value="id">{{ c.nombre }}</option>
            </select>
            <label class="opcion">
              <input v-model="p.guardar" type="checkbox" /> Guardar
            </label>
          </div>
        </li>
      </ul>
      <div class="botones">
        <button class="principal" :disabled="!aGuardar.length || faltaTipo" @click="guardar">
          Guardar {{ aGuardar.length }}
        </button>
        <button @click="estado = 'inicio'">Otra foto</button>
      </div>
      <p v-if="faltaTipo" class="nota">Elige el tipo de cada prenda que vayas a guardar.</p>
    </template>
  </section>
</template>
