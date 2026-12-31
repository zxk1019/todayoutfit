# Plan: TODAYOUTFIT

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
- Alojamiento gratis en Cloudflare: un solo Worker sirve la web y manda los avisos. Quien quiera puede alojarla en su propia cuenta.

## Tecnología

| Parte | Elección | Por qué |
|---|---|---|
| Frontend | Vue 3 + Vite + vite-plugin-pwa | Simple de aprender, la PWA sale casi hecha |
| Base de datos | IndexedDB con Dexie | Guarda fotos y datos en el navegador |
| Servidor | Solo un Cloudflare Worker pequeño para las notificaciones | No hace falta más backend |
| Notificaciones | Web Push de la PWA | Telegram descartado: cada usuario tendría que crear su bot |
| Tiempo | Open-Meteo | Gratis y sin clave |
| Sincronizar | El Dropbox de cada usuario, opcional | Se conecta directo desde el navegador, sin servidor ni clave secreta (OAuth con PKCE), y mantiene la sesión abierta |
| Diseño | Human Interface Guidelines de Apple, con cristal (tipo Liquid Glass) solo en el menú y la barra del título. Dos ideas propias: el color de la app sale de la temperatura de mañana (`src/tono.js`) y el armario es un perchero. Letra Archivo, dibujos e iconos propios en SVG, sin emojis | Se lee bien y no parece una plantilla. Lo primero que se ve es qué ponerse mañana. La claridad de los colores es fija y solo cambia el tono, así que el contraste se mantiene con cualquier temperatura |
| Licencia | AGPL-3.0 | Nadie puede hacer una copia cerrada y de pago. @imgly/background-removal también es AGPL-3.0 (comprobado) |

## IA gratis en el navegador (para todos)

Todo esto funciona en el propio dispositivo, sin claves:

- **Quitar el fondo:** @imgly/background-removal.
- **Varias prendas en una foto:** se quita el fondo de la foto entera y se separa cada mancha (las prendas no se deben tocar). Sin SAM. El modelo a veces ignora las prendas menos visibles, así que se tapan las ya encontradas y se vuelve a pasar (hasta 3 pasadas). Límite: prenda clara sobre fondo claro sale con huecos.
- **Tipo de prenda:** CLIP con transformers.js (camiseta, sudadera, vaquero…). Opcional y desactivado por defecto (unos 150 MB). El usuario confirma o corrige.
- **Color principal:** algoritmo normal, sin IA.

La primera vez se descarga el modelo (decenas de MB) y luego queda guardado.

## Notificación de la noche sin guardar datos

1. El Worker solo guarda la suscripción push, la hora y la zona horaria (en D1). Nada de ropa ni fotos.
2. A la hora elegida (de 18:00 a 23:00, por defecto 21:00) manda un aviso vacío. Caduca a medianoche.
3. El service worker del móvil lee el armario, mira el tiempo y monta la notificación con el outfit de mañana.
4. Al abrirla: "¿Qué has puesto hoy en la cesta?" (una casilla por prenda) y después el outfit confirmado.
5. Si no contestas, al día siguiente la app te deja apuntar lo de ayer. Descartado un segundo recordatorio: el servidor no sabe si has contestado, así que molestaría también a quien ya lo hizo.

**Límites del plan gratis** (diciembre de 2026): 100.000 peticiones al día, 10 ms de CPU y 50 peticiones externas por ejecución. Por eso cada minuto salen como mucho 40 avisos y el resto espera al minuto siguiente: con 400 personas a la misma hora, el último llega unos 10 minutos tarde.

### Probar en local

```
node worker/claves.js                          # solo la primera vez: crea .dev.vars
npx wrangler d1 migrations apply DB --local    # solo la primera vez
npm run build
npm run avisos                                 # http://localhost:8787
```

En local el cron no salta solo: hay que abrir `http://localhost:8787/cdn-cgi/handler/scheduled`.

### Publicar (hace falta una cuenta gratis de Cloudflare)

1. `npx wrangler login`
2. `npx wrangler d1 create todayoutfit-avisos` y copiar el `database_id` que da en `wrangler.jsonc`, junto a `database_name`
3. `npx wrangler d1 migrations apply DB --remote`
4. `npm run deploy` (al acabar dice la dirección de la app)
5. `npx wrangler secret bulk .dev.vars`
6. Poner la dirección de la app en `CONTACTO`, en `wrangler.jsonc`, y `npm run deploy` otra vez

`.dev.vars` tiene la clave privada: no se sube a git y hay que guardar una copia. Si se pierde, todos tienen que volver a activar los avisos.

## Sincronizar con Dropbox

En la carpeta de la app hay un `datos.json` con todo menos las fotos, y cada foto aparte en `fotos/`, con su huella como nombre.

- Al sincronizar se junta registro a registro (una prenda, un día, un ajuste) y de cada uno gana el cambio más nuevo. Lo borrado se apunta para que no vuelva desde otro dispositivo.
- Si dos dispositivos suben a la vez, Dropbox rechaza al segundo, que vuelve a bajar, juntar y subir.
- "El más nuevo" depende del reloj de cada dispositivo: si uno va muy mal de hora, puede ganar el cambio que no toca.
- No se sincronizan el idioma, el detector de tipos ni el aviso de la noche: son de cada dispositivo. Tampoco el clima guardado, que se vuelve a descargar.

Para tener la opción en tu propia copia:

1. En https://www.dropbox.com/developers/apps, **Create app** → **Scoped access** → **App folder**
2. En **Permissions**, marcar `files.content.read` y `files.content.write`, y **Submit**
3. En **Settings**, dejar activado **Allow public clients** y añadir en **Redirect URIs** la dirección de la app acabada en `/` (y `http://localhost:5180/` para probar con `npm run dev -- --port 5180`)
4. Poner la **App key** en `VITE_DROPBOX_KEY`, en `.env`, y volver a compilar. La **App secret** no se usa

Una app nueva de Dropbox solo deja conectarse a su dueño hasta que se pulsa **Enable additional users** (hasta 500). Al llegar a 50 personas hay dos semanas para pedir la revisión de Dropbox.

## Usar tu propia IA (opcional)

En **Ajustes → Extra: usar tu propia IA** se pone la dirección de la API, el modelo y la clave. En Hoy aparece entonces una casilla para pedir el outfit de mañana.

- El navegador llama directo al servicio, sin pasar por nosotros. Dejan hacerlo OpenAI, Gemini, OpenRouter, Groq, Mistral y DeepSeek (comprobado en diciembre de 2026). La API de Anthropic compatible con OpenAI, no.
- La clave se guarda sin cifrar en ese dispositivo. No va en la copia de seguridad ni a Dropbox.
- La app comprueba la respuesta: si faltan prendas, se las inventa o repite un outfit descartado, se le pide otra vez una sola vez. Si vuelve a fallar, sigue la recomendación por reglas.
- El aviso de la noche no usa la IA: sale por reglas, o con el outfit que ya hayas aceptado.
- **Ollama** funciona solo en el mismo ordenador (`http://localhost:11434/v1`) y tiene que dar permiso a la web de la app: hay que ponerla en su variable de entorno `OLLAMA_ORIGINS` (por ejemplo `https://todayoutfit.iamzxk1019.workers.dev`) y reiniciarlo.

## Muñeco 3D

En **Hoy**, "Ver en el muñeco" viste un muñeco 3D con el outfit que se está viendo. Se puede girar, y al soltarlo sigue un poco.

- El cuerpo es el de MakeHuman (dominio público, CC0): una malla y unos cambios de forma (género, peso, músculo, altura, medidas y cara) que se mezclan en `src/humano.js`. `herramientas/hacer-cuerpo.mjs`, `herramientas/hacer-texturas.mjs` y `herramientas/hacer-cejas.mjs` preparan los archivos de `public/cuerpo`; ahí se explica de dónde salen los datos.
- La primera vez se descargan unos 3 o 4 MB (el cuerpo y solo los dibujos elegidos) y se quedan guardados, así que luego funciona sin conexión (`src/sw.js`). Al cambiar esos archivos hay que subir `VERSION` en `src/piel.js`.
- Siempre lleva ropa interior: camiseta de tirantes y pantalón corto, pintados en la piel y con el cuerpo liso por debajo (`herramientas/ropa-interior.mjs`).
- Pide género, altura, peso y cuánto músculo. Con eso busca la mezcla que mide y pesa lo que toca (el peso, por el volumen). A quien pesa más de lo que prevé el modelo se le añade una capa repartida por zonas, porque estirarlo sacaba bultos. Es orientativo: dos personas con la misma altura y peso pueden tener cuerpos distintos.
- Se pueden añadir cuello, pecho, cintura, cadera, hombros y entrepierna. El programa pasa una cinta métrica virtual alrededor del cuerpo y lo cambia hasta que mide eso; las que no se ponen se calculan. Si una medida es imposible para ese cuerpo, se queda lo más cerca que puede y las demás se cumplen.
- La ropa no viene hecha: `src/molde.js` lleva a la persona a las proporciones de las plantillas y `src/muneco.js` saca cada prenda de ese cuerpo, más separada y cortada por el bajo, las mangas y el cuello. Hay un corte por tipo de prenda (en las tablas `ARRIBA`, `ABAJO`, `FALDAS` y `CALZADO`), y el color es el de la ficha. No sirve para saber si te va una talla.
- Si la prenda tiene foto, se envuelve con ella (`src/estampado.js`): la foto se estira a un patrón plano, de costura a costura y del bajo al hombro, sin ensanchar el dibujo. El calzado sale solo con su color.
- Mangas: se buscan sus cuatro esquinas en la foto (hombro, axila y las dos del puño), se ponen rectas y se enrollan en el brazo. Si van pegadas al cuerpo no se ve la axila: entonces van del color de la tela o la repiten.
- Espalda: se puede añadir una segunda foto por detrás (`fotoDetras`). Sin ella, si la tela es lisa por los lados va de ese color y, si no (rayas, cuadros), la repite. El pantalón repite lo de delante.
- Forma: el largo, el ajuste y las mangas se eligen al editar la prenda (`largo`, `ajuste` y `manga`). No se sacan de la foto, porque la misma camiseta da proporciones distintas extendida que en una foto de tienda.
- Al guardar una foto se endereza (el giro con el que más se parece a su reflejo) y se compensa la luz desigual, medida en el fondo. En blanco y gris, el muñeco corrige además el tono de la luz. Los trozos pequeños que asoman por el borde de la foto (un cojín) se quitan.
- Planchado (`src/planchar.js`, por reglas y sin IA): quita sombras y arrugas y endereza las prendas de arriba fotografiadas desde los pies. El borde de una sombra o de una arruga es difuso y el de un dibujo es nítido: con los cambios suaves de brillo se calcula la luz y se deja pareja; luego, lo que se aparta poco del color de la tela casi se borra. Con mucho dibujo (cuadros, flores, encaje) no se toca nada. Se hace solo en camisetas, camisas, sudaderas y pantalones lisos; en vaqueros, punto, abrigos, faldas y vestidos borraría el lavado, el relieve o los volantes, y solo se hace si se marca "Quitar sombras y arrugas". La foto de antes se queda en `fotoOriginal` y `fotoDetrasOriginal`, y al desmarcar la casilla vuelve.
- La etiqueta de dentro del cuello, que en la foto se ve, no se pone en el muñeco.
- Cada capa se hace más ancha que la que lleva debajo, para que no la atraviese. El calzado se hace con una horma (`horma`, en `src/muneco.js`), no con la forma del pie, y lo que queda dentro de la pernera va más pegado. La caña de las botas se queda por dentro del pantalón, y el pelo largo sale por fuera de capuchas y cuellos altos.
- La ropa cae de verdad (`src/caida.js`): se corta el patrón, se coloca sobre el cuerpo ya en su postura y se deja caer. Cada punto pesa, tira de los de al lado, choca con la piel y roza con ella, y de ahí salen las arrugas. El cuello, los puños y la cinturilla van cosidos. El cuello de una camisa, de una americana o de un abrigo son dos láminas de tela, el pie y la hoja doblada, que siguen a la prenda. Por debajo de la axila, la manga y el costado son dos telas aunque se toquen. Lo que queda dentro de otra prenda no se dibuja, así no puede asomar. Las costuras, los pespuntes, los bolsillos y el tejido los pinta la tarjeta gráfica (`src/tela.js`): cada punto de la tela guarda a qué distancia está del bajo y de la costura.
- La ropa y el pelo largo se mueven con física (`src/fisica.js`): al girar se quedan atrás, se balancean y chocan con el cuerpo. La malla se agrupa en nudos, se mueven los nudos y la malla los sigue. Cada tela tiene su rigidez. Al quedarse quieta se deja de calcular; con "menos movimiento" en el sistema, o si el móvil no puede con ella, no hay física.
- La postura (`posar`) carga el peso en una pierna, dobla un poco los brazos y deja las manos relajadas. La piel que queda dentro de la ropa no se dibuja, para que no asome.
- La piel tiene su propio material (`src/piel.js`): lleva el dibujo de MakeHuman al tono elegido y la hace rojiza donde empieza la sombra. De cerca tiene poros, y el relieve de los párpados y los labios sale de un mapa aparte (`relieve-cara.webp`). Las cejas y las pestañas van pelo a pelo.
- Es un maniquí quieto, pero tiene que parecer una foto (`src/luz.js`): la luz es la de un estudio, se calcula cuánta llega a cada punto (así se oscurecen el cuello, las axilas y los pliegues) y, al parar de girarlo, se pinta 48 veces con el foco un poco movido y se hace la media, que da las sombras blandas de una luz grande.
- El pelo son miles de mechones (`src/mechones.js`) que salen de la forma del peinado, siguen los pelos de su dibujo y se mueven con su física. En el nacimiento de la frente salen pelillos sueltos, para que no parezca un casco. Las telas (`src/tela.js`) tienen tejido y arrugas finas, y los colores van algo más apagados que en la pantalla, como los de una tela de verdad.
- Empieza con una cara cualquiera. Con "Cambiar cara" se eligen piel, rasgos, pelo, forma de la cara, color de ojos y cejas, y con unos controles se retocan cara, ojos, cejas, nariz y boca (`RETOQUES`, en `src/cara.js`). Es un parecido, no un retrato: no se hace a partir de una foto.
- El cálculo va en varios hilos (`src/taller.js`) para no parar la pantalla, y three.js solo se carga al abrir el muñeco.
- Las medidas se guardan en `ajustes`: van en la copia de seguridad y, si está conectado, en el Dropbox del usuario.

## Probador virtual (opcional)

Un programa aparte, en [`probador/`](probador/README.md), que se abre en el ordenador. La app le manda la foto y la ropa por `http://localhost:8123`.

- **Modelo:** FASHN VTON v1.5 (Apache 2.0). CatVTON quedó descartado porque su licencia no permite uso comercial.
- **Medido en una RTX 5050 de portátil (8 GB):** 5,2 GB de memoria de pico y algo más de un minuto para camiseta y pantalón, con 15 pasos por prenda.
- A cada prenda se le pone margen blanco antes de dársela al modelo. Recortada al ras, como la guarda la app, el pantalón salía mezclado con el de debajo.
- Chrome y Brave piden permiso para que la web se conecte a programas del ordenador. Sin ese permiso no encuentra el programa.
- Solo pone la parte de arriba y la de abajo, una detrás de otra. El modelo no hace calzado, y abrigos y vestidos no están probados.
- La foto de la persona se guarda en una caché del navegador, fuera de la base de datos: no va en la copia de seguridad ni a Dropbox.
- La app solo busca el programa si hay una foto guardada, para que el navegador no pida permiso a quien no lo usa.
- El programa solo hace caso a la app publicada, a `localhost` y a lo que se le ponga con `--web`.

## Fases

### Fase 1: lo mínimo para usarla cada día

- [x] Meter ropa: elegir tipo + color, con icono (rápido).
- [x] Meter ropa con foto: foto de cama con varias prendas, quitar el fondo y detectar el tipo (bonito). Guía de cómo hacer la foto.
  - Los `.wasm` de onnxruntime (uno pasa del límite de 25 MiB) no se suben: las librerías los cargan desde su CDN (`public/.assetsignore`).
- [x] Cesta: la ropa marcada vuelve a estar disponible al cabo de 1 día (2 en prendas que tardan en secarse, ajustable por prenda). Nada de lavadora.
- [x] Notificación de la noche (ver arriba). Publicada; falta probarla en un móvil de verdad y en un iPhone.
- [x] Recomendación por reglas:
  - Temperatura → si va sudadera o abrigo encima.
  - Lluvia → nada de zapatillas blancas ni de ante.
  - Mucha diferencia entre mañana y tarde → una prenda que se pueda quitar.
  - Colores: neutros con todo, como mucho un color fuerte por outfit.
  - Formalidad: no mezclar chándal con camisa.
  - No repetir lo que llevaste hace poco.
  - 👎 para aprender lo que no gusta. Un 👍 (aceptar el outfit) solo quita un 👎 anterior: cuando sumaba, aceptar cada noche hacía que saliera siempre la misma ropa (simulado con un año de tiempo real de Madrid: las mismas botas los 365 días). Los 👍 no se guardan de reserva: un 👎 cuenta aunque ese outfit se haya aceptado muchas veces.
  - Lo decidido para mañana deja de valer si alguna prenda se borra o ese día aún estará en la cesta: la app lo dice y propone otro outfit, y el aviso de la noche también.
  - Botas, mejor no con calor; chubasquero, solo si llueve o no hay nada mejor; zapatos de vestir, no con pantalón corto.
  - Preferencias de cada usuario: de momento solo "¿eres friolero?". Falta ver qué más hace falta.
- [x] Collage del outfit (con iconos; con fotos cuando haya fotos).
- [x] Exportar / importar copia de seguridad (obligatorio).
- [x] Pedir almacenamiento persistente (`navigator.storage.persist()`).

### Fase 2

- [x] Diario: lo que llevaste cada día, con foto si quieres.
- Descartado: detectar en la foto del diario la ropa que llevas. Se midieron dos modelos con licencia libre (YOLOS entrenados con Fashionpedia) con 72 fotos etiquetadas y, como mucho, el 45 % salía entero bien. Elegirla a mano son tres toques.
- [x] Sincronizar ordenador y móvil con el Dropbox de cada usuario, sin guardar nada nosotros. Probado con un Dropbox real entre un ordenador y un móvil Android; falta probarlo en un iPhone.
- [x] Importar ropa de una tienda con la foto del producto: compartirla (Android) o pegarla (ordenador). Con el enlace no: de 18 tiendas probadas, solo 3 daban datos; las demás bloquean a los robots.
- [x] App en español, inglés, francés y chino simplificado. README en inglés. Si no se elige idioma, usa el del navegador.

### Extras para pros (opcionales, en ajustes)

- [x] Su propia clave de IA (cualquier API compatible con OpenAI) u Ollama: peticiones tipo "algo para una cita" (ver abajo). Probado con DeepSeek; con Ollama y los demás servicios, no.
- [x] Probador virtual en local con su GPU (ver abajo). Sin GPU: collage.

### Fase 3

- [x] Probar una prenda antes de comprarla: al añadirla dice de cuántas formas se combina con tu ropa. Basta con no guardarla.
- [x] Estadísticas (en Diario): lo que más te pones, lo que llevas 60 días sin usar y el coste por uso. El precio es opcional.
- [x] Maleta para viajes (en Hoy): un outfit por día según el tiempo del destino, llevando la menor ropa posible. Repite pantalón hasta 3 días y no repite lo de arriba. Máximo 14 días, que es lo que llega el pronóstico.
- [x] Muñeco 3D con tu altura y tu peso, vestido con el outfit (ver arriba).
- [x] Llenar el armario deprisa: se elige el tipo y cada toque en un color añade una prenda.
- [x] Fijar prendas para mañana: la app busca el resto. Una prenda fijada sale aunque no pegue con el tiempo, y el aviso de la noche también la respeta.
- [x] Qué te falta: mira el último año de tiempo de tu ciudad (Open-Meteo) y cuenta, con las mismas reglas de la recomendación, cuántos outfits hay para cada día. Propone como mucho 3 prendas; si ya hay donde elegir, dice que no hace falta comprar nada. Son cuentas de combinaciones: no sabe de tu estilo ni de lo que ya tienes gastado.

## Pegas conocidas

1. **Ordenador y móvil solo comparten armario si conectas los dos a Dropbox.** Se sincroniza con la app abierta: si aceptas el outfit de mañana en el ordenador y no abres la app en el móvil, su aviso no lo sabrá.
2. **En iPhone las notificaciones solo funcionan si añades la web a la pantalla de inicio** (iOS 16.4 o más). Hay que explicarlo en la app.
3. **Sin Dropbox, los datos solo están en el dispositivo.** Por eso la copia de seguridad y el almacenamiento persistente. Cada cambio se escribe en el disco al momento (`strict` en `db.js`): sin eso, en dos pruebas en el emulador de Android con un reinicio en seco justo después de guardar, se perdía el armario entero; con eso, no se perdió nada.
4. **El riesgo principal es la pereza:** si meter ropa o contestar la notificación cuesta más de unos segundos, la gente la deja. La fase 1 prioriza que eso sea rápido.
