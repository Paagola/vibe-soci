import { z } from 'zod';
import { ModoDeLuz } from '../../luzFotografica.js';
import { Direccion, EnteroNoNegativo, EnteroPositivo, Id, Texto } from './comun.js';

/** Orden de composición del fondo al frente. */
export const Capas = z.strictObject({
  fondo: Id,
  texto: z.array(Id),
  // null indica que el sujeto está integrado en el fondo.
  sujeto: z.strictObject({ assetRef: Id, mascaraRef: Id }).nullable(),
});

export const ShotContract = z.strictObject({
  shotId: Id,
  storyFunction: Texto,
  duration: z.strictObject({ targetFrames: EnteroPositivo, fps: z.number().positive() }),
  sourceAssets: z.array(Id).min(1),
  subjectIdentity: Id,
  initialState: Texto,
  action: Texto,
  finalState: Texto,
  camera: z.strictObject({ size: Texto, angle: Texto, movement: Texto }),
  lighting: z.strictObject({ source: Texto, mustPreserve: z.boolean(), modo: ModoDeLuz.optional() }),
  continuity: z.array(Texto),
  textSafeArea: Texto,
  exclusions: z.array(Texto),
  acceptanceCriteria: z.array(Texto).min(1),
  medio: z.enum(['video', 'foto']),
  movimientoSujeto: z.strictObject({
    direccion: Direccion,
    contacto: Texto,
    contactoFrame: EnteroNoNegativo.optional().describe('Fotograma del contacto, desde cero y relativo a la duración objetivo.'),
    salidaCompleta: z.boolean(),
    antesDelFrame: EnteroPositivo.optional(),
    prohibiciones: z.array(Texto),
  }),
  magiEnIngles: z.strictObject({
    sujeto: Texto,
    estadoInicial: Texto,
    gestoUnico: Texto,
    agarreMano: Texto,
    estadoFinal: Texto,
    camara: Texto,
    continuidad: z.array(Texto),
    prohibiciones: z.array(Texto),
  }).optional().describe('Descripción técnica en inglés del mismo contrato para generar el vídeo con Magi.'),
  capas: Capas,
});
export type ShotContract = z.infer<typeof ShotContract>;
