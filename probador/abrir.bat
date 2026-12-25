@echo off
rem La primera vez instala todo en esta carpeta. Despues solo abre el programa
cd /d "%~dp0"
if exist venv\listo goto abrir
python -m venv venv || goto error
venv\Scripts\python -m pip install -r requirements.txt || goto error
rem Sin sus dependencias: una es la pieza que solo permite uso no comercial
venv\Scripts\python -m pip install --no-deps https://github.com/fashn-AI/fashn-vton-1.5/archive/194a30deb69ebf9acc445a13a8695a0d85aa16ea.zip || goto error
echo ok> venv\listo
:abrir
venv\Scripts\python probador.py %*
:error
pause
