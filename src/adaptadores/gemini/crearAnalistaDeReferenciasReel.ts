import sharp from 'sharp';
import { AnalistaDeReferencias } from '../../aplicacion/reel/analistaDeReferencias.js';
import type { VisionNativa } from '../../aplicacion/reel/visionNativaReferencia.js';
import type { ModelRouter } from '../../aplicacion/reel/modelRouter.js';
import { paletaDominante } from '../../dominio/diseno/color.js';
import type { AnalizadorTemporal } from '../../puertos/AnalizadorTemporal.js';
import type { BibliotecaDeReferencias } from '../../puertos/BibliotecaDeReferencias.js';
import { AnalizadorTemporalFFmpeg } from '../video/AnalizadorTemporalFFmpeg.js';
import { MetrologiaDeReferenciaFFmpeg } from '../video/MetrologiaDeReferenciaFFmpeg.js';
import { instruccionesAnalista, prepararImagenDeReferencia } from './AnalistaReferenciasGemini.js';

export async function crearAnalistaDeReferenciasReel(opciones: {
  router: ModelRouter;
  biblioteca: Pick<BibliotecaDeReferencias, 'familias'>;
  temporal?: AnalizadorTemporal;
  visionNativa?: VisionNativa;
  ahora?: () => Date;
  /** Skills internas aprobadas para `reference_analyst` (las entrega el `SkillResolver`). */
  skills?: readonly { id: string; contenido: string }[];
}): Promise<AnalistaDeReferencias> {
  const familias = await opciones.biblioteca.familias();
  const base = instruccionesAnalista(familias, undefined, { temporal: true });
  return new AnalistaDeReferencias({
    ...opciones,
    temporal: opciones.temporal ?? new AnalizadorTemporalFFmpeg(),
    metrologia: new MetrologiaDeReferenciaFFmpeg(),
    instrucciones: opciones.skills?.length
      ? [base, ...opciones.skills.map(({ id, contenido }) => `\n\n### Skill interna «${id}»\n${contenido}`)].join('')
      : base,
    async prepararMedio(ruta, tipo) {
      const jpg = await prepararImagenDeReferencia(ruta, tipo === 'hoja' ? 2048 : 1024);
      const pixeles = tipo === 'fotograma'
        ? await sharp(ruta).resize(64, 64, { fit: 'inside' }).toColourspace('srgb').removeAlpha().raw().toBuffer()
        : undefined;
      return {
        medio: { mimeType: 'image/jpeg', data: jpg.toString('base64') },
        colores: pixeles ? paletaDominante(pixeles, 5).map(color => color.hex) : [],
      };
    },
  });
}
