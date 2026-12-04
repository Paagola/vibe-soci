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


EFFECT = '03-oclusion-tipo'
RECIPE = [{'word': 'click', 'roi': [49, 61, 329, 187], 'n': [5, 24], 'area': 100, 'min_area': 110, 'threshold': 215, 'hole': [183, 148, 34, 72], 'door': 0.64, 'exclude_flash': True, 'active': [9, 22], 'keyframes': [[9, [67, 80, 320, 179]], [10, [67, 76, 320, 174]], [11, [67, 72, 320, 170]], [14, [68, 67, 319, 164]], [15, [68, 66, 319, 163]], [16, [68, 65, 319, 163]], [17, [68, 64, 319, 162]], [18, [67, 63, 320, 161]], [21, [60, 61, 327, 161]]], 'font': 'Arial.ttf', 'tracking': -6, 'font_margin': 0.028731588838380895, 'fitted_hole': [192, 148, 43, 72], 'font_fit_iou': 0.6944477755126514, 'flash_start': 22}]
FRAMES = 27

if __name__ == "__main__":
    if len(sys.argv) > 2:
        raise SystemExit("Uso: python <efecto>.py [salida.mp4]")
    output = Path(sys.argv[1]) if len(sys.argv) == 2 else Path(__file__).with_suffix(".mp4")
    encode((scenery(EFFECT, index, RECIPE)[0] for index in range(FRAMES)), output)
