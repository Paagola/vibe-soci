import {createHash} from 'node:crypto';
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {lab} from './componer.js';
import {ids,registro} from './efectos.js';
const carpeta=join(lab,'recreacion'),repo=join(lab,'../../..');
const archivos=(await readdir(carpeta)).filter(s=>s.endsWith('.ts')).sort();
const tablas=(await readdir(join(carpeta,'activos'))).filter(s=>s.endsWith('.json')).sort().map(p=>'activos/'+p);
const integridad=async (p:string,origen=carpeta)=>({ruta:relative(carpeta,join(origen,p)),sha256:createHash('sha256').update(await readFile(join(origen,p))).digest('hex')});
const catalogo=JSON.parse(await readFile(join(lab,'catalogo.json'),'utf8')).visuales as {id:string;desdeFrame:number;hastaFrame:number;categoria:string}[];
const notas={
  V07:['titulos.ts:scripts','Aguja, Make/better, Scripts, bloques, dos cuadrados y resplandor.','Persona, silla y fotografías de la fase siguiente. Después de f121 el titular estable permanece en la referencia.'],
  V11:['figuras.ts:cruces + ajustes-v2.ts:trazoAjustado','Tres cruces lima. Posición, longitud, ángulo, grosor, blur por trazo y frame.','Placa, texto, sujeto y trazo orbital blanco, salvo intersecciones afectadas por sustitución.'],
  V15:['titulos.ts:show + ajustes-v2.ts:pintarShow','Frase, show, it?, arcos y luz. Tinta derivada de 4 bandas × 18 columnas por frame.','Escenario, grano exterior y esquina de marca. El decorado interior se interpola.'],
  V20:['figuras.ts:flecha + ajustes-v2.ts:trazoAjustado','Flecha del interior de la tarjeta. Tres segmentos ajustados por frame, color y estela de entrada.','Tarjeta, pie, halo rojo y portal. Los píxeles de energía bajo la flecha o su estela no se recuperan con exactitud.'],
  V26:['telefono.ts:content','If you are creating y content. Revelado por glifo, contracción y desenfoque.','Plató verde, sujeto, barra inicial fuera del área intervenida y silla.'],
  V27:['telefono.ts:phone','with your / phone, arcos y subrayado animados; salida de la tipografía en f96.','Sujeto y retratos siguientes, incluida la aparición a partir de f96 fuera del último arco.'],
};
const fuentes=['archivo/Archivo[wdth,wght].ttf','anybody/Anybody[wdth,wght].ttf','work-sans/WorkSans[wght].ttf','montserrat/Montserrat[wght].ttf','jost/Jost[wght].ttf'];
const efectos=ids.map(id=>{
  const r=registro[id],c=catalogo.find(e=>e.id===id)!;
  return {id,panel:r.panel,intervaloRender:[r.inicio,r.fin],intervaloCatalogo:[c.desdeFrame,c.hastaFrame],implementacion:notas[id][0],reconstruido:notas[id][1],conservado:notas[id][2],
    evidencia:'../categorias/'+c.categoria+'/'+id+'/hoja.png',parametros:'Escala uniforme 0.25–3 centrada en (180,320), opacidad 0–1 y frame absoluto 0–184; parámetros temporales y por glifo en el módulo indicado.',
    versiones:['v1','v2'].map(v=>({version:v,video:'renders/'+v+'/individuales/'+id+'.mp4',capaRGBA:'renders/'+v+'/capas/'+id+'/f-####.png',basePanel:'renders/'+v+'/bases/'+id+'/f-####.png',hoja:'renders/'+v+'/hojas/'+id+'.png',ejemploBase:'activos/'+v+'/'+id+'-base.png'}))};
});
const tablaDeOrigen=[
  ['mediciones.json','mediciones.ts','Componentes conectados en originales nativos. Cajas, color, ángulos y momentos.'],
  ['bloques.json','calibrar-bloques.ts','Medianas cromáticas por celda de una cuadrícula paramétrica.'],
  ['trazos-v2.json','ajustar-trazos.ts','Ajuste numérico de segmentos y desenfoque.'],
  ['luz-v2.json','ajustar-luz.ts','Muestras robustas RGB por franja. Sin contornos de letras.'],
  ['tipos-v2.json','ajustar-tipos.ts','Comparación de siluetas de cinco fuentes. La decisión final también considera la revisión visual.']
];
await writeFile(join(carpeta,'manifiesto.json'),JSON.stringify({
  fecha:'2026-12-02',fase:'Laboratorio Snapgram',fps:30,frames:185,tamano:[720,1280],panel:[360,640],intervalos:'[inicio,fin), reloj MP4',coordenadas:'Panel local en píxeles. Orígenes A(0,0), B(360,0), C(0,640), D(360,640).',
  encargo:'encargo-astra.md',flujo:'Composición TypeScript, Sharp y FFmpeg. Imagen/sujeto/zonas no intervenidas y mezcla de audio originales, gráficas SVG/PNG programáticas. Sin API generativa.',
  materialOriginal:await Promise.all(['referencia/original.mp4','referencia/original.mp3','referencia/audio/mp4.wav'].map(p=>integridad(p,lab))),
  licencia:'Material narrativo y mezcla local aportados, licencia de redistribución sin verificar; fuentes OFL del repositorio.',
  herramientas:{node:'24.23.0',ffmpeg:'7.0.2-static',ffprobe:'4.0.2-static',sharp:'0.35.5',vips:'8.18.7',fontkit:'2.0.4',zod:'4.6.7'},
  donantes:'Mismo frame original fuera del área eliminada; interpolación RGB en la región, limpia de los motivos principales pero aproximada. V07 v2 usa bandas vecinas y rechaza colores de tinta. Bases de panel contienen gráficos conservados fuera del área. Cada máscara PNG delimita los píxeles reemplazados.',
  plantillas:{framesOriginales:'../referencia/frames/f-####.png',mascaras:'renders/{v1,v2}/mascaras/f-####.png',geometria:'renders/{v1,v2}/regiones.json',comparacion:'metricas-roi.json',verificacion:'verificacion/entrega.json',reproduccion:'verificacion/reproduccion.json'},
  resultados:JSON.parse(await readFile(join(carpeta,'verificacion/entrega.json'),'utf8')),efectos,
  tablas:tablaDeOrigen.map(([archivo,script,origen])=>({archivo:'activos/'+archivo,script,origen})),
  fuentes:await Promise.all(fuentes.map(p=>integridad('recursos/tipografias/'+p,repo))),
  dependenciasTipograficas:await Promise.all(['src/adaptadores/compositor/MotorTexto.ts','src/adaptadores/compositor/tipografias.ts','recursos/tipografias/catalogo.json'].map(p=>integridad(p,repo))),
  instantaneaFinal:await integridad('fuente-final.tar.gz'),ficheros:await Promise.all([...archivos,...tablas].map(p=>integridad(p))),
  preferencia:{V07:'v1 en el agregado; v2 es un ensayo conservado',V11:'v2',V15:'v2',V20:'v2 con regresión en el último tercio',V26:'v2 con regresión en el último tercio',V27:'v2'}
},null,2));
