import {fileURLToPath} from 'node:url';
import {MotorTexto} from '../../../src/adaptadores/compositor/MotorTexto.js';
import {CatalogoTipografico} from '../../../src/adaptadores/compositor/tipografias.js';
const motor=new MotorTexto(new CatalogoTipografico(fileURLToPath(new URL('../../../recursos/tipografias/',import.meta.url))));
const cache=new Map<string,{d:string;w:number}>();
export const color={papel:'#f0eadc',tinta:'#292d24',oliva:'#657149',cobre:'#ad603f',blanco:'#fffaf0'};
export function texto(s:string,x:number,base:number,tamano:number,op:{fuente?:string;color?:string;peso?:number;tracking?:number;centrado?:boolean;anchoMax?:number}={}){
  const {fuente='instrument-serif',peso=400,tracking=0}=op;
  const key=JSON.stringify([s,fuente,peso,tracking]);
  if(!cache.has(key)){
    const gs=motor.glifos({fuente,ejes:{wght:peso},tracking},s,100,0,0);
    const w=gs.length?Math.max(...gs.map(g=>g.caja.x1)):0;
    cache.set(key,{d:gs.map(g=>g.d).join(''),w});
  }
  const {d,w}=cache.get(key)!;
  const escala=Math.min(tamano/100,(op.anchoMax??10000)/Math.max(w,1));
  return `<path d="${d}" fill="${op.color??color.tinta}" transform="translate(${op.centrado?x-w*escala/2:x} ${base}) scale(${escala})"/>`;
}
export const sans=(s:string,x:number,y:number,n:number,c=color.tinta)=>texto(s,x,y,n,{fuente:'work-sans',peso:500,tracking:.08,color:c});
export const clamp=(n:number)=>Math.max(0,Math.min(1,n));
export const ease=(n:number)=>1-(1-clamp(n))**3;
export const grupo=(svg:string,alpha:number,dy=0)=>`<g opacity="${clamp(alpha)}" transform="translate(0 ${dy})">${svg}</g>`;
export function svg(cuerpo:string){return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><defs><linearGradient id="oscuro" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#0c160c" stop-opacity=".30"/><stop offset=".40" stop-color="#0c160c" stop-opacity="0"/><stop offset="1" stop-color="#10130c" stop-opacity=".34"/></linearGradient><linearGradient id="doblez"><stop stop-color="#695c45" stop-opacity=".32"/><stop offset=".2" stop-color="#e8ddc8" stop-opacity=".05"/><stop offset="1" stop-color="#fff5df" stop-opacity="0"/></linearGradient><pattern id="papel" width="9" height="11" patternUnits="userSpaceOnUse"><circle cx="2" cy="4" r=".65" fill="#8b7959" opacity=".10"/><circle cx="7" cy="8" r=".45" fill="#fffdf8" opacity=".5"/></pattern></defs>${cuerpo}</svg>`);}
