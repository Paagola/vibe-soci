# Render local de una receta por hitos. Requiere Pillow, FFmpeg y las fuentes indicadas.

from bisect import bisect_right
import math, re, shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

WIDTH = 216
HEIGHT = 384
COLOR=re.compile('#[\\dA-F]{6}\\Z',re.I)
GEOMETRY = {'elipse', 'orbita', 'mascara', 'texto', 'barrido', 'rectangulo'}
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


RECIPE = {'version': 2, 'operacion': 'rectangulo', 'fondo': '#252832', 'hitos': [{'tiempo_s': 0.0, 'capas': [{'forma': 'poligono', 'color': '#FFFFFF', 'puntos': [[0.1333333, 0.7833333], [0.3111111, 0.7833333], [0.3333333, 0.7916667], [0.3481481, 0.8041667], [0.3481481, 0.9041667], [0.3333333, 0.9166667], [0.3111111, 0.925], [0.1333333, 0.925], [0.1111111, 0.9166667], [0.0962963, 0.9041667], [0.0962963, 0.8041667], [0.1111111, 0.7916667]]}, {'forma': 'poligono', 'color': '#202B66', 'puntos': [[0.4148148, 0.75], [0.5851852, 0.75], [0.6074074, 0.7583333], [0.6222222, 0.7708333], [0.6222222, 0.8666667], [0.6074074, 0.8791667], [0.5851852, 0.8875], [0.4148148, 0.8875], [0.3925926, 0.8791667], [0.3777778, 0.8666667], [0.3777778, 0.7708333], [0.3925926, 0.7583333]]}, {'forma': 'poligono', 'color': '#267270', 'puntos': [[0.6814815, 0.7125], [0.8444444, 0.7125], [0.8666667, 0.7208333], [0.8814815, 0.7333333], [0.8814815, 0.825], [0.8666667, 0.8375], [0.8444444, 0.8458333], [0.6814815, 0.8458333], [0.6592593, 0.8375], [0.6444444, 0.825], [0.6444444, 0.7333333], [0.6592593, 0.7208333]]}, {'forma': 'rectangulo', 'color': '#363B49', 'inicio': [0.1703704, 0.8375], 'fin': [0.2740741, 0.875]}, {'forma': 'elipse', 'color': '#A9B6F9', 'inicio': [0.4592593, 0.8], 'fin': [0.5333333, 0.8416667]}, {'forma': 'poligono', 'color': '#D8EDB1', 'puntos': [[0.762963, 0.75], [0.8222222, 0.8083333], [0.7037037, 0.8083333]]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'elige', 'centro': [0.4222222, 0.5583333], 'familia': 'Arial Black', 'tamano': 0.05416666666666667, 'giro': 0}, {'forma': 'texto', 'color': '#F9E747', 'texto': 'tus', 'centro': [0.562963, 0.6], 'familia': 'Arial', 'tamano': 0.0625, 'giro': 7}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'opciones', 'centro': [0.4962963, 0.6458333], 'familia': 'Arial Black', 'tamano': 0.06666666666666667, 'giro': 0}]}, {'tiempo_s': 0.16666666666666666, 'capas': [{'forma': 'poligono', 'color': '#FFFFFF', 'puntos': [[0.1259259, 0.7583333], [0.3111111, 0.7583333], [0.3333333, 0.7666667], [0.3481481, 0.7791667], [0.3481481, 0.8833333], [0.3333333, 0.8958333], [0.3111111, 0.9041667], [0.1259259, 0.9041667], [0.1037037, 0.8958333], [0.0888889, 0.8833333], [0.0888889, 0.7791667], [0.1037037, 0.7666667]]}, {'forma': 'poligono', 'color': '#202B66', 'puntos': [[0.4148148, 0.7875], [0.5851852, 0.7875], [0.6074074, 0.7958333], [0.6222222, 0.8083333], [0.6222222, 0.9041667], [0.6074074, 0.9166667], [0.5851852, 0.925], [0.4148148, 0.925], [0.3925926, 0.9166667], [0.3777778, 0.9041667], [0.3777778, 0.8083333], [0.3925926, 0.7958333]]}, {'forma': 'poligono', 'color': '#267270', 'puntos': [[0.6814815, 0.7666667], [0.8444444, 0.7666667], [0.8666667, 0.775], [0.8814815, 0.7875], [0.8814815, 0.8791667], [0.8666667, 0.8916667], [0.8444444, 0.9], [0.6814815, 0.9], [0.6592593, 0.8916667], [0.6444444, 0.8791667], [0.6444444, 0.7875], [0.6592593, 0.775]]}, {'forma': 'rectangulo', 'color': '#363B49', 'inicio': [0.162963, 0.8125], 'fin': [0.2666667, 0.85]}, {'forma': 'elipse', 'color': '#A9B6F9', 'inicio': [0.4592593, 0.8375], 'fin': [0.5333333, 0.8791667]}, {'forma': 'poligono', 'color': '#D8EDB1', 'puntos': [[0.762963, 0.8041667], [0.8222222, 0.8625], [0.7037037, 0.8625]]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'elige', 'centro': [0.4222222, 0.5583333], 'familia': 'Arial Black', 'tamano': 0.05416666666666667, 'giro': 0}, {'forma': 'texto', 'color': '#F9E747', 'texto': 'tus', 'centro': [0.562963, 0.6], 'familia': 'Arial', 'tamano': 0.0625, 'giro': 7}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'opciones', 'centro': [0.4962963, 0.6458333], 'familia': 'Arial Black', 'tamano': 0.06666666666666667, 'giro': 0}]}, {'tiempo_s': 0.3333333333333333, 'capas': [{'forma': 'poligono', 'color': '#FFFFFF', 'puntos': [[0.1259259, 0.7625], [0.3111111, 0.7625], [0.3333333, 0.7708333], [0.3481481, 0.7833333], [0.3481481, 0.8875], [0.3333333, 0.9], [0.3111111, 0.9083333], [0.1259259, 0.9083333], [0.1037037, 0.9], [0.0888889, 0.8875], [0.0888889, 0.7833333], [0.1037037, 0.7708333]]}, {'forma': 'poligono', 'color': '#202B66', 'puntos': [[0.4148148, 0.7833333], [0.5851852, 0.7833333], [0.6074074, 0.7916667], [0.6222222, 0.8041667], [0.6222222, 0.9], [0.6074074, 0.9125], [0.5851852, 0.9208333], [0.4148148, 0.9208333], [0.3925926, 0.9125], [0.3777778, 0.9], [0.3777778, 0.8041667], [0.3925926, 0.7916667]]}, {'forma': 'poligono', 'color': '#267270', 'puntos': [[0.6814815, 0.7666667], [0.8444444, 0.7666667], [0.8666667, 0.775], [0.8814815, 0.7875], [0.8814815, 0.8791667], [0.8666667, 0.8916667], [0.8444444, 0.9], [0.6814815, 0.9], [0.6592593, 0.8916667], [0.6444444, 0.8791667], [0.6444444, 0.7875], [0.6592593, 0.775]]}, {'forma': 'rectangulo', 'color': '#363B49', 'inicio': [0.162963, 0.8166667], 'fin': [0.2666667, 0.8541667]}, {'forma': 'elipse', 'color': '#A9B6F9', 'inicio': [0.4592593, 0.8333333], 'fin': [0.5333333, 0.875]}, {'forma': 'poligono', 'color': '#D8EDB1', 'puntos': [[0.762963, 0.8041667], [0.8222222, 0.8625], [0.7037037, 0.8625]]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'elige', 'centro': [0.4222222, 0.5583333], 'familia': 'Arial Black', 'tamano': 0.05416666666666667, 'giro': 0}, {'forma': 'texto', 'color': '#F9E747', 'texto': 'tus', 'centro': [0.562963, 0.6], 'familia': 'Arial', 'tamano': 0.0625, 'giro': 7}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'opciones', 'centro': [0.4962963, 0.6458333], 'familia': 'Arial Black', 'tamano': 0.06666666666666667, 'giro': 0}]}, {'tiempo_s': 0.5333333333333333, 'capas': [{'forma': 'poligono', 'color': '#FFFFFF', 'puntos': [[0.1259259, 0.7666667], [0.3111111, 0.7666667], [0.3333333, 0.775], [0.3481481, 0.7875], [0.3481481, 0.8916667], [0.3333333, 0.9041667], [0.3111111, 0.9125], [0.1259259, 0.9125], [0.1037037, 0.9041667], [0.0888889, 0.8916667], [0.0888889, 0.7875], [0.1037037, 0.775]]}, {'forma': 'poligono', 'color': '#202B66', 'puntos': [[0.4148148, 0.775], [0.5851852, 0.775], [0.6074074, 0.7833333], [0.6222222, 0.7958333], [0.6222222, 0.8916667], [0.6074074, 0.9041667], [0.5851852, 0.9125], [0.4148148, 0.9125], [0.3925926, 0.9041667], [0.3777778, 0.8916667], [0.3777778, 0.7958333], [0.3925926, 0.7833333]]}, {'forma': 'poligono', 'color': '#267270', 'puntos': [[0.6814815, 0.7666667], [0.8444444, 0.7666667], [0.8666667, 0.775], [0.8814815, 0.7875], [0.8814815, 0.8791667], [0.8666667, 0.8916667], [0.8444444, 0.9], [0.6814815, 0.9], [0.6592593, 0.8916667], [0.6444444, 0.8791667], [0.6444444, 0.7875], [0.6592593, 0.775]]}, {'forma': 'rectangulo', 'color': '#363B49', 'inicio': [0.162963, 0.8208333], 'fin': [0.2666667, 0.8583333]}, {'forma': 'elipse', 'color': '#A9B6F9', 'inicio': [0.4592593, 0.825], 'fin': [0.5333333, 0.8666667]}, {'forma': 'poligono', 'color': '#D8EDB1', 'puntos': [[0.762963, 0.8041667], [0.8222222, 0.8625], [0.7037037, 0.8625]]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'elige', 'centro': [0.4222222, 0.5583333], 'familia': 'Arial Black', 'tamano': 0.05416666666666667, 'giro': 0}, {'forma': 'texto', 'color': '#F9E747', 'texto': 'tus', 'centro': [0.562963, 0.6], 'familia': 'Arial', 'tamano': 0.0625, 'giro': 7}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'opciones', 'centro': [0.4962963, 0.6458333], 'familia': 'Arial Black', 'tamano': 0.06666666666666667, 'giro': 0}]}, {'tiempo_s': 0.7, 'capas': [{'forma': 'poligono', 'color': '#FFFFFF', 'puntos': [[0.1259259, 0.7625], [0.3111111, 0.7625], [0.3333333, 0.7708333], [0.3481481, 0.7833333], [0.3481481, 0.8875], [0.3333333, 0.9], [0.3111111, 0.9083333], [0.1259259, 0.9083333], [0.1037037, 0.9], [0.0888889, 0.8875], [0.0888889, 0.7833333], [0.1037037, 0.7708333]]}, {'forma': 'poligono', 'color': '#202B66', 'puntos': [[0.4148148, 0.7708333], [0.5851852, 0.7708333], [0.6074074, 0.7791667], [0.6222222, 0.7916667], [0.6222222, 0.8875], [0.6074074, 0.9], [0.5851852, 0.9083333], [0.4148148, 0.9083333], [0.3925926, 0.9], [0.3777778, 0.8875], [0.3777778, 0.7916667], [0.3925926, 0.7791667]]}, {'forma': 'poligono', 'color': '#267270', 'puntos': [[0.6814815, 0.7708333], [0.8444444, 0.7708333], [0.8666667, 0.7791667], [0.8814815, 0.7916667], [0.8814815, 0.8833333], [0.8666667, 0.8958333], [0.8444444, 0.9041667], [0.6814815, 0.9041667], [0.6592593, 0.8958333], [0.6444444, 0.8833333], [0.6444444, 0.7916667], [0.6592593, 0.7791667]]}, {'forma': 'rectangulo', 'color': '#363B49', 'inicio': [0.162963, 0.8166667], 'fin': [0.2666667, 0.8541667]}, {'forma': 'elipse', 'color': '#A9B6F9', 'inicio': [0.4592593, 0.8208333], 'fin': [0.5333333, 0.8625]}, {'forma': 'poligono', 'color': '#D8EDB1', 'puntos': [[0.762963, 0.8083333], [0.8222222, 0.8666667], [0.7037037, 0.8666667]]}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'elige', 'centro': [0.4222222, 0.5583333], 'familia': 'Arial Black', 'tamano': 0.05416666666666667, 'giro': 0}, {'forma': 'texto', 'color': '#F9E747', 'texto': 'tus', 'centro': [0.562963, 0.6], 'familia': 'Arial', 'tamano': 0.0625, 'giro': 7}, {'forma': 'texto', 'color': '#FFFFFF', 'texto': 'opciones', 'centro': [0.4962963, 0.6458333], 'familia': 'Arial Black', 'tamano': 0.06666666666666667, 'giro': 0}]}, {'tiempo_s': 0.8666666666666667, 'capas': [{'forma': 'poligono', 'color': '#FFFFFF', 'puntos': [[0.1259259, 0.7666667], [0.3111111, 0.7666667], [0.3333333, 0.775], [0.3481481, 0.7875], [0.3481481, 0.8916667], [0.3333333, 0.9041667], [0.3111111, 0.9125], [0.1259259, 0.9125], [0.1037037, 0.9041667], [0.0888889, 0.8916667], [0.0888889, 0.7875], [0.1037037, 0.775]]}, {'forma': 'poligono', 'color': '#202B66', 'puntos': [[0.4148148, 0.775], [0.5851852, 0.775], [0.6074074, 0.7833333], [0.6222222, 0.7958333], [0.6222222, 0.8916667], [0.6074074, 0.9041667], [0.5851852, 0.9125], [0.4148148, 0.9125], [0.3925926, 0.9041667], [0.3777778, 0.8916667], [0.3777778, 0.7958333], [0.3925926, 0.7833333]]}, {'forma': 'poligono', 'color': '#267270', 'puntos': [[0.6814815, 0.7666667], [0.8444444, 0.7666667], [0.8666667, 0.775], [0.8814815, 0.7875], [0.8814815, 0.8791667], [0.8666667, 0.8916667], [0.8444444, 0.9], [0.6814815, 0.9], [0.6592593, 0.8916667], [0.6444444, 0.8791667], [0.6444444, 0.7875], [0.6592593, 0.775]]}, {'forma': 'rectangulo', 'color': '#363B49', 'inicio': [0.162963, 0.8208333], 'fin': [0.2666667, 0.8583333]}, {'forma': 'elipse', 'color': '#A9B6F9', 'inicio': [0.4592593, 0.825], 'fin': [0.5333333, 0.8666667]}, {'forma': 'poligono', 'color': '#D8EDB1', 'puntos': [[0.762963, 0.8041667], [0.8222222, 0.8625], [0.7037037, 0.8625]]}, {'forma': 'texto', 'color': '#252832', 'texto': 'elige', 'centro': [0.4222222, 0.5583333], 'familia': 'Arial Black', 'tamano': 0.05416666666666667, 'giro': 0}, {'forma': 'texto', 'color': '#252832', 'texto': 'tus', 'centro': [0.562963, 0.6], 'familia': 'Arial', 'tamano': 0.0625, 'giro': 7}, {'forma': 'texto', 'color': '#252832', 'texto': 'opciones', 'centro': [0.4962963, 0.6458333], 'familia': 'Arial Black', 'tamano': 0.06666666666666667, 'giro': 0}]}]}

if __name__ == "__main__":
    output = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).with_suffix(".mp4")
    render(RECIPE,output)
