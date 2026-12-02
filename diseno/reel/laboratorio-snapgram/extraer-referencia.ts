/** Extracción reproducible; no ejecuta shells ni modifica los originales. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import sharp from 'sharp';
import { hojaDeFotogramas } from '../../../src/adaptadores/video/herramientasReel.js';
import { validarReferencia } from './contratos.js';

const ejecutar = promisify(execFile);
const raiz = resolve('diseno/reel/laboratorio-snapgram');
const video = resolve('snapgram.io_1eieagioyd0k.mp4');
const audio = resolve('snapgram.io_1eieagioyd0k.mp3');
const guardar = (ruta: string, datos: unknown) => writeFile(join(raiz, ruta), JSON.stringify(datos, null, 2) + '\n');
for (const d of ['referencia/frames', 'referencia/hojas', 'referencia/audio', 'analisis']) await mkdir(join(raiz, d), { recursive: true });
const metadatos = [];
for (const entrada of [video, audio]) {
  const { stdout } = await ejecutar('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', entrada]);
  metadatos.push({ archivo: entrada.split('/').at(-1), sha256: createHash('sha256').update(await readFile(entrada)).digest('hex'), ...JSON.parse(stdout) });
}
await guardar('referencia/metadatos.json', metadatos);
validarReferencia(metadatos[0].streams.find((s:{codec_type:string})=>s.codec_type==='video'));
await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', video, '-map', '0:v:0', '-fps_mode', 'passthrough', '-start_number', '0', join(raiz, 'referencia/frames/f-%04d.png')]);
const n = Number(metadatos[0].streams.find((s: {codec_type:string}) => s.codec_type === 'video').nb_frames);
const frames = Array.from({ length: n }, (_, f) => ({ frame: f, tiempoSegundos: f / 30, rutaImagen: join(raiz, `referencia/frames/f-${String(f).padStart(4,'0')}.png`) }));
await guardar('referencia/frames.json', frames.map(f => ({...f, rutaImagen: f.rutaImagen.slice(raiz.length+1)})));
for (let inicio = 0; inicio < n; inicio += 30) {
  await rm(join(raiz, `referencia/hojas/frames-${String(inicio).padStart(3,'0')}.png`),{force:true});
  await hojaDeFotogramas({ fotogramas: frames.slice(inicio, inicio+30).map(({rutaImagen,tiempoSegundos})=>({rutaImagen,tiempoSegundos})), rutaSalida: join(raiz, `referencia/hojas/frames-${String(inicio).padStart(3,'0')}.png`), columnas: 6, anchoCelda: 180, altoCelda: 342 });
}
const paneles = [
  {id:'A', x:0, y:0, descripcion:'Superior izquierdo: blanco/rojo, sell, scripts.'},
  {id:'B', x:360, y:0, descripcion:'Superior derecho: negro/lima, price, value, show.'},
  {id:'C', x:0, y:640, descripcion:'Inferior izquierdo: teléfono azul y portal lima.'},
  {id:'D', x:360, y:640, descripcion:'Inferior derecho: persona/fondo verde, content, phone, resultados.'},
];
await guardar('referencia/paneles.json', paneles.map(p => ({...p, ancho:360, alto:640})));
for (const panel of paneles) {
  const fotogramas = [];
  for (const f of frames.filter(f => f.frame % 5 === 0)) {
    const rutaImagen = join(raiz, `referencia/hojas/panel-${panel.id}-${String(f.frame).padStart(3,'0')}.png`);
    await sharp(f.rutaImagen).extract({left:panel.x, top:panel.y, width:360, height:640}).png().toFile(rutaImagen);
    fotogramas.push({tiempoSegundos:f.tiempoSegundos, rutaImagen});
  }
  await rm(join(raiz, `referencia/hojas/panel-${panel.id}.png`),{force:true});
  await hojaDeFotogramas({fotogramas, rutaSalida:join(raiz, `referencia/hojas/panel-${panel.id}.png`), columnas:8, anchoCelda:180, altoCelda:342});
}
for (const [id, entrada] of [['mp4',video], ['mp3',audio]] as const) {
  await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', entrada, '-vn', '-ar', '48000', '-c:a', 'pcm_s16le', join(raiz, `referencia/audio/${id}.wav`)]);
  await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', entrada, '-vn', '-ar', '8000', '-ac', '1', '-f', 'f32le', join(raiz, `referencia/audio/${id}.f32`)]);
  await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', entrada, '-filter_complex', 'showwavespic=s=1400x300:colors=0x9fe020:split_channels=0', '-frames:v', '1', join(raiz, `referencia/audio/${id}-onda.png`)]);
  await ejecutar('ffmpeg', ['-y', '-v', 'error', '-i', entrada, '-filter_complex', 'showspectrumpic=s=1400x600:legend=1:scale=log', '-frames:v', '1', join(raiz, `referencia/audio/${id}-espectro.png`)]);
}
const duraciones:Record<string,number>={};
for(const id of ['mp4','mp3']){
  const {stdout}=await ejecutar('ffprobe',['-v','error','-select_streams','a:0','-show_entries','stream=duration_ts,time_base','-of','json',join(raiz,`referencia/audio/${id}.wav`)]);
  const pista=JSON.parse(stdout).streams[0], [num,den]=pista.time_base.split('/').map(Number);
  duraciones[id]=Number(pista.duration_ts)*num/den;
}
await guardar('referencia/audio/duraciones-decodificadas.json',{...duraciones,contenedorMp4:6.29,nota:'Duración de muestras PCM, distinta de duración declarada del contenedor AAC/MP3. No se ha rellenado la cola con silencio.'});
const a = await readFile(join(raiz,'referencia/audio/mp4.f32'));
const b = await readFile(join(raiz,'referencia/audio/mp3.f32'));
const muestrasA = new Float32Array(a.buffer,a.byteOffset,a.length/4);
const muestrasB = new Float32Array(b.buffer,b.byteOffset,b.length/4);
let mejor = {retardoMuestras:0, correlacion:-1};
for (let retardo = -3200; retardo <= 3200; retardo++) {
  let ab=0, aa=0, bb=0;
  for (let k=4000;k<Math.min(muestrasA.length,muestrasB.length)-4000;k+=4) {
    const x=muestrasA[k]!, y=muestrasB[k+retardo] ?? 0;
    ab+=x*y; aa+=x*x; bb+=y*y;
  }
  const correlacion=ab/Math.sqrt(aa*bb);
  if(correlacion>mejor.correlacion) mejor={retardoMuestras:retardo,correlacion};
}
const retardo=mejor.retardoMuestras/8000;
await guardar('referencia/audio/sincronia.json', {...mejor, frecuenciaHz:8000, retardoSegundos:retardo, convención:'mp3(t + retardoSegundos) se corresponde con mp4(t); correlación PCM mono, búsqueda ±400 ms; no separa fuentes.'});
const ventanas=[];
for(let k=0;k<muestrasA.length;k+=160){
  const trozo=muestrasA.slice(k,k+160);
  const rms=Math.sqrt(trozo.reduce((s,x)=>s+x*x,0)/trozo.length);
  ventanas.push({desde:k/8000,hasta:(k+trozo.length)/8000,rmsDb:20*Math.log10(Math.max(1e-8,rms)),pico:Math.max(...trozo.map(Math.abs))});
}
await guardar('referencia/audio/envolvente-20ms.json',ventanas);
console.log(JSON.stringify({frames:n,paneles:4,sincronia:mejor,retardoSegundos:retardo}));
