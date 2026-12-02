import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { CATALOGO_DE_EFECTOS, leerCatalogo, validarTransicion } from '../src/dominio/reel/catalogoDeEfectos.js';
import { validarFichasDeMesa } from '../src/dominio/reel/fichasDeMesa.js';
import { ParametrosGlifo, UmbralesMate, alfaPorDensidad, estadoDeGlifo, proyectarCarta } from '../src/dominio/reel/movimientoDeMesa.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { planificarMontaje } from '../src/dominio/reel/planDeMontaje.js';
import { MontadorFFmpeg } from '../src/adaptadores/video/MontadorFFmpeg.js';
import { RenderizadorDeRotulos } from '../src/adaptadores/video/rotulosRGBA.js';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../src/adaptadores/compositor/MotorTexto.js';
import { fotogramasCrudos } from '../src/adaptadores/video/ffmpegMontaje.js';
const ejecutar = promisify(execFile);
const nombre = ['cut','cut','mesa/iris-anclado','mesa/cresta','mesa/flor'] as const;
const colores = ['red','blue','red','blue','red'] as const;

function paquete() {
  const params = [{}, {}, {centroX:.25,centroY:.20,aspecto:.87}, {inclinacion:0,amplitud:.05}, {petalos:6,amplitud:.22}];
  const segmentos = nombre.map((id,i) => {
    const desde = i === 0 ? 0 : (i+1)*10;
    return {segmentId:'s'+i,shotId:'s'+i,sourceAssetId:colores[i],
      sourceInFrame:0,sourceOutFrame:20,timelineInFrame:desde,timelineOutFrame:desde+20,speed:1,
      transitionIn:id==='cut'?{id,durationFrames:0}:{id,durationFrames:10,version:'1.0.0',params:params[i]},
      layers:{fondo:colores[i],sujeto:null,texto:[]},textoAnclado:[],approvalRef:'prueba'};
  });
  return PaqueteDeMontaje.parse({
    manifest:{timelineId:'test-mesa',format:{width:96,height:128,fps:25,durationFrames:70},segments:segmentos,
      audioTracks:[],graphics:[],renderProfile:'master'},
    activos:{red:{ruta:'red.mp4',origen:'local'},blue:{ruta:'blue.mp4',origen:'local'}},
    bandas:[],tipografias:{},mascaras:{},efectos:{},audio:{},sonoridad:{integradoLufs:-15,picoMaxDbtp:-1},
  });
}

test('la consulta distingue los puertos de montaje de las primitivas y las recetas de edición', async () => {
  const {recetas,efectos} = await leerCatalogo({});
  assert.equal(new Set(recetas.map(r=>r.id+'@'+r.version)).size,recetas.length);
  for(const ficha of recetas) assert.equal(efectos.some(e=>e.effectId===ficha.id),ficha.estado==='transicion_de_montaje');
  const origen = recetas.map(({esquemaParametros, ...ficha}) => ficha);
  assert.throws(()=>validarFichasDeMesa([...origen,origen[0]]),/duplicada/);
  assert.throws(()=>validarFichasDeMesa(origen.filter(f=>f.id!=='mesa/flor')),/sin ficha/);
  assert.throws(()=>validarFichasDeMesa(origen.map(f=>f.id==='mesa/flor'?{...f,estado:'receta_editorial'}:f)),/incompatible/);
  const p = await leerCatalogo({effectId:'mesa/glifo-con-resorte',version:'1.0.0'});
  assert.equal(p.efectos.length,0); assert.equal(p.recetas.length,1); assert.ok(p.recetas[0]!.esquemaParametros);
  assert.throws(()=>CATALOGO_DE_EFECTOS.obtener('mesa/glifo-con-resorte','1.0.0'));
  assert.throws(()=>validarTransicion({id:'mesa/flor',durationFrames:10,version:'99'}));
  const mal = paquete();mal.manifest.segments[2]!.transitionIn.params={centroX:1.2};
  assert.throws(()=>planificarMontaje(mal),/centroX/);
  mal.manifest.segments[2]!.transitionIn.params={expr:'texto'};assert.throws(()=>planificarMontaje(mal),/expr/);
});

test('el solape debe caber en los dos clips y admite la igualdad exacta',()=>{
  function par(salida:number,entrada:number,solape:number) {
    const p=paquete(),[a,b]=p.manifest.segments;
    a!.sourceOutFrame=a!.timelineOutFrame=salida;
    b!.sourceOutFrame=entrada;b!.timelineInFrame=salida-solape;b!.timelineOutFrame=salida-solape+entrada;
    b!.transitionIn={id:'mesa/cresta',durationFrames:solape};p.manifest.segments=[a!,b!];
    p.manifest.format.durationFrames=Math.max(salida,b!.timelineOutFrame);return p;
  }
  assert.throws(()=>planificarMontaje(par(98,12,90)),/dos segmentos/);
  const p=paquete();p.manifest.segments=p.manifest.segments.slice(0,3);
  const b=p.manifest.segments[1]!,c=p.manifest.segments[2]!;
  b.sourceOutFrame=8;b.timelineOutFrame=28;c.timelineInFrame=18;c.timelineOutFrame=38;p.manifest.format.durationFrames=38;
  // Con in >= 0 y clips ordenados por tiempo, un solape superior al saliente
  // adelanta el segmento antes de ese saliente: siempre es un plan inválido.
  assert.throws(()=>planificarMontaje(p));
  assert.equal(planificarMontaje(par(10,10,10)).bandas[0]!.segmentos[1]!.transicion.frames,10);
});

test('la entrada de glifos, cámara y mate tienen muestras deterministas y dominios acotados',()=>{
  const glifo=ParametrosGlifo.parse({});assert.equal(estadoDeGlifo(0,2,glifo).opacidad,0);
  assert.equal(estadoDeGlifo(32,0,glifo).blurPx,0);assert.ok(Math.abs(estadoDeGlifo(32,0,glifo).desplazamientoPx)<.01);
  const pose={x:22,y:44,ancho:20,alto:40,roll:0,yaw:.5,pitch:.1,profundidad:0,distanciaFocal:250};
  assert.deepEqual(proyectarCarta(.5,.5,pose),{x:22,y:44});
  assert.ok(proyectarCarta(1,1,pose).x>22);assert.throws(()=>proyectarCarta(.5,.5,{...pose,profundidad:250}));
  assert.throws(()=>proyectarCarta(.5,.5,{...pose,profundidad:249.99}),/1 %/);
  assert.throws(()=>proyectarCarta(1,1,{...pose,x:1e308,ancho:1.7e308,profundidad:247,yaw:0,pitch:0}),/precisión/);
  const mate=UmbralesMate.parse({});assert.equal(alfaPorDensidad(255,255,255,mate),0);
  assert.equal(alfaPorDensidad(210,14,60,mate),1);assert.equal(alfaPorDensidad(0,0,0,mate),1);
  assert.throws(()=>UmbralesMate.parse({luzInicio:.2,luzPlena:.5}));
});

test('el montador real compone un corte seguido de las tres máscaras y respeta anclas y pétalos',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'biblioteca-mesa-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  for(const color of ['red','blue'])await ejecutar('ffmpeg',['-hide_banner','-v','error','-f','lavfi','-i',
    'color=c='+color+':s=96x128:r=25:d=0.8','-threads','1','-c:v','libx264','-pix_fmt','yuv420p',join(dir,color+'.mp4')]);
  const trabajo=join(dir,'trabajo');await mkdir(trabajo);
  const fuentes=resolve('recursos/tipografias'),catalogo=new CatalogoTipografico(fuentes);
  const editor=new MontadorFFmpeg({carpetaTipografias:fuentes,rotulos:new RenderizadorDeRotulos(new MotorTexto(catalogo),catalogo)});
  const plan=planificarMontaje(paquete());
  const corte=await editor.corteLimpio(plan,{destino:join(dir,'corte.mp4'),trabajo,raiz:dir});
  const final=await editor.componer(corte,{destino:join(dir,'master.mp4'),perfil:'master'});
  assert.deepEqual(final.efectos.map(e=>e.aplicado.effectId),nombre.slice(2));
  const rgb=await fotogramasCrudos({ruta:final.ruta},'null','rgb24');
  assert.equal(rgb.length,70*96*128*3);
  function rojo(frame:number,x:number,y:number){const i=((frame*128+y)*96+x)*3;
    assert.ok(Math.abs(rgb[i]!-rgb[i+2]!)>120,'Se esperaba rojo o azul puro');return rgb[i]!>rgb[i+2]!;}
  assert.equal(rojo(33,24,26),true);assert.equal(rojo(33,90,120),false);
  assert.equal(rojo(45,48,15),true);assert.equal(rojo(45,48,114),false);
  assert.equal(rojo(53,73,64),true);assert.equal(rojo(53,70,77),false);
});
