import sharp from 'sharp';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {componer,directorio,lab,nombre,preparar} from './componer.js';
const resultados:Record<string,unknown>={};
sharp.concurrency(2);
for(const v of ['v1','v2']){
  const dir=await mkdtemp(join(tmpdir(),'snapgram-'+v+'-'));
  const diferentes:number[]=[];
  let pixeles=0,maxDelta=0;
  try{
    await preparar(v,dir);
    for(let f=0;f<185;f+=3)await Promise.all(Array.from({length:Math.min(3,185-f)},async(_,k)=>{
      const indice=f+k;
      await componer(indice,v,dir);
      const leer=async(d:string)=>sharp(join(d,'frames',nombre(indice))).removeAlpha().raw().toBuffer();
      const [a,b]=await Promise.all([leer(dir),leer(directorio(v))]);
      if(a.equals(b))return;
      diferentes.push(indice);
      for(let i=0;i<a.length;i+=3){const delta=Math.max(Math.abs(a[i]!-b[i]!),Math.abs(a[i+1]!-b[i+1]!),Math.abs(a[i+2]!-b[i+2]!));if(delta){pixeles++;maxDelta=Math.max(maxDelta,delta);}}
    }));
    resultados[v]={frames:185,framesIdenticosRGB:185-diferentes.length,framesDistintos:diferentes.sort((a,b)=>a-b),pixelesDistintos:pixeles,maximoDeltaRGB:maxDelta};
  }finally{await rm(dir,{recursive:true,force:true});}
}
await writeFile(join(lab,'recreacion/verificacion/reproduccion.json'),JSON.stringify(resultados,null,2));
