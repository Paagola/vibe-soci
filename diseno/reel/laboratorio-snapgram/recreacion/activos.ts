import { readFileSync } from 'node:fs';
type Cruz={x:number;y:number;angulo:number;radio:number;grosor:number;brillo:number;caja:number[]};
type Medida={cruces?:Cruz[];flecha?:{caja:number[];color:number[]};show?:number[][];bloques?:{x:number;y:number;tam:number;alfa:number}[]};
export const mediciones=JSON.parse(readFileSync(new URL('./activos/mediciones.json',import.meta.url),'utf8')) as Record<number,Medida>;
export const bloques=JSON.parse(readFileSync(new URL('./activos/bloques.json',import.meta.url),'utf8')) as Record<number,NonNullable<Medida['bloques']>>;
