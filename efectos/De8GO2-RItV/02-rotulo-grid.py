"""Render del efecto. Requiere Python, Pillow, NumPy, FFmpeg y la fuente indicada."""

from functools import lru_cache
from fractions import Fraction
from pathlib import Path
import shutil
import subprocess
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

SIZE = (384, 288)
BG = (18, 30, 43)
FG = (242, 242, 235)
FONTS = ('Arial.ttf', 'Arial Bold.ttf', 'Arial Black.ttf')
FONT_ROOT = Path('/System/Library/Fonts/Supplemental')
RATE = Fraction(30000, 1001)

def tiles_to_mask(values):
    return np.uint8(np.repeat(np.repeat(np.asarray(values,dtype=np.uint8).reshape(3,3),96,axis=0),128,axis=1)*255)


@lru_cache(maxsize=256)
def glyph_mask(word, font_name, tracking):
    face,_,index=font_name.partition("#")
    directory=FONT_ROOT.parent if index else FONT_ROOT
    font=ImageFont.truetype(str(directory/face),100,index=int(index or 0))
    a,b,c,d=font.getbbox(word)
    margin=2*len(word)*abs(tracking)+8
    glyph=Image.new("L",(c-a+2*margin,d-b+4))
    draw=ImageDraw.Draw(glyph)
    if tracking:
        for i,char in enumerate(word):
            x=margin-a+font.getlength(word[:i+1])-font.getlength(char)+i*tracking
            draw.text((x,2-b),char,font=font,fill=255)
    else:
        draw.text((margin-a,2-b),word,font=font,fill=255)
    return glyph.crop(glyph.getbbox())


def text_mask(word, font_name, box, hole=None, tracking=0):
    canvas=Image.new("L",SIZE)
    x0,y0,x1,y1=(round(v) for v in box)
    glyph=glyph_mask(word,font_name,tracking)
    canvas.paste(glyph.resize((max(1,x1-x0),max(1,y1-y0)),Image.Resampling.LANCZOS),(x0,y0))
    if hole:
        x,y,rx,ry=hole
        ImageDraw.Draw(canvas).ellipse((x-rx,y-ry,x+rx,y+ry),fill=0)
    return np.asarray(canvas)


def fit_box(keys,i,variant):
    if variant=="a" and len(keys)>2:
        keys=[keys[0],keys[-1]]
    times,boxes=zip(*keys)
    return [float(np.interp(i,times,axis)) for axis in zip(*boxes)]


def reconstruct_text(i, layers, variant):
    result=np.zeros((SIZE[1],SIZE[0]),dtype=np.uint8)
    for component in layers:
        active=component["active"]
        if active and active[0]<=i<active[1]:
            font=component["font"] if variant=="b" else FONTS[0]
            hole=component["fitted_hole"] if variant=="b" else None
            tracking=component.get("tracking",0) if variant=="b" else 0
            mask=text_mask(component["word"],font,fit_box(component["keyframes"],i,variant),hole,tracking)
            result=np.maximum(result,mask)
    return result


def scenery(name,i,recipe):
    if name=="01-cuadricula":
        entered=np.array(i>=np.array(recipe["b"]),dtype=np.uint8).reshape(3,3)
        image=Image.new("RGB",SIZE,"#1b2c3e")
        draw=ImageDraw.Draw(image)
        colors=["#9ae6c4","#80ceb4","#73bca4","#a1dfc7","#8ad9a9","#83c3b9","#7ac9a5","#9fdfad","#66baa2"]
        for y,x in np.argwhere(entered):
            draw.rectangle((128*x,96*y,128*(x+1)-1,96*(y+1)-1),fill=colors[y*3+x])
        return image,tiles_to_mask(entered)
    image=Image.new("RGB",SIZE,BG)
    if name=="03-oclusion-tipo" and i>=recipe[0].get("flash_start",27):
        image=Image.new("RGB",SIZE,"#f3f3ec")
        return image,np.zeros((SIZE[1],SIZE[0]),dtype=np.uint8)
    if name=="02-rotulo-grid" and i>=recipe[0].get("frame_start",35):
        image=Image.new("RGB",SIZE,"#f3f3ec")
        y0,y1=recipe[0]["band_rows"]
        ImageDraw.Draw(image).rectangle((13,y0,370,y1-1),fill=BG)
    alpha=reconstruct_text(i,recipe,"b")
    image.paste(FG,(0,0,*SIZE),Image.fromarray(alpha))
    if name in ("02-rotulo-grid","03-oclusion-tipo") and recipe[0]["active"]:
        active=recipe[0]["active"]
        if active[0]<=i<active[1]:
            occluder=recipe[0].get("occluder") or recipe[0].get("fitted_hole")
            x,y,rx,ry=occluder
            ImageDraw.Draw(image).ellipse((x-rx,y-ry,x+rx,y+ry),fill="#29425d")
    return image,alpha


def encode(images,path):
    with subprocess.Popen([shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg","-v","error","-y","-f","rawvideo","-pixel_format","rgb24","-video_size",
                           f"{SIZE[0]}x{SIZE[1]}","-framerate",str(RATE),"-i","-","-an","-c:v","libx264",
                           "-crf","17","-pix_fmt","yuv420p","-movflags","+faststart",str(path)],stdin=subprocess.PIPE) as p:
        for image in images:
            p.stdin.write(image.tobytes())
        p.stdin.close()
        if p.wait():
            raise RuntimeError(f"FFmpeg did not encode {path.name}.")


EFFECT = '02-rotulo-grid'
RECIPE = [{'word': 'Gr', 'roi': [40, 104, 164, 183], 'n': [4, 35], 'area': 280, 'min_area': 18, 'threshold': 219, 'minimum_height': 20, 'occluder': [188, 158, 34, 65], 'active': [5, 35], 'keyframes': [[5, [81, 104, 164, 178]], [9, [61, 104, 164, 178]], [10, [58, 104, 164, 178]], [11, [55, 104, 164, 178]], [12, [53, 104, 164, 178]], [13, [51, 104, 164, 178]], [14, [50, 104, 164, 178]], [18, [45, 104, 164, 178]], [19, [44, 104, 164, 178]], [20, [43, 104, 164, 178]], [21, [42, 104, 164, 178]], [22, [42, 104, 164, 178]], [23, [41, 104, 164, 178]], [27, [40, 104, 164, 178]], [28, [40, 104, 164, 178]], [29, [40, 104, 164, 178]], [30, [40, 104, 164, 178]], [31, [40, 104, 164, 178]], [32, [40, 104, 164, 178]]], 'font': 'HelveticaNeue.ttc#9', 'tracking': -6, 'font_margin': 0.006009248610645834, 'fitted_hole': None, 'font_fit_iou': 0.4343030690537084, 'frame_start': 25, 'band_rows': [89, 196]}, {'word': 'Cut', 'roi': [220, 111, 346, 180], 'n': [4, 35], 'area': 240, 'min_area': 18, 'threshold': 219, 'minimum_height': 19, 'gated_by_frame': True, 'active': [25, 35], 'keyframes': [[27, [221, 111, 346, 178]], [29, [221, 111, 346, 178]], [30, [220, 111, 346, 178]], [31, [220, 111, 346, 178]], [32, [220, 111, 345, 178]]], 'font': 'Arial.ttf', 'tracking': -3, 'font_margin': 0.031116874306663822, 'fitted_hole': None, 'font_fit_iou': 0.48578042328042326}]
FRAMES = 35

if __name__ == "__main__":
    if len(sys.argv) > 2:
        raise SystemExit("Uso: python <efecto>.py [salida.mp4]")
    output = Path(sys.argv[1]) if len(sys.argv) == 2 else Path(__file__).with_suffix(".mp4")
    encode((scenery(EFFECT, index, RECIPE)[0] for index in range(FRAMES)), output)
