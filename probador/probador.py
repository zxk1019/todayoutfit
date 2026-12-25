# Probador virtual: la app le manda tu foto y la ropa, y devuelve la foto con la ropa puesta.
# Todo pasa en este ordenador. Uso: python probador.py [--web https://tu-copia-de-la-app]
import argparse
import base64
import io
import json
import re
import sys
import threading
import types
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import torch
from huggingface_hub import hf_hub_download
from PIL import Image

PUERTO = 8123
MODELO = Path(__file__).parent / 'modelo'
PASOS = 15  # con mas pasos tarda mas y casi no se nota
MAXIMO = 20 * 1024 * 1024  # bytes de una peticion
CATEGORIAS = {'arriba': 'tops', 'abajo': 'bottoms'}

parser = argparse.ArgumentParser()
parser.add_argument('--web', action='append', default=['https://todayoutfit.iamzxk1019.workers.dev'])
WEBS = [w.rstrip('/') for w in parser.parse_args().web]


def cargar():
    # fashn_human_parser separa la ropa del cuerpo, pero su licencia solo permite uso no comercial.
    # Con fotos de prendas sueltas su resultado no se usa, asi que se cambia por uno vacio
    falso = types.ModuleType('fashn_human_parser')
    falso.FashnHumanParser = lambda device: types.SimpleNamespace(predict=lambda foto: foto[..., 0] * 0)
    falso.CATEGORY_TO_BODY_COVERAGE = {}
    falso.BODY_COVERAGE_TO_LABELS = {None: []}
    falso.LABELS_TO_IDS = {}
    falso.IDENTITY_LABELS = []
    sys.modules['fashn_human_parser'] = falso

    import fashn_vton.pipeline as fashn
    # La postura se busca con el procesador: es un momento y deja sitio en la grafica
    detector = fashn.DWposeDetector
    fashn.DWposeDetector = lambda checkpoints_dir, device: detector(checkpoints_dir=checkpoints_dir, device='cpu')

    print('Preparando el modelo (la primera vez descarga unos 2,3 GB)...')
    hf_hub_download('fashn-ai/fashn-vton-1.5', 'model.safetensors', local_dir=MODELO)
    for archivo in ('yolox_l.onnx', 'dw-ll_ucoco_384.onnx'):
        hf_hub_download('fashn-ai/DWPose', archivo, local_dir=MODELO / 'dwpose')
    return fashn.TryOnPipeline(weights_dir=str(MODELO))


def abrir(texto):
    foto = Image.open(io.BytesIO(base64.b64decode(texto.split(',', 1)[1]))).convert('RGBA')
    fondo = Image.new('RGBA', foto.size, 'white')  # la ropa viene sin fondo
    return Image.alpha_composite(fondo, foto).convert('RGB')


# La app guarda las prendas recortadas al ras, y asi el modelo mezcla la ropa nueva con la de debajo.
# Con margen blanco y la proporcion que espera (2:3) sale limpia
def con_margen(prenda):
    ancho, alto = prenda.size
    lado = round(max(alto, ancho * 1.5) * 1.16)
    fondo = Image.new('RGB', (round(lado / 1.5), lado), 'white')
    fondo.paste(prenda, ((fondo.width - ancho) // 2, (lado - alto) // 2))
    return fondo


def probar(datos):
    foto = abrir(datos['persona'])
    prendas = [(con_margen(abrir(p['foto'])), CATEGORIAS[p['parte']]) for p in datos['prendas'][:2]]
    with turno:
        for prenda, categoria in prendas:
            foto = probador(
                person_image=foto, garment_image=prenda, category=categoria,
                garment_photo_type='flat-lay', num_timesteps=PASOS
            ).images[0]
        torch.cuda.empty_cache()  # deja libre la memoria que no usa mientras espera
    salida = io.BytesIO()
    foto.save(salida, 'JPEG', quality=92)
    return salida.getvalue()


class Peticion(BaseHTTPRequestHandler):
    # Solo contesta a la app: cualquier otra web abierta en el navegador podria intentar usarlo
    def permitida(self):
        web = self.headers.get('Origin', '')
        return web in WEBS or re.fullmatch(r'http://(localhost|127\.0\.0\.1)(:\d+)?', web) is not None

    def responder(self, estado, cuerpo=b'', tipo='text/plain; charset=utf-8'):
        self.send_response(estado)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(cuerpo)))
        self.send_header('Vary', 'Origin')
        if self.permitida():
            self.send_header('Access-Control-Allow-Origin', self.headers['Origin'])
            self.send_header('Access-Control-Allow-Headers', 'content-type')
            self.send_header('Access-Control-Allow-Private-Network', 'true')
        self.end_headers()
        self.wfile.write(cuerpo)

    def do_OPTIONS(self):
        self.responder(204)

    def do_GET(self):
        self.responder(200, b'Probador de TODAYOUTFIT abierto. Vuelve a la app.')

    def do_POST(self):
        tam = int(self.headers.get('Content-Length', 0))
        if not self.permitida() or not 0 < tam <= MAXIMO:
            self.close_connection = True
            return self.responder(403)
        try:
            datos = json.loads(self.rfile.read(tam))
            self.responder(200, probar(datos), 'image/jpeg')
        except (ConnectionError, TimeoutError):
            print('La app ha dejado de esperar.')
        except torch.OutOfMemoryError:
            torch.cuda.empty_cache()
            self.responder(507)
        except Exception as e:
            print('Error:', repr(e))
            self.responder(500)

    def log_message(self, *_):
        pass


if __name__ == '__main__':
    if not torch.cuda.is_available():
        sys.exit('Hace falta una grafica NVIDIA con los drivers al dia.')
    turno = threading.Lock()  # la grafica solo puede con una foto a la vez
    probador = cargar()
    servidor = ThreadingHTTPServer(('127.0.0.1', PUERTO), Peticion)
    print('\nListo. Vuelve a la app y deja esta ventana abierta. Para cerrarlo, Ctrl+C.')
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
