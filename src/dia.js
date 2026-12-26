import { ref } from 'vue'
import { fechaLocal } from './fechas.js'

// El dia de hoy. La app se queda abierta de un dia para otro: cambia solo al volver a ella y a las 12 de la noche
export const hoy = ref(fechaLocal())

const mirar = () => { hoy.value = fechaLocal() }
document.addEventListener('visibilitychange', mirar)
setInterval(mirar, 60000)
