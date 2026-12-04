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


EFFECT = '05-palabras-y-cartela'
RECIPE = [{'word': 'lo', 'roi': [42, 82, 74, 114], 'n': [0, 46], 'area': 5, 'min_area': 3, 'threshold': 196, 'active': [1, 46], 'keyframes': [[1, [48, 101, 61, 114]], [2, [49, 100, 62, 114]], [3, [49, 98, 62, 112]], [4, [50, 96, 63, 110]], [5, [50, 94, 63, 108]], [6, [51, 93, 63, 106]], [7, [51, 92, 64, 105]], [8, [51, 91, 64, 104]], [9, [52, 90, 65, 104]], [10, [52, 89, 65, 103]], [11, [53, 89, 65, 102]], [18, [55, 87, 67, 100]], [19, [55, 86, 67, 100]], [20, [55, 86, 67, 100]], [21, [55, 86, 68, 99]], [22, [56, 86, 68, 99]], [23, [56, 86, 68, 99]], [24, [56, 86, 68, 99]], [25, [56, 86, 68, 99]], [26, [56, 86, 68, 99]], [27, [56, 86, 69, 99]], [28, [56, 85, 69, 99]], [29, [57, 86, 69, 99]], [35, [57, 86, 69, 99]], [36, [57, 86, 69, 99]], [37, [57, 86, 70, 99]], [38, [57, 86, 70, 99]], [39, [57, 86, 70, 99]], [40, [58, 85, 70, 98]], [41, [58, 85, 70, 98]], [42, [58, 84, 70, 97]], [43, [58, 82, 70, 95]], [44, [58, 82, 70, 93]], [45, [58, 82, 70, 89]]], 'font': 'Arial Bold.ttf', 'tracking': -6, 'font_margin': 0.005153420967196287, 'fitted_hole': None, 'font_fit_iou': 0.8448667044809983}, {'word': 'único', 'roi': [89, 111, 153, 155], 'n': [0, 46], 'area': 9, 'min_area': 3, 'threshold': 196, 'active': [4, 46], 'keyframes': [[4, [96, 141, 138, 155]], [5, [97, 139, 139, 153]], [6, [97, 136, 139, 150]], [7, [97, 134, 139, 148]], [8, [98, 132, 139, 146]], [9, [98, 131, 139, 144]], [10, [98, 130, 139, 143]], [11, [98, 128, 139, 142]], [18, [100, 125, 140, 138]], [19, [100, 124, 140, 138]], [20, [100, 124, 140, 137]], [21, [100, 124, 141, 137]], [22, [100, 124, 141, 137]], [23, [100, 123, 141, 137]], [24, [100, 123, 141, 136]], [25, [101, 123, 141, 136]], [26, [101, 123, 141, 136]], [27, [101, 123, 141, 136]], [28, [101, 123, 141, 136]], [29, [101, 122, 141, 136]], [35, [101, 122, 141, 135]], [36, [101, 122, 141, 135]], [37, [101, 122, 141, 135]], [38, [101, 122, 141, 135]], [39, [101, 122, 141, 135]], [40, [102, 122, 141, 135]], [41, [102, 122, 141, 135]], [42, [102, 121, 141, 134]], [43, [102, 119, 141, 133]], [44, [102, 117, 141, 130]], [45, [102, 113, 141, 126]]], 'font': 'Arial Bold.ttf', 'tracking': -6, 'font_margin': 0.06864242344461724, 'fitted_hole': None, 'font_fit_iou': 0.7257029971400704}, {'word': 'tenés', 'roi': [240, 93, 299, 128], 'n': [0, 46], 'area': 9, 'min_area': 3, 'threshold': 196, 'active': [18, 46], 'keyframes': [[18, [255, 95, 297, 109]], [19, [254, 94, 297, 108]], [20, [254, 93, 297, 107]], [21, [254, 93, 296, 106]], [22, [254, 93, 296, 105]], [23, [254, 93, 296, 105]], [24, [254, 93, 296, 104]], [25, [254, 93, 296, 104]], [26, [254, 93, 296, 103]], [27, [254, 93, 296, 103]], [28, [254, 93, 295, 103]], [29, [254, 93, 295, 103]], [35, [253, 93, 295, 102]], [36, [253, 93, 295, 102]], [37, [253, 93, 295, 102]], [38, [253, 93, 295, 102]], [39, [253, 93, 295, 102]], [40, [253, 93, 295, 102]], [41, [253, 93, 295, 102]], [42, [253, 93, 295, 102]], [43, [255, 93, 295, 101]], [44, [255, 93, 295, 98]], [45, [255, 93, 294, 94]]], 'font': 'HelveticaNeue.ttc#9', 'tracking': -6, 'font_margin': 0.013126215387384066, 'fitted_hole': None, 'font_fit_iou': 0.4872965800410595}, {'word': 'que', 'roi': [69, 185, 108, 222], 'n': [0, 46], 'area': 8, 'min_area': 3, 'threshold': 196, 'active': [10, 46], 'keyframes': [[10, [78, 212, 107, 222]], [11, [78, 209, 107, 222]], [18, [80, 196, 108, 209]], [19, [80, 196, 108, 209]], [20, [80, 195, 108, 208]], [21, [80, 194, 108, 207]], [22, [81, 194, 108, 207]], [23, [81, 193, 108, 206]], [24, [81, 193, 108, 206]], [25, [81, 193, 108, 206]], [26, [81, 192, 108, 205]], [27, [81, 192, 108, 205]], [28, [81, 192, 108, 204]], [29, [81, 191, 108, 204]], [35, [82, 191, 108, 203]], [36, [82, 191, 108, 203]], [37, [82, 191, 108, 203]], [38, [82, 190, 108, 203]], [39, [82, 190, 108, 203]], [40, [82, 190, 108, 203]], [41, [82, 190, 108, 203]], [42, [82, 190, 108, 202]], [43, [82, 189, 108, 201]], [44, [82, 186, 108, 199]], [45, [82, 185, 108, 195]]], 'font': 'HelveticaNeue.ttc#9', 'tracking': -6, 'font_margin': 0.003012476872716885, 'fitted_hole': None, 'font_fit_iou': 0.6121495327102804}, {'word': 'que', 'roi': [224, 141, 278, 204], 'n': [0, 46], 'area': 8, 'min_area': 3, 'threshold': 196, 'active': [18, 46], 'keyframes': [[18, [241, 169, 270, 182]], [19, [241, 165, 270, 178]], [20, [241, 161, 269, 174]], [21, [241, 158, 269, 171]], [22, [241, 156, 269, 169]], [23, [240, 155, 269, 168]], [24, [240, 154, 269, 167]], [25, [240, 153, 269, 166]], [26, [240, 152, 269, 165]], [27, [240, 152, 269, 164]], [28, [240, 151, 269, 164]], [29, [240, 151, 269, 164]], [35, [240, 150, 268, 162]], [36, [240, 150, 268, 162]], [37, [240, 150, 268, 162]], [38, [240, 150, 268, 162]], [39, [240, 150, 268, 162]], [40, [240, 150, 268, 162]], [41, [240, 150, 268, 162]], [42, [240, 150, 268, 162]], [43, [240, 149, 268, 161]], [44, [240, 147, 268, 160]], [45, [240, 142, 268, 155]]], 'font': 'Trebuchet MS Bold.ttf', 'tracking': -6, 'font_margin': 0.06806972023920577, 'fitted_hole': None, 'font_fit_iou': 0.8137151865475565}, {'word': 'hacer', 'roi': [277, 187, 347, 237], 'n': [0, 46], 'area': 9, 'min_area': 3, 'threshold': 196, 'active': [21, 46], 'keyframes': [[21, [300, 221, 343, 234]], [22, [300, 216, 342, 229]], [23, [300, 212, 342, 225]], [24, [300, 209, 342, 222]], [25, [299, 207, 342, 220]], [26, [299, 206, 342, 219]], [27, [299, 204, 341, 217]], [28, [299, 204, 341, 217]], [29, [299, 203, 341, 216]], [35, [299, 201, 340, 214]], [36, [298, 201, 340, 214]], [37, [298, 201, 340, 214]], [38, [298, 201, 340, 214]], [39, [298, 201, 340, 214]], [40, [298, 201, 340, 214]], [41, [298, 201, 340, 214]], [42, [298, 201, 340, 214]], [43, [298, 200, 340, 213]], [44, [298, 199, 340, 211]], [45, [298, 194, 340, 207]]], 'font': 'Arial Bold.ttf', 'tracking': -3, 'font_margin': 0.002063740856844354, 'fitted_hole': None, 'font_fit_iou': 0.7537878787878788}, {'word': '“huella”', 'roi': [91, 155, 295, 247], 'n': [46, 69], 'area': 80, 'min_area': 15, 'threshold': 216, 'door': 0.75, 'active': [46, 69], 'keyframes': [[46, [104, 202, 282, 244]], [52, [104, 181, 282, 223]], [53, [104, 179, 282, 221]], [54, [104, 177, 282, 220]], [55, [104, 176, 282, 218]], [56, [104, 174, 282, 216]], [57, [104, 173, 282, 215]], [58, [104, 172, 282, 214]], [59, [104, 171, 282, 213]], [60, [104, 170, 282, 212]], [61, [104, 169, 282, 211]], [62, [104, 168, 282, 210]], [63, [104, 167, 282, 210]]], 'font': 'Arial Bold.ttf', 'tracking': -6, 'font_margin': 0.10167962199607683, 'fitted_hole': None, 'font_fit_iou': 0.6426307448494454}]
FRAMES = 69

if __name__ == "__main__":
    if len(sys.argv) > 2:
        raise SystemExit("Uso: python <efecto>.py [salida.mp4]")
    output = Path(sys.argv[1]) if len(sys.argv) == 2 else Path(__file__).with_suffix(".mp4")
    encode((scenery(EFFECT, index, RECIPE)[0] for index in range(FRAMES)), output)
