import sharp,{type OverlayOptions,type Sharp} from 'sharp';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {resolve,join} from 'node:path';
import {z} from 'zod';
import {corte,eleccion,encuentro,cierre} from './arte.js';
import {svg,color,ease} from './texto.js';
const raiz=resolve('diseno/reel/demo-creativa-stock'),frames=990,fps=30;
sharp.concurrency(2);sharp.cache({memory:64});
const cuadro=(n:number)=>`f-${String(n).padStart(4,'0')}.jpg`;
const leer=(s:string,n:number)=>readFile(join(raiz,'frames',s,cuadro(n)));
const candidatos=z.array(z.number().int().min(0).max(frames-1));
async function componer(f:number){
  const t=f/fps,capas:OverlayOptions[]=[];
  let base:Sharp,arte:string;
  if(t<10){base=sharp(await leer('corte',f));arte=corte(t);}
  else if(t<20){
    base=sharp({create:{width:1080,height:1920,channels:3,background:color.papel}});
    const n=f-300,p=ease((t-11)/1.15),p1=ease((t-10)/.6);
    const imagen1=await sharp(await leer('huerta',n)).png().toBuffer();
    capas.push({input:imagen1,left:72,top:405});
    if(p<1)capas.push({input:svg(`<rect x="72" y="405" width="936" height="526" fill="${color.papel}" opacity="${1-p1}"/>`),left:0,top:0});
    if(p>.001){
      const h=Math.max(2,Math.round(526*p));
      const imagen2=await sharp(await leer('pasta',n)).resize(936,h,{fit:'fill'}).png().toBuffer();
      capas.push({input:imagen2,left:72,top:1045});
      if(p<1)capas.push({input:svg(`<rect x="72" y="1045" width="936" height="${h}" fill="url(#doblez)" opacity="${1-p}"/>`),left:0,top:0});
    }
    arte=eleccion(t-10);
  }else if(t<24){
    base=sharp(await leer('vino',f-600));arte=encuentro(t-20,false);
    const p=ease((t-20)/.65);
    arte+=`<rect width="1080" height="${1920*(1-p)}" fill="${color.papel}"/>`;
  }else if(t<30){
    base=sharp({create:{width:1080,height:1920,channels:3,background:color.papel}});
    capas.push({input:await leer('mesa',f-720),left:0,top:0});arte=encuentro(t-24,true);
  }
  else{base=sharp({create:{width:1080,height:1920,channels:3,background:color.papel}});arte=cierre(t-30);}
  capas.push({input:svg(arte),left:0,top:0});
  return base.composite(capas).removeAlpha().png({compressionLevel:1}).toBuffer();
}
await mkdir(join(raiz,'renders'),{recursive:true});
const muestras=process.argv.includes('--muestras');
if(muestras){
  for(const f of candidatos.parse([24,96,132,237,291,324,363,405,519,633,687,747,807,855,942,975])){
    await writeFile(join(raiz,`renders/muestra-${String(f).padStart(4,'0')}.png`),await componer(f));
  }
  console.log('16 muestras escritas');
}else{
  const video=join(raiz,'renders/mesa-del-olmo-demo.mp4');
  const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','pipe:0','-ss','14','-i',join(raiz,'fuentes/soul-jazz-652.mp3'),'-map','0:v:0','-map','1:a:0','-frames:v',String(frames),'-t','33','-af','afade=t=in:st=0:d=0.5,afade=t=out:st=30.8:d=2.2,loudnorm=I=-15.5:TP=-1.8:LRA=7','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-threads','2','-c:a','aac','-b:a','192k','-ar','48000','-movflags','+faststart',video],{stdio:['pipe','ignore','pipe']});
  let errores='';ff.stderr.on('data',d=>errores+=String(d));
  ff.stdin.on('error',()=>{});
  const termino=new Promise<void>((ok,mal)=>{ff.once('error',mal);ff.once('close',c=>c===0?ok():mal(Error(errores)));});
  for(let f=0;f<frames;f++){
    if(!ff.stdin.write(await componer(f)))await once(ff.stdin,'drain');
    if(f%150===0)console.log(`${f}/${frames}`);
  }
  ff.stdin.end();await termino;console.log(video);
}
