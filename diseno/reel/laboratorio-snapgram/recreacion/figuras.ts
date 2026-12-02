import { mediciones } from './activos.js';
import { desenfocar,pista,rect,type Grafico } from './graficos.js';

export function flecha(f:number):Grafico{
  const {caja,color}=mediciones[f]!.flecha!;
  const [x0,y0,x1,y1]=caja as [number,number,number,number];
  const ang=pista(f,[[63,-17],[65,-3],[68,11],[72,22],[76,30],[80,36],[85,41.5],[89,44],[93,45],[102,45]]);
  const rad=ang*Math.PI/180, cos=Math.cos(rad),sin=Math.sin(rad);
  const pts=[[-40,0],[40,0],[0,-40],[0,40]].map(([x,y])=>[x!*cos-y!*sin,x!*sin+y!*cos]);
  const xs=pts.map(p=>p[0]!),ys=pts.map(p=>p[1]!);
  const minX=Math.min(...xs)-4.5,maxX=Math.max(...xs)+4.5,minY=Math.min(...ys)-4.5,maxY=Math.max(...ys)+4.5;
  const sx=(x1-x0+1)/(maxX-minX),sy=(y1-y0+1)/(maxY-minY);
  const linea=`<g transform="translate(${x0} ${y0}) scale(${sx} ${sy}) translate(${-minX} ${-minY}) rotate(${ang})"><path d="M-40 0 H40 M0 -40 L40 0 L0 40" fill="none" stroke="rgb(${color.join(',')})" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  const blur=pista(f,[[63,7],[64,5],[65,3],[66,1],[67,0],[102,0]]);
  const margen=f<67?20:5;
  return {dibujo:desenfocar(linea,blur),regiones:[rect(x0-margen,y0-margen,x1-x0+1+2*margen,y1-y0+1+2*margen)]};
}

export function cruces(f:number):Grafico{
  const m=mediciones[f]!.cruces!;
  const claves=[[3,366,187,-37,37,-3,69,20,45,327],[5,346,194,-33,34,12,86,18,63,314],[7,335,201,-29,33,28,101,16,74,306],
    [20,294,208,3,24,68,135,12,101,286],[40,284,209,51,22,77,142,11,108,281],[75,284,209,135,22,77,142,11,108,281],
    [87,279,212,164,21,81,148,10,110,281],[91,265,216,173,18,97,163,9,119,278],[92,259,219,176,15,106,171,8,124,275],[93,243,221,180,13,116,181,6,131,272]];
  const v=(i:number)=>pista(f,claves.map(k=>[k[0]!,k[i]!]));
  const grupos=[[v(1),v(2),v(4),v(3)],[v(5),v(6),v(7),-v(3)],[v(8),v(9),v(4)*.21,v(3)]];
  const regiones=[],partes=[];
  for(const [xx,yy,rr,ang] of grupos as [number,number,number,number][]){
    const mejor=m.find(c=>Math.hypot(c.x-xx,c.y-yy)<Math.max(rr*.6,5));
    const x=(f>6?mejor?.x:undefined)??xx,y=(f>6?mejor?.y:undefined)??yy;
    const r=(f>6&&mejor&&rr>6?mejor.radio:rr), g=r*.43;
    const brazo=r-g/2,amarillo='#fff738';
    const p=`<path d="M${-brazo} 0 H${brazo} M0 ${-brazo} V${brazo}" stroke="${amarillo}" stroke-width="${g}" stroke-linecap="round" transform="translate(${x} ${y}) rotate(${ang})"/>`;
    const blur=f<=8?Math.max(1,4-(f-3)*.65):f>=92?2:0;
    partes.push(desenfocar(p,blur));
    const margen=r+(blur?7:2),l=Math.max(0,Math.floor(x-margen)),top=Math.floor(y-margen),right=Math.min(360,Math.ceil(x+margen));
    if(right>l)regiones.push(rect(l,top,right-l,Math.ceil(y+margen)-top));
  }
  return {dibujo:partes.join(''),regiones};
}
