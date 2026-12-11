#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"
salida="${1:-salida}"
mkdir "$salida"
mkdir -p "$salida/proyecciones" "$salida/bocetos" "$salida/bocetos-secuencia"

t0=$(python3 -c 'import time; print(time.time())')

python3 -B motor/proyectar-cpu.py tomas/reel-coctel.json "$salida/proyecciones" \
  --zonas locales/casa-classic.json \
  --esqueleto esqueleto/coctelero.json \
  --poses poses/coctel-clasico.json \
  --secuencia --fps 15

t1=$(python3 -c 'import time; print(time.time())')

node motor/previsualizar.mjs "$salida/proyecciones" "$salida/bocetos"
node motor/previsualizar.mjs "$salida/proyecciones/secuencia" "$salida/bocetos-secuencia"

python3 -B motor/proyectar-cpu.py tomas/reel-coctel.json "$salida/proyecciones-muestras" \
  --zonas locales/casa-classic.json \
  --esqueleto esqueleto/coctelero.json \
  --poses poses/coctel-clasico.json \
  --muestras
node motor/previsualizar.mjs "$salida/proyecciones-muestras" "$salida/muestras"

t2=$(python3 -c 'import time; print(time.time())')

node motor/lamina.mjs tomas/reel-coctel.json "$salida/bocetos" "$salida/lamina-reel.png" "Casa Classic — Reel Cóctel (Sin Blender)"

ffmpeg -y -framerate 15 -pattern_type glob -i "$salida/bocetos-secuencia/*.png" \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$salida/reel-guia.mp4" -loglevel error

t3=$(python3 -c 'import time; print(time.time())')

python3 -c "
t0, t1, t2, t3 = $t0, $t1, $t2, $t3
print(f'Proyección CPU: {t1-t0:.2f}s | Rasterizado PNG: {t2-t1:.2f}s | Lámina+MP4: {t3-t2:.2f}s | Total: {t3-t0:.2f}s')
"
