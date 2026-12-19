<script setup>
import { ref, computed, watch } from 'vue'
import { db, setAjuste, disponible } from '../db.js'
import { useLive } from '../useLive.js'
import { fechaLocal, sumarDias } from '../fechas.js'
import { obtenerTiempo } from '../tiempo.js'
import { recomendar, claveOutfit } from '../recomendar.js'
import { TIPOS, SLOTS, nombrePrenda } from '../catalogo.js'
import Outfit from './Outfit.vue'
import IconoPrenda from './IconoPrenda.vue'

const emit = defineEmits(['ir'])
const hoy = fechaLocal()
const manana = sumarDias(hoy, 1)

const prendas = useLive(() => db.prendas.toArray(), null)
const outfits = useLive(() => db.outfits.toArray(), [])
const valoraciones = useLive(() => db.valoraciones.toArray(), [])
const listaAjustes = useLive(() => db.ajustes.toArray(), null)
const ajustes = computed(() => Object.fromEntries((listaAjustes.value ?? []).map(a => [a.clave, a.valor])))
const porId = computed(() => new Map((prendas.value ?? []).map(p => [p.id, p])))
const buscar = ids => ids.map(id => porId.value.get(id)).filter(Boolean)

// ---------- Hoy: que has llevado y que va a la cesta ----------

const outfitHoy = computed(() => outfits.value.find(o => o.fecha === hoy))
const editandoHoy = ref(false)
const seleccion = ref(new Set())
const cesta = ref(new Set())
const listaAbierta = ref(false)
const mostrarEditor = computed(() => editandoHoy.value || outfitHoy.value?.estado !== 'llevado')
const seleccionadas = computed(() => buscar([...seleccion.value]))
const grupos = computed(() =>
  SLOTS
    .map(s => ({ ...s, prendas: (prendas.value ?? []).filter(p => TIPOS[p.tipo].slot === s.id) }))
    .filter(g => g.prendas.length)
)

// Por defecto a la cesta va lo de arriba; chaquetas, pantalones y zapatos no
const vaALaCesta = p => ['arriba', 'completo'].includes(TIPOS[p.tipo].slot)

function cargarHoy() {
  const o = outfitHoy.value
  const ids = o ? [...o.prendaIds, ...(o.extraId ? [o.extraId] : [])] : []
  seleccion.value = new Set(ids.filter(id => porId.value.has(id)))
  cesta.value = new Set(buscar([...seleccion.value])
    .filter(p => (o?.estado === 'llevado' ? p.cesta === hoy : vaALaCesta(p)))
    .map(p => p.id))
  // Si no hay nada elegido, la lista de prendas sale abierta
  listaAbierta.value = !seleccion.value.size
}

// Rellena la lista de hoy una sola vez, cuando ya se han cargado los datos
let hoyCargado = false
watch([prendas, outfitHoy], () => {
  if (hoyCargado || prendas.value === null) return
  hoyCargado = true
  cargarHoy()
}, { immediate: true })

function editarHoy() {
  cargarHoy()
  editandoHoy.value = true
}

function cambiarSeleccion(p) {
  if (seleccion.value.has(p.id)) {
    seleccion.value.delete(p.id)
    cesta.value.delete(p.id)
  } else {
    seleccion.value.add(p.id)
    if (vaALaCesta(p)) cesta.value.add(p.id)
  }
}

function cambiarCesta(id) {
  if (cesta.value.has(id)) cesta.value.delete(id)
  else cesta.value.add(id)
}

async function guardarHoy() {
  const ids = [...seleccion.value]
  await db.transaction('rw', db.outfits, db.prendas, async () => {
    const existente = await db.outfits.where('fecha').equals(hoy).first()
    const datos = { fecha: hoy, prendaIds: ids, extraId: null, notas: existente?.notas ?? [], estado: 'llevado' }
    if (existente) await db.outfits.update(existente.id, datos)
    else await db.outfits.add(datos)
    for (const p of prendas.value) {
      const enCesta = cesta.value.has(p.id)
      if (enCesta && p.cesta !== hoy) await db.prendas.update(p.id, { cesta: hoy })
      if (!enCesta && p.cesta === hoy) await db.prendas.update(p.id, { cesta: null })
    }
  })
  editandoHoy.value = false
}

// ---------- Mañana: tiempo y recomendacion ----------

const tiempo = ref(null)
const errorTiempo = ref('')

watch(() => ajustes.value.ubicacion, async (u, antes) => {
  if (!u || (antes && u.lat === antes.lat && u.lon === antes.lon)) return
  errorTiempo.value = ''
  try {
    tiempo.value = await obtenerTiempo(u, manana)
    await setAjuste('cacheTiempo', { ...tiempo.value, lat: u.lat, lon: u.lon })
  } catch {
    // Sin conexion: usa el ultimo tiempo guardado si es de mañana y del mismo sitio
    const c = ajustes.value.cacheTiempo
    if (c && c.fecha === manana && c.lat === u.lat && c.lon === u.lon) tiempo.value = c
    else errorTiempo.value = 'No se ha podido cargar el tiempo. Revisa la conexion.'
  }
})

const excluir = ref(new Set())
const planManana = computed(() => outfits.value.find(o => o.fecha === manana))

const rec = computed(() => {
  if (!tiempo.value || !prendas.value || planManana.value) return null
  const ajuste = ajustes.value.ajusteFrio ?? 0
  return recomendar({
    prendas: prendas.value.filter(p => disponible(p, manana)),
    tiempo: { tDia: tiempo.value.tDia + ajuste, tManana: tiempo.value.tManana + ajuste, lluvia: tiempo.value.lluvia },
    usos: outfits.value.filter(o => o.fecha < manana),
    valoraciones: valoraciones.value,
    excluir: excluir.value,
    fecha: manana
  })
})

async function aceptar() {
  const r = rec.value
  const ids = r.prendas.map(p => p.id)
  await db.transaction('rw', db.outfits, db.valoraciones, async () => {
    await db.outfits.add({ fecha: manana, prendaIds: ids, extraId: r.extra?.id ?? null, notas: r.notas, estado: 'plan' })
    await db.valoraciones.add({ prendaIds: ids, valor: 1, fecha: hoy })
  })
}

function otra() {
  excluir.value = new Set([...excluir.value, rec.value.clave])
}

async function noMeGusta() {
  const r = rec.value
  excluir.value = new Set([...excluir.value, r.clave])
  await db.valoraciones.add({ prendaIds: r.prendas.map(p => p.id), valor: -1, fecha: hoy })
}

async function cambiarPlan() {
  const plan = planManana.value
  excluir.value = new Set([...excluir.value, claveOutfit(plan.prendaIds)])
  await db.outfits.delete(plan.id)
}
</script>

<template>
  <p v-if="prendas === null" class="vacio">Cargando...</p>

  <section v-else-if="!prendas.length" class="bloque vacio">
    <h2>Hola 👋</h2>
    <p>Empieza añadiendo tu ropa. Para cada prenda basta con el tipo y el color.</p>
    <button class="principal" @click="emit('ir', 'armario')">Ir al armario</button>
  </section>

  <template v-else>
    <!-- Hoy -->
    <section class="bloque">
      <div class="fila-titulo">
        <h2>Hoy</h2>
        <button v-if="!mostrarEditor" class="enlace" @click="editarHoy">Editar</button>
      </div>

      <template v-if="!mostrarEditor">
        <Outfit :prendas="buscar(outfitHoy.prendaIds)" />
        <p class="nota">🧺 A la cesta: {{ buscar(outfitHoy.prendaIds).filter(p => p.cesta === hoy).map(nombrePrenda).join(', ') || 'nada' }}</p>
      </template>

      <template v-else>
        <p class="pregunta">¿Que has llevado hoy y que has puesto en la cesta?</p>
        <ul v-if="seleccionadas.length" class="lista-cesta">
          <li v-for="p in seleccionadas" :key="p.id">
            <IconoPrenda :prenda="p" :tam="40" />
            <span class="nombre">{{ nombrePrenda(p) }}</span>
            <label class="opcion">
              <input type="checkbox" :checked="cesta.has(p.id)" @change="cambiarCesta(p.id)" /> 🧺 Cesta
            </label>
          </li>
        </ul>

        <details :open="listaAbierta" @toggle="listaAbierta = $event.target.open">
          <summary>{{ seleccionadas.length ? 'Cambiar prendas' : 'Elige lo que llevas hoy' }}</summary>
          <div v-for="g in grupos" :key="g.id" class="grupo-chips">
            <h4>{{ g.nombre }}</h4>
            <button
              v-for="p in g.prendas"
              :key="p.id"
              type="button"
              class="chip"
              :class="{ elegido: seleccion.has(p.id) }"
              :aria-pressed="seleccion.has(p.id)"
              @click="cambiarSeleccion(p)"
            >
              <IconoPrenda :prenda="p" :tam="28" />
              {{ nombrePrenda(p) }}
            </button>
          </div>
        </details>

        <div class="botones">
          <button class="principal" :disabled="!seleccionadas.length" @click="guardarHoy">Guardar</button>
          <button v-if="editandoHoy" class="enlace" @click="editandoHoy = false">Cancelar</button>
        </div>
      </template>
    </section>

    <!-- Mañana -->
    <section class="bloque">
      <h2>Mañana</h2>

      <template v-if="listaAjustes !== null && !ajustes.ubicacion">
        <p>Para recomendarte segun el tiempo, elige tu ciudad.</p>
        <button class="principal" @click="emit('ir', 'ajustes')">Elegir ciudad</button>
      </template>
      <p v-else-if="errorTiempo" class="error">{{ errorTiempo }}</p>
      <p v-else-if="!tiempo" class="vacio">Cargando el tiempo...</p>

      <template v-else>
        <p class="tiempo">
          {{ tiempo.icono }} {{ Math.round(tiempo.min) }}° / {{ Math.round(tiempo.max) }}°
          · lluvia {{ tiempo.prob }}% · {{ ajustes.ubicacion.nombre }}
        </p>

        <template v-if="planManana">
          <Outfit :prendas="buscar(planManana.prendaIds)" :extra="planManana.extraId ? porId.get(planManana.extraId) : null" />
          <ul v-if="planManana.notas?.length" class="notas">
            <li v-for="n in planManana.notas" :key="n">{{ n }}</li>
          </ul>
          <div class="botones">
            <span class="ok">✓ Decidido</span>
            <button class="enlace" @click="cambiarPlan">Cambiar</button>
          </div>
        </template>

        <template v-else-if="rec?.error">
          <p class="error">{{ rec.error }}</p>
          <button v-if="excluir.size" @click="excluir = new Set()">Volver a empezar</button>
        </template>

        <template v-else-if="rec">
          <Outfit :prendas="rec.prendas" :extra="rec.extra" />
          <ul v-if="rec.notas.length" class="notas">
            <li v-for="n in rec.notas" :key="n">{{ n }}</li>
          </ul>
          <div class="botones">
            <button class="principal" @click="aceptar">👍 Me lo pongo</button>
            <button @click="otra">Otra</button>
            <button @click="noMeGusta">👎 No me gusta</button>
          </div>
        </template>
      </template>
    </section>
  </template>
</template>
