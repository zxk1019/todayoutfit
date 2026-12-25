<script setup>
import { ref, computed } from 'vue'
import { db, setAjuste } from '../db.js'
import { obtenerClima } from '../tiempo.js'
import { queFalta } from '../falta.js'
import { tr } from '../idioma.js'
import IconoPrenda from './IconoPrenda.vue'
import NombrePrenda from './NombrePrenda.vue'

const props = defineProps({ prendas: { type: Array, required: true } })

const ciudad = ref('')
const dias = ref(null)
const cargando = ref(false)
const error = ref('')

async function calcular() {
  error.value = ''
  cargando.value = true
  try {
    const lista = await db.ajustes.toArray()
    const { ubicacion: u, clima, ajusteFrio = 0 } = Object.fromEntries(lista.map(a => [a.clave, a.valor]))
    if (!u) throw new Error(tr('Primero elige tu ciudad en Ajustes.'))
    let del = clima?.lat === u.lat && clima.lon === u.lon ? clima.dias : null
    if (!del) {
      del = await obtenerClima(u).catch(() => { throw new Error(tr('No se ha podido cargar el tiempo. Revisa la conexion.')) })
      await setAjuste('clima', { lat: u.lat, lon: u.lon, dias: del })
    }
    ciudad.value = u.nombre.split(',')[0]
    dias.value = del.map(d => ({ ...d, tDia: d.tDia + ajusteFrio, tManana: d.tManana + ajusteFrio }))
  } catch (e) {
    error.value = e.message
  }
  cargando.value = false
}

const r = computed(() => dias.value && queFalta(props.prendas, dias.value))
const cortos = computed(() => r.value.franjas.reduce((s, f) => s + f.cortos, 0))
const mayor = computed(() => Math.max(...r.value.franjas.map(f => f.dias)))
</script>

<template>
  <section class="bloque falta">
    <h2>{{ tr('¿Que te falta?') }}</h2>
    <template v-if="!r">
      <p class="nota">{{ tr('Compara tu ropa con el tiempo de todo un año en tu ciudad y te dice que prenda te daria mas outfits. A veces la respuesta es ninguna.') }}</p>
      <button class="principal" :disabled="cargando" @click="calcular">{{ tr(cargando ? 'Calculando...' : 'Calcularlo') }}</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </template>

    <template v-else>
      <p class="falta-frase">{{ cortos
        ? tr('En {ciudad} te quedas corto de ropa {n} dias al año.', { ciudad, n: cortos })
        : tr('En {ciudad} tienes ropa para todos los dias del año.', { ciudad }) }}</p>

      <h4>{{ tr('Dias del año segun los grados que se notan') }}</h4>
      <ul class="grafico">
        <li v-for="f in r.franjas" :key="f.grados" :title="tr('{a}° a {b}°: {n} dias, {c} con menos de 3 outfits', { a: f.grados, b: f.grados + 5, n: f.dias, c: f.cortos })">
          <span class="cuenta">{{ f.dias }}</span>
          <span class="columna" :style="{ height: 110 * f.dias / mayor + 'px' }">
            <span v-if="f.cortos" class="corto" :style="{ flexGrow: f.cortos }"></span>
            <span v-if="f.dias > f.cortos" class="cubierto" :style="{ flexGrow: f.dias - f.cortos }"></span>
          </span>
          <span class="eje">{{ f.grados }}</span>
        </li>
      </ul>
      <p class="leyenda">
        <span><i class="cubierto"></i>{{ tr('Dias con 3 outfits o mas') }}</span>
        <span><i class="corto"></i>{{ tr('Dias con menos de 3 outfits') }}</span>
      </p>

      <template v-if="r.sugerencias.length">
        <h3>{{ tr('Lo que mas te ayudaria, por orden') }}</h3>
        <ol class="sugerencias">
          <li v-for="s in r.sugerencias" :key="s.prenda.tipo + s.prenda.color">
            <IconoPrenda :prenda="s.prenda" :tam="72" />
            <div>
              <strong><NombrePrenda :prenda="s.prenda" /></strong>
              <p class="nota">{{ tr('Te sirve {dias} dias al año. Esos dias pasas de unos {antes} outfits a unos {ahora}.', s) }}</p>
            </div>
          </li>
        </ol>
        <p class="nota">{{ tr('El color es una idea: vale cualquiera neutro. Cada una cuenta con que ya tienes la anterior.') }}</p>
      </template>
      <p v-else>{{ cortos
        ? tr('Para tan pocos dias no compensa comprar nada: el resto del año tienes donde elegir.')
        : tr('No te falta nada: comprar mas ropa casi no se notaria.') }}</p>
    </template>
  </section>
</template>
