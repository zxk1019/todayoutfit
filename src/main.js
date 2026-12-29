import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { cargarIdioma, idioma } from './idioma.js'
import { tonoGuardado } from './tono.js'
import { volverDeDropbox, conectado } from './dropbox.js'
import { estado, empezarASincronizar } from './sincronizar.js'
import { hayCompartida } from './compartida.js'
import { ponerseAlDia } from './version.js'

tonoGuardado()
await cargarIdioma()
// No va fijo en index.html: con otro idioma, Chrome ofrece traducir la app
document.documentElement.lang = idioma === 'zh' ? 'zh-CN' : idioma

const vuelta = await volverDeDropbox()
estado.conectado = conectado()
estado.error = vuelta?.error ?? ''
if (!vuelta && !hayCompartida) ponerseAlDia() // con una foto recien compartida o al volver de Dropbox, recargar la perderia
createApp(App, { vistaInicial: vuelta ? 'ajustes' : undefined }).mount('#app')
empezarASincronizar()
