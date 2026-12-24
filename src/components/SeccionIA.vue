<script setup>
import { ref, reactive } from 'vue'
import { iaGuardada, guardarIA, quitarIA } from '../ia.js'
import { tr } from '../idioma.js'

// Servicios que dejan llamarlos desde el navegador (comprobado en diciembre de 2026)
const DIRECCIONES = {
  OpenAI: 'https://api.openai.com/v1',
  Gemini: 'https://generativelanguage.googleapis.com/v1beta/openai',
  OpenRouter: 'https://openrouter.ai/api/v1',
  Groq: 'https://api.groq.com/openai/v1',
  Mistral: 'https://api.mistral.ai/v1',
  DeepSeek: 'https://api.deepseek.com/v1',
  Ollama: 'http://localhost:11434/v1'
}

const ia = ref(iaGuardada())
const datos = reactive({ url: '', modelo: '', clave: '' })
const probando = ref(false)
const error = ref('')

async function guardar() {
  error.value = ''
  probando.value = true
  try {
    ia.value = await guardarIA(datos)
    datos.clave = ''
  } catch (e) {
    error.value = e.message
  }
  probando.value = false
}

function quitar() {
  quitarIA()
  ia.value = null
}
</script>

<template>
  <details class="bloque">
    <summary>{{ tr('Extra: usar tu propia IA') }}</summary>
    <template v-if="ia">
      <p>{{ tr('✓ Usando {modelo}. En Hoy puedes pedirle un outfit para un plan.', { modelo: ia.modelo }) }}</p>
      <button class="enlace" @click="quitar">{{ tr('Quitar la IA de este dispositivo') }}</button>
    </template>
    <form v-else class="form" @submit.prevent="guardar">
      <p class="nota">{{ tr('Opcional: la app funciona igual sin esto. Con tu clave de una IA, o con Ollama en tu ordenador, puedes pedir cosas como "algo para una cita". Lo que cueste lo pagas tu a ese servicio.') }}</p>
      <label>
        {{ tr('Direccion de la API') }}
        <input v-model="datos.url" type="text" inputmode="url" list="direcciones-ia" autocomplete="off" placeholder="https://" required />
        <datalist id="direcciones-ia">
          <option v-for="(url, nombre) in DIRECCIONES" :key="url" :value="url">{{ nombre }}</option>
        </datalist>
      </label>
      <label>
        {{ tr('Modelo') }}
        <input v-model="datos.modelo" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" required />
      </label>
      <label>
        {{ tr('Clave (Ollama no necesita)') }}
        <input v-model="datos.clave" type="password" autocomplete="off" />
      </label>
      <p class="nota">{{ tr('A la IA le llega la lista de tu ropa disponible, lo que has llevado esta semana, el tiempo y lo que escribas. Ni tus fotos ni tu ciudad. La clave se guarda sin cifrar y solo en este dispositivo: ponle un limite de gasto.') }}</p>
      <button class="principal" :disabled="probando">{{ tr(probando ? 'Probando...' : 'Probar y guardar') }}</button>
      <p v-if="error" class="error" role="alert">{{ error }}</p>
    </form>
  </details>
</template>
