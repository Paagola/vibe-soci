# Render local de una receta por hitos. Requiere Pillow, FFmpeg y las fuentes indicadas.

from bisect import bisect_right
import math, re, shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

WIDTH = 216
HEIGHT = 384
COLOR=re.compile('#[\\dA-F]{6}\\Z',re.I)
GEOMETRY = {'mascara', 'barrido', 'elipse', 'orbita', 'rectangulo', 'texto'}
FONTS = {k:Path(v) for k,v in {'Arial': '/System/Library/Fonts/Supplemental/Arial.ttf', 'Arial Black': '/System/Library/Fonts/Supplemental/Arial Black.ttf', 'Arial estrecha': '/System/Library/Fonts/Supplemental/Arial Narrow Bold.ttf'}.items()}

def rgba(value):
    if not isinstance(value, str) or not COLOR.fullmatch(value):
        raise ValueError("El color debe estar en formato #RRGGBB.")
    return tuple(int(value[i:i+2],16) for i in (1,3,5))+(255,)


def point(value):
    if not isinstance(value,list) or len(value)!=2 or not all(number(v,-1,2) for v in value):
        raise ValueError("La posición usa dos coordenadas relativas.")
    return tuple(round(v*s) for v,s in zip(value,(WIDTH,HEIGHT)))


def paint(layer, picture):
    if not isinstance(layer,dict):
        raise ValueError("Cada capa debe ser un objeto.")
    kind = layer.get("forma")
    color = rgba(layer.get("color"))
    draw = ImageDraw.Draw(picture)
    if kind in ("elipse", "rectangulo"):
        require_keys(layer,("forma","color","inicio","fin"),"capa geométrica")
        p,q = point(layer["inicio"]),point(layer["fin"])
        if not (p[0]<q[0] and p[1]<q[1]):
            raise ValueError("Las esquinas de la capa deben estar ordenadas.")
        shape = draw.ellipse if kind == "elipse" else draw.rectangle
        shape((*p,*q),fill=color)
    elif kind == "poligono":
        require_keys(layer,("forma","color","puntos"),"polígono")
        vertices = layer["puntos"]
        if not isinstance(vertices,list) or not 3<=len(vertices)<=32:
            raise ValueError("Un polígono admite entre tres y 32 puntos.")
        draw.polygon([point(v) for v in vertices],fill=color)
    elif kind == "texto":
        require_keys(layer,("forma","color","centro","texto","familia","tamano","giro"),"texto")
        label = guarded_text(layer["texto"],"texto de muestra",48)
        if layer["familia"] not in FONTS or not number(layer["tamano"],.01,.35) or not number(layer["giro"],-180,180):
            raise ValueError("Familia de muestra, tamaño o giro fuera de rango.")
        font = ImageFont.truetype(str(FONTS[layer["familia"]]),round(HEIGHT*layer["tamano"]))
        left,top,right,bottom = draw.textbbox((0,0),label,font=font)
        stamp = Image.new("RGBA",(right-left+4,bottom-top+4))
        ImageDraw.Draw(stamp).text((2-left,2-top),label,font=font,fill=color)
        stamp = stamp.rotate(layer["giro"],expand=True,resample=Image.Resampling.BICUBIC)
        x,y = point(layer["centro"])
        picture.alpha_composite(stamp,(x-stamp.width//2,y-stamp.height//2))
    else:
        raise ValueError("Forma no admitida. Usa texto, rectángulo, elipse o polígono.")


def still_panels(data):
    keys = ("fondo","hitos") if "version" not in data else ("version","operacion","fondo","hitos")
    require_keys(data,keys,"muestra estática")
    if "version" in data and (type(data["version"]) is not int or data["version"] != 2 or data["operacion"] not in GEOMETRY):
        raise ValueError("La receta reproducible requiere versión 2 y una operación admitida.")
    background = rgba(data["fondo"])
    hits = data["hitos"]
    if not isinstance(hits,list) or not 3<=len(hits)<=6:
        raise ValueError("La muestra necesita entre tres y seis hitos.")
    times = []
    panels = []
    for hit in hits:
        require_keys(hit,("tiempo_s","capas"),"hito")
        stamp = hit["tiempo_s"]
        layers = hit["capas"]
        if not number(stamp,0,120) or (times and stamp<=times[-1]) or not isinstance(layers,list) or not 1<=len(layers)<=32:
            raise ValueError("El hito requiere un tiempo creciente y de una a 32 capas.")
        panel = Image.new("RGBA",(WIDTH,HEIGHT),background)
        for layer in layers:
            paint(layer,panel)
        times.append(stamp)
        panels.append(panel)
    return times, panels


def guarded_text(value, name, limit):
    if not isinstance(value, str) or not 1 <= len(value) <= limit or any(ord(c)<32 for c in value):
        raise ValueError(f"{name} debe ser texto breve en una línea.")
    if re.search(r"https?://|(?:^|\s)\.?/[\w.-]+/|[A-Za-z]:\\|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|base64|data:", value, re.I):
        raise ValueError(f"{name} contiene un enlace, una ruta o datos que no se guardan.")
    return value


def require_keys(value, keys, label):
    if not isinstance(value, dict) or set(value) != set(keys):
        raise ValueError(f"Campos inesperados en {label}.")


def number(value, lower, upper):
    return type(value) in (int,float) and math.isfinite(value) and lower <= value <= upper


def interpolate(a, b, t):
    if type(a) in (float, int) and type(b) in (float, int):
        return (1-t)*a+t*b
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return [interpolate(x,y,t) for x,y in zip(a,b)]
    return a


def interpolate_layers(left, right, t):
    if len(left) != len(right):
        return left
    fixed = ('forma', 'color', 'texto', 'familia')
    return [{key: interpolate(a[key],b[key],t) for key in a} if a.keys()==b.keys()
            and all(a.get(key)==b.get(key) for key in fixed) else a for a,b in zip(left,right)]


def render(recipe, output):
    times, _ = still_panels(recipe)
    start = times[0]
    fps = 30
    total = max(2, round((times[-1]-start)*fps)+1)
    ffmpeg = [shutil.which('ffmpeg') or '/opt/homebrew/bin/ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24',
              '-s',f'{WIDTH}x{HEIGHT}','-framerate',str(fps),'-i','-','-an',
              '-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',str(output)]
    with subprocess.Popen(ffmpeg, stdin=subprocess.PIPE) as encoder:
        for i in range(total):
            time=min(start+i/fps,times[-1])
            position=max(0,bisect_right(times,time)-1)
            layers=recipe['hitos'][position]['capas']
            if position+1 < len(times):
                t=(time-times[position])/(times[position+1]-times[position])
                layers=interpolate_layers(layers,recipe['hitos'][position+1]['capas'],t)
            frame=Image.new('RGBA',(WIDTH,HEIGHT),rgba(recipe['fondo']))
            for layer in layers:
                paint(layer,frame)
            encoder.stdin.write(frame.convert('RGB').tobytes())
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError('FFmpeg no pudo codificar el efecto.')


RECIPE = {'version': 2, 'operacion': 'rectangulo', 'fondo': '#252832', 'hitos': [{'tiempo_s': 0.0, 'capas': [{'forma': 'rectangulo', 'color': '#FFFFFF', 'inicio': [0.2148148, 0.5666667], 'fin': [0.7777778, 0.65]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.1903704, 0.6570833], 'fin': [0.2244444, 0.67625]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.7681481, 0.53625], 'fin': [0.8022222, 0.5554167]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'mira', 'centro': [0.4888889, 0.5333333], 'familia': 'Arial', 'tamano': 0.04583333333333333, 'giro': 8}, {'forma': 'texto', 'color': '#FF6C19', 'texto': 'Títulos', 'centro': [0.4962963, 0.6083333], 'familia': 'Arial Black', 'tamano': 0.075, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'para tus vídeos', 'centro': [0.4962963, 0.6833333], 'familia': 'Arial', 'tamano': 0.0375, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': ' ', 'centro': [0.4962963, 0.7125], 'familia': 'Arial', 'tamano': 0.03333333333333333, 'giro': 0}]}, {'tiempo_s': 0.16666666666666666, 'capas': [{'forma': 'rectangulo', 'color': '#FFFFFF', 'inicio': [0.2148148, 0.5666667], 'fin': [0.7777778, 0.65]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.1903704, 0.6570833], 'fin': [0.2244444, 0.67625]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.7681481, 0.53625], 'fin': [0.8022222, 0.5554167]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'mira', 'centro': [0.4888889, 0.5333333], 'familia': 'Arial', 'tamano': 0.04583333333333333, 'giro': 8}, {'forma': 'texto', 'color': '#FF6C19', 'texto': 'Títulos', 'centro': [0.4962963, 0.6083333], 'familia': 'Arial Black', 'tamano': 0.075, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'para tus vídeos', 'centro': [0.4962963, 0.6833333], 'familia': 'Arial', 'tamano': 0.0375, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': ' ', 'centro': [0.4962963, 0.7125], 'familia': 'Arial', 'tamano': 0.03333333333333333, 'giro': 0}]}, {'tiempo_s': 0.3, 'capas': [{'forma': 'rectangulo', 'color': '#FFFFFF', 'inicio': [0.2148148, 0.5666667], 'fin': [0.7777778, 0.65]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.1903704, 0.6570833], 'fin': [0.2244444, 0.67625]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.7681481, 0.53625], 'fin': [0.8022222, 0.5554167]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'mira', 'centro': [0.4888889, 0.5333333], 'familia': 'Arial', 'tamano': 0.04583333333333333, 'giro': 8}, {'forma': 'texto', 'color': '#FF6C19', 'texto': 'Títulos', 'centro': [0.4962963, 0.6083333], 'familia': 'Arial Black', 'tamano': 0.075, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'para tus vídeos', 'centro': [0.4962963, 0.6833333], 'familia': 'Arial', 'tamano': 0.0375, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': ' ', 'centro': [0.4962963, 0.7125], 'familia': 'Arial', 'tamano': 0.03333333333333333, 'giro': 0}]}, {'tiempo_s': 0.4666666666666667, 'capas': [{'forma': 'rectangulo', 'color': '#FFFFFF', 'inicio': [0.2222222, 0.5625], 'fin': [0.7703704, 0.6458333]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.1977778, 0.6529167], 'fin': [0.2318519, 0.6720833]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.7607407, 0.5320833], 'fin': [0.7948148, 0.55125]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'mira', 'centro': [0.4888889, 0.5291667], 'familia': 'Arial', 'tamano': 0.04583333333333333, 'giro': 8}, {'forma': 'texto', 'color': '#FF6C19', 'texto': 'Títulos', 'centro': [0.4962963, 0.6041667], 'familia': 'Arial Black', 'tamano': 0.075, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'para tus vídeos', 'centro': [0.4962963, 0.6791667], 'familia': 'Arial', 'tamano': 0.0375, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'con más', 'centro': [0.4962963, 0.7083333], 'familia': 'Arial', 'tamano': 0.03333333333333333, 'giro': 0}]}, {'tiempo_s': 0.6, 'capas': [{'forma': 'rectangulo', 'color': '#FFFFFF', 'inicio': [0.2222222, 0.5625], 'fin': [0.7703704, 0.6458333]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.1977778, 0.6529167], 'fin': [0.2318519, 0.6720833]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.7607407, 0.5320833], 'fin': [0.7948148, 0.55125]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'mira', 'centro': [0.4888889, 0.5291667], 'familia': 'Arial', 'tamano': 0.04583333333333333, 'giro': 8}, {'forma': 'texto', 'color': '#FF6C19', 'texto': 'Títulos', 'centro': [0.4962963, 0.6041667], 'familia': 'Arial Black', 'tamano': 0.075, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'para tus vídeos', 'centro': [0.4962963, 0.6791667], 'familia': 'Arial', 'tamano': 0.0375, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'con más ritmo', 'centro': [0.4962963, 0.7083333], 'familia': 'Arial', 'tamano': 0.03333333333333333, 'giro': 0}]}, {'tiempo_s': 0.7666666666666667, 'capas': [{'forma': 'rectangulo', 'color': '#FFFFFF', 'inicio': [0.2222222, 0.5625], 'fin': [0.7703704, 0.6458333]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.1977778, 0.6529167], 'fin': [0.2318519, 0.6720833]}, {'forma': 'elipse', 'color': '#FF6C19', 'inicio': [0.7607407, 0.5320833], 'fin': [0.7948148, 0.55125]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'mira', 'centro': [0.4888889, 0.5291667], 'familia': 'Arial', 'tamano': 0.04583333333333333, 'giro': 8}, {'forma': 'texto', 'color': '#FF6C19', 'texto': 'Títulos', 'centro': [0.4962963, 0.6041667], 'familia': 'Arial Black', 'tamano': 0.075, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'para tus vídeos', 'centro': [0.4962963, 0.6791667], 'familia': 'Arial', 'tamano': 0.0375, 'giro': 0}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'con más ritmo', 'centro': [0.4962963, 0.7083333], 'familia': 'Arial', 'tamano': 0.03333333333333333, 'giro': 0}]}]}

if __name__ == "__main__":
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_suffix(".mp4")
    render(RECIPE,output)
