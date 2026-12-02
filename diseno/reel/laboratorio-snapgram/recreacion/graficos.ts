import { fileURLToPath } from 'node:url';
import { MotorTexto } from '../../../../src/adaptadores/compositor/MotorTexto.js';
import { CatalogoTipografico } from '../../../../src/adaptadores/compositor/tipografias.js';

export const saturar=(n:number)=>Math.max(0,Math.min(1,n));
export function pista(frame:number,claves:number[][]):number{
  const i=claves.findIndex(k=>k[0]!>=frame);
  if(i<0)return claves.at(-1)![1]!;
  if(i===0)return claves[0]![1]!;
  const a=claves[i-1]!,b=claves[i]!;
  return a[1]!+(b[1]!-a[1]!)*(frame-a[0]!)/(b[0]!-a[0]!);
}
export type Rect = { x:number; y:number; w:number; h:number; eje?:'x'|'y' };
export type Grafico = { dibujo:string; regiones:Rect[] };
export const rect=(x:number,y:number,w:number,h:number,eje?:'x'|'y'):Rect=>({x,y,w,h,eje});
export const motor=new MotorTexto(new CatalogoTipografico(fileURLToPath(new URL('../../../../recursos/tipografias/',import.meta.url))));
type Revelado={ frame:number; inicio:number; paso:number; duracion:number; pequeno?:boolean;v2?:boolean;salida?:number;inicios?:number[] };
const trazos=new Map<string,ReturnType<MotorTexto['glifos']>>();
export const desenfocar=(dibujo:string,radio:number)=>radio<.3?dibujo:`<g filter="url(#b${Math.min(14,Math.max(1,Math.round(radio)))} )">${dibujo}</g>`.replace(' )',')');
export const filtros=Array.from({length:14},(_,i)=>`<filter id="b${i+1}" filterUnits="userSpaceOnUse" x="-80" y="-80" width="520" height="800"><feGaussianBlur stdDeviation="${i+1}"/></filter>`).join('');
export function letras(texto:string,x:number,y:number,w:number,h:number,peso:number,color:string,revelado?:Revelado,tracking=-.06,fuente="archivo"){
  const estilo={fuente,ejes:{wght:peso},tracking};
  const key=fuente+'|'+texto+'|'+peso+'|'+tracking;
  if(!trazos.has(key))trazos.set(key,motor.glifos(estilo,texto,100,0,0));
  const glifos=trazos.get(key)!;
  const minX=Math.min(...glifos.map(g=>g.caja.x0)), maxX=Math.max(...glifos.map(g=>g.caja.x1));
  const minY=Math.min(...glifos.map(g=>g.caja.y0)), maxY=Math.max(...glifos.map(g=>g.caja.y1));
  const sx=w/(maxX-minX),sy=h/(maxY-minY);
  return glifos.map((g,i)=>{
    const p=revelado?saturar((revelado.frame-(revelado.inicios?.[i]??(revelado.inicio+i*revelado.paso)))/revelado.duracion):1;
    if(p===0)return '';
    const e=revelado?.v2?p:1-(1-p)**2,pequeno=revelado?.pequeno;
    const cx=x+sx*((g.caja.x0+g.caja.x1)/2-minX),cy=y+h*(pequeno?1:.56);
    const escala=pequeno?.15+.85*e:.5+.5*e;
    const dx=(1-e)*(revelado?.v2?(pequeno?3:2):(pequeno?8:13));
    const salida=revelado?.salida??0;
    const torsion=salida?`translate(0 ${salida*Math.sin(i*1.8)*4}) rotate(${salida*Math.sin(i*2.7)*11} ${cx} ${cy})`:'';
    const trans=p>=1?'':`translate(${cx+dx} ${cy}) skewX(${pequeno?0:-20*(1-e)}) scale(${pequeno?1:escala} ${escala}) translate(${-cx} ${-cy})`;
    const path=`<g opacity="${p}" transform="${torsion} ${trans}"><path fill="${color}" transform="translate(${x} ${y}) scale(${sx} ${sy}) translate(${-minX} ${-minY})" d="${g.d}"/></g>`;
    const suavidad=revelado?.v2&&texto==='content'&&revelado.frame>=10?Math.max(0,1.9-(revelado.frame-10-i*1.9)*.095):0;
    return desenfocar(path,pequeno?0:revelado?.v2?Math.max(suavidad,5.8*(1-p))+salida*(i%3)*.65:4*(1-p));
  }).join('');
}
