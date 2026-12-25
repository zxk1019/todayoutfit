# Probador virtual

Programa opcional que te pone la ropa de TODAYOUTFIT en una foto tuya. Se abre en tu ordenador y la app habla con él: ni tu foto ni la de la ropa salen de ahí.

## Qué hace falta

- Windows con una gráfica NVIDIA de la serie 30 o más nueva, con 8 GB y los drivers al día
- [Python](https://www.python.org/downloads/) 3.12 o 3.13, marcando **Add python.exe to PATH** al instalarlo
- Unos 7 GB libres

## Cómo se usa

1. En [la página del proyecto](https://github.com/zxk1019/todayoutfit), pulsa **Code → Download ZIP**, descomprímelo y copia la carpeta `probador` donde quieras. Si vas a programar la app, sácala del proyecto: aquí se instala todo.
2. Doble clic en `abrir.bat`. La primera vez descarga unos 5 GB; después solo tarda unos segundos.
3. Cuando ponga **Listo**, abre la app en ese mismo ordenador, ve a **Ajustes → Extra: probador virtual** y elige una foto tuya.
4. En **Hoy** sale el botón **Pruebamelo**.

Al acabar, cierra la ventana: mientras está abierto ocupa memoria de la gráfica. Para desinstalarlo, borra la carpeta.

Solo contesta a la app publicada y a `localhost`. Si tienes tu propia copia de la app, ábrelo así:

```
abrir.bat --web https://la-direccion-de-tu-copia
```

## Qué puede fallar

- Solo pone la parte de arriba y la de abajo. No pone abrigos, sudaderas, vestidos ni calzado.
- Es aproximado: puede cambiar detalles del fondo o de la piel, y no sirve para saber la talla.
- Si en la foto llevas falda, un pantalón puede salir como falda.
- La foto de la prenda tiene que ser de la prenda sola, no puesta en una persona.

Solo está probado en una RTX 5050 de portátil: una camiseta y un pantalón tardan algo más de un minuto.

## De quién es el modelo

Usa [FASHN VTON v1.5](https://github.com/fashn-AI/fashn-vton-1.5) y [DWPose](https://github.com/IDEA-Research/DWPose), los dos con licencia Apache 2.0. FASHN trae también `fashn-human-parser`, con una licencia que solo permite uso no comercial: aquí no se instala, porque con fotos de prendas sueltas no hace falta.
