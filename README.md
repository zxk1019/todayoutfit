# TODAYOUTFIT

[English](README.en.md)

App gratis y open source que sabe qué ropa tienes y cuál está en la cesta, y cada noche te propone qué ponerte mañana según el tiempo.

![Recomendación para mañana, muñeco 3D y armario](docs/captura.png)

Funciona en el navegador del móvil y del ordenador, y se puede instalar como app. No hace falta cuenta, ni claves, ni IA de pago.

**Úsala aquí: https://todayoutfit.iamzxk1019.workers.dev**

## Qué hace

- **Tu armario:** llénalo tocando colores (cada toque es una prenda), o haz una foto con varias prendas y la app quita el fondo, las separa y detecta el color. En la ropa lisa o con un logo quita también las sombras y casi todas las arrugas, y siempre puedes volver a la foto original. También vale la foto del producto de una tienda.
- **Cesta:** marcas lo que has puesto a lavar y no te lo recomienda hasta que vuelve a estar listo (1 o 2 días). Si se te olvida, puedes apuntarlo al día siguiente.
- **Recomendación por reglas, sin IA:** temperatura, lluvia, colores, formalidad y no repetir lo de hace poco. Aprende de lo que no te gusta.
- **Lo que quieras sí o sí:** toca una prenda para fijarla y la app busca el resto del outfit.
- **Aviso de la noche:** a la hora que elijas, una notificación con el outfit de mañana.
- **Diario:** lo que llevaste cada día, con una foto si quieres.
- **Maleta:** para un viaje, te dice qué llevarte y qué ponerte cada día según el tiempo del destino.
- **Antes de comprar:** mira de cuántas formas se combina una prenda con lo que ya tienes.
- **Qué te falta:** compara tu ropa con un año de tiempo en tu ciudad y dice qué prenda te daría más outfits. A veces, ninguna.
- **Estadísticas:** lo que más te pones, lo que no usas y el coste por uso.
- **Móvil y ordenador sincronizados (opcional):** con tu propio Dropbox.
- **Copia de seguridad:** exporta e importa todo en un archivo.
- **Tu propia IA (extra opcional):** con tu clave o con Ollama, pide cosas como "algo para una cita". Sin esto la app funciona igual.
- **Muñeco 3D realista:** una persona con tu género, tu altura, tu peso y las medidas que quieras poner, vestida con el outfit. La cara la diseñas tú: piel, rasgos, pelo, forma de la cara, ojos, cejas, nariz y boca. Es un parecido, no un retrato. La ropa con foto sale con su dibujo, también en las mangas, y con otra foto por detrás se ve la espalda de verdad. De cada prenda eliges si es corta o larga, ceñida o ancha. El calzado solo lleva su color.
- **Probador virtual (extra opcional):** te pone la ropa en una foto tuya, con un [programa](probador/README.md) para ordenadores con gráfica NVIDIA.
- **En español, inglés, francés y chino.**

## Privacidad

Tu ropa, tus fotos y tu historial se guardan en tu dispositivo, no en un servidor nuestro. Esto es lo único que sale de él:

| Qué | A dónde | Cuándo |
|---|---|---|
| Las coordenadas de tu ciudad y del destino de tus viajes, y las ciudades que buscas | [Open-Meteo](https://open-meteo.com/) | Al mirar el tiempo o calcular qué te falta |
| La dirección para mandarte el aviso, la hora y la zona horaria | El servidor de la app (Cloudflare) y el servicio de avisos de tu navegador | Solo si activas el aviso |
| Tu ropa, tus fotos, tu historial y las medidas del muñeco | Una carpeta de tu Dropbox, la única que puede ver la app | Solo si conectas Dropbox |
| La lista de tu ropa disponible, lo que has llevado esta semana, el tiempo y lo que escribas (ni fotos ni ciudad) | El servicio de IA que elijas | Solo si pones tu propia IA y le preguntas |
| Tu foto y la de la ropa que te pruebas | Al programa del probador, en tu mismo ordenador | Solo si usas el probador virtual |
| Nada tuyo: solo se descargan los modelos de IA | CDN de IMG.LY; también Hugging Face y jsDelivr si activas detectar el tipo | La primera vez que usas fotos |

Si no conectas Dropbox, los datos están solo en tu dispositivo: si borras los del navegador, los pierdes. Haz una copia de vez en cuando.

## Estado

En desarrollo. Está probada en Windows (Chrome) y en un móvil Android (Brave); falta probarla en un iPhone.

- La sincronización está probada con un Dropbox real entre un ordenador y un móvil Android; falta probarla en un iPhone.
- Usar tu propia IA está probado con DeepSeek; con Ollama y los demás servicios, no.
- El probador virtual está probado con fotos de ejemplo en un ordenador con Windows y una RTX 5050.
- En iPhone los avisos solo funcionan con la app añadida a la pantalla de inicio (iOS 16.4 o posterior).
- Una prenda clara fotografiada sobre un fondo claro sale con huecos.

Lo que viene después está en [PLAN.md](PLAN.md).

## Probarla en tu ordenador

Hace falta [Node.js](https://nodejs.org/) 22.19 o posterior.

```
npm install
npm run dev
```

Así funciona todo menos el aviso de la noche. Para probar también el aviso, o publicar tu propia copia gratis en Cloudflare, sigue los pasos de [PLAN.md](PLAN.md#probar-en-local).

## Hecha con

[Vue](https://vuejs.org/), [Vite](https://vite.dev/), [Dexie](https://dexie.org/), [three.js](https://threejs.org/), [@imgly/background-removal](https://github.com/imgly/background-removal-js), [Transformers.js](https://github.com/huggingface/transformers.js) y Cloudflare Workers. El probador usa [FASHN VTON](https://github.com/fashn-AI/fashn-vton-1.5). El cuerpo, la piel, los ojos y el pelo del muñeco son de [MakeHuman](https://static.makehumancommunity.org/), de dominio público ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)); las cejas y las pestañas, de Mindfront para MakeHuman, con la misma licencia. Datos del tiempo de [Open-Meteo](https://open-meteo.com/), con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Su API gratuita es solo para uso no comercial. Letra [Archivo](https://github.com/Omnibus-Type/Archivo), con licencia [OFL 1.1](src/fuentes/LICENCIA-ARCHIVO.txt).

## Licencia

[AGPL-3.0](LICENSE). Puedes usarla, cambiarla y compartirla. Si publicas una versión modificada, también como web, tienes que ofrecer su código con la misma licencia.
