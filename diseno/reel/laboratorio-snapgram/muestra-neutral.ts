/** Presenta únicamente RGBA reconstruidos: nunca usa la imagen de referencia como fondo. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readdir,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import sharp from 'sharp';
const ejecutar=promisify(execFile),raiz=resolve('diseno/reel/laboratorio-snapgram');
const version=process.argv[2]??'v1';
if(!/^(v[12]|seleccion)$/.test(version))throw new Error('Versión no admitida');
const destino=join(raiz,`revision/neutro-${version}`);
await mkdir(destino,{recursive:true});
const efectos=[
  {id:'V07',nombre:'Scripts · glitch de bloques',fondo:'#eeeeee',tinta:'#222222'},
  {id:'V11',nombre:'Cruces lima · movimiento orbital',fondo:'#131513',tinta:'#eeeeee'},
  {id:'V15',nombre:'Show · tipografía y arcos',fondo:'#111311',tinta:'#eeeeee'},
  {id:'V20',nombre:'Flecha · giro y cambio de color',fondo:'#161718',tinta:'#eeeeee'},
  {id:'V26',nombre:'Content · entrada por carácter',fondo:'#646464',tinta:'#ffffff'},
  {id:'V27',nombre:'Phone · sustitución y trazos',fondo:'#646464',tinta:'#ffffff'},
];
const esc=(x:string)=>x.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
let total=0;
const segmentos=[];
for(const [indice,e]of efectos.entries()){
  const versionCapa=version==='seleccion'?(e.id==='V07'?'v1':'v2'):version;
  const dir=join(raiz,`recreacion/renders/${versionCapa}/capas/${e.id}`);
  const archivos=(await readdir(dir)).filter(n=>/^f-\d{4}\.png$/.test(n)).sort();
  if(!archivos.length)throw new Error(`No hay capas ${e.id}`);
  const primero=Number(archivos[0]!.slice(2,6)),n=archivos.length;
  if(archivos.some((a,i)=>Number(a.slice(2,6))!==primero+i))throw new Error(`Secuencia incompleta ${e.id}`);
  let x0=360,y0=640,x1=0,y1=0;
  for(const archivo of archivos){
    const alpha=await sharp(join(dir,archivo)).extractChannel(3).raw().toBuffer();
    for(let i=0;i<alpha.length;i++)if(alpha[i]!>4){const x=i%360,y=Math.floor(i/360);x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
  }
  x0=Math.max(0,x0-16);y0=Math.max(0,y0-16);x1=Math.min(359,x1+16);y1=Math.min(639,y1+16);
  const cw=x1-x0+1,ch=y1-y0+1,escala=Math.min(660/cw,820/ch),sw=Math.round(cw*escala/2)*2,sh=Math.round(ch*escala/2)*2;
  const ox=Math.floor((720-sw)/2),oy=Math.floor((1280-sh)/2);
  const muestras=2*n+30;
  const titulo=join(destino,`${e.id}-titulo.png`);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1280"><g fill="${e.tinta}" font-family="sans-serif"><text x="34" y="42" font-size="17" letter-spacing="2">LABORATORIO SNAPGRAM · ${version.toUpperCase()}</text><text x="34" y="88" font-size="28" font-weight="bold">${indice+1}/6 · ${esc(e.nombre)}</text><text x="34" y="1160" font-size="21">Capa recreada por código · fondo neutro</text><text x="34" y="1197" font-size="17">2 pases a 30 fps + pausa final · sin audio</text><text x="34" y="1234" font-size="15">${e.id} · frames originales ${primero}–${primero+n-1} · ${versionCapa}</text></g></svg>`;
  await sharp(Buffer.from(svg)).png().toFile(titulo);
  const salida=join(destino,`${e.id}.mp4`);
  const filtros=`[0:v]crop=${cw}:${ch}:${x0}:${y0}:exact=1,scale=${sw}:${sh}:flags=lanczos,format=rgba,tpad=stop_mode=clone:stop_duration=1[layer];[1:v][layer]overlay=${ox}:${oy}:shortest=1:format=auto[base];[base][2:v]overlay=0:0:format=auto,format=yuv420p[v]`;
  await ejecutar('ffmpeg',['-y','-v','error','-stream_loop','1','-framerate','30','-start_number',String(primero),'-i',join(dir,'f-%04d.png'),'-f','lavfi','-i',`color=c=${e.fondo}:s=720x1280:r=30`,'-i',titulo,'-filter_complex_threads','1','-filter_complex',filtros,'-map','[v]','-an','-frames:v',String(muestras),'-r','30','-c:v','libx264','-threads','2','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',salida],{maxBuffer:8_000_000});
  segmentos.push({id:e.id,versionCapa,nombre:e.nombre,fondo:e.fondo,desdeSegundos:total/30,hastaSegundos:(total+muestras)/30,framesOrigen:[primero,primero+n],framesMontaje:muestras,encuadreInspeccion:{recorte:{x:x0,y:y0,ancho:cw,alto:ch},escala,anchoSalida:sw,altoSalida:sh},archivo:salida});
  total+=muestras;
}
const lista=join(destino,'concat.txt');
await writeFile(lista,segmentos.map(e=>`file '${e.archivo}'`).join('\n')+'\n');
const salida=join(raiz,`revision/estado-neutral-${version}.mp4`);
await ejecutar('ffmpeg',['-y','-v','error','-f','concat','-safe','0','-i',lista,'-map','0:v:0','-c','copy','-movflags','+faststart',salida]);
const {stdout}=await ejecutar('ffprobe',['-v','error','-show_format','-show_streams','-of','json',salida]);
const prueba=JSON.parse(stdout),pista=prueba.streams.find((s:{codec_type:string})=>s.codec_type==='video');
if(pista.width!==720||pista.height!==1280||Number(pista.nb_frames)!==total)throw new Error('El montaje no cumple dimensiones/recuento esperado');
await writeFile(join(raiz,`revision/estado-neutral-${version}.json`),JSON.stringify({version,archivo:salida,contenido:'Solo capas RGBA reconstruidas; fondos neutros. Cada efecto se reproduce dos veces a velocidad original; un segundo de pausa final. Sin audio.',totalFrames:total,duracionSegundos:total/30,segmentos,ffprobe:prueba},null,2));
console.log(JSON.stringify({salida,frames:total,duracionSegundos:total/30,efectos:segmentos.length}));
