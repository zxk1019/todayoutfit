import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { cargarIdioma, idioma } from './idioma.js'

await cargarIdioma()
document.documentElement.lang = idioma

createApp(App).mount('#app')
