<script setup>
import { ref, onUnmounted } from 'vue'
import { miFoto, guardarMiFoto, quitarMiFoto, programaAbierto } from '../probador.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'

const url = ref(null)
const abierto = ref(null) // null: aun no se sabe
const error = ref('')

function ver(foto) {
  if (url.value) URL.revokeObjectURL(url.value)
  url.value = foto ? URL.createObjectURL(foto) : null
}
onUnmounted(() => ver(null))

async function comprobar() {
  abierto.value = null
  abierto.value = await programaAbierto()
}

async function elegir(e) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (!archivo) return
  error.value = ''
  try {
    ver(await guardarMiFoto(archivo))
    comprobar()
  } catch (err) {
    console.error(err)
    error.value = tr('No se ha podido abrir la foto.')
  }
}

async function quitar() {
  await quitarMiFoto()
  ver(null)
}

miFoto().then(foto => {
  if (!foto) return
  ver(foto)
  comprobar()
})
</script>

<template>
  <details class="bloque">
    <summary>{{ tr('Extra: probador virtual') }}</summary>
    <p class="nota">
      {{ tr('Te pone la ropa en una foto tuya. Hace falta un ordenador con una grafica NVIDIA de 8 GB y un programa gratis que ocupa unos 7 GB.') }}
      <a href="https://github.com/zxk1019/todayoutfit/tree/main/probador" target="_blank" rel="noopener">{{ tr('Como instalarlo') }}</a>
    </p>
    <ul class="consejos nota">
      <li>{{ tr('Una foto de cuerpo entero, de frente y con buena luz.') }}</li>
      <li>{{ tr('Mejor con pantalones y ropa ajustada: con falda, un pantalon puede salir como falda.') }}</li>
      <li>{{ tr('Se guarda solo en este navegador y no sale de este ordenador.') }}</li>
    </ul>
    <template v-if="url">
      <img :src="url" class="foto-dia" :alt="tr('Tu foto para el probador')" />
      <p v-if="abierto" role="status">{{ tr('✓ El programa esta abierto. En Hoy tienes el boton para probarte la ropa.') }}</p>
      <p v-else-if="abierto === false" class="error" role="status">{{ tr('No se encuentra el programa. Abrelo en este ordenador y, si el navegador pregunta, dejale conectarse.') }}</p>
    </template>
    <div class="botones">
      <label class="boton" tabindex="0" @keydown.enter="$event.currentTarget.click()">
        <Icono nombre="camara" />{{ tr(url ? 'Cambiar foto' : 'Elegir mi foto') }}
        <input type="file" accept="image/*" hidden @change="elegir" />
      </label>
      <button v-if="abierto === false && url" @click="comprobar">{{ tr('Buscar otra vez') }}</button>
      <button v-if="url" class="enlace" @click="quitar">{{ tr('Quitar') }}</button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
  </details>
</template>
