/** Medidas espectrales de mezcla. No clasifica ni separa fuentes sonoras. */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { medirSonoridad } from '../../../src/adaptadores/video/herramientasReel.js';

const ejecutar=promisify(execFile),raiz='diseno/reel/laboratorio-snapgram';
const N=1024,SR=48000,HOP=480;
const {stdout}=await ejecutar('ffmpeg',['-v','error','-i','snapgram.io_1eieagioyd0k.mp4','-vn','-ar',String(SR),'-ac','2','-f','f32le','pipe:1'],{encoding:'buffer',maxBuffer:10_000_000});
const pcm=new Float32Array(stdout.buffer,stdout.byteOffset,stdout.length/4);
function espectro(inicio:number){
  const re=new Float64Array(N),im=new Float64Array(N);
  for(let i=0;i<N;i++)re[i]=((pcm[(inicio+i)*2]??0)+(pcm[(inicio+i)*2+1]??0))/2*(0.5-0.5*Math.cos(2*Math.PI*i/(N-1)));
  for(let i=1,j=0;i<N;i++){let b=N>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j)[re[i],re[j]]=[re[j]!,re[i]!];}
  for(let len=2;len<=N;len*=2){
    const ang=-2*Math.PI/len;
    for(let i=0;i<N;i+=len)for(let k=0;k<len/2;k++){
      const c=Math.cos(ang*k),s=Math.sin(ang*k),a=i+k,b=a+len/2;
      const xr=re[b]!*c-im[b]!*s,xi=re[b]!*s+im[b]!*c;
      re[b]=re[a]!-xr;im[b]=im[a]!-xi;re[a]=re[a]!+xr;im[a]=im[a]!+xi;
    }
  }
  return Array.from({length:N/2},(_,k)=>re[k]!**2+im[k]!**2);
}
type Ventana={tiempoCentroSegundos:number;centroideHz:number;planitudEspectral:number;fraccionEnergiaBandas:number[];correlacionEstereo:number;rmsEstereoDbfs:number};
const ventanas:Ventana[]=[];
for(let inicio=0;inicio+N<pcm.length/2;inicio+=HOP){
  const p=espectro(inicio);let total=0,sumaF=0,logs=0,lr=0,ll=0,rr=0;
  const bandas=[0,0,0,0];
  for(let k=1;k<p.length;k++){
    const hz=k*SR/N,valor=p[k]!;total+=valor;sumaF+=hz*valor;logs+=Math.log(Math.max(valor,1e-20));
    bandas[hz<200?0:hz<2000?1:hz<8000?2:3]!+=valor;
  }
  for(let i=inicio;i<inicio+N;i++){const l=pcm[2*i]!,r=pcm[2*i+1]!;lr+=l*r;ll+=l*l;rr+=r*r;}
  ventanas.push({tiempoCentroSegundos:(inicio+N/2)/SR,centroideHz:sumaF/Math.max(total,1e-20),planitudEspectral:Math.exp(logs/(p.length-1))/Math.max(total/(p.length-1),1e-20),fraccionEnergiaBandas:bandas.map(b=>b/Math.max(total,1e-20)),correlacionEstereo:lr/Math.sqrt(Math.max(ll*rr,1e-20)),rmsEstereoDbfs:10*Math.log10(Math.max((ll+rr)/(2*N),1e-20))});
}
const catalogo=JSON.parse(await readFile(join(raiz,'catalogo.json'),'utf8'));
const media=(xs:number[])=>xs.reduce((s,x)=>s+x,0)/xs.length;
const eventos=catalogo.sonidos.map((s:{id:string,desdeSegundos:number,hastaSegundos:number})=>{
  const vs=ventanas.filter(v=>v.tiempoCentroSegundos>=s.desdeSegundos&&v.tiempoCentroSegundos<s.hastaSegundos);
  const pico=vs.reduce((a,b)=>a.rmsEstereoDbfs>b.rmsEstereoDbfs?a:b);
  return {id:s.id,centroideMedioHz:media(vs.map(v=>v.centroideHz)),planitudMedia:media(vs.map(v=>v.planitudEspectral)),correlacionEstereoMedia:media(vs.map(v=>v.correlacionEstereo)),fraccionMediaBandas:[0,1,2,3].map(i=>media(vs.map(v=>v.fraccionEnergiaBandas[i]!))),ventanaMasEnergetica:pico};
});
const sonoridad=await medirSonoridad({rutaVideo:'snapgram.io_1eieagioyd0k.mp4'});
const resultado={metodo:'STFT Hann 1024, salto 480, PCM estéreo 48 kHz; FFT mono (L+R)/2; energía por bandas excluye DC. Promedios aritméticos de ventanas. No clasifica SFX ni demuestra paneo.',bandasHz:[[0,200],[200,2000],[2000,8000],[8000,24000]],frecuenciaHz:SR,resolucionFrecuenciaHz:SR/N,resolucionTemporalSegundos:HOP/SR,sonoridad,advertencia:'Correlación estéreo no equivale a trayectoria de paneo. Planitud espectral describe mezcla tonal/ruidosa, no rugosidad psicoacústica. Centroide no equivale a pitch.',eventos,ventanas};
await writeFile(join(raiz,'referencia/audio/medidas-espectrales.json'),JSON.stringify(resultado,null,2)+'\n');
console.log(JSON.stringify({sonoridad,eventos:eventos.length,ventanas:ventanas.length}));
