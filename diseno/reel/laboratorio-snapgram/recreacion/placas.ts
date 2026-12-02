import type {Huella} from './ajustes-v2.js';
export function dentroDeTrazo(x:number,y:number,huellas:Huella[]){
  return huellas.some(h=>h.segmentos.some(([a,b,c,d])=>{
    const dx=c-a,dy=d-b,q=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    return (x-a-q*dx)**2+(y-b-q*dy)**2<h.radio*h.radio;
  }));
}
// Ajuste lineal por columna en el decorado gris. Los donantes se toman solo de franjas exteriores,
// rechazando piel, tinta y píxeles saturados. La ventana horizontal evita rayas al interpolar.
export function placaGris(rgb:Buffer,mask:Buffer,f:number){
  const placa=Buffer.alloc(360*256*3);
  const bandas=f>=117?[[24,45],[214,252]]:[[20,47],[254,285]];
  for(let x=0;x<360;x++){
    const colores=bandas.map(([lo,hi])=>{
      const c:number[][]=[[],[],[]];
      for(let y=lo!;y<=hi!;y+=2)for(let a=Math.max(0,x-13);a<=Math.min(359,x+13);a+=2){
        const i=y*720+a;if(mask[i])continue;
        const r=rgb[i*3]!,g=rgb[i*3+1]!,b=rgb[i*3+2]!;
        if(g<160||r-g>10||Math.abs(b-g)>18)continue;
        c[0]!.push(r);c[1]!.push(g);c[2]!.push(b);
      }
      return c.map(arr=>arr.length?arr.sort((a,b)=>a-b)[Math.floor(arr.length*.6)]!:222);
    });
    for(let y=0;y<256;y++){
      const t=Math.max(0,Math.min(1,(y-35)/(f>=117?198:230)));
      for(let c=0;c<3;c++)placa[(y*360+x)*3+c]=Math.round(colores[0]![c]!*(1-t)+colores[1]![c]!*t);
    }
  }
  return placa;
}
