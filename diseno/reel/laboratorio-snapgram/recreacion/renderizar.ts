import {spawnSync} from 'node:child_process';
import {writeFile,copyFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {componer,directorio,hoja,lab,nombre,paneles,preparar} from './componer.js';
import {capaDeEfecto,ids,registro} from './efectos.js';
const version=process.argv[2];
if(version!=='v1'&&version!=='v2')throw Error('Indica v1 o v2.');
const dir=directorio(version);
await preparar(version);
sharp.concurrency(2);
for(let f=0;f<185;f+=3)await Promise.all(Array.from({length:Math.min(3,185-f)},(_,i)=>componer(f+i,version)));
const video=['-c:v','libx264','-preset','fast','-crf','15','-pix_fmt','yuv420p','-threads','3'];
function ff(args:string[]){
  const e=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{stdio:'inherit'});
  if(e.error||e.status!==0)throw Error('FFmpeg: '+(e.error?.message??e.status));
}
const entrada=['-framerate','30','-start_number','0','-i',join(dir,'frames/f-%04d.png')];
const audio=join(lab,'referencia/audio/mp4.wav');
ff([...entrada,'-i',audio,'-map','0:v','-map','1:a',...video,'-c:a','aac','-b:a','192k','-movflags','+faststart',join(dir,'composicion.mp4')]);
const puntos:Record<string,number[]>={V07:[101,105,110,117],V11:[7,24,58,91],V15:[139,145,160,177],V20:[63,72,80,99],V26:[8,17,26,40],V27:[49,59,72,89]};
const medicion:Record<string,unknown>={};
for(const id of ids){
  const {panel,inicio,fin}=registro[id], [x,y]=paneles[panel];
  ff(['-framerate','30','-start_number',String(inicio),'-i',join(dir,'frames/f-%04d.png'),'-frames:v',String(fin-inicio),'-vf',`crop=360:640:${x}:${y}`,...video,join(dir,'individuales',id+'.mp4')]);
  await hoja(id,puntos[id]!,version);
  medicion[id]=Array.from({length:fin-inicio},(_,k)=>{const f=inicio+k;return {frame:f,panel,origen:[x,y],rectangulos:capaDeEfecto(id,f,{},version)!.regiones}});
  const activos=join(lab,'recreacion/activos',version);await mkdir(activos,{recursive:true});
  await copyFile(join(dir,'bases',id,nombre(puntos[id]![2]!)),join(activos,id+'-base.png'));
}
await writeFile(join(dir,'regiones.json'),JSON.stringify(medicion));
const probe=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,codec_type,width,height,r_frame_rate,nb_read_frames,duration','-of','json',join(dir,'composicion.mp4')],{encoding:'utf8'});
if(probe.error||probe.status!==0)throw Error('FFprobe: '+probe.stderr);
await writeFile(join(dir,'ffprobe.json'),probe.stdout);
console.log(probe.stdout);
