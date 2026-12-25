<script setup>
import { ref, computed, watch } from 'vue'
import { db, borrar, disponible } from '../db.js'
import { useLive } from '../useLive.js'
import { fechaLocal, sumarDias } from '../fechas.js'
import { cargarTiempo, recomendarManana } from '../manana.js'
import { claveOutfit } from '../recomendar.js'
import { iaGuardada, pedirOutfit } from '../ia.js'
import { tr } from '../idioma.js'
import Outfit from './Outfit.vue'
import RopaDelDia from './RopaDelDia.vue'
import Maleta from './Maleta.vue'
import Probador from './Probador.vue'
import Muneco from './Muneco.vue'

const emit = defineEmits(['ir'])
const hoy = fechaLocal()
const ayer = sumarDias(hoy, -1)
const manana = sumarDias(hoy, 1)

const prendas = useLive(() => db.prendas.toArray(), null)
const outfits = useLive(() => db.outfits.toArray(), null)
const valoraciones = useLive(() => db.valoraciones.toArray(), [])
const listaAjustes = useLive(() => db.ajustes.toArray(), null)
const ajustes = computed(() => Object.fromEntries((listaAjustes.value ?? []).map(a => [a.clave, a.valor])))
const porId = computed(() => new Map((prendas.value ?? []).map(p => [p.id, p])))
const buscar = ids => ids.map(id => porId.value.get(id)).filter(Boolean)

// ---------- Hoy y ayer ----------

const outfitDe = fecha => outfits.value.find(o => o.fecha === fecha)

// Si ayer se quedo sin apuntar, se puede hacer hoy (solo si ya usabas la app antes)
const apuntandoAyer = ref(false)
const faltaAyer = computed(() =>
  outfitDe(ayer)?.estado !== 'llevado' && outfits.value.some(o => o.fecha < hoy)
)

// ---------- Mañana: tiempo y recomendacion ----------

const tiempo = ref(null)
const errorTiempo = ref('')

watch(() => ajustes.value.ubicacion, async (u, antes) => {
  if (!u || (antes && u.lat === antes.lat && u.lon === antes.lon)) return
  errorTiempo.value = ''
  try {
    tiempo.value = await cargarTiempo(ajustes.value, manana)
  } catch (e) {
    errorTiempo.value = e.message
  }
})

const haciendoMaleta = ref(false)

const excluir = ref(new Set())
const planManana = computed(() => outfits.value?.find(o => o.fecha === manana))

// ---------- Extra: pedirselo a la IA de cada uno ----------

const ia = iaGuardada()
const peticion = ref('')
const pensando = ref(false)
const errorIA = ref('')
const deIA = ref(null) // { ids, motivo }

// Deja de valer si alguna prenda ya no esta disponible
const outfitIA = computed(() => {
  if (!deIA.value) return null
  const { ids, motivo } = deIA.value
  const elegidas = buscar(ids).filter(p => disponible(p, manana))
  if (elegidas.length < ids.length) return null
  return { prendas: elegidas, extra: null, notas: motivo ? [motivo] : [], clave: claveOutfit(ids) }
})

async function preguntar() {
  errorIA.value = ''
  deIA.value = null
  pensando.value = true
  const ajuste = ajustes.value.ajusteFrio ?? 0
  try {
    deIA.value = await pedirOutfit({
      ia,
      prendas: prendas.value.filter(p => disponible(p, manana)),
      tiempo: { tDia: tiempo.value.tDia + ajuste, tManana: tiempo.value.tManana + ajuste, lluvia: tiempo.value.lluvia },
      usos: outfits.value.filter(o => o.fecha < manana),
      excluir: excluir.value,
      fecha: manana,
      peticion: peticion.value
    })
  } catch (e) {
    errorIA.value = e.message
  }
  pensando.value = false
}

const rec = computed(() => {
  if (!tiempo.value || !prendas.value || !outfits.value || planManana.value) return null
  if (outfitIA.value) return outfitIA.value
  return recomendarManana({
    prendas: prendas.value,
    outfits: outfits.value,
    valoraciones: valoraciones.value,
    ajustes: ajustes.value,
    tiempo: tiempo.value,
    manana,
    excluir: excluir.value
  })
})

// Lo que se esta viendo para mañana: el plan decidido o la recomendacion
const conjunto = computed(() => planManana.value ? buscar(planManana.value.prendaIds) : rec.value?.prendas ?? [])

async function aceptar() {
  const r = rec.value
  const ids = r.prendas.map(p => p.id)
  await db.transaction('rw', db.outfits, db.valoraciones, async () => {
    await db.outfits.add({ fecha: manana, prendaIds: ids, extraId: r.extra?.id ?? null, notas: r.notas, estado: 'plan' })
    await db.valoraciones.add({ prendaIds: ids, valor: 1, fecha: hoy })
  })
  deIA.value = null
}

function descartar(clave) {
  excluir.value = new Set([...excluir.value, clave])
  if (outfitIA.value) preguntar()
}

function otra() {
  descartar(rec.value.clave)
}

async function noMeGusta() {
  const r = rec.value
  descartar(r.clave)
  await db.valoraciones.add({ prendaIds: r.prendas.map(p => p.id), valor: -1, fecha: hoy })
}

async function cambiarPlan() {
  const plan = planManana.value
  excluir.value = new Set([...excluir.value, claveOutfit(plan.prendaIds)])
  await borrar('outfits', plan)
}
</script>

<template>
  <p v-if="prendas === null || outfits === null" class="vacio">{{ tr('Cargando...') }}</p>

  <section v-else-if="!prendas.length" class="bloque vacio">
    <h2>{{ tr('Hola 👋') }}</h2>
    <p>{{ tr('Empieza añadiendo tu ropa. Para cada prenda basta con el tipo y el color.') }}</p>
    <button class="principal" @click="emit('ir', 'armario')">{{ tr('Ir al armario') }}</button>
  </section>

  <Maleta v-else-if="haciendoMaleta" :prendas="prendas" :valoraciones="valoraciones" :ajustes="ajustes" @cerrar="haciendoMaleta = false" />

  <template v-else>
    <section v-if="faltaAyer && !apuntandoAyer" class="bloque fila-titulo">
      <p>{{ tr('Ayer no apuntaste la ropa.') }}</p>
      <button @click="apuntandoAyer = true">{{ tr('Apuntar ayer') }}</button>
    </section>
    <RopaDelDia
      v-if="apuntandoAyer"
      :fecha="ayer"
      :titulo="tr('Ayer')"
      :pregunta="tr('¿Que llevaste ayer y que pusiste en la cesta?')"
      :prendas="prendas"
      :outfit="outfitDe(ayer)"
    />

    <RopaDelDia
      :fecha="hoy"
      :titulo="tr('Lo que llevas')"
      :pregunta="tr('¿Que has llevado hoy y que has puesto en la cesta?')"
      :prendas="prendas"
      :outfit="outfitDe(hoy)"
    />

    <!-- Mañana -->
    <section class="bloque">
      <h2>{{ tr('Mañana') }}</h2>

      <template v-if="listaAjustes !== null && !ajustes.ubicacion">
        <p>{{ tr('Para recomendarte segun el tiempo, elige tu ciudad.') }}</p>
        <button class="principal" @click="emit('ir', 'ajustes')">{{ tr('Elegir ciudad') }}</button>
      </template>
      <p v-else-if="errorTiempo" class="error">{{ errorTiempo }}</p>
      <p v-else-if="!tiempo" class="vacio">{{ tr('Cargando el tiempo...') }}</p>

      <template v-else>
        <p class="tiempo">
          {{ tiempo.icono }} {{ Math.round(tiempo.min) }}° / {{ Math.round(tiempo.max) }}°
          · {{ tr('lluvia {n}%', { n: tiempo.prob }) }} · {{ ajustes.ubicacion.nombre }}
        </p>
        <p class="credito">{{ tr('Datos del tiempo:') }} <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0)</p>

        <template v-if="planManana">
          <Outfit :prendas="buscar(planManana.prendaIds)" :extra="planManana.extraId ? porId.get(planManana.extraId) : null" />
          <ul v-if="planManana.notas?.length" class="notas">
            <li v-for="n in planManana.notas" :key="n">{{ n }}</li>
          </ul>
          <div class="botones">
            <span class="ok">{{ tr('✓ Decidido') }}</span>
            <button class="enlace" @click="cambiarPlan">{{ tr('Cambiar') }}</button>
          </div>
        </template>

        <template v-else-if="rec?.error">
          <p class="error">{{ rec.error }}</p>
          <button v-if="excluir.size" @click="excluir = new Set()">{{ tr('Volver a empezar') }}</button>
          <button v-else @click="emit('ir', 'armario')">{{ tr('Ir al armario') }}</button>
        </template>

        <template v-else-if="rec">
          <Outfit :prendas="rec.prendas" :extra="rec.extra" />
          <ul v-if="rec.notas.length" class="notas">
            <li v-for="n in rec.notas" :key="n">{{ n }}</li>
          </ul>
          <div class="botones">
            <button class="principal" @click="aceptar">{{ tr('👍 Me lo pongo') }}</button>
            <button @click="otra">{{ tr('Otra') }}</button>
            <button @click="noMeGusta">{{ tr('👎 No me gusta') }}</button>
          </div>
        </template>

        <Muneco v-if="conjunto.length" :prendas="conjunto" :cuerpo="ajustes.cuerpo" />
        <Probador v-if="conjunto.length" :key="claveOutfit(conjunto.map(p => p.id))" :prendas="conjunto" />

        <template v-if="ia && !planManana">
          <p v-if="pensando" class="procesando" role="status"><span class="girando" aria-hidden="true"></span>{{ tr('Tu IA esta pensando...') }}</p>
          <form v-else class="buscador pedir-ia" @submit.prevent="preguntar">
            <input v-model="peticion" type="text" maxlength="200" :placeholder="tr('Algo para una cita...')" :aria-label="tr('¿Que plan tienes mañana?')" />
            <button type="submit">{{ tr('✨ Preguntar') }}</button>
          </form>
          <p v-if="errorIA" class="error" role="alert">{{ errorIA }}</p>
        </template>
      </template>
    </section>

    <section class="bloque fila-titulo">
      <p>{{ tr('¿Te vas de viaje?') }}</p>
      <button @click="haciendoMaleta = true">{{ tr('🧳 Preparar maleta') }}</button>
    </section>
  </template>
</template>
