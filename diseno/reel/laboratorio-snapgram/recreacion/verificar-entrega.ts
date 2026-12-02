import sharp from 'sharp';
import {spawnSync} from 'node:child_process';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {lab,nombre,directorio} from './componer.js';
import {ids,registro} from './efectos.js';
const carpeta=join(lab,'recreacion');
async function sha(ruta:string){return createHash('sha256').update(await readFile(ruta)).digest('hex');}
function probe(ruta:string){
  const res=spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,codec_type,width,height,r_frame_rate,nb_read_frames,duration','-of','json',ruta],{encoding:'utf8'});
  if(res.status!==0)throw Error(res.stderr);
  return JSON.parse(res.stdout).streams as {codec_type:string;nb_read_frames:string;r_frame_rate:string;width:number;height:number}[];
}
const versiones:Record<string,unknown>={};
for(const version of ['v1','v2']){
  const dir=directorio(version),p=join(dir,'composicion.mp4');
  const streams=probe(p),v=streams.find(s=>s.codec_type==='video');
  if(!v||v.width!==720||v.height!==1280||v.nb_read_frames!=='185'||v.r_frame_rate!=='30/1'||!streams.some(s=>s.codec_type==='audio'))throw Error(version+' composición inválida');
  const individuales=[];
  for(const id of ids){
    const ficha=registro[id],ruta=join(dir,'individuales',id+'.mp4'),s=probe(ruta)[0];
    const lista=await readdir(join(dir,'capas',id));
    if(!s||s.width!==360||s.height!==640||s.r_frame_rate!=='30/1'||Number(s.nb_read_frames)!==ficha.fin-ficha.inicio||lista.length!==ficha.fin-ficha.inicio)throw Error(id+' preview/capas inválidos');
    for(let f=ficha.inicio;f<ficha.fin;f++)if(!lista.includes(nombre(f)))throw Error(id+' sin '+f);
    individuales.push({id,ruta:relative(carpeta,ruta),sha256:await sha(ruta),stream:s,capas:lista.length});
  }
  let alteradosFuera=0,intervenidos=0;
  for(let f=0;f<185;f++){
    const png=nombre(f);
    const [mask,orig,rgb]=await Promise.all([sharp(join(dir,'mascaras',png)).greyscale().raw().toBuffer(),sharp(join(lab,'referencia/frames',png)).removeAlpha().raw().toBuffer(),sharp(join(dir,'frames',png)).removeAlpha().raw().toBuffer()]);
    if(mask.length!==720*1280||orig.length!==rgb.length||rgb.length!==3*mask.length)throw Error(version+': tamaño de frame/máscara');
    for(let i=0;i<mask.length;i++){if(mask[i]){intervenidos++;continue;}
      if(orig[i*3]!==rgb[i*3]||orig[i*3+1]!==rgb[i*3+1]||orig[i*3+2]!==rgb[i*3+2])alteradosFuera++;}
  }
  versiones[version]={composicion:relative(carpeta,p),sha256:await sha(p),streams,individuales,
    pixelesIntervenidos:intervenidos,pixelesAlteradosFueraDeMascaraEnPNG:alteradosFuera};
}
await writeFile(join(carpeta,'verificacion/entrega.json'),JSON.stringify(versiones,null,2));
