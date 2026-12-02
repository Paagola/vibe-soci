import {componer,hoja,preparar} from './componer.js';
import {ids,type Id} from './efectos.js';
export const puntos:Record<string,number[]>={V07:[101,105,110,117],V11:[7,24,58,91],V15:[139,145,160,177],V20:[63,72,80,99],V26:[8,17,26,40],V27:[49,59,72,89]};
const v=process.argv[2]??'v1';
if(v!=='v1'&&v!=='v2')throw Error('Versión desconocida');
await preparar(v);
for(const id of ids){const fs=puntos[id]!;for(const f of fs)await componer(f,v);await hoja(id,fs,v);console.log(id);}
