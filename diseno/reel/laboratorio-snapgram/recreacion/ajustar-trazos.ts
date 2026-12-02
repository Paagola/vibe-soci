import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import {mediciones} from './activos.js';
import {pista} from './graficos.js';
type Segmento=[number,number,number,number];
type Config={seg:Segmento[];grosor:number;blur:number};
type Muestra=[number,number,number];
function optimizar(inicial:number[],pasos:number[],muestras:Muestra[],construir:(v:number[])=>Config){
  function perdida(v:number[]){
    const {seg,grosor,blur}=construir(v);
    if(grosor<1||blur<.25)return Infinity;
    const lineas=seg.map(([ax,ay,bx,by])=>{const dx=bx-ax,dy=by-ay;return [ax,ay,dx,dy,1/Math.max(1,dx*dx+dy*dy)] as const;});
    let suma=0;
    for(const [x,y,t] of muestras){
      let d2=Infinity;
      for(const [ax,ay,dx,dy,inv] of lineas){
        const q=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)*inv));
        d2=Math.min(d2,(x-ax-dx*q)**2+(y-ay-dy*q)**2);
      }
      const z=(grosor/2-Math.sqrt(d2))/blur;
      const a=z>3.5?1:z< -3.5?0:1/(1+Math.exp(-1.7*z));
      suma+=Math.min(.5,(a-t)**2);
    }
    return suma;
  }
  let v=[...inicial],error=perdida(v);
  for(const escala of [2,1,.5,.25])for(let ronda=0;ronda<4;ronda++){
    let mejora=false;
    for(let i=0;i<v.length;i++){
      const delta=pasos[i]!*escala;let cambio=0;
      for(const signo of [-1,1]){v[i]!+=signo*delta;const e=perdida(v);v[i]!-=signo*delta;if(e<error-.001){error=e;cambio=signo*delta;}}
      if(cambio){v[i]!+=cambio;mejora=true;}
    }
    if(!mejora)break;
  }
  return v.map(t=>+t.toFixed(2));
}
const tabla:Record<string,unknown>={};
for(let f=3;f<103;f++){
  const entrada=new URL('../referencia/frames/f-'+String(f).padStart(4,'0')+'.png',import.meta.url).pathname;
  const panel=(x:number,y:number)=>sharp(entrada).extract({left:x,top:y,width:360,height:640}).removeAlpha().raw().toBuffer();
  const datos:Record<string,unknown>={};
  if(f>=63){
    const im=await panel(0,640),{caja,color}=mediciones[f]!.flecha!,[x0,y0,x1,y1]=caja as [number,number,number,number];
    const ang=pista(f,[[63,-17],[65,-3],[68,11],[72,22],[76,30],[80,36],[85,41.5],[89,44],[93,45]])*Math.PI/180;
    const puntos=[[40,0],[-40,0],[0,-40],[0,40]].map(([x,y])=>[x!*Math.cos(ang)-y!*Math.sin(ang),x!*Math.sin(ang)+y!*Math.cos(ang)]);
    const xs=puntos.map(p=>p[0]!),ys=puntos.map(p=>p[1]!);
    const fit=(n:number,v:number[],lo:number,hi:number)=>lo+(n-Math.min(...v)+4.5)*(hi-lo)/(Math.max(...v)-Math.min(...v)+9);
    const v=puntos.flatMap(([x,y])=>[fit(x!,xs,x0,x1),fit(y!,ys,y0,y1)]);
    const construir=(a:number[]):Config=>({seg:[2,4,6].map(i=>[a[0]!,a[1]!,a[i]!,a[i+1]!]),grosor:a[8]!,blur:a[9]!});
    const muestras:Muestra[]=[];
    for(let y=y0-6;y<=y1+6;y+=2)for(let x=x0-6;x<=x1+6;x+=2){
      const k=(y*360+x)*3;
      if(f>=98&&im[k+1]!>im[k+2]!+30)continue;
      muestras.push([x+.5,y+.5,Math.min(1,Math.max(0,(im[k]!-18)/((f<=66?255:color[0]!)-18)))]);
    }
    const a=optimizar([...v,9,f<67?4:.65],[1.3,1.3,1.3,1.3,1.3,1.3,1.3,1.3,.7,.5],muestras,construir);
    datos.flecha={a,color:f<67?[248,249,255]:color};
  }
  if(f<94){
    const im=await panel(360,0);
    const claves=[[3,366,187,37,-3,69,20,45,327],[5,346,194,34,12,86,18,63,314],[7,335,201,33,28,101,16,74,306],
      [20,294,208,24,68,135,12,101,286],[40,284,209,22,77,142,11,108,281],[75,284,209,22,77,142,11,108,281],
      [87,279,212,21,81,148,10,110,281],[91,265,216,18,97,163,9,119,278],[92,259,219,15,106,171,8,124,275],[93,243,221,13,116,181,6,131,272]];
    const k=(i:number)=>pista(f,claves.map(v=>[v[0]!,v[i]!]));
    const cruz=(a:number[]):Config=>{const [cx,cy,r,g,ang,blur]=a as [number,number,number,number,number,number],rad=ang*Math.PI/180;
      return {seg:[0,1].map(z=>{const u=(r-g/2)*Math.cos(rad+z*Math.PI/2),v=(r-g/2)*Math.sin(rad+z*Math.PI/2);return [cx-u,cy-v,cx+u,cy+v];}),grosor:g,blur};};
    const lista=[];
    for(const [cx,cy,r,dir] of [[k(1),k(2),k(3),1],[k(4),k(5),k(6),-1],[k(7),k(8),k(3)*.21,1]] as [number,number,number,number][]){
      const muestras:Muestra[]=[];
      const paso=r>20?2:1;
      for(let y=Math.max(0,Math.floor(cy-r-8));y<Math.min(640,cy+r+8);y+=paso)for(let x=Math.max(0,Math.floor(cx-r-8));x<Math.min(360,cx+r+8);x+=paso){
        const i=(y*360+x)*3;
        muestras.push([x+.5,y+.5,Math.max(0,Math.min(1,(im[i+1]!-im[i+2]!)/181))]);
      }
      const a=optimizar([cx,cy,r,r*.44,dir*(-37+2.42*(f-3)),f<11?1.8:.65],[.7,.7,.5,.5,1,.4],muestras,cruz);
      lista.push(a);
    }
    datos.cruces=lista;
  }
  tabla[f]=datos;
}
await writeFile(new URL('./activos/trazos-v2.json',import.meta.url),JSON.stringify(tabla));
