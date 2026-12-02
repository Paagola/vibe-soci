import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import {letras} from './graficos.js';
const pruebas=[
  {id:'V07',f:117,texto:'Scripts',x:82,y:116,w:207,h:66,panel:[0,0]},
  {id:'V15',f:160,texto:'show',x:47,y:257,w:251,h:76,panel:[360,0]},
  {id:'V26',f:40,texto:'content',x:90,y:118,w:188,h:38,panel:[360,640]},
  {id:'V27',f:86,texto:'phone',x:119,y:117,w:118,h:39,panel:[360,640]},
];
const tabla:Record<string,unknown>={};
for(const c of pruebas){
  const {w,h}=c;
  const bytes=await sharp(new URL('../referencia/frames/f-'+String(c.f).padStart(4,'0')+'.png',import.meta.url).pathname)
    .extract({left:c.panel[0]!+c.x,top:c.panel[1]!+c.y,width:w,height:h}).removeAlpha().raw().toBuffer();
  const mascara=Uint8Array.from({length:w*h},(_,i)=>Number(c.id==='V07'?bytes[i*3]!-bytes[i*3+1]!>70:
    c.id==='V15'?bytes[i*3]!>135:bytes[i*3]!>175&&bytes[i*3+2]!>151));
  const arr=[];
  for(const fuente of ['archivo','montserrat','work-sans','jost','anybody'])for(const peso of [690,740,790,840,890,930])for(const tracking of [-.045,-.065,-.085]){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${letras(c.texto,0,0,w,h,peso,'white',undefined,tracking,fuente)}</svg>`;
    const img=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
    let inter=0,union=0;
    for(let i=0;i<mascara.length;i++){const a=!!mascara[i],b=img[i*4+3]!>125;if(a&&b)inter++;if(a||b)union++;}
    arr.push({fuente,peso,tracking,iou:inter/union});
  }
  arr.sort((a,b)=>b.iou-a.iou);
  tabla[c.id]={...c,opciones:arr.slice(0,4)};
  console.log(c.id,arr[0]);
}
await writeFile(new URL('./activos/tipos-v2.json',import.meta.url),JSON.stringify(tabla,null,2));
