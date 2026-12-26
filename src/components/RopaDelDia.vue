<script setup>
import { ref, computed, watch } from 'vue'
import { db } from '../db.js'
import { TIPOS, SLOTS, nombrePrenda } from '../catalogo.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'
import Outfit from './Outfit.vue'
import FotoDia from './FotoDia.vue'
import IconoPrenda from './IconoPrenda.vue'
import NombrePrenda from './NombrePrenda.vue'

// Que has llevado un dia (hoy o ayer) y que ha ido a la cesta
const props = defineProps({
  fecha: { type: String, required: true },
  titulo: { type: String, required: true },
  pregunta: { type: String, required: true },
  prendas: { type: Array, required: true },
  outfit: { type: Object, default: undefined }
})

const porId = computed(() => new Map(props.prendas.map(p => [p.id, p])))
const buscar = ids => ids.map(id => porId.value.get(id)).filter(Boolean)

const editando = ref(false)
const seleccion = ref(new Set())
const cesta = ref(new Set())
const listaAbierta = ref(false)
const mostrarEditor = computed(() => editando.value || props.outfit?.estado !== 'llevado')
const seleccionadas = computed(() => buscar([...seleccion.value]))
const grupos = computed(() =>
  SLOTS
    .map(s => ({ ...s, prendas: props.prendas.filter(p => TIPOS[p.tipo].slot === s.id) }))
    .filter(g => g.prendas.length)
)

// Por defecto a la cesta va lo de arriba; chaquetas, pantalones y zapatos no
const vaALaCesta = p => ['arriba', 'completo'].includes(TIPOS[p.tipo].slot)

const delOutfit = o => (o ? [...o.prendaIds, o.extraId].filter(id => porId.value.has(id)) : [])

function cargar() {
  const o = props.outfit
  seleccion.value = new Set(delOutfit(o))
  cesta.value = new Set(buscar([...seleccion.value])
    .filter(p => (o?.estado === 'llevado' ? p.cesta === props.fecha : vaALaCesta(p)))
    .map(p => p.id))
  // Si no hay nada elegido, la lista de prendas sale abierta
  listaAbierta.value = !seleccion.value.size
}

cargar()

// El plan puede llegar de otro dispositivo con la app ya abierta: se pone si aun no has tocado nada
let tocado = false
watch(() => delOutfit(props.outfit).join(), () => { if (!tocado && !editando.value) cargar() })

function editar() {
  cargar()
  editando.value = true
}

function cambiarSeleccion(p) {
  tocado = true
  if (seleccion.value.has(p.id)) {
    seleccion.value.delete(p.id)
    cesta.value.delete(p.id)
  } else {
    seleccion.value.add(p.id)
    if (vaALaCesta(p)) cesta.value.add(p.id)
  }
}

function cambiarCesta(id) {
  tocado = true
  if (cesta.value.has(id)) cesta.value.delete(id)
  else cesta.value.add(id)
}

async function guardar() {
  const { fecha } = props
  const ids = [...seleccion.value]
  await db.transaction('rw', db.outfits, db.prendas, async () => {
    const existente = await db.outfits.where('fecha').equals(fecha).first()
    const datos = { fecha, prendaIds: ids, extraId: null, notas: existente?.notas ?? [], estado: 'llevado' }
    if (existente) await db.outfits.update(existente.id, datos)
    else await db.outfits.add(datos)
    for (const p of props.prendas) {
      const enCesta = cesta.value.has(p.id)
      // Si ya esta en la cesta desde un dia posterior, se queda con ese
      if (enCesta && !(p.cesta >= fecha)) await db.prendas.update(p.id, { cesta: fecha })
      if (!enCesta && p.cesta === fecha) await db.prendas.update(p.id, { cesta: null })
    }
  })
  editando.value = false
}
</script>

<template>
  <section class="bloque">
    <div class="fila-titulo">
      <h2>{{ titulo }}</h2>
      <button v-if="!mostrarEditor" class="enlace" @click="editar">{{ tr('Editar') }}</button>
    </div>

    <template v-if="!mostrarEditor">
      <Outfit :prendas="buscar(outfit.prendaIds)" />
      <p class="nota con-icono"><Icono nombre="cesta" />{{ tr('A la cesta: {ropa}', { ropa: buscar(outfit.prendaIds).filter(p => p.cesta === fecha).map(nombrePrenda).join(', ') || tr('nada') }) }}</p>
      <FotoDia :outfit="outfit" />
    </template>

    <template v-else>
      <p class="pregunta">{{ pregunta }}</p>
      <ul v-if="seleccionadas.length" class="lista-cesta">
        <li v-for="p in seleccionadas" :key="p.id">
          <IconoPrenda :prenda="p" :tam="44" />
          <span class="nombre">{{ nombrePrenda(p) }}</span>
          <label class="opcion">
            <input type="checkbox" :checked="cesta.has(p.id)" @change="cambiarCesta(p.id)" /> {{ tr('Cesta') }}
          </label>
        </li>
      </ul>

      <details :open="listaAbierta" @toggle="listaAbierta = $event.target.open">
        <summary>{{ tr(seleccionadas.length ? 'Cambiar prendas' : 'Elegir prendas') }}</summary>
        <div v-for="g in grupos" :key="g.id" class="grupo-chips">
          <h4>{{ tr(g.nombre) }}</h4>
          <button
            v-for="p in g.prendas"
            :key="p.id"
            type="button"
            class="chip"
            :class="{ elegido: seleccion.has(p.id) }"
            :aria-pressed="seleccion.has(p.id)"
            @click="cambiarSeleccion(p)"
          >
            <IconoPrenda :prenda="p" :tam="46" />
            <span><NombrePrenda :prenda="p" /></span>
          </button>
        </div>
      </details>

      <div class="botones">
        <button class="principal" :disabled="!seleccionadas.length" @click="guardar">{{ tr('Guardar') }}</button>
        <button v-if="editando" class="enlace" @click="editando = false">{{ tr('Cancelar') }}</button>
      </div>
    </template>
  </section>
</template>
