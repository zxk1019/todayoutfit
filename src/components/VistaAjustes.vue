<script setup>
import { ref, computed, onMounted } from 'vue'
import { db, setAjuste } from '../db.js'
import { useLive } from '../useLive.js'
import { buscarCiudad } from '../tiempo.js'
import { exportar, importar } from '../backup.js'
import { dropboxDisponible } from '../dropbox.js'
import SeccionDropbox from './SeccionDropbox.vue'
import { avisosSoportados, horaAviso, activarAvisos, quitarAvisos } from '../avisos.js'
import { estado } from '../sincronizar.js'
import { idioma, tr } from '../idioma.js'

const listaAjustes = useLive(() => db.ajustes.toArray(), [])
const ajustes = computed(() => Object.fromEntries(listaAjustes.value.map(a => [a.clave, a.valor])))

// ---------- Ubicacion ----------
const texto = ref('')
const resultados = ref([])
const mensaje = ref('')

async function buscar() {
  mensaje.value = ''
  try {
    resultados.value = await buscarCiudad(texto.value.trim())
    if (!resultados.value.length) mensaje.value = tr('No se ha encontrado ninguna ciudad con ese nombre.')
  } catch (e) {
    mensaje.value = e.message
  }
}

async function elegir({ nombre, lat, lon }) {
  // Copia normal: IndexedDB no puede guardar los objetos reactivos de Vue
  await setAjuste('ubicacion', { nombre, lat, lon })
  resultados.value = []
  texto.value = ''
}

function usarMiUbicacion() {
  mensaje.value = ''
  navigator.geolocation.getCurrentPosition(
    pos => elegir({ nombre: tr('Mi ubicacion'), lat: pos.coords.latitude, lon: pos.coords.longitude }),
    () => { mensaje.value = tr('No se ha podido obtener tu ubicacion. Busca tu ciudad por nombre.') }
  )
}

// Se recarga para que cambien todos los textos
async function cambiarIdioma(nuevo) {
  await setAjuste('idioma', nuevo)
  location.reload()
}

// ---------- Aviso de la noche ----------
const hora = ref(horaAviso())
const cambiandoAviso = ref(false)
const errorAviso = ref('')

async function cambiarAviso(nueva) {
  errorAviso.value = ''
  cambiandoAviso.value = true
  try {
    if (nueva === null) await quitarAvisos()
    else await activarAvisos(nueva)
  } catch (e) {
    errorAviso.value = e.message
  }
  hora.value = horaAviso()
  cambiandoAviso.value = false
}

// ---------- Copia de seguridad ----------
const persistente = ref(null)
const mensajeCopia = ref('')

onMounted(async () => {
  if (navigator.storage?.persisted) persistente.value = await navigator.storage.persisted()
})

async function importarArchivo(e) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (!archivo || !confirm(tr('Esto sustituye toda tu ropa y tu historial por los de la copia. ¿Seguir?'))) return
  try {
    await importar(archivo)
    mensajeCopia.value = tr('Copia cargada.')
  } catch (err) {
    mensajeCopia.value = err.message
  }
}
</script>

<template>
  <section class="bloque">
    <h3>{{ tr('Ubicacion') }}</h3>
    <p v-if="ajustes.ubicacion">{{ tr('Ahora:') }} <strong>{{ ajustes.ubicacion.nombre }}</strong></p>
    <p v-else>{{ tr('Elige tu ciudad para ver el tiempo de mañana.') }}</p>
    <form class="buscador" @submit.prevent="buscar">
      <input v-model="texto" type="search" :placeholder="tr('Nombre de la ciudad')" :aria-label="tr('Nombre de la ciudad')" required />
      <button type="submit">{{ tr('Buscar') }}</button>
    </form>
    <ul v-if="resultados.length" class="resultados">
      <li v-for="c in resultados" :key="c.lat + ',' + c.lon">
        <button class="enlace" @click="elegir(c)">{{ c.nombre }}</button>
      </li>
    </ul>
    <button class="enlace" @click="usarMiUbicacion">{{ tr('📍 Usar mi ubicacion') }}</button>
    <p v-if="mensaje" class="error">{{ mensaje }}</p>
  </section>

  <section class="bloque">
    <h3>{{ tr('¿Eres friolero?') }}</h3>
    <select :value="ajustes.ajusteFrio ?? 0" :aria-label="tr('Sensibilidad al frio')" @change="setAjuste('ajusteFrio', Number($event.target.value))">
      <option :value="-3">{{ tr('Si, siempre tengo frio') }}</option>
      <option :value="0">{{ tr('Normal') }}</option>
      <option :value="3">{{ tr('No, siempre tengo calor') }}</option>
    </select>
  </section>

  <section class="bloque">
    <h3>{{ tr('Aviso de la noche') }}</h3>
    <p class="nota">
      {{ tr('Te digo que ponerte mañana y te pregunto que has puesto en la cesta. El servidor solo guarda la hora, tu zona horaria y la direccion para mandarte el aviso. Tu ropa no le llega.') }}
    </p>
    <p v-if="!avisosSoportados">
      {{ tr('Este navegador no puede recibir avisos. En iPhone, primero instala la app: Compartir → Añadir a pantalla de inicio.') }}
    </p>
    <div v-else-if="hora === null" class="botones">
      <button class="principal" :disabled="cambiandoAviso" @click="cambiarAviso(21)">
        {{ tr(cambiandoAviso ? 'Activando...' : '🔔 Activar a las 21:00') }}
      </button>
    </div>
    <template v-else>
      <select :value="hora" :disabled="cambiandoAviso" :aria-label="tr('Hora del aviso')" @change="cambiarAviso(Number($event.target.value))">
        <option v-for="h in [18, 19, 20, 21, 22, 23]" :key="h" :value="h">{{ tr('Cada dia a las {h}:00', { h }) }}</option>
      </select>
      <button class="enlace" :disabled="cambiandoAviso" @click="cambiarAviso(null)">{{ tr('Desactivar') }}</button>
    </template>
    <p v-if="errorAviso" class="error">{{ errorAviso }}</p>
  </section>

  <section class="bloque">
    <h3>{{ tr('Idioma') }}</h3>
    <select :value="idioma" :aria-label="tr('Idioma')" @change="cambiarIdioma($event.target.value)">
      <option value="es">Español</option>
      <option value="en">English</option>
    </select>
  </section>

  <SeccionDropbox v-if="dropboxDisponible" />

  <section class="bloque">
    <h3>{{ tr('Copia de seguridad') }}</h3>
    <p class="nota">
      {{ estado.conectado
        ? tr('Tu ropa esta en este dispositivo y en tu Dropbox. Lo que borres se borra en los dos sitios: haz una copia de vez en cuando.')
        : tr('Tu ropa solo se guarda en este dispositivo. Si borras los datos del navegador o cambias de movil, la pierdes. Haz una copia de vez en cuando.') }}
    </p>
    <div class="botones">
      <button @click="exportar">{{ tr('Descargar copia') }}</button>
      <label class="boton">
        {{ tr('Cargar copia') }}
        <input type="file" accept="application/json,.json" hidden @change="importarArchivo" />
      </label>
    </div>
    <p v-if="mensajeCopia" class="nota">{{ mensajeCopia }}</p>
    <p v-if="persistente !== null" class="nota">
      {{ persistente
        ? tr('✓ El navegador no borrara tus datos solo.')
        : tr('El navegador podria borrar los datos si le falta espacio. Instalar la app ayuda a evitarlo.') }}
    </p>
  </section>
</template>
