import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
const tabla:Record<number,number[][][]>={};
for(let f=139;f<179;f++){
  const src=await sharp(new URL('../referencia/frames/f-'+String(f).padStart(4,'0')+'.png',import.meta.url).pathname)
    .extract({left:360,top:0,width:360,height:640}).removeAlpha().raw().toBuffer();
  const resultado:number[][][]=[];
  for(const yc of [270,289,314,325]){
    const puntos:(number[]|null)[]=[];
    for(let b=0;b<18;b++){
      const valores:number[][]=[[],[],[]];
      for(let y=yc-5;y<=yc+5;y+=2)for(let x=b*20;x<(b+1)*20;x+=2){
        const i=(y*360+x)*3;
        if(src[i]!<170||src[i+1]!<165)continue;
        for(let k=0;k<3;k++)valores[k]!.push(src[i+k]!);
      }
      puntos.push(valores[0]!.length<3?null:valores.map(arr=>arr.sort((a,b)=>a-b)[Math.floor(arr.length*.6)]!));
    }
    const llenos=puntos.flatMap((p,i)=>p?[i]:[]);
    if(!llenos.length)continue;
    resultado.push(puntos.map((p,i)=>p??puntos[llenos.reduce((a,b)=>Math.abs(a-i)<Math.abs(b-i)?a:b)]!));
  }
  tabla[f]=resultado;
}
await writeFile(new URL('./activos/luz-v2.json',import.meta.url),JSON.stringify(tabla));
