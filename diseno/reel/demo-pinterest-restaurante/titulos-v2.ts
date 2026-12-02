import { createCanvas, Path2D, type Image, type SKRSContext2D } from '@napi-rs/canvas';
import type { MotorTexto } from '../../../src/adaptadores/compositor/MotorTexto.js';
import { estadoDeGlifo, ParametrosGlifo } from '../../../src/dominio/reel/movimientoDeMesa.js';

type Ctx = SKRSContext2D;
const W=540,H=960;
const unit=(t:number)=>Math.max(0,Math.min(1,t));
const smooth=(t:number)=>{const a=unit(t);return a*a*(3-2*a);};
const libre='#fffae9';
const config=ParametrosGlifo.parse({desfaseFrames:2.55,entradaFrames:15,desplazamientoPx:42,blurPx:9});
function medida(motor:MotorTexto,texto:string,x:number,base:number,ancho:number,fuente='archivo',peso=920,tracking=-.040){
  const estilo={fuente,tracking,ejes:{wght:peso,wdth:84}};const escala=ancho/motor.medir(estilo,texto,100).ancho;
  const glifos=motor.glifos(estilo,texto,100*escala,x,base);
  return glifos.map(z=>({p:new Path2D(z.d),centro:(z.caja.x0+z.caja.x1)/2,dx:0}));
}
function claro(g:Ctx,formas:ReturnType<typeof medida>,tinta:string){g.fillStyle=tinta;for(const glifo of formas){g.save();g.translate(glifo.dx,0);g.fill(glifo.p);g.restore();}}
// Sigue únicamente el borde superior claro del componente conexo del plato. Cuchara, mantel y pan quedan fuera.
function bordeDelPlato(im:Image){
  const w=360,h=640,inicioY=h/2,analisis=createCanvas(w,h),a=analisis.getContext('2d');a.drawImage(im,0,0,w,h);
  const d=a.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h),lista=new Int32Array(w*h);
  for(let y=inicioY;y<h;y++)for(let x=14;x<w-10;x++){const i=y*w+x,j=i*4,r=d[j]!,g=d[j+1]!,b=d[j+2]!;if(Math.min(r,g,b)>146&&Math.max(r,g,b)-Math.min(r,g,b)<43)mask[i]=1;}
  let mejor:Int32Array|undefined;
  for(let i=inicioY*w;i<mask.length;i++){
    if(mask[i]!==1)continue;let n=1;lista[0]=i;mask[i]=2;
    for(let k=0;k<n;k++){const p=lista[k]!;for(const vecino of [p-w,p+w,p-1,p+1])if(mask[vecino]===1){mask[vecino]=2;lista[n++]=vecino;}}
    if(n>(mejor?.length??1100))mejor=lista.slice(0,n);
  }
  if(!mejor)throw Error('El borde blanco del plato no se pudo localizar');
  const techo=new Int16Array(w).fill(h);for(const i of mejor){const x=i%w,y=Math.floor(i/w);techo[x]=Math.min(techo[x]!,y);}
  let primero=0,ultimo=w-1;while(techo[primero]===h)primero++;while(techo[ultimo]===h)ultimo--;
  const path=new Path2D();path.moveTo(primero*W/w,H);let previo=techo[primero]!;for(let x=primero;x<ultimo;x++){
    const nodo=(techo[Math.max(primero,x-1)]!+2*techo[x]!+techo[Math.min(ultimo,x+1)]!)/4;
    path.quadraticCurveTo((x-1)*W/w,(previo+.15)*H/h,(x-.5)*W/w,(previo+nodo+.3)*.5*H/h);previo=nodo;
  }path.lineTo(ultimo*W/w,H);path.closePath();
  return path;
}
function veloRadial(g:Ctx,cx:number,cy:number,ancho:number,alto:number,opacidad:number){
  g.save();g.translate(cx,cy);g.scale(ancho,alto);const d=g.createRadialGradient(0,0,.03,0,0,1);d.addColorStop(0,`rgba(18,30,15,${opacidad})`);d.addColorStop(.58,`rgba(18,30,15,${opacidad*.68})`);d.addColorStop(1,'rgba(18,30,15,0)');g.fillStyle=d;g.fillRect(-1,-1,2,2);g.restore();
}
export function crearTitulos(motor:MotorTexto){
  const mesa=medida(motor,'mesa.',43,584,454),ala=medida(motor,'A la',231,472,78,'jost',590,-.010);
  const fresco=medida(motor,'Fresco.',88,340,364),dente=medida(motor,'Al dente.',64,257,394).map((glifo,i)=>({...glifo,dx:i<2?0:20}));
  function apertura(g:Ctx,im:Image,f:number){
    if(f<2||f>50)return;const salida=1-smooth((f-39)/11);g.save();g.globalAlpha=salida;
    g.shadowColor='#202119b0';g.shadowBlur=3;g.shadowOffsetY=1.5;
    g.save();g.globalAlpha*=smooth((f-1)/7);claro(g,ala,libre);g.restore();
    for(const [i,glifo] of mesa.entries()){
      const p=estadoDeGlifo(f-3,i,config);if(p.opacidad<.01)continue;const local=f-3-i*config.desfaseFrames,pend=1-smooth(local/15);
      g.save();g.globalAlpha*=p.opacidad;g.translate(glifo.centro+(i%2?7:-9)*pend,584+p.desplazamientoPx);g.rotate(pend*(i%2?-.11:.14));g.scale(1+.15*pend,1-.21*pend);g.translate(-glifo.centro,-584);
      if(p.blurPx>.35)g.filter=`blur(${p.blurPx.toFixed(2)}px)`;g.fillStyle=libre;g.fill(glifo.p);g.restore();
    }
    g.restore();g.save();g.clip(bordeDelPlato(im));g.drawImage(im,0,0,W,H);g.restore();
  }
  function arcos(g:Ctx,f:number){
    const t=f-137;if(t<0||t>=39)return;const p=smooth(t/8),alpha=smooth((t+1)/6)*(1-smooth((t-31)/8));
    g.save();g.globalAlpha=alpha;veloRadial(g,273,307,314,178,.68);g.translate(-43*(1-p),0);g.translate(270,310);g.scale(.89+.11*p,.89+.11*p);g.translate(-270,-310);
    if(t<6)g.filter=`blur(${((1-p)*6).toFixed(2)}px)`;
    const foco=85+smooth((t-2)/18)*158,d=g.createLinearGradient(foco-36,0,foco+81,0);d.addColorStop(0,libre);d.addColorStop(.56,'#eef5a1');d.addColorStop(1,'#d7f339');g.fillStyle=d;for(const z of fresco)g.fill(z.p);
    g.strokeStyle=libre;g.lineWidth=5.5;g.lineCap='round';const q=smooth((t-2)/7)*(1-.18*smooth((t-18)/10));
    for(const [cx,cy,a] of [[420,290,-1.34],[116,331,1.81]]){g.beginPath();g.ellipse(cx!,cy!,43,31,-.23,a!,a!+q*1.26);g.stroke();}g.restore();
  }
  function interferencia(g:Ctx,f:number){
    const t=f-193;if(t<0||t>=67)return;const salida=1-smooth((t-56)/11);g.save();g.globalAlpha=salida;
    if(t<3){const fil=g.createLinearGradient(0,139,0,259);fil.addColorStop(0,'#a71615');fil.addColorStop(1,'#e8562930');g.fillStyle=fil;g.fillRect(268,208-t*25,3,44+t*14);g.restore();return;}
    const a=unit((t-3)/10),esc=t<14?.1+.96*(1-(1-a)**2)+.18*Math.sin(a*Math.PI):1+.06*Math.exp(-(t-14)/5)*Math.cos((t-14)*.37);
    g.save();g.translate(270,225);g.scale(esc,.80+.2*smooth((t-3)/8));g.translate(-270,-225);
    const br=5*(1-smooth((t-3)/9));if(br>.3)g.filter=`blur(${br}px)`;
    g.shadowColor=t<15?'#e84429':'transparent';g.shadowBlur=t<15?8:0;
    claro(g,dente,'#8e211d');g.restore();
    const bloques=[[61,165,11],[96,154,17],[128,169,9],[64,269,25],[96,275,14],[144,266,10],[380,162,20],[402,146,11],[429,160,25],[455,179,12],[352,270,9],[403,274,19],[427,264,12]];
    for(const [i,[nx,ny,tam]] of bloques.entries()){
      const fase=(i*3)%6,v=(t-3-fase)/15;if(v<=0||v>=1)continue;
      g.save();g.globalAlpha*=Math.sin(v*Math.PI)*(.79+(i%3)*.10);g.fillStyle=i%4?'#a51917':'#d7482d';g.fillRect(nx!+(i%2?1:-1)*v*13,ny!+v*9,tam!,i%3?tam!:tam!*.62);g.restore();
    }g.restore();
  }
  return {apertura,arcos,interferencia};
}
