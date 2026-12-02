import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { MotorTexto } from '../../../src/adaptadores/compositor/MotorTexto.js';
import { CatalogoTipografico } from '../../../src/adaptadores/compositor/tipografias.js';
import { MontadorFFmpeg } from '../../../src/adaptadores/video/MontadorFFmpeg.js';
import { RenderizadorDeRotulos } from '../../../src/adaptadores/video/rotulosRGBA.js';
import { PaqueteDeMontaje } from '../../../src/dominio/reel/contratos/paqueteMontaje.js';
import { planificarMontaje } from '../../../src/dominio/reel/planDeMontaje.js';

const ejecutar = promisify(execFile);
const carpeta = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(carpeta, '../../..');
const fuentes = join(raiz, 'recursos/tipografias');
const catalogo = new CatalogoTipografico(fuentes);
const montador = new MontadorFFmpeg({
  rotulos: new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo),
  carpetaTipografias: fuentes,
});
const muestras = [
  { nombre: 'iris-anclado', clips: [3085, 2433], params: { centroX: .58, centroY: .46, aspecto: .82 } },
  { nombre: 'cresta', clips: [2448, 12161], params: { inclinacion: -.17, amplitud: .12 } },
  { nombre: 'flor', clips: [2433, 3085], params: { centroX: .49, centroY: .51, petalos: 6, amplitud: .22 } },
] as const;
const tmp = await mkdtemp(join(carpeta, '.previews-'));
try {
  const salida = join(carpeta, 'muestras');
  await mkdir(salida, {recursive:true});
  const pruebas = [];
  for (const id of new Set(muestras.flatMap(m => [...m.clips]))) {
    await ejecutar('ffmpeg', ['-nostdin','-v','error','-ss',id === 2448 ? '6' : '3','-i',
      join(raiz,'diseno/reel/demo-creativa-stock/fuentes',`mixkit-${id}.mp4`),
      '-an','-vf','fps=25,scale=-2:320,crop=180:320','-frames:v','32','-c:v','libx264','-threads','1',
      '-pix_fmt','yuv420p',join(tmp,`${id}.mp4`)]);
  }
  for (const { nombre, clips, params } of muestras) {
    const trabajo = join(tmp, nombre);
    await mkdir(trabajo);
    const id = 'mesa/' + nombre, version = '1.0.0', solape = 14;
    const segmentos = clips.map((clip,i) => {
      const desde = i === 0 ? 0 : 32-solape;
      return { segmentId: 's'+i, shotId: 's'+i, sourceAssetId: String(clip), sourceInFrame: 0, sourceOutFrame: 32,
        timelineInFrame: desde, timelineOutFrame: desde+32, speed: 1,
        transitionIn: i === 0 ? {id:'cut',durationFrames:0} : {id,version,params,durationFrames:solape},
        layers:{fondo:String(clip),texto:[],sujeto:null},textoAnclado:[],approvalRef:'biblioteca' };
    });
    const activos = Object.fromEntries(clips.map(clip=>[clip,{ruta:clip+'.mp4',origen:'local'}]));
    const plan = planificarMontaje(PaqueteDeMontaje.parse({
      manifest:{timelineId:nombre,format:{width:180,height:320,fps:25,durationFrames:50},segments:segmentos,
        audioTracks:[],graphics:[],renderProfile:'master'},
      activos,bandas:[],tipografias:{},mascaras:{},efectos:{},audio:{},sonoridad:{integradoLufs:-15,picoMaxDbtp:-1},
    }));
    const corte = await montador.corteLimpio(plan,{destino:join(trabajo,'corte.mp4'),trabajo,raiz:tmp});
    const final = await montador.componer(corte,{destino:join(trabajo,'final.mp4'),perfil:'master'});
    const { stdout } = await ejecutar('ffprobe',['-v','error','-count_frames','-select_streams','v','-show_entries',
      'stream=codec_name,width,height,avg_frame_rate,nb_read_frames,duration','-of','json',final.ruta]);
    const video = JSON.parse(stdout).streams[0];
    if (Number(video.nb_read_frames)!==50 || video.width!==180 || video.height!==320 || video.avg_frame_rate!=='25/1')
      throw new Error('Preview inesperada de '+id);
    await rename(final.ruta,join(salida,nombre+'.mp4'));
    pruebas.push({id,version,params,solapeFrames:solape,clips,media:nombre+'.mp4',sha256:final.sha256,video,aplicado:final.efectos[0]?.aplicado});
  }
  await writeFile(join(salida,'verificacion.json'),JSON.stringify(pruebas,null,2)+'\n');
} finally { await rm(tmp,{recursive:true,force:true}); }
