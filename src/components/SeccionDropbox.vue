<script setup>
import { ref, onUnmounted } from 'vue'
import { conectar } from '../dropbox.js'
import { estado, sincronizar, dejarDeSincronizar } from '../sincronizar.js'
import { idioma, tr } from '../idioma.js'

const abriendo = ref(false)

function abrirDropbox() {
  abriendo.value = true
  conectar()
}

// Si se vuelve atras desde Dropbox, el navegador puede enseñar esta pagina tal como estaba
const volver = () => { abriendo.value = false }
window.addEventListener('pageshow', volver)
onUnmounted(() => window.removeEventListener('pageshow', volver))

async function quitar() {
  if (!confirm(tr('¿Dejar de sincronizar este dispositivo? Tu ropa se queda aqui y en tu Dropbox.'))) return
  await dejarDeSincronizar()
}
</script>

<template>
  <section class="bloque">
    <h3>{{ tr('Sincronizar') }}</h3>
    <template v-if="!estado.conectado">
      <p class="nota">{{ tr('Ten la misma ropa en el movil y en el ordenador. Se guarda en una carpeta de tu Dropbox, la unica que puede ver esta app. No pasa por ningun servidor nuestro.') }}</p>
      <button class="principal" :disabled="abriendo" @click="abrirDropbox">{{ tr('Conectar con Dropbox') }}</button>
    </template>
    <template v-else>
      <p v-if="estado.trabajando" class="procesando" role="status"><span class="girando" aria-hidden="true"></span>{{ tr('Sincronizando...') }}</p>
      <p v-else-if="estado.ultima">{{ tr('✓ Sincronizado con Dropbox a las {hora}', { hora: estado.ultima.toLocaleTimeString(idioma, { hour: '2-digit', minute: '2-digit' }) }) }}</p>
      <div class="botones">
        <button :disabled="estado.trabajando" @click="sincronizar">{{ tr('Sincronizar ahora') }}</button>
        <button class="enlace" @click="quitar">{{ tr('Desconectar') }}</button>
      </div>
    </template>
    <p v-if="estado.error" class="error">{{ estado.error }}</p>
  </section>
</template>
