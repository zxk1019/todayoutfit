import { ref, onUnmounted } from 'vue'
import { liveQuery } from 'dexie'

// Valor reactivo que se actualiza solo cuando cambia la base de datos
export function useLive(consulta, inicial) {
  const valor = ref(inicial)
  const sub = liveQuery(consulta).subscribe({
    next: v => { valor.value = v },
    error: e => console.error(e)
  })
  onUnmounted(() => sub.unsubscribe())
  return valor
}
