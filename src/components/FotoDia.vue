<script setup>
import { ref, watch } from 'vue'
import { db, pedirPersistencia } from '../db.js'
import { reducirFoto } from '../fotos.js'
import { tr } from '../idioma.js'
import Icono from './Icono.vue'

// La foto de un dia del diario (un selfie con la ropa puesta)
const props = defineProps({ outfit: { type: Object, required: true } })

const url = ref(null)
watch(() => props.outfit.foto, (foto, _, alLimpiar) => {
  url.value = null
  if (!foto) return
  const u = URL.createObjectURL(foto)
  url.value = u
  alLimpiar(() => URL.revokeObjectURL(u))
}, { immediate: true })

const error = ref('')

async function elegir(e) {
  const archivo = e.target.files[0]
  e.target.value = ''
  if (!archivo) return
  error.value = ''
  try {
    await db.outfits.update(props.outfit.id, { foto: await reducirFoto(archivo) })
    pedirPersistencia()
  } catch (err) {
    console.error(err)
    error.value = tr('No se ha podido abrir la foto.')
  }
}

async function quitar() {
  if (!confirm(tr('Quitar la foto de este dia?'))) return
  await db.outfits.update(props.outfit.id, { foto: null })
}
</script>

<template>
  <img v-if="url" :src="url" class="foto-dia" :alt="tr('Foto de lo que llevabas')" />
  <div class="botones">
    <label class="boton" tabindex="0" @keydown.enter="$event.currentTarget.click()">
      <Icono nombre="camara" />{{ tr(url ? 'Cambiar foto' : 'Añadir foto') }}
      <input type="file" accept="image/*" hidden @change="elegir" />
    </label>
    <button v-if="url" class="enlace" @click="quitar">{{ tr('Quitar') }}</button>
  </div>
  <p v-if="error" class="error">{{ error }}</p>
</template>
