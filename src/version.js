// La app se abre siempre con la copia guardada. Si hay una version nueva, al abrirla se pone sola y se recarga.
// Si ya se ha tocado algo no se corta: la de ahora sigue funcionando y la nueva entra la proxima vez que se abra
export async function ponerseAlDia() {
  const sw = navigator.serviceWorker
  if (!sw?.controller) return // la primera visita ya trae la ultima
  let tocado = false
  for (const e of ['pointerdown', 'keydown', 'click', 'input']) window.addEventListener(e, () => { tocado = true }, { capture: true, once: true })
  sw.addEventListener('controllerchange', () => { if (!tocado) location.reload() })

  // Chrome a veces no hace caso a la primera si la pagina aun esta cargando
  const pedir = (nueva, veces) => {
    if (nueva.state !== 'installed' || tocado || !veces) return
    nueva.postMessage('activar')
    setTimeout(pedir, 1000, nueva, veces - 1)
  }
  const mirar = nueva => {
    // Mientras se publica pueden llegar la nueva y la de antes por turnos: como mucho una recarga por minuto
    if (nueva?.state !== 'installed' || tocado || Date.now() - sessionStorage.getItem('alDia') < 60000) return
    sessionStorage.setItem('alDia', Date.now())
    pedir(nueva, 10)
  }
  const vigilar = nueva => nueva?.addEventListener('statechange', () => mirar(nueva))
  const registro = await sw.getRegistration()
  registro?.addEventListener('updatefound', () => vigilar(registro.installing))
  vigilar(registro?.installing)
  mirar(registro?.waiting)
}
