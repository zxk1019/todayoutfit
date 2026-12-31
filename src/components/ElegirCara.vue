<script setup>
import { ref, reactive, computed } from 'vue'
import { setAjuste } from '../db.js'
import { aspectoDe, CEJAS, COLORES_OJOS, COLORES_PELO, FORMAS, PEINADOS, PIELES, RASGOS, RETOQUES } from '../cara.js'
import { tr } from '../idioma.js'
import IconoPelo from './IconoPelo.vue'

// Cada cambio se guarda y se ve en el muñeco al momento
const props = defineProps({ aspecto: { type: Object, default: null } })
const parte = ref('piel')
const cara = reactive(aspectoDe(props.aspecto))
const PARTES = { piel: 'Piel', pelo: 'Pelo', cara: 'Cara', ojos: 'Ojos', cejas: 'Cejas', nariz: 'Nariz', boca: 'Boca' }
const cambiado = computed(() => Object.keys(RETOQUES[parte.value] ?? {}).some(id => cara.retoques[id]))

const guardar = () => setAjuste('aspecto', JSON.parse(JSON.stringify(cara)))
if (!props.aspecto) guardar()

function poner(campo, valor) {
  cara[campo] = valor
  guardar()
}

// Mientras se arrastra llegan muchos valores: se guarda el ultimo de cada rato
let espera = null
function retocar(id, valor) {
  cara.retoques[id] = +valor
  espera ??= setTimeout(() => { espera = null; guardar() }, 90)
}

function quitarCambios() {
  for (const id in RETOQUES[parte.value]) delete cara.retoques[id]
  guardar()
}
</script>

<template>
  <div class="form elegir-cara">
    <div class="opciones" role="radiogroup" :aria-label="tr('Cara')">
      <label v-for="(nombre, id) in PARTES" :key="id" class="opcion">
        <input v-model="parte" type="radio" name="parte" :value="id" />
        {{ tr(nombre) }}
      </label>
    </div>

    <template v-if="parte === 'piel'">
      <div class="colores">
        <button
          v-for="(hex, id, i) in PIELES"
          :key="id"
          type="button"
          class="color"
          :class="{ elegido: cara.piel === id }"
          :style="{ background: hex }"
          :title="tr('Tono {n}', { n: i + 1 })"
          :aria-label="tr('Tono {n}', { n: i + 1 })"
          :aria-pressed="cara.piel === id"
          @click="poner('piel', id)"
        />
      </div>
      <h4>{{ tr('Rasgos') }}</h4>
      <div class="grupo-chips">
        <button v-for="(r, id) in RASGOS" :key="id" type="button" class="chip" :class="{ elegido: cara.rasgos === id }" :aria-pressed="cara.rasgos === id" @click="poner('rasgos', id)">
          <span>{{ tr(r.nombre) }}</span>
        </button>
      </div>
    </template>

    <template v-if="parte === 'pelo'">
      <div class="grupo-chips">
        <button v-for="(p, id) in PEINADOS" :key="id" type="button" class="chip" :class="{ elegido: cara.pelo === id }" :aria-pressed="cara.pelo === id" @click="poner('pelo', id)">
          <IconoPelo :aspecto="cara" :pelo="id" />
          <span>{{ tr(p.nombre) }}</span>
        </button>
      </div>
      <h4>{{ tr('Color del pelo y las cejas') }}</h4>
    </template>
    <h4 v-if="parte === 'ojos'">{{ tr('Color de los ojos') }}</h4>
    <div v-if="parte === 'pelo' || parte === 'ojos'" class="colores">
      <button
        v-for="(c, id) in parte === 'pelo' ? COLORES_PELO : COLORES_OJOS"
        :key="id"
        type="button"
        class="color"
        :class="{ elegido: cara[parte === 'pelo' ? 'colorPelo' : 'colorOjos'] === id }"
        :style="{ background: c.hex }"
        :title="tr(c.nombre)"
        :aria-label="tr(c.nombre)"
        :aria-pressed="cara[parte === 'pelo' ? 'colorPelo' : 'colorOjos'] === id"
        @click="poner(parte === 'pelo' ? 'colorPelo' : 'colorOjos', id)"
      />
    </div>

    <div v-if="parte === 'cara'" class="grupo-chips">
      <button v-for="(f, id) in FORMAS" :key="id" type="button" class="chip" :class="{ elegido: cara.forma === id }" :aria-pressed="cara.forma === id" @click="poner('forma', id)">
        <span>{{ tr(f.nombre) }}</span>
      </button>
    </div>

    <div v-if="parte === 'cejas'" class="grupo-chips">
      <button v-for="n in CEJAS" :key="n" type="button" class="chip" :class="{ elegido: cara.ceja === n }" :aria-pressed="cara.ceja === n" :aria-label="tr('Cejas {n}', { n })" @click="poner('ceja', n)">
        <span class="ceja" :style="{ '--dibujo': `url(/cuerpo/dibujo-ceja-${n}.webp)` }"></span>
      </button>
    </div>

    <div v-if="RETOQUES[parte]" class="retoques">
      <label v-for="([nombre, , , desde = -1], id) in RETOQUES[parte]" :key="id">
        {{ tr(nombre) }}
        <input type="range" :min="desde" max="1" step="0.05" :value="cara.retoques[id] ?? 0" @input="retocar(id, $event.target.value)" />
      </label>
    </div>
    <button v-if="cambiado" type="button" class="enlace" @click="quitarCambios">{{ tr('Dejarlo como al principio') }}</button>
  </div>
</template>
