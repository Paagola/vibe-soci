import sharp from 'sharp';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const raiz = fileURLToPath(new URL('../', import.meta.url));
type Muestra = [number, number, number];
type Punto = [number, number];
type Filtro = (r:number,g:number,b:number,x:number,y:number) => boolean;
const n = (v:number) => Math.round(v*10)/10;
function grupos(imagen:Buffer, x0:number,y0:number,x1:number,y1:number, filtro:Filtro) {
  const w=x1-x0, h=y1-y0, bin=new Uint8Array(w*h), resultado:Punto[][]=[];
  for(let i=0;i<bin.length;i++){const x=x0+i%w,y=y0+Math.floor(i/w),k=(y*360+x)*3;
    if(filtro(imagen[k]!,imagen[k+1]!,imagen[k+2]!,x,y))bin[i]=1;
  }
  for(let i=0;i<bin.length;i++)if(bin[i]){
    const cola=[i], puntos:Punto[]=[];bin[i]=0;
    for(let j=0;j<cola.length;j++){const v=cola[j]!, x=v%w,y=Math.floor(v/w);puntos.push([x+x0,y+y0]);
      for(const [a,b] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]] as Punto[]){
        if(a>=0&&a<w&&b>=0&&b<h&&bin[b*w+a]){bin[b*w+a]=0;cola.push(b*w+a);}
      }
    }
    if(puntos.length>2)resultado.push(puntos);
  }
  return resultado.sort((a,b)=>b.length-a.length);
}
function caja(puntos:Punto[]){const xs=puntos.map(p=>p[0]),ys=puntos.map(p=>p[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];}
function cruz(p:Punto[], img:Buffer){
  const [x0,y0,x1,y1]=caja(p) as [number,number,number,number],cx=p.reduce((s,v)=>s+v[0],0)/p.length,cy=p.reduce((s,v)=>s+v[1],0)/p.length;
  let real=0,imag=0,radio=0;
  for(const [x,y] of p){const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);real+=r**3*Math.cos(4*a);imag+=r**3*Math.sin(4*a);radio=Math.max(radio,r);}
  const brillo=p.map(([x,y])=>img[(y*360+x)*3]!).sort((a,b)=>b-a)[Math.floor(p.length/4)]!;
  return {x:n(cx),y:n(cy),radio:n(radio),angulo:n(Math.atan2(imag,real)*45/Math.PI),grosor:n(radio-Math.sqrt(Math.max(0,radio*radio-p.length/4))),brillo,caja:[x0,y0,x1,y1]};
}
const tabla:Record<string,unknown>={};
for(let f=3;f<179;f++){
  const entrada=join(raiz,'referencia/frames/f-'+String(f).padStart(4,'0')+'.png');
  const panel=(x:number,y:number)=>sharp(entrada).extract({left:x,top:y,width:360,height:640}).removeAlpha().raw().toBuffer();
  const resultado: Record<string,unknown>={};
  if(f<94){const img=await panel(360,0);
    const detect=grupos(img,0,0,360,360,(r,g,b,x,y)=>r>130&&g>120&&b<Math.min(r,g)*.64&&(x<113||x>240)&&(y<180||y>250||x>255));
    resultado.cruces=detect.filter(p=>p.length>8).map(p=>cruz(p,img)).slice(0,5);
  }
  if(f>=63&&f<103){const img=await panel(0,640);const gs=grupos(img,105,238,251,357,(r,g,b)=>r>112 && (r>g*1.6 || (g>132&&b>115)));
    if(gs[0]){const p=gs[0], color:Muestra=[0,0,0];for(let c=0;c<3;c++){const a=p.map(([x,y])=>img[(y*360+x)*3+c]!).sort((a,b)=>b-a);color[c]=a[Math.floor(a.length*.15)]!;}
    resultado.flecha={caja:caja(p),color};}
  }
  if(f>=99&&f<=122){const img=await panel(0,0);const gs=grupos(img,0,30,360,235,(r,g,b)=>r>g*1.9&&r>b*1.6&&g<155);resultado.rojos=gs.slice(0,16).map(p=>[p.length,...caja(p)]);}
  if(f>=139){const img=await panel(360,0);const gs=grupos(img,0,120,360,430,(r,g)=>r>120&&g>120);resultado.show=gs.slice(0,25).map(p=>[p.length,...caja(p)]);}
  if(f<99){const img=await panel(360,640);const gs=grupos(img,35,72,320,202,(r,g,b)=>r>163&&g>171&&b>150&&r>g*.92);resultado.verde=gs.slice(0,25).map(p=>[p.length,...caja(p)]);}
  tabla[f]=resultado;
}
await writeFile(join(raiz,'recreacion/activos/mediciones.json'),JSON.stringify(tabla));
