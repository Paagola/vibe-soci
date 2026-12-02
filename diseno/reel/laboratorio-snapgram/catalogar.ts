import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import sharp from 'sharp';
import { hojaDeFotogramas } from '../../../src/adaptadores/video/herramientasReel.js';
import { eventos } from './eventos-visuales.js';
import { validarEventos, validarAudioPerceptivo } from './contratos.js';

const raiz=resolve('diseno/reel/laboratorio-snapgram');
const ejecutar=promisify(execFile);
const video=resolve('snapgram.io_1eieagioyd0k.mp4');
const guardar=async(ruta:string,datos:unknown)=>writeFile(join(raiz,ruta),JSON.stringify(datos,null,2)+'\n');
const paneles={A:{left:0,top:0},B:{left:360,top:0},C:{left:0,top:640},D:{left:360,top:640}};
const catalogo=[];
for(const datos of validarEventos(eventos)){
  const {id,categoria,panel,desdeFrame,hastaFrame}=datos;
  const dir=`categorias/${categoria}/${id}`;
  await mkdir(join(raiz,dir),{recursive:true});
  const seleccion=[...new Set([desdeFrame,desdeFrame+Math.floor((hastaFrame-desdeFrame)*0.2),desdeFrame+Math.floor((hastaFrame-desdeFrame)*0.45),desdeFrame+Math.floor((hastaFrame-desdeFrame)*0.7),hastaFrame-1])];
  const fotogramas=[];
  for(const frame of seleccion){
    const archivo=`frame-${String(frame).padStart(4,'0')}.png`;
    await sharp(join(raiz,`referencia/frames/f-${String(frame).padStart(4,'0')}.png`)).extract({...paneles[panel],width:360,height:640}).png().toFile(join(raiz,dir,archivo));
    fotogramas.push({frame,tiempoSegundos:frame/30,rutaImagen:`${dir}/${archivo}`});
  }
  await rm(join(raiz,dir,'hoja.png'),{force:true});
  await hojaDeFotogramas({fotogramas:fotogramas.map(({rutaImagen,tiempoSegundos})=>({rutaImagen:join(raiz,rutaImagen),tiempoSegundos})),rutaSalida:join(raiz,dir,'hoja.png'),columnas:5,anchoCelda:180,altoCelda:342});
  await ejecutar('ffmpeg',['-y','-v','error','-i',video,'-vf',`trim=start_frame=${desdeFrame}:end_frame=${hastaFrame},setpts=PTS-STARTPTS,crop=360:640:${paneles[panel].left}:${paneles[panel].top}`,'-an','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p',join(raiz,dir,'referencia.mp4')]);
  await ejecutar('ffmpeg',['-y','-v','error','-i',join(raiz,'referencia/audio/mp4.wav'),'-ss',String(desdeFrame/30),'-t',String((hastaFrame-desdeFrame)/30),'-c:a','pcm_s16le',join(raiz,dir,'audio-mezcla.wav')]);
  const entrada={...datos,desdeSegundos:desdeFrame/30,hastaSegundos:hastaFrame/30,duracionFrames:hastaFrame-desdeFrame,coordenadas:'px del panel 360×640; x derecha, y abajo',certeza:{existencia:'observación visual directa',limites:'anotación manual ±2 frames; revisar entrada/salida en originales',velocidades:'estimaciones visuales, no tracking óptico',fuenteTipografica:'familia aparente, no identificada exactamente'},calidadOriginal:'720×1280 global; cada panel 360×640; recompresión H.264, caras pixeladas y banding visibles. No inventar detalle perdido.',sonido:{archivo:`${dir}/audio-mezcla.wav`,aislado:false,atribucion:'Mezcla global compartida entre cuatro paneles; coincidencia temporal no demuestra causalidad con este efecto.'},evidencia:{fotogramas,hoja:`${dir}/hoja.png`,clip:`${dir}/referencia.mp4`},estado:datos.prioridadRecreacion?'candidato_prioritario':'catalogado_pendiente'};
  catalogo.push(entrada);
  await guardar(`${dir}/ficha.json`,entrada);
  await writeFile(join(raiz,dir,'README.md'),`# ${id} · ${datos.nombre}\n\nPanel **${panel}**. Frames **[${desdeFrame}, ${hastaFrame})**, ${(desdeFrame/30).toFixed(3)}–${(hastaFrame/30).toFixed(3)} s. Límites manuales ±2 frames.\n\n![Secuencia](hoja.png)\n\n[Clip de referencia](referencia.mp4) · [Audio mezclado](audio-mezcla.wav) · [Ficha estructurada](ficha.json)\n\n- **Acción:** ${datos.accion}\n- **Dirección:** ${datos.trayectoria}\n- **Velocidad:** ${datos.velocidad}\n- **Textura, rugosidad y luz:** ${datos.acabado}\n- **Tipografía:** ${datos.tipografia}\n- **Calidad:** ${entrada.calidadOriginal}\n\nLa velocidad y el easing son estimaciones visuales. El audio pertenece a la mezcla común; no es una pista aislada ni se atribuye causalmente a este panel.\n`);
}
const perceptivo=validarAudioPerceptivo(JSON.parse(await readFile(join(raiz,'analisis/audio-perceptivo-gemini.json'),'utf8')).resultado);
const nombres=['whoosh-grave-impacto','barrido-aereo-click','barrido-riser-pop','whoosh-click-digital','barrido-ascendente','sweep-disipacion'];
const duraciones=JSON.parse(await readFile(join(raiz,'referencia/audio/duraciones-decodificadas.json'),'utf8'));
const intervalos=[[0,0.7],[0.95,1.7],[1.9,2.85],[2.95,3.8],[4.05,4.9],[4.95,duraciones.mp4]];
const iniciosPerceptivos=[0,1,2,3,4.1,5];
const anotados=iniciosPerceptivos.map(inicio=>{
  const candidatos=perceptivo.eventos.filter(e=>Math.abs(e.desdeSegundos-inicio)<0.04);
  if(candidatos.length!==1) throw new Error(`Anotación sonora ${inicio}s no coincide inequívocamente con la respuesta perceptiva; revisar manualmente.`);
  return candidatos[0]!;
});
if(anotados.length!==perceptivo.eventos.length) throw new Error('Cambió el inventario perceptivo; revisar anotaciones sonoras antes de catalogar.');
const crudo=await readFile(join(raiz,'referencia/audio/mp4.f32'));
const pcm=new Float32Array(crudo.buffer,crudo.byteOffset,crudo.length/4);
const sonidos=[];
for(const [i,e] of anotados.entries()){
  const id=`S${String(i+1).padStart(2,'0')}`,dir=`categorias/sonido/${id}-${nombres[i]}`;
  const [desde,hasta]=intervalos[i]! as [number,number];
  await mkdir(join(raiz,dir),{recursive:true});
  await ejecutar('ffmpeg',['-y','-v','error','-i',join(raiz,'referencia/audio/mp4.wav'),'-ss',String(desde),'-t',String(hasta-desde),'-c:a','pcm_s16le',join(raiz,dir,'referencia-mezcla.wav')]);
  const mp3Desde=Math.max(0,desde-0.11475),mp3Hasta=Math.min(duraciones.mp3,hasta-0.11475);
  await ejecutar('ffmpeg',['-y','-v','error','-i',join(raiz,'referencia/audio/mp3.wav'),'-ss',String(mp3Desde),'-t',String(mp3Hasta-mp3Desde),'-c:a','pcm_s16le',join(raiz,dir,'referencia-mp3.wav')]);
  await ejecutar('ffmpeg',['-y','-v','error','-i',join(raiz,dir,'referencia-mezcla.wav'),'-filter_complex','showspectrumpic=s=1000x400:legend=1:scale=log','-frames:v','1',join(raiz,dir,'espectro.png')]);
  const trozo=pcm.slice(Math.floor(desde*8000),Math.floor(hasta*8000));
  let energia=0,pico=0,posPico=0;
  for(let k=0;k<trozo.length;k++){const x=Math.abs(trozo[k]!);energia+=x*x;if(x>pico){pico=x;posPico=k;}}
  const rms=Math.sqrt(energia/trozo.length);
  const frame=Math.min(184,Math.round((desde+posPico/8000)*30));
  await sharp(join(raiz,`referencia/frames/f-${String(frame).padStart(4,'0')}.png`)).png().toFile(join(raiz,dir,'contexto-frame.png'));
  const entrada={id,nombre:nombres[i],desdeSegundos:desde,hastaSegundos:hasta,referencia:`${dir}/referencia-mezcla.wav`,mp3:`${dir}/referencia-mp3.wav`,alineacionMp3:{desdeSegundos:mp3Desde,hastaSegundos:mp3Hasta,contenidoComienzaEnRelojMp4:mp3Desde+0.11475,huecoInicialSegundos:Math.max(0,0.11475-desde),duracionExtraida:mp3Hasta-mp3Desde,huecoFinalSegundos:Math.max(0,hasta-(mp3Hasta+0.11475)),nota:'El extracto MP3 está recortado al contenido disponible; no lleva silencio de relleno. No comparar sus tiempos locales sin este offset.'},contexto:`${dir}/contexto-frame.png`,espectro:`${dir}/espectro.png`,aislado:false,medidas:{rmsMonoDbfs:20*Math.log10(rms),picoMonoDbfs:20*Math.log10(pico),factorCrestaDb:20*Math.log10(pico/rms),tiempoPico:desde+posPico/8000,frecuenciaMuestreoMedida:8000},hipotesisPerceptiva:{...e,esSfxAislado:false,origen:'Gemini, interpretación no validada auditivamente por el coordinador'},advertencia:'Recorte de mezcla, no stem. Etiquetas son hipótesis perceptivas; espectro/envolvente no identifican por sí solos un sonido. Los true de aislamiento emitidos por el modelo se rechazan porque no hubo separación.',eventosVisuales:catalogo.filter(v=>v.desdeSegundos<hasta&&v.hastaSegundos>desde).map(v=>v.id)};
  sonidos.push(entrada);await guardar(`${dir}/ficha.json`,entrada);
  await writeFile(join(raiz,dir,'README.md'),`# ${id} · ${nombres[i]}\n\n${desde.toFixed(3)}–${hasta.toFixed(3)} s en reloj del MP4. **Recorte de mezcla, no efecto aislado.**\n\n[WAV de referencia](referencia-mezcla.wav) · [WAV del MP3 alineado](referencia-mp3.wav) · [Ficha y medidas](ficha.json)\n\nMP3 recortado desde ${mp3Desde.toFixed(5)} hasta ${mp3Hasta.toFixed(5)} s: duración ${(mp3Hasta-mp3Desde).toFixed(5)} s. Hueco inicial respecto al MP4: ${Math.max(0,0.11475-desde).toFixed(5)} s, sin relleno. Consultar alineacionMp3 en la ficha.\n\n${e.descripcion}\n\nTimbre/envolvente (hipótesis de Gemini): ${e.timbre} ${e.envolvente} ${e.movimientoEstereo}\n\n![Espectro](espectro.png)\n\n![Frame próximo al pico](contexto-frame.png)\n\nRMS mono ${(20*Math.log10(rms)).toFixed(2)} dBFS; pico mono ${(20*Math.log10(pico)).toFixed(2)} dBFS a ${(desde+posPico/8000).toFixed(3)} s. Medida sobre PCM mono 8 kHz, no pico real estéreo. La interpretación perceptiva no equivale a aislamiento ni a verificación auditiva independiente.\n`);
}
await guardar('catalogo.json',{version:1,fecha:'2026-12-02',fuentes:['snapgram.io_1eieagioyd0k.mp4','snapgram.io_1eieagioyd0k.mp3'],fps:30,frames:185,duracionesAudio:duraciones,convencionIntervalos:'[desdeFrame,hastaFrame), cero basado',licenciaReferencia:'No aportada; material local de estudio, no declarar licencia comercial de los medios',visuales:catalogo,sonidos});
const categorias=[...new Set(catalogo.map(e=>e.categoria))];
for(const categoria of categorias){
  await writeFile(join(raiz,`categorias/${categoria}/README.md`),`# ${categoria}\n\n`+catalogo.filter(e=>e.categoria===categoria).map(e=>`- [${e.id} · ${e.nombre}](${e.id}/README.md) — panel ${e.panel}, ${e.desdeSegundos.toFixed(3)}–${e.hastaSegundos.toFixed(3)} s.`).join('\n')+'\n');
}
await writeFile(join(raiz,'categorias/sonido/README.md'),'# Sonido: recortes de mezcla\n\n'+sonidos.map(e=>`- [${e.id} · ${e.nombre}](${e.id}-${e.nombre}/README.md)`).join('\n')+'\n');
console.log(JSON.stringify({visuales:catalogo.length,sonidos:sonidos.length,categorias}));
