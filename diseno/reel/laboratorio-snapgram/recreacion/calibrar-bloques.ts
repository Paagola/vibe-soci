import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
const tabla:Record<number,unknown[]>={};
for(let f=102;f<118;f++){
  const rgb=await sharp(new URL('../referencia/frames/f-'+String(f).padStart(4,'0')+'.png',import.meta.url).pathname).removeAlpha().raw().toBuffer();
  const t=(f-102)/15,tam=19-.65*t;
  const zonas=[[72+6*t,72+7*t,3,2],[247-4*t,52+10*t,4,3],[72+5*t,186+5*t,4,1],[258-5*t,186+4*t,3,3]];
  tabla[f]=[];
  for(const [x0,y0,cols,rows] of zonas)for(let i=0;i<cols!;i++)for(let j=0;j<rows!;j++){
    const x=x0!+i*tam,y=y0!+j*tam,abs:number[]=[];
    for(const dy of [4,8,12,15])for(const dx of [4,8,12,15]){
      const k=(Math.round(y+dy)*720+Math.round(x+dx))*3;abs.push((rgb[k]!-rgb[k+1]!)/182);
    }
    const alfa=Math.max(0,Math.min(1,abs.sort((a,b)=>a-b)[6]!));
    if(alfa>.1)tabla[f]!.push({x:+x.toFixed(2),y:+y.toFixed(2),tam:+tam.toFixed(2),alfa:+alfa.toFixed(2)});
  }
}
await writeFile(new URL('./activos/bloques.json',import.meta.url),JSON.stringify(tabla));
