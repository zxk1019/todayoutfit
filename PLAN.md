# Plan: Armario

> "Armario" es un nombre provisional.

## La idea

Una app de armario gratis y open source. Sabe qué ropa tienes y cuál está en la cesta, y cada noche te recomienda qué ponerte mañana según el tiempo.

- Es para todo el mundo: funciona en el móvil (Android e iPhone) y en el ordenador.
- Funciona entera **sin IA de pago y sin claves**. Las claves de IA son solo un extra opcional para usuarios avanzados.

## Forma de la app: PWA local-first

- Una web que se instala como app en el móvil y en el ordenador. Una sola versión para todo.
- **Los datos se guardan en el dispositivo de cada uno** (IndexedDB), no en un servidor:
  - No hay que pagar por guardar fotos de nadie.
  - No guardamos datos personales de desconocidos (casi nada de RGPD).
  - Sin cuenta ni login: abres la web y empiezas.
- Alojamiento gratis en Cloudflare Pages. Quien quiera puede alojarla en su propio servidor.

## Tecnología

| Parte | Elección | Por qué |
|---|---|---|
| Frontend | Vue 3 + Vite + vite-plugin-pwa | Simple de aprender, la PWA sale casi hecha |
| Base de datos | IndexedDB con Dexie | Guarda fotos y datos en el navegador |
| Servidor | Solo un Cloudflare Worker pequeño para las notificaciones | No hace falta más backend |
| Notificaciones | Web Push de la PWA | Telegram descartado: cada usuario tendría que crear su bot |
| Tiempo | Open-Meteo | Gratis y sin clave |
| Licencia | AGPL-3.0 | Nadie puede hacer una copia cerrada y de pago. @imgly/background-removal también es AGPL-3.0 (comprobado) |

## IA gratis en el navegador (para todos)

Todo esto funciona en el propio dispositivo, sin claves:

- **Quitar el fondo:** @imgly/background-removal.
- **Varias prendas en una foto:** se quita el fondo de la foto entera y se separa cada mancha (las prendas no se deben tocar). Sin SAM. El modelo a veces ignora las prendas menos visibles, así que se tapan las ya encontradas y se vuelve a pasar (hasta 3 pasadas). Límite: prenda clara sobre fondo claro sale con huecos.
- **Tipo de prenda:** CLIP con transformers.js (camiseta, sudadera, vaquero…). Opcional y desactivado por defecto (unos 150 MB). El usuario confirma o corrige.
- **Color principal:** algoritmo normal, sin IA.

La primera vez se descarga el modelo (decenas de MB) y luego queda guardado.

## Notificación de la noche sin guardar datos

1. El Worker solo guarda la suscripción push, la hora y la zona horaria. Nada de ropa ni fotos.
2. A la hora elegida (por defecto 21:00) manda un aviso vacío.
3. El service worker del móvil lee el armario, mira el tiempo y monta la notificación con el outfit de mañana.
4. Al abrirla: "¿Qué has puesto hoy en la cesta?" (una casilla por prenda) y después el outfit confirmado.
5. Si no contestas, otro recordatorio más tarde, o lo marcas por la mañana.

**Pendiente:** comprobar los límites actuales del plan gratis de Cloudflare Workers (cron y peticiones).

## Fases

### Fase 1: lo mínimo para usarla cada día

- [x] Meter ropa: elegir tipo + color, con icono (rápido).
- [x] Meter ropa con foto: foto de cama con varias prendas, quitar el fondo y detectar el tipo (bonito). Guía de cómo hacer la foto.
  - **Pendiente al desplegar:** el wasm de onnxruntime que mete transformers pesa ~27 MB y Cloudflare Pages solo acepta archivos de hasta 25 MiB.
- [x] Cesta: la ropa marcada vuelve a estar disponible al cabo de 1 día (2 en prendas que tardan en secarse, ajustable por prenda). Nada de lavadora.
- [ ] Notificación de la noche (ver arriba). Necesita una cuenta de Cloudflare.
- [x] Recomendación por reglas:
  - Temperatura → si va sudadera o abrigo encima.
  - Lluvia → nada de zapatillas blancas ni de ante.
  - Mucha diferencia entre mañana y tarde → una prenda que se pueda quitar.
  - Colores: neutros con todo, como mucho un color fuerte por outfit.
  - Formalidad: no mezclar chándal con camisa.
  - No repetir lo que llevaste hace poco.
  - 👍/👎 para aprender los gustos.
  - Preferencias de cada usuario: de momento solo "¿eres friolero?". Falta ver qué más hace falta.
- [x] Collage del outfit (con iconos; con fotos cuando haya fotos).
- [x] Exportar / importar copia de seguridad (obligatorio).
- [x] Pedir almacenamiento persistente (`navigator.storage.persist()`).

### Fase 2

- [ ] Diario con selfie: detecta prendas nuevas y enseña outfits que ya llevaste.
- [ ] Sincronizar ordenador y móvil con la nube de cada usuario (Google Drive / Dropbox), sin guardar nada nosotros.
- [ ] Importar ropa desde el enlace de la tienda.
- [ ] App en español e inglés. README en inglés.

### Extras para pros (opcionales, en ajustes)

- [ ] Su propia clave de IA (cualquier API compatible con OpenAI) u Ollama: recomendación con LLM y peticiones tipo "algo para una cita". La clave se guarda solo en su dispositivo.
- [ ] Try-on en local con su GPU (CatVTON o similar). Sin GPU: collage.

### Fase 3

- [ ] Probar una prenda antes de comprarla (cuántos outfits nuevos te da).
- [ ] Estadísticas: coste por uso, ropa que no te pones.
- [ ] Modo maleta para viajes.
- [ ] Muñeco 3D (Three.js + Blender), solo si apetece aprenderlo.

## Pegas conocidas

1. **Ordenador y móvil no comparten armario hasta la fase 2.** En la fase 1 solo con exportar / importar.
2. **En iPhone las notificaciones solo funcionan si añades la web a la pantalla de inicio** (iOS 16.4 o más). Hay que explicarlo en la app.
3. **Los datos solo están en el dispositivo.** Por eso la copia de seguridad y el almacenamiento persistente.
4. **El riesgo principal es la pereza:** si meter ropa o contestar la notificación cuesta más de unos segundos, la gente la deja. La fase 1 prioriza que eso sea rápido.
