import { pintarShow } from './ajustes-v2.js';
import { bloques,mediciones } from './activos.js';
import {desenfocar,letras,pista,rect,type Grafico} from './graficos.js';

export function scripts(f:number,v2=false):Grafico{
  if(f<102){
    const top=pista(f,[[99,202],[100,143],[101,140]]),abajo=pista(f,[[99,234],[100,235],[101,213]]);
    return {dibujo:`<defs><linearGradient id="aguja" x2="0" y2="1"><stop stop-color="#b00000"/><stop offset="1" stop-color="#ae0000" stop-opacity=".2"/></linearGradient></defs><rect x="180.5" y="${top}" width="3" height="${abajo-top}" fill="url(#aguja)"/>`,regiones:[rect(176,132,11,103,'x')]};
  }
  const w=pista(f,[[102,49],[103,116],[104,180],[105,239],[106,268],[107,283],[108,286],[110,270],[113,224],[115,207],[117,205],[119,211],[121,218]]);
  const h=pista(f,[[102,24],[103,37],[105,70],[107,85],[110,82],[113,71],[115,65],[119,65],[121,67]]);
  const cx=186,cy=pista(f,[[102,157],[104,148],[107,143],[111,146],[116,148],[121,147]]);
  const blur=pista(f,[[102,9],[103,7],[105,5],[107,3],[109,2],[112,1],[115,0]]);
  const avance=Math.min(1,(f-102)/13);
  const bloquesSvg=(bloques[f]??[]).filter(c=>!v2||c.alfa>(f<114?.32:.11)).map(c=>`<rect x="${c.x}" y="${c.y}" width="${c.tam+.25}" height="${c.tam+.25}" fill="#b00004" opacity="${v2?Math.max(0,(c.alfa-.15)/.85):c.alfa}"/>`).join('');
  const texto=letras('Scripts',cx-w/2,cy-h/2,w,h,v2?815:830,'#ad0004',undefined,v2?-.063:-.08,'archivo');
  const lado=pista(f,[[102,8],[105,16],[108,15],[115,13.3],[121,13.3]]);
  const cuadros=[0,1].map(i=>{
    const qx=i?332-9*avance:34+9*avance,qy=136+6*avance;
    return `<rect x="${-lado/2}" y="${-lado/2}" width="${lado}" height="${lado}" rx="3" fill="none" stroke="#48171b" stroke-width="1.3" transform="translate(${qx} ${qy}) rotate(${20+(f-102)*5*(i?-1:1)})"/>`;
  }).join('');
  const arriba=letras('Make',69+6*avance,74+16*avance,62-3*avance,23-3*avance,520,'#281e20')+
    letras('better',225-2*avance,82+8*avance,69-4*avance,23-3*avance,520,'#281e20');
  const op=pista(f,[[102,.35],[105,.63],[108,.48],[114,.26],[117,.08],[119,0]]);
  const nube=`<defs><radialGradient id="rojo"><stop stop-color="#df2521" stop-opacity="${op*(v2?.78:1)}"/><stop offset="1" stop-color="#e12c21" stop-opacity="0"/></radialGradient></defs><ellipse cx="187" cy="145" rx="${v2?162:178}" ry="${v2?68:78}" fill="url(#rojo)"/>`;
  const regiones=[rect(0,48,360,v2&&f<115?170:138)];
  if(f<=116)regiones.push(rect(66,185,90,35),rect(239,185,80,70));
  const halo=v2&&f>=102&&f<=115?desenfocar(texto.replaceAll('#ad0004','#ec1819'),Math.min(14,blur+8)):'';
  return {dibujo:nube+bloquesSvg+arriba+`<g opacity=".54">${halo}</g>`+desenfocar(texto,blur)+cuadros,regiones};
}

export function show(f:number,v2=false):Grafico{
  const comps=mediciones[f]!.show!;
  const word=comps.filter(c=>c[0]!>1300 && c[4]!>310);
  const ancho=pista(f,[[139,252],[155,252],[161,250],[169,239],[174,226],[178,205]]);
  const maxX=Math.max(...word.map(c=>c[3]!));
  const x=maxX-ancho+1,y=pista(f,[[139,256],[155,256],[161,257],[169,259],[175,265],[178,270]]);
  const h=333-y;
  const ry=pista(f,[[139,200],[143,206],[155,212],[169,219],[178,232]]);
  const arcoD=comps.find(c=>c[1]!>225 && c[2]!<ry+10 && c[4]!>ry+20);
  const arcoI=comps.find(c=>c[4]!>360 && c[1]!<110);
  const ad=arcoD?[arcoD[1]!,arcoD[2]!,arcoD[3]!,arcoD[4]!]:[250,ry,300,ry+40];
  const ai=arcoI?[arcoI[1]!,arcoI[2]!,arcoI[3]!,arcoI[4]!]:[20,338,70,380];
  if(f<=141)ai[0]=ai[2]!-51;
  const arco=(a:number[],inv:boolean)=>{
    const [l,t,r,b]=a as [number,number,number,number],g=(r-l)*.17,px=l+g/2,py=t+g/2,dx=r-g/2,dy=b-g/2;
    return `<path d="${inv?`M${px} ${py} Q${px+8} ${dy} ${dx} ${dy}`:`M${px} ${py} Q${dx-9} ${py} ${dx} ${dy}`}" fill="none" stroke="#fffeff" stroke-width="${g}" stroke-linecap="round"/>`;
  };
  const subtX=pista(f,[[139,-14],[141,6],[145,28],[150,43],[155,52],[160,58],[169,67],[174,74],[178,84]]);
  const subtY=pista(f,[[139,235],[155,234],[169,238],[178,249]]);
  const itX=pista(f,[[139,78],[141,124],[145,172],[150,210],[155,234],[160,250],[169,264],[175,262],[178,256]]);
  const small=letras('Does your content',subtX,subtY,ancho*.608,ancho*.082,360,'#faf9f2')+
    desenfocar(letras('it?',itX,339,ancho*(v2?.071:.079),ancho*(v2?.064:.07),v2?345:390,'#faf9f2'),v2?pista(f,[[139,3],[145,1.3],[150,.6],[160,0],[175,0],[178,2]]):0);
  const centro=pista(f,[[139,maxX-22],[145,maxX-55],[155,maxX-83],[169,maxX-95],[178,maxX-69]]);
  const grad=`<defs><radialGradient id="tinta" gradientUnits="userSpaceOnUse" cx="${centro}" cy="287" r="95"><stop stop-color="#dfdf14"/><stop offset=".48" stop-color="#eeee86"/><stop offset="1" stop-color="#fffefd"/></radialGradient><radialGradient id="luz"><stop stop-color="#b7a817" stop-opacity=".25"/><stop offset="1" stop-color="#b4a018" stop-opacity="0"/></radialGradient><mask id="textoShow"><rect width="360" height="640" fill="black"/>${letras('show',x,y,ancho,h,860,'white',undefined,-.072)}</mask></defs>`;
  const blur=pista(f,[[139,3],[141,1.8],[143,.2],[175,0],[178,3]]);
  const shapes=`<ellipse cx="${centro}" cy="291" rx="108" ry="89" fill="url(#luz)"/>`+(v2?pintarShow(f,x,y,ancho,h):'<rect width="360" height="640" mask="url(#textoShow)" fill="url(#tinta)"/>')+small+arco(ad,false)+arco(ai,true);
  return {dibujo:grad+desenfocar(shapes,blur),regiones:[rect(0,182,360,226)]};
}
