import sharp from 'sharp';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ids,registro,type Id,capaDeEfecto} from './efectos.js';
import {lab,nombre,paneles,directorio} from './componer.js';
import {dentroDeTrazo} from './placas.js';

type Suma={n:number;abs:number;cuad:number};
const vacia=():Suma=>({n:0,abs:0,cuad:0});
function add(s:Suma,a:Buffer,b:Buffer,idx:number){
  s.n++;for(let c=0;c<3;c++){const d=a[idx+c]!-b[idx+c]!;s.abs+=Math.abs(d);s.cuad+=d*d;}
}
function total(s:Suma,t:Suma){s.n+=t.n;s.abs+=t.abs;s.cuad+=t.cuad;}
function valores(s:Suma){return s.n?{pixeles:s.n,mae:+(s.abs/(3*s.n)).toFixed(3),rmse:+Math.sqrt(s.cuad/(3*s.n)).toFixed(3)}:null;}
const zonas=['comun','senyal'] as const;
const estados=['v1','v2'] as const;
const grupo=()=>({comun:{v1:vacia(),v2:vacia()},senyal:{v1:vacia(),v2:vacia()}});
const lectura=(g:ReturnType<typeof grupo>)=>Object.fromEntries(zonas.map(k=>[k,Object.fromEntries(estados.map(v=>[v,valores(g[k][v])]))]));
const eventos:Record<string,unknown>={};
for(const id of ids){
  const reg=registro[id],suma=grupo(),tercios=[grupo(),grupo(),grupo()],frames=[];
  const [ox,oy]=paneles[reg.panel];
  for(let f=reg.inicio;f<reg.fin;f++){
    const png=nombre(f),cut={left:ox,top:oy,width:360,height:640};
    const rgb=(p:string)=>sharp(p).extract(cut).removeAlpha().raw().toBuffer();
    const [ref,r1,r2,b1,b2]=await Promise.all([
      rgb(join(lab,'referencia/frames',png)),rgb(join(directorio('v1'),'frames',png)),rgb(join(directorio('v2'),'frames',png)),
      ...estados.map(v=>sharp(join(directorio(v),'bases',id,png)).removeAlpha().raw().toBuffer())
    ]);
    const pix=[r1!,r2!],bases=[b1!,b2!],c=capaDeEfecto(id,f,{},'v2')!,med=grupo();
    // Se utiliza exactamente la misma geometría v2 al comparar ambas versiones.
    const visitados=new Uint8Array(360*640);
    for(const rect of c.regiones){
      const x0=Math.max(0,Math.floor(rect.x)),y0=Math.max(0,Math.floor(rect.y)),x1=Math.min(360,Math.ceil(rect.x+rect.w)),y1=Math.min(640,Math.ceil(rect.y+rect.h));
      for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
        const i=y*360+x;if(visitados[i]||c.huellas&&!dentroDeTrazo(x+.5,y+.5,c.huellas))continue;
        visitados[i]=1;
        const j=i*3;
        const senyal=bases.some(b=>Math.max(...[0,1,2].map(k=>Math.abs(ref![j+k]!-b[j+k]!)))>32)
          ||pix.some((r,v)=>Math.max(...[0,1,2].map(k=>Math.abs(r[j+k]!-bases[v]![j+k]!)))>32);
        for(const [v,nom] of estados.entries()){
          add(med.comun[nom],ref!,pix[v]!,j);
          if(senyal)add(med.senyal[nom],ref!,pix[v]!,j);
        }
      }
    }
    const tercio=Math.min(2,Math.floor((f-reg.inicio)*3/(reg.fin-reg.inicio)));
    for(const z of zonas)for(const v of estados){total(suma[z][v],med[z][v]);total(tercios[tercio]![z][v],med[z][v]);}
    frames.push({frame:f,...lectura(med)});
  }
  eventos[id]={intervalo:[reg.inicio,reg.fin],...lectura(suma),tercios:tercios.map(lectura),frames};
}
await writeFile(join(lab,'recreacion/metricas-roi.json'),JSON.stringify({
  metodo:'RGB nativo antes de H.264. Misma máscara local de intervención v2 por ID y frame aplicada a ambas versiones. MAE y RMSE en niveles 0..255, ponderados por píxel. senyal usa además la unión de píxeles de contraste RGB máximo >32 entre referencia y base o reconstrucción y base de cualquiera de las versiones. Incluye entrada/salida. No hay score global. En V26/V27 se atribuye el compuesto donde las capas se solapan.',eventos
},null,2));
