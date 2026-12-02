import {join} from 'node:path';
import {writeFile,mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import {dibujar} from './imagen.js';
import {raiz} from './medios.js';
const dir=join(raiz,'muestras-v2');await mkdir(dir,{recursive:true});
for(const [id,frames] of Object.entries({apertura:[0,5,12,23,35,48,63,89],fresco:[137,140,146,153,161,167,172,175],dente:[193,195,198,203,209,221,248,258]})){
 const piezas=[];for(const [i,n] of frames.entries()){
  const c=await dibujar(n,1,2),b=c.toBuffer('image/jpeg',90);await writeFile(join(dir,`f${n}.jpg`),b);piezas.push({input:await sharp(b).resize(144,256).jpeg().toBuffer(),left:i*147,top:0});
  piezas.push({input:Buffer.from(`<svg width="144" height="24"><text x="5" y="17" fill="#fcf1d4" font-size="14">f${n}</text></svg>`),left:i*147,top:256});
 }await sharp({create:{width:147*frames.length,height:280,channels:3,background:'#211c19'}}).composite(piezas).jpeg({quality:90}).toFile(join(dir,id+'.jpg'));
}
