import { dirname } from 'node:path';
import { TextoMedido } from '../../dominio/reel/contratos/tipografia.js';
import type { BandaTemporal, PreparacionTemporal } from '../../puertos/AnalizadorTemporal.js';
import type { MetrologiaDeReferencia, RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import { emparejarFuente } from '../compositor/emparejarFuente.js';
import { medirTexto } from '../imagen/medirTexto.js';
import { extraerFotogramas } from './herramientasReel.js';

function bandaDelRotulo(rotulo: RotuloDeReferencia, bandas: BandaTemporal[]): BandaTemporal {
  const { region, bandaId } = rotulo;
  const banda = bandas.find(b => (!bandaId || bandaId === b.id) && region.x >= b.x && region.y >= b.y
    && region.x + region.ancho <= b.x + b.ancho && region.y + region.alto <= b.y + b.alto);
  if (!banda) throw new Error(`La región del rótulo «${rotulo.texto}» no cabe en su banda.`);
  return banda;
}

export class MetrologiaDeReferenciaFFmpeg implements MetrologiaDeReferencia {
  async medir(preparacion: PreparacionTemporal, rotulos: readonly RotuloDeReferencia[]) {
    if (!rotulos.length) return [];
    const bandas = rotulos.map(rotulo => bandaDelRotulo(rotulo, preparacion.bandas));
    const { fotogramas } = await extraerFotogramas({
      rutaVideo: preparacion.fuente.rutaLocal, directorioSalida: dirname(preparacion.hoja.rutaLocal),
      tiemposSegundos: [...new Set(rotulos.map(({ t }) => t))],
    });
    const rutas = new Map(fotogramas.map(f => [f.tiempoSegundos, f.rutaImagen]));
    const medidos = await Promise.all(rotulos.map(async ({ texto, t, region, regionVersal, color, umbral }) => ({
      texto, medida: await medirTexto({ rutaImagen: rutas.get(t)!, region, regionVersal, color, umbral }),
    })));
    const { familia, archivo, peso, cuerpoPx, rotulos: errores } = await emparejarFuente({ rotulos: medidos });
    return medidos.map(({ texto, medida }, i) => {
      const banda = bandas[i]!;
      return {
        t: rotulos[i]!.t, rol: rotulos[i]!.rol,
        medida: TextoMedido.parse({
          texto, bandaId: banda.id, color: medida.color, alturaVersalPx: medida.alturaVersalPx,
          cajaDeTinta: { ...medida.cajaDeTinta, x: medida.cajaDeTinta.x - banda.x, y: medida.cajaDeTinta.y - banda.y },
          lineaDeBase: medida.lineaDeBase - banda.y, xInicio: medida.xInicio - banda.x, efectos: [],
          fuenteCandidata: { familia, archivo, peso, cuerpoPx, errorDeAnchoPct: errores[i]!.errorDeAnchoPct },
        }),
      };
    });
  }
}
