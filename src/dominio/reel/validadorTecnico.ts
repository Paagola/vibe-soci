import { z } from 'zod';

const Caja = z.strictObject({ x: z.number(), y: z.number(), w: z.number(), h: z.number() });
export type Caja = z.infer<typeof Caja>;

export const Medidas = z.strictObject({
  ancho: z.number(),
  alto: z.number(),
  fps: z.number(),
  duracionS: z.number(),
  videoCodec: z.string(),
  audioCodec: z.string(),
  lufs: z.number(),
  dbtp: z.number(),
  bloquesNegros: z.array(z.strictObject({ inicioS: z.number(), finS: z.number(), declarado: z.boolean() })),
  /** `caja` null: el rótulo no aparece en ninguna muestra de su intervalo. */
  rotulos: z.array(z.strictObject({ id: z.string(), caja: Caja.nullable(), zonaSegura: Caja })),
  saltosDeTexto: z.array(z.strictObject({
    rotuloId: z.string(), tiempoS: z.number(), desplazamientoPx: z.number(), motivoDeclarado: z.boolean(),
  })),
});
export type Medidas = z.infer<typeof Medidas>;

export const Contrato = z.strictObject({
  ancho: z.literal(1080),
  alto: z.literal(1920),
  fps: z.number().positive(),
  duracionMinS: z.number().nonnegative(),
  duracionMaxS: z.number().positive(),
  videoCodec: z.literal('h264'),
  audioCodec: z.literal('aac'),
});
export type Contrato = z.infer<typeof Contrato>;

export const ReglaTecnica = z.enum([
  'dimensiones', 'fps', 'duracion', 'codec', 'lufs', 'dbtp', 'bloque-negro', 'rotulo-fuera-de-zona', 'rotulo-ausente', 'salto-de-texto',
]);
export type ReglaTecnica = z.infer<typeof ReglaTecnica>;

export const Fallo = z.strictObject({
  regla: ReglaTecnica,
  detalle: z.string(),
  tiempoS: z.number().optional(),
  rotuloId: z.string().optional(),
});
export type Fallo = z.infer<typeof Fallo>;

const dentro = (c: Caja, z: Caja): boolean =>
  c.x >= z.x && c.y >= z.y && c.x + c.w <= z.x + z.w && c.y + c.h <= z.y + z.h;

const normalizarCodec = (c: string): string => c.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Tolerancia de fps: 29,97 declarado y 30000/1001 medido son el mismo ritmo. */
export const TOLERANCIA_FPS = 0.01;

export function validarMaster(medidas: Medidas, contrato: Contrato): { valido: boolean; fallos: Fallo[] } {
  const fallos: Fallo[] = [];
  if (medidas.ancho !== contrato.ancho || medidas.alto !== contrato.alto) {
    fallos.push({ regla: 'dimensiones', detalle: `${medidas.ancho}x${medidas.alto} en lugar de ${contrato.ancho}x${contrato.alto}` });
  }
  if (Math.abs(medidas.fps - contrato.fps) > TOLERANCIA_FPS) {
    fallos.push({ regla: 'fps', detalle: `${medidas.fps} fps en lugar de ${contrato.fps}` });
  }
  if (medidas.duracionS < contrato.duracionMinS || medidas.duracionS > contrato.duracionMaxS) {
    fallos.push({ regla: 'duracion', detalle: `${medidas.duracionS}s fuera de [${contrato.duracionMinS}, ${contrato.duracionMaxS}]` });
  }
  if (normalizarCodec(medidas.videoCodec) !== 'h264' && normalizarCodec(medidas.videoCodec) !== 'avc') {
    fallos.push({ regla: 'codec', detalle: `vídeo ${medidas.videoCodec} en lugar de H.264` });
  }
  if (normalizarCodec(medidas.audioCodec) !== 'aac') {
    fallos.push({ regla: 'codec', detalle: `audio ${medidas.audioCodec} en lugar de AAC` });
  }
  if (medidas.lufs < -16 || medidas.lufs > -14) {
    fallos.push({ regla: 'lufs', detalle: `${medidas.lufs} LUFS fuera de [-16, -14]` });
  }
  if (medidas.dbtp > -1) {
    fallos.push({ regla: 'dbtp', detalle: `${medidas.dbtp} dBTP supera -1` });
  }
  for (const b of medidas.bloquesNegros) {
    if (!b.declarado) {
      fallos.push({ regla: 'bloque-negro', detalle: `bloque negro no declarado de ${b.inicioS}s a ${b.finS}s`, tiempoS: b.inicioS });
    }
  }
  for (const r of medidas.rotulos) {
    if (r.caja === null) {
      fallos.push({ regla: 'rotulo-ausente', detalle: `rótulo ${r.id} sin tinta visible en todo su intervalo`, rotuloId: r.id });
    } else if (!dentro(r.caja, r.zonaSegura)) {
      fallos.push({ regla: 'rotulo-fuera-de-zona', detalle: `rótulo ${r.id} fuera de su zona segura`, rotuloId: r.id });
    }
  }
  for (const s of medidas.saltosDeTexto) {
    if (!s.motivoDeclarado) {
      fallos.push({ regla: 'salto-de-texto', detalle: `desplazamiento de ${s.desplazamientoPx}px sin motivo`, tiempoS: s.tiempoS, rotuloId: s.rotuloId });
    }
  }
  return { valido: fallos.length === 0, fallos };
}

/** Zona segura 9:16 de referencia (1080x1920): márgenes 150 arriba, 380 abajo, 120 derecha, 0 izquierda (critica-editorial, regla 6). */
export const ZONA_SEGURA_9x16: Caja = { x: 0, y: 150, w: 960, h: 1390 };

/** La zona segura de referencia escalada proporcionalmente a otro tamaño de lienzo. */
export function zonaSeguraPara(ancho: number, alto: number): Caja {
  const ex = ancho / 1080;
  const ey = alto / 1920;
  return {
    x: Math.round(ZONA_SEGURA_9x16.x * ex), y: Math.round(ZONA_SEGURA_9x16.y * ey),
    w: Math.round(ZONA_SEGURA_9x16.w * ex), h: Math.round(ZONA_SEGURA_9x16.h * ey),
  };
}
