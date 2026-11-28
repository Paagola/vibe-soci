import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { RolDeAgente } from './contratos/agentes.js';

export const RolDeHerramienta = z.enum([...RolDeAgente.options, 'productor']);
export type RolDeHerramienta = z.infer<typeof RolDeHerramienta>;
export const ModoDeReel = z.enum(['comercial', 'investigacion']);
export type ModoDeReel = z.infer<typeof ModoDeReel>;
export const TipoDeMaterial = z.enum(['producto', 'talking-head', 'referencia', 'demo-web', '3d']);
export type TipoDeMaterial = z.infer<typeof TipoDeMaterial>;
export const UsoComercial = z.enum(['si', 'no', 'pendiente']);
export type UsoComercial = z.infer<typeof UsoComercial>;
export const TextoDeCatalogo = z.string().trim().min(1);
const VersionFijada = TextoDeCatalogo.refine(
  valor => /^(?:[a-f0-9]{40}|v?\d+\.\d+\.\d+(?:[-+][\w.+-]+)?|gemini-3-pro-image|sand\/magi-2\/(?:image|reference)-to-video)$/.test(valor),
  'La versión debe estar fijada.',
);

const Herramienta = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._/-]*$/),
  tipo: z.enum(['C', 'G', 'H', 'F', 'S', 'R']),
  rolesPermitidos: z.array(RolDeHerramienta).nonempty(),
  firmaEntrada: TextoDeCatalogo,
  firmaSalida: TextoDeCatalogo,
  gasta: z.boolean(),
  licencia: TextoDeCatalogo,
  usoComercial: UsoComercial,
  version: VersionFijada,
  fuente: z.url().optional(),
  transporte: z.enum(['local', 'http']).optional(),
  disponibilidad: z.enum(['implementada', 'catalogada', 'solo_referencia']),
  condicionActivacion: z.strictObject({
    requisito: TextoDeCatalogo,
    tiposDeMaterial: z.array(TipoDeMaterial).nonempty().optional(),
    alcance: z.enum(['solo_analisis', 'solo_formato']).optional(),
  }).optional(),
}).superRefine((herramienta, ctx) => {
  const { id, tipo, rolesPermitidos, transporte, disponibilidad, version } = herramienta;
  if (new Set(rolesPermitidos).size !== rolesPermitidos.length) {
    ctx.addIssue({ code: 'custom', path: ['rolesPermitidos'], message: 'Los roles permitidos deben ser únicos.' });
  }
  if (tipo === 'S' && disponibilidad !== 'solo_referencia') {
    ctx.addIssue({ code: 'custom', path: ['disponibilidad'], message: 'Las skills externas solo se catalogan como referencia.' });
  }
  if (tipo !== 'G' && tipo !== 'H') return;
  if (rolesPermitidos.length !== 1 || rolesPermitidos[0] !== 'productor' || transporte !== 'http') {
    ctx.addIssue({ code: 'custom', message: `${id} solo se autoriza al Productor por HTTP.` });
  }
  const modeloAdmitido = tipo === 'G'
    ? version === 'gemini-3-pro-image'
    : /^sand\/magi-2\/(image|reference)-to-video$/.test(version);
  if (!modeloAdmitido) ctx.addIssue({ code: 'custom', path: ['version'], message: 'Modelo de generación no admitido.' });
});

export const CatalogoDeHerramientas = z.array(Herramienta).nonempty().superRefine((entradas, ctx) => {
  const ids = new Set<string>();
  entradas.forEach(({ id }, indice) => {
    if (ids.has(id)) ctx.addIssue({ code: 'custom', path: [indice, 'id'], message: `Herramienta duplicada: ${id}.` });
    ids.add(id);
  });
});

const ruta = new URL('../../../recursos/reel/herramientas.json', import.meta.url);
export const HERRAMIENTAS_REGISTRADAS = Object.freeze(
  CatalogoDeHerramientas.parse(JSON.parse(readFileSync(ruta, 'utf8'))).map(entrada => {
    const condicion = entrada.condicionActivacion;
    return Object.freeze({
      ...entrada,
      rolesPermitidos: Object.freeze(entrada.rolesPermitidos),
      condicionActivacion: condicion && Object.freeze({
        ...condicion, tiposDeMaterial: condicion.tiposDeMaterial && Object.freeze(condicion.tiposDeMaterial),
      }),
    });
  }),
);
