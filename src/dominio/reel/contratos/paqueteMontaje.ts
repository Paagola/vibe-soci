import { z } from 'zod';
import { UsoComercial } from '../catalogoDeHerramientas.js';
import { EnteroNoNegativo, EnteroPositivo, Id, Sha256, Texto } from './comun.js';
import { EffectRecipe, TimelineManifest } from './montaje.js';
import { TypographySpec } from './tipografia.js';

/** Banda reservada para rótulos y gráficos que ocupan el lienzo completo. */
export const BANDA_LIENZO = 'lienzo';

export const PistaDeAudio = z.strictObject({
  trackId: Id,
  ruta: Texto,
  tipo: z.enum(['musica', 'sfx', 'voz', 'ambiente', 'mezcla']),
  procedencia: Texto,
  autor: Texto,
  licencia: Texto,
  usoComercial: UsoComercial,
  inicioFrame: EnteroNoNegativo,
  /** Fotograma (excluido) donde la pista acaba: el tramo de sonido del encargo la corta ahí. Sin él, suena entera. */
  finFrame: EnteroPositivo.optional(),
  gananciaDb: z.number().min(-60).max(12),
}).refine(({ usoComercial }) => usoComercial === 'si', {
  path: ['usoComercial'], message: 'Pista sin uso comercial autorizado: no entra en la mezcla.',
});
export type PistaDeAudio = z.infer<typeof PistaDeAudio>;

const Umbral = z.int().min(1).max(254);
const Desenfoque = z.strictObject({ radio: EnteroPositivo, pasadas: EnteroPositivo });

const ComunDeMascara = {
  /** Hacia dónde sale el sujeto: decide si el borde del revelado es mínimo o máximo acumulado. */
  sentidoDeSalida: z.enum(['izquierda', 'derecha']),
  deteccion: z.strictObject({
    filas: z.strictObject({ desde: EnteroNoNegativo, hasta: EnteroPositivo }),
    minPixelesPorColumna: EnteroPositivo,
    umbral: Umbral,
  }),
  suavePx: EnteroPositivo,
};

export const MascaraDelSujeto = z.discriminatedUnion('metodo', [
  z.strictObject({
    metodo: z.literal('diferencia'),
    /** Fondo vacío de la cámara fija: un fotograma del activo indicado, ajustado a la banda. */
    fondoVacio: z.strictObject({ assetId: Id, frame: z.union([EnteroNoNegativo, z.literal('ultimo')]) }),
    umbral: Umbral,
    cierre: Desenfoque.extend({ umbral: Umbral }),
    suavizado: Desenfoque,
    ...ComunDeMascara,
  }),
  // Cámara en movimiento: una máscara por fotograma del puerto Segmentador (Apple Vision, SAM 2 o GrabCut).
  z.strictObject({ metodo: z.literal('segmentador'), ...ComunDeMascara }),
]);
export type MascaraDelSujeto = z.infer<typeof MascaraDelSujeto>;

export const ActivoDeMontaje = z.strictObject({
  ruta: Texto,
  sha256: Sha256.optional(),
  origen: z.enum(['magi', 'nano', 'referencia', 'local']),
});

export const Banda = z.strictObject({ bandaId: Id, y: EnteroNoNegativo, alto: EnteroPositivo });

export const ObjetivoDeSonoridad = z.strictObject({
  integradoLufs: z.number().min(-16).max(-14),
  picoMaxDbtp: z.number().max(-1),
});

export const PaqueteDeMontaje = z.strictObject({
  manifest: TimelineManifest,
  activos: z.record(Id, ActivoDeMontaje),
  /** Bandas apiladas de arriba abajo (tríptico). Vacío: un único plano a lienzo completo. */
  bandas: z.array(Banda),
  tipografias: z.record(Id, TypographySpec),
  mascaras: z.record(Id, MascaraDelSujeto),
  efectos: z.record(Id, EffectRecipe),
  audio: z.record(Id, PistaDeAudio),
  sonoridad: ObjetivoDeSonoridad,
}).superRefine((paquete, ctx) => {
  const { manifest, activos, bandas, tipografias, mascaras, efectos, audio } = paquete;
  const falta = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const idsDeBanda = new Set(bandas.map(({ bandaId }) => bandaId));
  if (idsDeBanda.has(BANDA_LIENZO)) falta(['bandas'], `«${BANDA_LIENZO}» está reservada al lienzo completo.`);
  let y = 0;
  for (const [i, banda] of bandas.entries()) {
    if (banda.y !== y) falta(['bandas', i, 'y'], 'Las bandas deben apilarse sin huecos ni solapes.');
    y = banda.y + banda.alto;
  }
  if (bandas.length && y !== manifest.format.height) falta(['bandas'], 'Las bandas deben cubrir la altura del formato.');
  for (const [i, segmento] of manifest.segments.entries()) {
    const ruta = ['manifest', 'segments', i];
    if (!activos[segmento.sourceAssetId]) falta([...ruta, 'sourceAssetId'], `Activo sin ruta: ${segmento.sourceAssetId}.`);
    if (bandas.length && !idsDeBanda.has(segmento.bandaId ?? '')) falta([...ruta, 'bandaId'], 'El segmento necesita una banda del tríptico.');
    if (!bandas.length && segmento.bandaId) falta([...ruta, 'bandaId'], 'Sin bandas, el segmento ocupa el lienzo completo.');
    const { sujeto } = segmento.layers;
    if (sujeto && !mascaras[sujeto.mascaraRef]) falta([...ruta, 'layers', 'sujeto'], `Máscara sin definir: ${sujeto.mascaraRef}.`);
    for (const [j, texto] of segmento.textoAnclado.entries()) {
      const spec = tipografias[texto.typographyRef];
      if (!spec) falta([...ruta, 'textoAnclado', j, 'typographyRef'], `Tipografía sin definir: ${texto.typographyRef}.`);
      else if (!spec.posicionPorBanda.some(({ bandaId }) => bandaId === (segmento.bandaId ?? BANDA_LIENZO))) {
        falta([...ruta, 'textoAnclado', j], 'La tipografía no tiene posición para la banda del segmento.');
      }
      if (texto.bandaId !== (segmento.bandaId ?? BANDA_LIENZO)) falta([...ruta, 'textoAnclado', j, 'bandaId'], 'El rótulo debe ir en la banda de su segmento.');
    }
  }
  for (const mascara of Object.values(mascaras)) {
    if (mascara.metodo === 'diferencia' && !activos[mascara.fondoVacio.assetId]) falta(['mascaras'], `Fondo vacío sin activo: ${mascara.fondoVacio.assetId}.`);
  }
  manifest.graphics.forEach((id, i) => { if (!efectos[id]) falta(['manifest', 'graphics', i], `Efecto sin receta: ${id}.`); });
  manifest.audioTracks.forEach((id, i) => { if (!audio[id]) falta(['manifest', 'audioTracks', i], `Pista sin registro de procedencia: ${id}.`); });
});
export type PaqueteDeMontaje = z.infer<typeof PaqueteDeMontaje>;
