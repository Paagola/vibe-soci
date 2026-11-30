import { z } from 'zod';
import { CajaPx, EnteroNoNegativo, EnteroPositivo, Id, Sha256, Texto } from './contratos/comun.js';
import { MotorDeEfecto } from './catalogoDeEfectos.js';

const Archivo = z.strictObject({ ruta: Texto, sha256: Sha256 });
const Sonda = z.strictObject({
  ancho: EnteroPositivo, alto: EnteroPositivo, fps: z.number().positive(), fotogramas: EnteroPositivo,
  duracionSegundos: z.number().positive(), codecVideo: Texto, codecAudio: Texto.nullable(),
});
const Efecto = z.strictObject({ effectId: Id, version: Id, motor: MotorDeEfecto });

/**
 * Versión de montaje guardada en el expediente. La fuente de verdad es el paquete (TimelineManifest y referencias),
 * identificado por su huella; los archivos son derivados. El montaje no genera: su gasto de generación es cero.
 */
export const RegistroDeMontaje = z.strictObject({
  version: EnteroPositivo,
  timelineId: Id,
  paqueteSha256: Sha256,
  fecha: z.iso.datetime(),
  corteLimpio: Archivo.extend({ sonda: Sonda }),
  master: Archivo.extend({ sonda: Sonda, motor: z.literal('ffmpeg') }),
  preview: Archivo,
  audio: z.strictObject({
    ruta: Texto, integradoLufs: z.number(), picoDbtp: z.number(), lraLu: z.number().nullable(),
    normalizacion: z.enum(['lineal', 'dinamica']),
    silencios: z.array(z.strictObject({ inicioSegundos: z.number().nonnegative(), finSegundos: z.number().nullable() })),
    pistas: z.array(z.strictObject({
      trackId: Id, tipo: Texto, procedencia: Texto, autor: Texto, licencia: Texto, usoComercial: z.literal('si'),
      inicioFrame: EnteroNoNegativo, gananciaDb: z.number(),
    })).min(1),
    master: z.strictObject({ integradoLufs: z.number().nullable(), picoDbtp: z.number().nullable() }),
  }).nullable(),
  efectos: z.array(z.strictObject({ ref: Texto, solicitado: Efecto, aplicado: Efecto, motivo: Texto.optional() })),
  rotulos: z.array(z.strictObject({
    ref: Texto, texto: Texto, peorFotograma: EnteroNoNegativo.nullable(), contraste: z.number().nullable(),
    lector: Texto, lecturas: z.array(z.string()), coincide: z.boolean(),
    tintaEsperada: CajaPx.optional(), tintaMedida: CajaPx.optional(), desvioTintaPx: z.number().nonnegative().optional(),
    motivo: Texto.optional(),
  })),
  /**
   * Capas RGBA que el montaje compuso (rótulos y gráficos), conservadas en `capas-v<N>/` para el paquete de entrega.
   * Opcional: los registros anteriores no las tienen (y entonces no se entregan, ni se vuelven a dibujar).
   */
  capas: z.array(z.strictObject({ ref: Texto, texto: Texto, ruta: Texto, sha256: Sha256, fotograma: EnteroNoNegativo.optional() })).optional(),
  editable: z.discriminatedUnion('estado', [
    z.strictObject({ estado: z.literal('editable'), motor: z.literal('tesseract'), ruta: Texto, sha256: Sha256, reaperturaVerificada: z.boolean() }),
    z.strictObject({ estado: z.literal('sin_editable'), motivo: Texto }),
  ]),
  gastoGeneracion: z.strictObject({ llamadasNanoBanana: z.literal(0), llamadasMagi: z.literal(0), usd: z.literal(0) }),
  incidencias: z.array(Texto),
  cumple: z.boolean(),
});
export type RegistroDeMontaje = z.infer<typeof RegistroDeMontaje>;
