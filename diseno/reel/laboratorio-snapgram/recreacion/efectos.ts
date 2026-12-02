import {trazoAjustado,type Huella} from './ajustes-v2.js';
import { z } from 'zod';
import { cruces,flecha } from './figuras.js';
import { scripts,show } from './titulos.js';
import { content,phone } from './telefono.js';
import { filtros,type Grafico } from './graficos.js';
export const ids=['V07','V11','V15','V20','V26','V27'] as const;
export type Id=typeof ids[number];
type Ficha={panel:'A'|'B'|'C'|'D';inicio:number;fin:number;dibujar:(n:number,v2:boolean)=>Grafico};
export const registro:Record<Id,Ficha>={
  V07:{panel:'A',inicio:99,fin:122,dibujar:scripts},
  V11:{panel:'B',inicio:3,fin:94,dibujar:cruces},
  V15:{panel:'B',inicio:139,fin:179,dibujar:show},
  V26:{panel:'D',inicio:4,fin:52,dibujar:content},
  V27:{panel:'D',inicio:41,fin:97,dibujar:phone},
  V20:{panel:'C',inicio:63,fin:103,dibujar:flecha},
};
const parametros=z.strictObject({escala:z.number().min(.25).max(3).default(1),opacidad:z.number().min(0).max(1).default(1)});
export function capaDeEfecto(idRaw:unknown,frameRaw:unknown,paramRaw:unknown={},version:string="v1"){
  const id=z.enum(ids).parse(idRaw), f=z.int().min(0).max(184).parse(frameRaw);
  const {escala,opacidad}=parametros.parse(paramRaw);
  const v2=z.enum(['v1','v2']).parse(version)==='v2';
  const ficha=registro[id];
  if(f<ficha.inicio||f>=ficha.fin)return null;
  const base=ficha.dibujar(f,v2);
  const capa:Grafico&{huellas?:Huella[]}=v2&&(id==='V11'||id==='V20')?trazoAjustado(f,id,base):base;
  const {dibujo,regiones,huellas}=capa;
  const clip=regiones.map(r=>`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}"/>`).join('');
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640"><defs>${filtros}<clipPath id="parches">${clip}</clipPath></defs><g opacity="${opacidad}" transform="translate(180 320) scale(${escala}) translate(-180 -320)"><g clip-path="url(#parches)">${dibujo}</g></g></svg>`;
  if(escala===1)return {svg,regiones,huellas,panel:ficha.panel,id};
  const x=(n:number)=>180+escala*(n-180),y=(n:number)=>320+escala*(n-320);
  const ampliadas=regiones.map(r=>({...r,x:x(r.x),y:y(r.y),w:r.w*escala,h:r.h*escala}));
  const transformadas=huellas?.map((h):Huella=>({radio:h.radio*escala,segmentos:h.segmentos.map(([a,b,c,d])=>[x(a),y(b),x(c),y(d)])}));
  return {svg,regiones:[...regiones,...ampliadas],huellas:huellas&&transformadas?[...huellas,...transformadas]:undefined,panel:ficha.panel,id};
}
