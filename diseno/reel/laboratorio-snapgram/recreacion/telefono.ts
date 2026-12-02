import {desenfocar,letras,pista,rect,type Grafico} from './graficos.js';
const blanco='#f9fbf5';
export function content(f:number,v2=false):Grafico{
  const x=pista(f,[[4,101],[12,94],[22,88],[34,88],[40,89],[44,90],[47,97],[49,110],[50,120],[51,149]]);
  const w=pista(f,[[4,195],[18,202],[34,192],[40,189],[44,186],[47,170],[49,145],[50,121],[51,68]]);
  const y=pista(f,[[4,119],[34,118],[44,118],[47,120],[49,125],[51,135]]);
  const h=pista(f,[[4,37],[34,39],[40,38],[47,35],[49,29],[51,15]]);
  const sx=pista(f,[[4,75],[10,69],[17,64],[25,62],[39,62]]),sw=pista(f,[[4,149],[17,164],[25,168]]);
  const cab=f<40?letras('If you are creating',sx,96,sw,21,510,blanco,{frame:f,inicio:-4,paso:.82,duracion:v2?4:4.7,pequeno:true,v2,inicios:v2?[-3,-2,1.5,2.1,2.9,4.2,5.1,6.1,7.8,8.2,8.8,9.3,9.8,10.2,10.8]:undefined},-.05):'';
  const reg=f<40?[rect(48,85,245,80)]:[rect(75,117,220,48)];
  const titulo=letras('content',x,y,w,h,v2?890:810,blanco,{frame:f,inicio:v2?5.6:6,paso:2.55,duracion:v2?9.8:10,v2,salida:v2?Math.max(0,(f-45)/6):0},v2?-.065:-.06);
  const destello=v2&&f>=7&&f<=10?`<circle cx="110" cy="138" r="${5+(f-7)*.8}" fill="${blanco}" opacity="${[.35,.58,.45,.2][f-7]}" filter="url(#b4)"/>`:'';
  return {dibujo:cab+destello+desenfocar(titulo,pista(f,[[46,0],[48,.6],[49,1.3],[50,2],[51,3]])),regiones:reg};
}
function trazo(f:number,superior:boolean){
  if(f<48)return '';
  const xs=superior?[[48,240],[50,263],[52,180],[54,209],[56,232],[59,246],[61,247],[65,237],[70,225],[96,225]]:
    [[48,245],[51,266],[52,256],[55,186],[57,139],[59,115],[61,108],[64,117],[69,133],[75,131],[78,173],[82,210],[88,218],[92,210],[94,172],[95,129]];
  const ys=superior?[[48,102],[50,125],[52,111],[55,110],[58,115],[61,122],[66,111],[73,111],[96,111]]:
    [[48,132],[51,168],[52,172],[55,169],[58,164],[60,160],[63,163],[68,165],[95,164]];
  const angles=superior?[[48,17],[50,77],[52,180],[54,0],[56,16],[59,72],[61,72],[65,33],[68,21],[74,39],[96,39]]:
    [[48,64],[50,78],[52,0],[56,0],[59,58],[61,82],[64,57],[68,18],[74,18],[78,0],[94,0],[95,21]];
  const x=pista(f,xs),y=pista(f,ys),ang=pista(f,angles);
  let forma:string;
  if(superior){
    const pendiente=f>=65?7:(f>=55&&f<=62?3:0);
    forma=`<path d="M0 0 Q11 ${-pendiente} 22 0" transform="translate(${x} ${y}) rotate(${ang})"/>`;
  } else {
    const curva=f>=58&&f<77?7:f===95?8:0;
    forma=`<path d="M0 0 Q-13 ${curva} -22 0" transform="translate(${x} ${y}) rotate(${ang})"/>`;
  }
  return desenfocar(`<g stroke="${blanco}" stroke-width="5.6" fill="none" stroke-linecap="round">${forma}</g>`,f<55?2:0);
}
export function phone(f:number,v2=false):Grafico{
  const sup=v2&&f<52?desenfocar(`<g opacity="${Math.max(0,(f-47)/5)}">${trazo(f,true)}</g>`,2):trazo(f,true);
  if(f===96)return {dibujo:sup,regiones:[rect(217,104,35,32)]};
  const x=pista(f,[[41,104],[50,106],[58,112],[67,115]]),y=pista(f,[[41,96],[60,99],[68,100]]);
  const cab=letras('with your',x,y,69,18,520,blanco,{frame:f,inicio:40,paso:1.55,duracion:v2?6.6:5.7,pequeno:true,v2,inicios:v2?[40,42,44,45,48,50,52,54]:undefined},-.065);
  const title=letras('phone',pista(f,[[51,116],[67,118],[95,118]]),116,119,40,v2?840:805,blanco,{frame:f,inicio:49,paso:2.75,duracion:10.4,v2},v2?-.085:-.08,v2?'anybody':'archivo');
  const r=f<48?[rect(92,88,106,29)]:[rect(87,84,198,100)];
  return {dibujo:cab+title+sup+trazo(f,false),regiones:r};
}
