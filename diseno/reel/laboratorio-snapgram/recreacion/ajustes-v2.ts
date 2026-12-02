import {readFileSync} from 'node:fs';
import {type Grafico,letras} from './graficos.js';
type Trazos={flecha?:{a:number[];color:number[]};cruces?:number[][]};
const leer=(ruta:string)=>JSON.parse(readFileSync(new URL(ruta,import.meta.url),'utf8'));
const tabla=leer('./activos/trazos-v2.json') as Record<number,Trazos>;
const luces=leer('./activos/luz-v2.json') as Record<number,number[][][]>;
type Segmento=[number,number,number,number];
export type Huella={segmentos:Segmento[];radio:number};
export function trazoAjustado(f:number,id:'V11'|'V20',original:Grafico){
  const partes:string[]=[],huellas:Huella[]=[];
  const agregar=(segs:Segmento[],width:number,blur:number,color:string,idx:number)=>{
    const d=segs.map(([x,y,a,b])=>`M${x} ${y} L${a} ${b}`).join(' ');
    const bx=blur*(id==='V20'&&f<67?1.18:1),by=blur*(id==='V20'&&f<67?.84:1);
    const fil='ajuste'+idx;
    const s=`<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" fill="none"/>`;
    const estela=id==='V20'&&f<=65?`<g opacity=".23" transform="translate(${-(66-f)*2.5} 1)">${s}</g>`:'';
    partes.push(`<defs><filter id="${fil}" filterUnits="userSpaceOnUse" x="-80" y="-80" width="520" height="800"><feGaussianBlur stdDeviation="${bx} ${by}"/></filter></defs><g filter="url(#${fil})">${estela}${s}</g>`);
    huellas.push({segmentos:segs,radio:width/2+3.6*Math.max(bx,by)+2.5});
  };
  if(id==='V20'){
    const {a,color}=tabla[f]!.flecha!;
    agregar([2,4,6].map(i=>[a[0]!,a[1]!,a[i]!,a[i+1]!]),a[8]!,a[9]!,`rgb(${color.join(',')})`,0);
  } else {
    for(const [i,p] of tabla[f]!.cruces!.entries()){
      const [x,y,r,w,ang,blur]=p as [number,number,number,number,number,number],rad=ang*Math.PI/180;
      const segs:Segmento[]=[0,Math.PI/2].map(a=>{const dx=(r-w/2)*Math.cos(rad+a),dy=(r-w/2)*Math.sin(rad+a);return [x-dx,y-dy,x+dx,y+dy];});
      agregar(segs,w,blur,'#fff64b',i);
    }
  }
  return {...original,dibujo:partes.join(''),huellas};
}
export function pintarShow(f:number,x:number,y:number,w:number,h:number){
  const filas=luces[f]!;
  const paletas=filas.map((col,i)=>`<linearGradient id="lima${i}" gradientUnits="userSpaceOnUse" x1="10" x2="350">${col.map((rgb,j)=>`<stop offset="${j/17}" stop-color="rgb(${rgb.join(',')})"/>`).join('')}</linearGradient>`).join('');
  const n=filas.length,pesos=filas.map((_,i)=>`<linearGradient id="peso${i}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="270" y2="325">${[270,289,314,325].slice(0,n).map((v,j)=>`<stop offset="${(v-270)/55}" stop-color="white" stop-opacity="${i===j?1:0}"/>`).join('')}</linearGradient><mask id="fila${i}"><rect width="360" height="640" fill="url(#peso${i})"/></mask>`).join('');
  // Las filas se superponen sobre una base blanca; cada muestra de tinta es un color, nunca un contorno del original.
  const relleno=filas.map((_,i)=>`<rect width="360" height="640" fill="url(#lima${i})" mask="url(#fila${i})"/>`).join('');
  const glifos=letras('show',x,y,w,h,845,'white',undefined,-.062,'archivo');
  return `<defs>${paletas}${pesos}<mask id="letrasShow"><rect width="360" height="640" fill="black"/>${glifos}</mask></defs><g mask="url(#letrasShow)"><rect width="360" height="640" fill="url(#lima1)"/>${relleno}</g>`;
}
