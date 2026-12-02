import { Cresta, Flor, IrisAnclado } from '../../dominio/reel/transicionesDeMesa.js';
import type { Parametros } from '../../dominio/reel/catalogoDeEfectos.js';

/** Opción de xfade cerrada. Solo números validados llegan a la expresión interna.
 * En xfade P decrece de 1 a 0. La banda de un píxel evita bordes dentados.
 */
export function filtroTransicionDeMesa(id: string, datos: Parametros): string | undefined {
  const t = '((1-P)*(1-P)*(1+2*P))';
  let distancia: string;
  if (id === 'mesa/cresta') {
    const { inclinacion, amplitud } = Cresta.parse(datos);
    const margen = Math.abs(inclinacion) / 2 + amplitud;
    const fase = `(1-Y/H+${inclinacion}*(X/W-0.5)+${amplitud}*sin(2*PI*X/W))`;
    distancia = `H*(${t}*${1 + 2*margen}-${margen}-${fase})`;
  } else if (id === 'mesa/iris-anclado' || id === 'mesa/flor') {
    const p = id === 'mesa/flor' ? Flor.parse(datos) : IrisAnclado.parse(datos);
    const aspecto = 'aspecto' in p ? p.aspecto : 1;
    const dx = `(X-W*${p.centroX})`, dy = `((Y-H*${p.centroY})/${aspecto})`;
    const radio = `hypot(W*${Math.max(p.centroX, 1-p.centroX)},H*${Math.max(p.centroY, 1-p.centroY) / aspecto})`;
    const borde = 'petalos' in p
      ? `(${1-p.amplitud}+${p.amplitud}*cos(${p.petalos}*atan2(${dy},${dx})-${t}*0.9))/${1-2*p.amplitud}` : '1';
    distancia = `(${radio}+1)*${t}*(${borde})-hypot(${dx},${dy})`;
  } else return undefined;
  return `transition=custom:expr='if(gte(P,1),A,if(lte(P,0),B,lerp(A,B,clip(${distancia}+0.5,0,1))))'`;
}
