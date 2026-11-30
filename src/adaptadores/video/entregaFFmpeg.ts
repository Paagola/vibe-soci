import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { planificarMontaje } from '../../dominio/reel/planDeMontaje.js';
import type { EtapaDeEntrega } from '../../puertos/EtapasDelReel.js';
import { ejecutarFFmpeg } from './procesosVideo.js';
import type { RenderizadorDeRotulos } from './rotulosRGBA.js';
import { verificadorFFmpeg } from './verificacionMaster.js';

const nombreSeguro = (valor: string) => valor.replace(/[^a-zA-Z0-9_-]+/g, '_');

/**
 * Etapa de entrega real: medidas del máster con `verificadorFFmpeg`, portada con FFmpeg (argumentos en array, `-n`:
 * nunca sobrescribe) y capas RGBA de los rótulos y gráficos con el mismo `RenderizadorDeRotulos` del montaje, desde el
 * plan del paquete (mismas entradas que el montador: mismas capas).
 */
export function crearEntregaFFmpeg(deps: { rotulos: RenderizadorDeRotulos }): EtapaDeEntrega {
  return {
    nombre: 'ffmpeg',
    verificador: verificadorFFmpeg,
    async extraerPortada(master, segundo, destino) {
      await ejecutarFFmpeg(master, ['-loglevel', 'error', '-frames:v', '1', '-q:v', '2', '-n', destino], { antesEntrada: ['-ss', String(segundo)] });
    },
    async capasDeRotulo(paquete, carpeta) {
      const plan = planificarMontaje(paquete);
      const capas: { ref: string; ruta: string }[] = [];
      const escribir = async (ref: string, png: Buffer) => {
        const ruta = join(carpeta, `${nombreSeguro(ref)}.png`);
        await writeFile(ruta, png, { flag: 'wx' });
        capas.push({ ref, ruta });
      };
      for (const banda of plan.bandas) {
        for (const segmento of banda.segmentos) {
          for (const r of segmento.rotulos) {
            const capa = await deps.rotulos.capa({ spec: r.spec, texto: r.texto, x: r.x, lineaDeBase: r.lineaDeBase, ancho: banda.region.ancho, alto: banda.region.alto });
            await escribir(`${segmento.segmentId}/${r.layerId}`, capa.png);
          }
        }
      }
      for (const g of plan.graficos) {
        const { params } = g.efecto;
        const degradado = params.degradado as { desdeY: number; hastaY: number; opacidad: number } | undefined;
        const capa = await deps.rotulos.capa({
          spec: g.spec, texto: String(params.texto), x: g.x, lineaDeBase: g.lineaDeBase, ancho: plan.formato.width, alto: plan.formato.height,
          ...(degradado ? { degradado } : {}),
        });
        await escribir(`grafico/${g.ref}`, capa.png);
      }
      return capas;
    },
  };
}
