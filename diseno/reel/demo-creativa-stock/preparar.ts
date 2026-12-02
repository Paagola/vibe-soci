import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const ejecutar=promisify(execFile),raiz=resolve('diseno/reel/demo-creativa-stock');
const planos=[
  {nombre:'corte',id:2439,desde:.5,frames:300,w:1080,h:1920,x:.5,y:.5},
  {nombre:'huerta',id:3085,desde:.2,frames:300,w:936,h:526,x:.5,y:.5},
  {nombre:'pasta',id:2433,desde:.5,frames:300,w:936,h:526,x:.5,y:.5},
  {nombre:'vino',id:2448,desde:2,frames:120,w:1080,h:1920,x:.5,y:.5},
  {nombre:'mesa',id:12161,desde:2,frames:180,w:1080,h:1120,x:.48,y:.5},
];
for(const p of planos){
  const dir=join(raiz,'frames',p.nombre);await mkdir(dir,{recursive:true});
  const filtro=`fps=30,scale=${p.w}:${p.h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${p.w}:${p.h}:(iw-${p.w})*${p.x}:(ih-${p.h})*${p.y},eq=saturation=0.93:contrast=1.025:brightness=-0.005`;
  await ejecutar('ffmpeg',['-y','-v','error','-threads','2','-ss',String(p.desde),'-i',join(raiz,`fuentes/mixkit-${p.id}.mp4`),'-an','-vf',filtro,'-frames:v',String(p.frames),'-q:v','2','-threads','2','-start_number','0',join(dir,'f-%04d.jpg')],{maxBuffer:2_000_000});
  console.log(p.nombre,p.frames);
}
