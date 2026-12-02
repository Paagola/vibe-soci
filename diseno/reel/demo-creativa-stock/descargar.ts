import {mkdir,writeFile,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const ejecutar=promisify(execFile),raiz=resolve('diseno/reel/demo-creativa-stock');
const clips=[
  {id:2439,slug:'cutting-a-pork-chop',nombre:'Cortar una chuleta',rol:'gesto_y_corte'},
  {id:2430,slug:'gourmet-dish-and-a-waiter',nombre:'Plato servido en mesa',rol:'servicio'},
  {id:3085,slug:'vegan-looking-food-on-a-plate',nombre:'Plato de verduras',rol:'eleccion_huerta'},
  {id:2448,slug:'pouring-red-wine',nombre:'Servir vino',rol:'encuentro'},
  {id:12161,slug:'couple-preparing-for-dinner',nombre:'Preparar la mesa',rol:'mesa_compartida'},
  {id:3082,slug:'hands-splitting-a-croissant-in-half',nombre:'Partir un croissant',rol:'gesto_alternativo'},
  {id:2433,slug:'fork-in-fettuccine',nombre:'Pasta con tenedor',rol:'eleccion_pasta'},
];
await Promise.all(['fuentes','licencias','verificacion'].map(d=>mkdir(join(raiz,d),{recursive:true})));
async function bajar(url:string){const r=await fetch(url,{signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error(`${r.status} ${url}`);return r;}
const fuentes=[];
for(let i=0;i<clips.length;i+=3){
  const lote=await Promise.all(clips.slice(i,i+3).map(async c=>{
    const pagina=`https://mixkit.co/free-stock-video/${c.slug}-${c.id}/`;
    const html=await(await bajar(pagina)).text();
    await writeFile(join(raiz,`licencias/mixkit-${c.id}.html`),html);
    if(!html.includes('Mixkit Stock Video Free License')||html.includes('Personal Use only'))throw Error(`Licencia no apta: ${c.id}`);
    const descarga=`https://mixkit.co/free-stock-video/download/${c.id}/?context=sidebar&type=1080p`;
    const modal=await(await bajar(descarga)).text();
    await writeFile(join(raiz,`licencias/descarga-${c.id}.html`),modal);
    const url=modal.match(/data-download--modal-url-value="(https:\/\/assets\.mixkit\.co\/[^"\s]+\.mp4)"/)?.[1];
    if(!url)throw Error(`No hay descarga pública en modal ${c.id}`);
    const res=await bajar(url),datos=Buffer.from(await res.arrayBuffer());
    const archivo=`fuentes/mixkit-${c.id}.mp4`;
    await writeFile(join(raiz,archivo),datos);
    const {stdout}=await ejecutar('ffprobe',['-v','error','-show_format','-show_streams','-of','json',join(raiz,archivo)],{maxBuffer:2_000_000});
    return {...c,proveedor:'Mixkit',pagina,descarga,urlResuelta:res.url,archivo,fechaConsulta:'2026-12-02',licencia:'Mixkit Stock Video Free License',licenciaUrl:'https://mixkit.co/license/#videoFree',evidencia:`licencias/mixkit-${c.id}.html`,atribucion:'Mixkit; autor individual no indicado en la página consultada',sha256:createHash('sha256').update(datos).digest('hex'),bytes:datos.length,metadatos:JSON.parse(stdout)};
  }));
  fuentes.push(...lote);console.log(lote.map(c=>({id:c.id,bytes:c.bytes}))); 
}
await writeFile(join(raiz,'fuentes.json'),JSON.stringify({fecha:'2026-12-02',nota:'Material gratuito bajo licencia, no dominio público. Consultar condiciones y páginas archivadas. Uso en una obra editada, sin redistribución como biblioteca stock.',fuentes},null,2));
