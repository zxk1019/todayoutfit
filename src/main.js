import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { cargarIdioma, idioma } from './idioma.js'
import { volverDeDropbox, conectado } from './dropbox.js'
import { estado, empezarASincronizar } from './sincronizar.js'

await cargarIdioma()
document.documentElement.lang = idioma

const vuelta = await volverDeDropbox()
estado.conectado = conectado()
estado.error = vuelta?.error ?? ''
createApp(App, { vistaInicial: vuelta ? 'ajustes' : undefined }).mount('#app')
empezarASincronizar()
