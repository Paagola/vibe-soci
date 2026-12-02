import {texto,sans,color,grupo,ease,clamp} from './texto.js';
const firma=(claro:boolean)=>sans('MESA DEL OLMO',72,112,25,claro?color.blanco:color.tinta);
const linea=(claro:boolean)=>`<path d="M72 138H1008" stroke="${claro?color.blanco:color.tinta}" stroke-width="1" opacity=".35"/>`;
const textura=`<rect width="1080" height="1920" fill="url(#papel)"/>`;
function encabezado(claro:boolean){return firma(claro)+linea(claro);}
export function corte(t:number){
  const p=ease((t-3.8)/.85),intro=ease((t-.25)/.65),x=72,y=1170,w=936,h=460;
  const t1=texto('El placer está',x+45,y+130,110)+texto('en el gesto.',x+45,y+265,124);
  const banda=`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color.papel}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#papel)"/>${t1}${sans('COCINA QUE SE SIENTE',x+48,y+387,22,color.oliva)}`;
  const d=y+h*.55;
  const clips=`<defs><clipPath id="arriba"><path d="M0 0H1080V${d-14}L720 ${d+4}L410 ${d-6}L180 ${d+10}L0 ${d-2}Z"/></clipPath><clipPath id="abajo"><path d="M0 ${d-2}L180 ${d+10}L410 ${d-6}L720 ${d+4}L1080 ${d-14}V1920H0Z"/></clipPath></defs>`;
  const romper=clips+`<g opacity="${intro*(1-p*.9)}"><g transform="translate(${-p*1040} ${-p*52})"><g clip-path="url(#arriba)">${banda}</g></g><g transform="translate(${p*1040} ${p*80})"><g clip-path="url(#abajo)">${banda}</g></g></g>`;
  const titulo=grupo(texto('El primer corte.',72,1645,89,{color:color.blanco})+sans('EL SABOR SE DESCUBRE.',75,1710,22,color.blanco),ease((t-7)/.5)*(1-ease((t-9)/.3)),28*(1-ease((t-7)/.6)));
  const barrido=ease((t-9.35)/.65);
  return `<rect width="1080" height="1920" fill="url(#oscuro)"/>`+encabezado(true)+romper+titulo+(barrido?`<path d="M${1080-barrido*1250} 0H1080V1920H${1330-barrido*1250}Z" fill="${color.papel}"/>`:'');
}
export function eleccion(t:number){
  const a=ease(t/.5),p=ease((t-1.0)/1.15);
  return encabezado(false)+grupo(sans('02 / LO QUE TE APETECE',74,228,23,color.oliva)+texto('A tu manera.',70,342,132),a)+
    sans('01',76,987,23,color.oliva)+texto('De la huerta.',145,995,68)+
    grupo(sans('02',76,1670,23,color.oliva)+texto('Un clásico.',145,1678,68),ease((t-2.2)/.4))+
    grupo(sans('DISTINTOS ANTOJOS. LA MISMA MESA.',76,1775,21,color.oliva),ease((t-3)/.6))+textura+
    `<path d="M72 1005H1008" stroke="#bcae93" stroke-width="1" opacity="${.6*p}"/><rect x="72" y="1020" width="936" height="${(1-p)*45}" fill="url(#doblez)" opacity="${1-p}"/>`;
}
export function encuentro(t:number,esMesa:boolean){
  const p=ease((t-(esMesa?.2:1.0))/.9),base=esMesa?1230-p*150:1920-p*690;
  const panel=`<path d="M0 ${base+22}L205 ${base+13}L421 ${base+24}L737 ${base+4}L1080 ${base+15}V1920H0Z" fill="${color.papel}"/><rect y="${base+25}" width="1080" height="${1920-base}" fill="url(#papel)"/>`;
  const words=esMesa?texto('Haz sitio',72,1322,132)+texto('para los tuyos.',72,1475,115):texto('Lo mejor',72,1450,125)+texto('se comparte.',72,1590,124);
  const alpha=ease((t-(esMesa?.9:1.7))/.65);
  const cta=esMesa?grupo(`<rect x="74" y="1570" width="840" height="120" rx="2" fill="none" stroke="${color.cobre}" stroke-width="2"/>`+sans('COMPARTE ESTE PLAN',111,1647,48,color.tinta),ease((t-2.2)/.5)):'';
  return `<rect width="1080" height="1920" fill="url(#oscuro)"/>`+encabezado(true)+panel+grupo(words,alpha,20*(1-alpha))+cta;
}
export function cierre(t:number){
  const a=ease(t/.7);
  return textura+grupo(sans('LA COCINA. EL ENCUENTRO.',540-258,585,25,color.oliva)+texto('Mesa',540,900,230,{centrado:true})+texto('del Olmo',540,1110,174,{centrado:true})+`<path d="M428 1190H652" stroke="${color.cobre}" stroke-width="2"/>`+sans('UN LUGAR EN TU PRÓXIMA HISTORIA.',210,1280,22,color.oliva),a)+
    sans('PELÍCULA DE CONCEPTO · IMÁGENES DE ARCHIVO',130,1755,18,color.oliva)+sans('VÍDEO: MIXKIT  /  MÚSICA: FRANCISCO ALVEAR',150,1794,17,color.oliva);
}
