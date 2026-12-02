import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { UsoComercial } from './catalogoDeHerramientas.js';
import { EnteroNoNegativo, Id, Proporcion, Texto } from './contratos/comun.js';
import { FichaPublicaDeMesa, fichasDeMesa } from './fichasDeMesa.js';
import { transicionesDeMesa } from './transicionesDeMesa.js';
import { EffectRecipe } from './contratos/montaje.js';

/**
 * Lista blanca de efectos de montaje. Cada efecto tiene versión, esquema Zod estricto de parámetros, licencia con uso
 * comercial, duración admitida, preview y una alternativa que termina siempre en un efecto nativo de FFmpeg.
 * HyperFrames y FFmpeg solo reciben recetas resueltas aquí: la fuente de verdad sigue siendo el TimelineManifest.
 */

export const MotorDeEfecto = z.enum(['ffmpeg', 'hyperframes']);
export type MotorDeEfecto = z.infer<typeof MotorDeEfecto>;
const EfectoVersionado = z.strictObject({ effectId: Id, version: Id });
export type EfectoVersionado = z.infer<typeof EfectoVersionado>;

export const LicenciaDeEfecto = z.strictObject({ nombre: Texto, procedencia: Texto, usoComercial: UsoComercial, nota: Texto.optional() });

const MetadatosDeEfecto = z.strictObject({
  effectId: Id,
  version: Id,
  tipo: z.enum(['transicion', 'titulo']),
  motor: MotorDeEfecto,
  origen: z.enum(['ffmpeg', 'gl-transitions', 'gsap', 'interno']),
  funcion: Texto,
  licencia: LicenciaDeEfecto,
  duracionFrames: z.strictObject({ min: EnteroNoNegativo, max: EnteroNoNegativo }),
  alternativa: EfectoVersionado.nullable(),
  coste: z.strictObject({ gasta: z.literal(false), render: z.enum(['filtro_ffmpeg', 'capa_rgba', 'navegador']) }),
  preview: z.literal('render_reducido'),
});
type MetadatosDeEfecto = z.infer<typeof MetadatosDeEfecto>;

export type Parametros = Record<string, unknown>;
export interface EntradaDeEfecto extends MetadatosDeEfecto {
  readonly parametros: z.ZodType<Parametros, Parametros>;
  /** Traduce parámetros válidos de este efecto a los de su alternativa. */
  readonly aAlternativa?: (params: Parametros) => Parametros;
}

const clave = (effectId: string, version: string) => `${effectId}@${version}`;

export class CatalogoDeEfectos {
  readonly #entradas = new Map<string, EntradaDeEfecto>();

  constructor(entradas: readonly EntradaDeEfecto[]) {
    for (const entrada of entradas) {
      const { parametros, aAlternativa, ...metadatos } = entrada;
      MetadatosDeEfecto.parse(metadatos);
      if (entrada.licencia.usoComercial !== 'si') throw new Error(`Efecto sin uso comercial autorizado: ${entrada.effectId}.`);
      if (entrada.duracionFrames.min > entrada.duracionFrames.max) throw new Error(`Duración imposible: ${entrada.effectId}.`);
      if (this.#entradas.has(clave(entrada.effectId, entrada.version))) throw new Error(`Efecto duplicado: ${entrada.effectId}.`);
      this.#entradas.set(clave(entrada.effectId, entrada.version), Object.freeze({ ...entrada }));
    }
    for (const entrada of this.#entradas.values()) {
      const cadena = this.cadenaDeAlternativas(entrada.effectId, entrada.version);
      if (cadena.at(-1)!.motor !== 'ffmpeg') throw new Error(`La alternativa de ${entrada.effectId} no termina en FFmpeg.`);
    }
  }

  listar(): EntradaDeEfecto[] {
    return [...this.#entradas.values()];
  }

  buscar(effectId: string, version: string): EntradaDeEfecto | undefined {
    return this.#entradas.get(clave(effectId, version));
  }

  obtener(effectId: string, version: string): EntradaDeEfecto {
    const entrada = this.buscar(effectId, version);
    if (!entrada) throw new Error(`Efecto fuera de la lista blanca: ${clave(effectId, version)}.`);
    return entrada;
  }

  /** El efecto y sus alternativas, en orden, hasta uno nativo sin alternativa. */
  cadenaDeAlternativas(effectId: string, version: string): EntradaDeEfecto[] {
    const cadena: EntradaDeEfecto[] = [];
    let actual: EfectoVersionado | null = { effectId, version };
    while (actual) {
      const entrada = this.buscar(actual.effectId, actual.version);
      if (!entrada) throw new Error(`La alternativa ${clave(actual.effectId, actual.version)} no está en el catálogo.`);
      if (cadena.includes(entrada)) throw new Error(`Las alternativas de ${effectId} forman un ciclo.`);
      cadena.push(entrada);
      actual = entrada.alternativa;
    }
    return cadena;
  }
}

// --- Parámetros sacados de recursos/reel/efectos-candidatos.json (Fase 3b) ---

const Candidato = z.object({
  id: z.string(), origen: z.string(), funcionNarrativa: z.string(), licencia: z.string(),
  parametros: z.array(z.object({
    nombre: z.string(), tipo: z.string(), min: z.number().nullable(), max: z.number().nullable(), porDefecto: z.unknown(),
  })),
});
const CANDIDATOS = z.array(Candidato).parse(JSON.parse(
  readFileSync(new URL('../../../recursos/reel/efectos-candidatos.json', import.meta.url), 'utf8'),
));

/** Límites seguros donde el candidato no declara rango (el shader los admite, pero fuera de ellos deja de ser legible). */
type Limites = Record<string, readonly [number, number]>;

function desdeCandidato(id: string, limites: Limites) {
  const candidato = CANDIDATOS.find(entrada => entrada.id === id);
  if (!candidato) throw new Error(`Efecto candidato inexistente: ${id}.`);
  const forma: Record<string, z.ZodType> = {};
  for (const { nombre, tipo, min, max, porDefecto } of candidato.parametros) {
    const [desde, hasta] = [min ?? limites[nombre]?.[0], max ?? limites[nombre]?.[1]];
    if (desde === undefined || hasta === undefined) throw new Error(`Falta un rango seguro para ${id}.${nombre}.`);
    const numero = z.number().min(desde).max(hasta);
    if (tipo === 'float' || tipo === 'number') forma[nombre] = numero.default(z.number().parse(porDefecto));
    else if (tipo === 'vec2') forma[nombre] = z.tuple([numero, numero]).default(z.tuple([z.number(), z.number()]).parse(porDefecto));
    else throw new Error(`Tipo de parámetro sin traducir: ${tipo}.`);
  }
  return { candidato, parametros: z.strictObject(forma) };
}

const wipe = desdeCandidato('DirectionalWipe', { direction: [-1, 1], smoothness: [0, 1] });

const TransicionXfade = z.enum(['fade', 'dissolve', 'wipeleft', 'wiperight', 'wipeup', 'wipedown', 'slideleft', 'slideright']);
const Degradado = z.strictObject({ desdeY: EnteroNoNegativo, hastaY: EnteroNoNegativo, opacidad: Proporcion })
  .refine(({ desdeY, hastaY }) => desdeY < hastaY, { path: ['hastaY'], message: 'El degradado necesita altura.' });
const Titulo = { texto: Texto, typographyRef: Id, bandaId: Id, degradado: Degradado.optional() };

const ffmpeg = 'LGPL-2.1-or-later; binario local compilado con --enable-gpl (GPL), filtros xfade, fade y overlay.';
const nativo = { motor: 'ffmpeg', alternativa: null, preview: 'render_reducido' } as const;

export const CATALOGO_DE_EFECTOS = new CatalogoDeEfectos([
  {
    ...nativo, effectId: 'cut', version: '1.0.0', tipo: 'transicion', origen: 'ffmpeg',
    funcion: 'Corte duro entre planos; respeta el ritmo del original.',
    licencia: { nombre: 'FFmpeg (concat)', procedencia: ffmpeg, usoComercial: 'si' },
    duracionFrames: { min: 0, max: 0 }, coste: { gasta: false, render: 'filtro_ffmpeg' },
    parametros: z.strictObject({}),
  },
  {
    ...nativo, effectId: 'xfade', version: '1.0.0', tipo: 'transicion', origen: 'ffmpeg',
    funcion: 'Cruce o barrido simple entre planos; alternativa de las transiciones GL.',
    licencia: { nombre: 'FFmpeg (xfade)', procedencia: ffmpeg, usoComercial: 'si' },
    duracionFrames: { min: 3, max: 25 }, coste: { gasta: false, render: 'filtro_ffmpeg' },
    parametros: z.strictObject({ transicion: TransicionXfade.default('fade') }),
  },
  {
    effectId: 'gl-transitions/DirectionalWipe', version: 'e7afea9', tipo: 'transicion', motor: 'hyperframes',
    origen: 'gl-transitions', funcion: wipe.candidato.funcionNarrativa,
    licencia: {
      nombre: wipe.candidato.licencia, procedencia: 'gl-transitions@e7afea9 vía recursos/reel/efectos-candidatos.json', usoComercial: 'si',
    },
    duracionFrames: { min: 8, max: 25 }, coste: { gasta: false, render: 'navegador' },
    alternativa: { effectId: 'xfade', version: '1.0.0' }, preview: 'render_reducido',
    parametros: wipe.parametros,
    aAlternativa: ({ direction }) => {
      const [x, y] = direction as [number, number];
      const transicion = Math.abs(x) >= Math.abs(y) ? (x >= 0 ? 'wipeleft' : 'wiperight') : (y >= 0 ? 'wipeup' : 'wipedown');
      return { transicion };
    },
  },
  {
    ...nativo, effectId: 'titulo-fundido', version: '1.0.0', tipo: 'titulo', origen: 'interno',
    funcion: 'Rótulo que entra con fundido de opacidad, pintado con MotorTexto y fuentes del catálogo.',
    licencia: { nombre: 'Código interno SOCIETY / El Pase', procedencia: 'MotorTexto + Sharp; fuente según TypographySpec', usoComercial: 'si' },
    duracionFrames: { min: 1, max: 9000 }, coste: { gasta: false, render: 'capa_rgba' },
    parametros: z.strictObject({ ...Titulo, fundidoEntradaFrames: z.int().min(0).max(25).default(15) }),
  },
  {
    effectId: 'titulo-gsap/subida', version: '1.0.0', tipo: 'titulo', motor: 'hyperframes', origen: 'gsap',
    funcion: 'Título que sube y aparece con ease-out (entrada de elemento, 8–15 fotogramas).',
    licencia: {
      nombre: 'HyperFrames Apache-2.0 + GSAP Standard License', procedencia: 'hyperframes@32ec0b9; GSAP 3.13+', usoComercial: 'si',
      nota: 'La licencia estándar de GSAP excluye herramientas que compitan con Webflow; este uso es render de vídeo.',
    },
    duracionFrames: { min: 8, max: 9000 }, coste: { gasta: false, render: 'navegador' },
    alternativa: { effectId: 'titulo-fundido', version: '1.0.0' }, preview: 'render_reducido',
    parametros: z.strictObject({
      ...Titulo, desplazamientoPx: z.number().min(8).max(40).default(16), entradaFrames: z.int().min(8).max(15).default(12),
    }),
    aAlternativa: ({ texto, typographyRef, bandaId, degradado, entradaFrames }) => ({
      texto, typographyRef, bandaId, fundidoEntradaFrames: entradaFrames, ...(degradado ? { degradado } : {}),
    }),
  },
  ...transicionesDeMesa,
]);

export interface EfectoResuelto {
  readonly entrada: EntradaDeEfecto;
  readonly params: Parametros;
  readonly receta: EffectRecipe;
  /** La siguiente alternativa con sus parámetros traducidos, o null si el efecto es nativo. */
  alternativa(): EfectoResuelto | null;
}

function resolverEntrada(catalogo: CatalogoDeEfectos, receta: EffectRecipe, entrada: EntradaDeEfecto, params: Parametros): EfectoResuelto {
  return {
    entrada, params, receta,
    alternativa() {
      if (!entrada.alternativa) return null;
      const siguiente = catalogo.obtener(entrada.alternativa.effectId, entrada.alternativa.version);
      const traducidos = siguiente.parametros.parse(entrada.aAlternativa ? entrada.aAlternativa(params) : {});
      return resolverEntrada(catalogo, { ...receta, ...entrada.alternativa, params: traducidos as EffectRecipe['params'] }, siguiente, traducidos);
    },
  };
}

/** Valida una receta contra la lista blanca y devuelve sus parámetros completos con los valores por defecto. */
export function resolverEfecto(datos: EffectRecipe, catalogo = CATALOGO_DE_EFECTOS): EfectoResuelto {
  const receta = EffectRecipe.parse(datos);
  if (!receta.purpose.trim()) throw new Error('El efecto necesita purpose.');
  const entrada = catalogo.obtener(receta.effectId, receta.version);
  const esperada = entrada.alternativa ?? { effectId: entrada.effectId, version: entrada.version };
  if (receta.fallback.effectId !== esperada.effectId || receta.fallback.version !== esperada.version) {
    throw new Error(`La alternativa de ${receta.effectId} debe ser ${clave(esperada.effectId, esperada.version)}.`);
  }
  const duracion = receta.frameOut - receta.frameIn;
  if (entrada.tipo === 'titulo' && (duracion < entrada.duracionFrames.min || duracion > entrada.duracionFrames.max)) {
    throw new Error(`Duración de ${receta.effectId} fuera de rango: ${duracion} fotogramas.`);
  }
  const params = entrada.parametros.safeParse(receta.params);
  if (!params.success) {
    throw new Error(`Parámetros de ${receta.effectId} no válidos: ${params.error.issues.map(issue => `${[...issue.path, ...('keys' in issue ? issue.keys : [])].join('.')}: ${issue.message}`).join('; ')}`);
  }
  return resolverEntrada(catalogo, receta, entrada, params.data);
}

/** Duración válida de una transición de entrada del manifiesto. */
export function validarTransicion(transicion: { id: string; version?: string; durationFrames: number }, catalogo = CATALOGO_DE_EFECTOS): EntradaDeEfecto {
  const entrada = catalogo.listar().find(({ effectId, tipo, version }) => effectId === transicion.id && tipo === 'transicion'
    && (transicion.version === undefined || version === transicion.version));
  if (!entrada) throw new Error(`Transición fuera de la lista blanca: ${transicion.id}.`);
  const { min, max } = entrada.duracionFrames;
  if (transicion.durationFrames < min || transicion.durationFrames > max) {
    throw new Error(`La transición ${transicion.id} admite de ${min} a ${max} fotogramas.`);
  }
  return entrada;
}

export const EntradaLeerCatalogo = z.strictObject({ effectId: Id.optional(), version: Id.optional() });
const SalidaMetadatos = MetadatosDeEfecto;
export const SalidaLeerCatalogo = z.strictObject({
  efectos: z.array(SalidaMetadatos),
  recetas: z.array(FichaPublicaDeMesa),
  licencias: z.array(LicenciaDeEfecto.extend({ effectId: Id, version: Id })),
  esquemas: z.record(z.string(), z.record(z.string(), z.json())),
});

/** Herramienta `efectos.leerCatalogo`: lista blanca, licencias y esquemas JSON de parámetros. */
export async function leerCatalogo(datos: z.input<typeof EntradaLeerCatalogo>, catalogo = CATALOGO_DE_EFECTOS) {
  const { effectId, version } = EntradaLeerCatalogo.parse(datos);
  const elegidas = catalogo.listar()
    .filter(entrada => (!effectId || entrada.effectId === effectId) && (!version || entrada.version === version));
  return SalidaLeerCatalogo.parse({
    recetas: fichasDeMesa(effectId, version).filter(f => f.estado !== 'transicion_de_montaje' || catalogo.buscar(f.id, f.version)),
    efectos: elegidas.map(({ parametros, aAlternativa, ...metadatos }) => metadatos),
    licencias: elegidas.map(({ effectId: id, version: v, licencia }) => ({ effectId: id, version: v, ...licencia })),
    esquemas: Object.fromEntries(elegidas.map(entrada => [
      clave(entrada.effectId, entrada.version), z.toJSONSchema(entrada.parametros, { io: 'input', unrepresentable: 'any' }),
    ])),
  });
}
