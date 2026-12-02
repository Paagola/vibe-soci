import {dentroDeTrazo,placaGris} from './placas.js';
import sharp, {type OverlayOptions} from 'sharp';
import { capaDeEfecto,ids,registro,type Id } from './efectos.js';
import {fileURLToPath} from 'node:url';
import { mkdir,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
export const lab=fileURLToPath(new URL('../',import.meta.url));
export const directorio=(v:string)=>join(lab,'recreacion/renders',v);
export const nombre=(f:number)=>'f-'+String(f).padStart(4,'0')+'.png';
export const paneles={A:[0,0],B:[360,0],C:[0,640],D:[360,640]} as const;
export async function componer(f:number,version:string,dir=directorio(version)){
  const nom=nombre(f),entrada=join(lab,'referencia/frames',nom);
  const original=await sharp(entrada).removeAlpha().raw().toBuffer(),base=Buffer.from(original);
  const mask=Buffer.alloc(720*1280),alfa:OverlayOptions[]=[];
  const efectos=ids.map(id=>capaDeEfecto(id,f,{},version)).filter(c=>c!==null);
  for(const c of efectos){
    const [ox,oy]=paneles[c.panel];
    const png=await sharp(Buffer.from(c.svg)).png().toBuffer();
    await writeFile(join(dir,'capas',c.id,nom),png);
    alfa.push({input:png,left:ox,top:oy});
    for(const r of c.regiones){
      const x0=Math.max(0,Math.floor(r.x)),x1=Math.min(360,Math.ceil(r.x+r.w)),y0=Math.max(0,Math.floor(r.y)),y1=Math.min(640,Math.ceil(r.y+r.h));
      for(let y=y0;y<y1;y++){
        if(!c.huellas){mask.fill(r.eje==='x'?128:255,(oy+y)*720+ox+x0,(oy+y)*720+ox+x1);continue;}
        for(let x=x0;x<x1;x++)if(dentroDeTrazo(x+.5,y+.5,c.huellas))mask[(oy+y)*720+ox+x]=255;
      }
    }
  }
  for(const panel of new Set(efectos.map(e=>e.panel))){
    const [ox,oy]=paneles[panel];
    for(let x=0;x<360;x++)for(let y=0;y<640;y++){
      const i=(oy+y)*720+ox+x;
      if(!mask[i])continue;
      const ejeX=mask[i]===128,paso=ejeX?1:720;
      const maxAntes=ejeX?x:y,maxDespues=ejeX?359-x:639-y;
      let a=1,b=1;
      while(a<maxAntes&&mask[i-a*paso])a++;
      while(b<maxDespues&&mask[i+b*paso])b++;
      for(let ch=0;ch<3;ch++){
        let ca=0,cb=0;
        for(let q=0;q<5;q++){
          ca+=original[(i-Math.min(maxAntes,a+q)*paso)*3+ch]!;
          cb+=original[(i+Math.min(maxDespues,b+q)*paso)*3+ch]!;
        }
        base[i*3+ch]=Math.round((ca*b+cb*a)/((a+b)*5));
      }
    }
  }
  if(version==='v2'&&f>=102&&f<=121){
    const gris=placaGris(original,mask,f);
    for(let y=0;y<256;y++)for(let x=0;x<360;x++){
      const i=y*720+x;if(!mask[i])continue;
      let borde=1;
      while(borde<14&&x>=borde&&x<360-borde&&y>=borde&&mask[i-720*borde]&&mask[i+720*borde]&&mask[i-borde]&&mask[i+borde])borde++;
      const mezcla=Math.min(1,borde/10);
      for(let c=0;c<3;c++)base[i*3+c]=Math.round(gris[(y*360+x)*3+c]!*mezcla+base[i*3+c]!*(1-mezcla));
    }
  }
  const fondo=sharp(base,{raw:{width:720,height:1280,channels:3}});
  const rgb=await fondo.clone().composite(alfa).removeAlpha().raw().toBuffer();
  for(let i=0;i<mask.length;i++)if(!mask[i]){rgb[i*3]=original[i*3]!;rgb[i*3+1]=original[i*3+1]!;rgb[i*3+2]=original[i*3+2]!;}
  await Promise.all([
    sharp(rgb,{raw:{width:720,height:1280,channels:3}}).png({compressionLevel:2}).toFile(join(dir,'frames',nom)),
    sharp(mask,{raw:{width:720,height:1280,channels:1}}).threshold(1).png({palette:true}).toFile(join(dir,'mascaras',nom)),
    ...efectos.map(async e=>{
      const [left,top]=paneles[e.panel];
      const rec=fondo.clone().extract({left,top,width:360,height:640});
      await rec.png({compressionLevel:2}).toFile(join(dir,'bases',e.id,nom));
    })
  ]);
}
export async function preparar(version:string,dir=directorio(version)){
  for(const d of ['frames','mascaras','hojas','individuales',...ids.flatMap(id=>['capas/'+id,'bases/'+id])])await mkdir(join(dir,d),{recursive:true});
}
export async function hoja(id:Id,fs:number[],version:string){
  const [left,top]=paneles[registro[id].panel], dir=directorio(version),partes:OverlayOptions[]=[];
  const rango:Record<string,[number,number]>={V07:[40,225],V11:[45,300],V15:[175,250],V20:[185,255],V26:[78,105],V27:[82,110]};
  const [y,h]=rango[id]!;
  for(const [j,f] of fs.entries()){
    for(const [k,path] of [join(lab,'referencia/frames',nombre(f)),join(dir,'frames',nombre(f))].entries()){
      const input=await sharp(path).extract({left,top:top+y,width:360,height:h}).png().toBuffer();
      partes.push({input,left:j*360,top:k*(h+20)+20});
      const label=Buffer.from(`<svg width="360" height="20"><text x="6" y="15" font-size="12" fill="white">${id} · f${f} · ${k?version:'referencia'}</text></svg>`);
      partes.push({input:label,left:j*360,top:k*(h+20)});
    }
  }
  await sharp({create:{width:fs.length*360,height:(h+20)*2,channels:3,background:'#191919'}}).composite(partes).png().toFile(join(dir,'hojas',id+'.png'));
}
