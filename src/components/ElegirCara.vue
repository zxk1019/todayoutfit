<script setup>
import { ref, reactive } from 'vue'
import { setAjuste } from '../db.js'
import { ASPECTO_INICIAL, BOCAS, COLORES_OJOS, COLORES_PELO, OJOS, PEINADOS, PIELES } from '../cara.js'
import { tr } from '../idioma.js'
import IconoPelo from './IconoPelo.vue'
import Rasgo from './Rasgo.vue'

// Cada toque se guarda y se ve en el muñeco al momento
const props = defineProps({ aspecto: { type: Object, default: null } })
const parte = ref('piel')
const cara = reactive({ ...ASPECTO_INICIAL, ...props.aspecto })
const PARTES = { piel: 'Piel', pelo: 'Pelo', ojos: 'Ojos', boca: 'Boca' }

const guardar = () => setAjuste('aspecto', { ...cara })
if (!props.aspecto) guardar()

function poner(campo, valor) {
  cara[campo] = valor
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

    <div v-if="parte === 'piel'" class="colores">
      <button
        v-for="(hex, id, i) in PIELES"
        :key="id"
        type="button"
        class="color"
        :class="{ elegido: cara.piel === id }"
        :style="{ background: hex }"
        :title="i ? tr('Tono {n}', { n: i }) : tr('Maniqui')"
        :aria-label="i ? tr('Tono {n}', { n: i }) : tr('Maniqui')"
        :aria-pressed="cara.piel === id"
        @click="poner('piel', id)"
      />
    </div>

    <template v-if="parte === 'pelo'">
      <div class="grupo-chips">
        <button v-for="(nombre, id) in PEINADOS" :key="id" type="button" class="chip" :class="{ elegido: cara.pelo === id }" :aria-pressed="cara.pelo === id" @click="poner('pelo', id)">
          <IconoPelo :aspecto="cara" :pelo="id" />
          <span>{{ tr(nombre) }}</span>
        </button>
      </div>
      <h4>{{ tr('Color del pelo y las cejas') }}</h4>
    </template>
    <template v-if="parte === 'ojos'">
      <div class="grupo-chips">
        <button v-for="(o, id) in OJOS" :key="id" type="button" class="chip" :class="{ elegido: cara.ojos === id }" :aria-pressed="cara.ojos === id" @click="poner('ojos', id)">
          <Rasgo :aspecto="{ ...cara, ojos: id }" parte="ojos" />
          <span>{{ tr(o.nombre) }}</span>
        </button>
      </div>
      <h4>{{ tr('Color de los ojos') }}</h4>
    </template>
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

    <div v-if="parte === 'boca'" class="grupo-chips">
      <button v-for="(b, id) in BOCAS" :key="id" type="button" class="chip" :class="{ elegido: cara.boca === id }" :aria-pressed="cara.boca === id" @click="poner('boca', id)">
        <Rasgo :aspecto="{ ...cara, boca: id }" parte="boca" />
        <span>{{ tr(b.nombre) }}</span>
      </button>
    </div>
  </div>
</template>
