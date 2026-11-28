import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { normalizarTexto, type ElementoComparable } from '../../dominio/inventario.js';
import { CajaPx, Id, Texto } from '../../dominio/reel/contratos/comun.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { ShotContract } from '../../dominio/reel/contratos/plano.js';
import { MAX_REFERENCIAS_NANO } from '../../adaptadores/gemini/imagenGemini.js';
import type { PapelReferencia } from '../../puertos/Foto.js';
import { PeticionVideo } from '../../puertos/GeneradorVideo.js';
import { compilarPromptMagi } from './promptMagi.js';

const OpcionesMagi = z.strictObject({
  modo: z.enum(['image-to-video', 'reference-to-video']),
  duracion: z.int().min(4).max(30),
  audio: z.boolean(),
  fotogramas: z.array(Id).min(1).max(10).optional(),
});
const OpcionesPlano = z.strictObject({
  planoId: Id,
  referenciaReal: Id,
  referenciaEstilo: Id.optional(),
  elementoQueSale: Texto.optional(),
  /** Solo si el plano pide otra toma distinta de la foto real: entonces «misma toma» descarta el fotograma. */
  exigirOtraToma: z.boolean().optional(),
  magi: OpcionesMagi.optional(),
});
const ActivoLocal = z.strictObject({ ruta: Texto, etiqueta: Texto });

export interface EntradaGeneracionReel {
  plan: PlanDeDireccionReel;
  bandas: readonly (Pick<z.infer<typeof CajaPx>, 'ancho' | 'alto'> & { id: string })[];
  activos: Readonly<Record<string, z.input<typeof ActivoLocal>>>;
  inventario: readonly ElementoComparable[];
  planos: readonly z.input<typeof OpcionesPlano>[];
}

export function huella(dato: unknown): string {
  // El orden de arrays es significativo, el orden de propiedades de objetos no.
  const canonico = JSON.stringify(dato, (_clave, valor: unknown) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return valor;
    return Object.fromEntries(Object.entries(valor).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  });
  return createHash('sha256').update(canonico).digest('hex');
}

export async function identidadDeArchivo(ruta: string): Promise<{ ruta: string; sha256: string }> {
  const hash = createHash('sha256');
  for await (const trozo of createReadStream(ruta)) hash.update(trozo);
  return { ruta, sha256: hash.digest('hex') };
}

function indice<T>(items: readonly T[], obtenerId: (item: T) => string, nombre: string): Map<string, T> {
  const mapa = new Map(items.map(item => [obtenerId(item), item]));
  if (mapa.size !== items.length) throw new Error(`Hay identificadores repetidos en ${nombre}.`);
  return mapa;
}

function buscar<K, V>(mapa: ReadonlyMap<K, V>, id: K, nombre: string): V {
  const valor = mapa.get(id);
  if (valor === undefined) throw new Error(`Falta ${nombre}: ${String(id)}.`);
  return valor;
}

export async function prepararGeneracion(entrada: EntradaGeneracionReel) {
  const opciones = indice(z.array(OpcionesPlano).parse(entrada.planos), p => p.planoId, 'opciones de plano');
  const bandas = indice(entrada.bandas, b => Id.parse(b.id), 'bandas');
  const inventario = indice(entrada.inventario, e => normalizarTexto(e.nombre), 'inventario');
  const activos = new Map<string, { ruta: string; sha256: string; etiqueta: string }>();
  if (!entrada.plan.planos.length || opciones.size !== entrada.plan.planos.length) {
    throw new Error('Cada plano de dirección requiere sus opciones de generación.');
  }

  async function activo(id: string) {
    const existente = activos.get(id);
    if (existente) return existente;
    const { ruta, etiqueta } = ActivoLocal.parse(Object.hasOwn(entrada.activos, id) ? entrada.activos[id] : undefined);
    const archivo = await identidadDeArchivo(resolve(ruta));
    const nuevo = { ...archivo, etiqueta };
    activos.set(id, nuevo);
    return nuevo;
  }

  const planos = [];
  for (const plano of entrada.plan.planos) {
    const contrato = ShotContract.parse(plano.contrato);
    const opcionesPlano = buscar(opciones, contrato.shotId, 'la configuración de plano');
    const banda = buscar(bandas, plano.bandaId, 'la banda');
    const ancho = z.int().positive().parse(banda.ancho);
    const alto = z.int().positive().parse(banda.alto);
    if (ancho === alto) throw new Error(`La banda ${banda.id} no define una orientación vertical u horizontal.`);
    const aspecto = ancho > alto ? '16:9' as const : '9:16' as const;
    // Orden deliberado (la primera pesa más): foto real, activos del contrato y, al final, la referencia de estilo.
    const orden: Array<[string, PapelReferencia]> = [[opcionesPlano.referenciaReal, 'foto_real'],
      ...contrato.sourceAssets.map(id => [id, 'sujeto'] as [string, PapelReferencia]),
      ...(opcionesPlano.referenciaEstilo ? [[opcionesPlano.referenciaEstilo, 'estilo'] as [string, PapelReferencia]] : [])];
    const referencias = [];
    for (const [id, papel] of orden.filter(([id], i) => orden.findIndex(([otro]) => otro === id) === i)) {
      referencias.push({ ...await activo(id), papel });
    }
    if (referencias.length > MAX_REFERENCIAS_NANO) {
      throw new Error(`El plano ${contrato.shotId} admite como máximo ${MAX_REFERENCIAS_NANO} referencias Nano.`);
    }
    const real = await activo(opcionesPlano.referenciaReal);
    const estilo = opcionesPlano.referenciaEstilo ? await activo(opcionesPlano.referenciaEstilo) : undefined;
    const elementos = plano.elementos.map(nombre => buscar(inventario, normalizarTexto(nombre), 'el elemento confirmado'));
    if (!elementos.length) throw new Error(`El plano ${contrato.shotId} necesita elementos confirmados.`);
    if ((contrato.medio === 'video') !== Boolean(opcionesPlano.magi)) {
      throw new Error(`La configuración Magi debe coincidir con el medio del plano ${contrato.shotId}.`);
    }
    const magi = opcionesPlano.magi;
    let elementoQueSale: string | undefined;
    if (magi && contrato.movimientoSujeto.salidaCompleta) {
      const nombre = opcionesPlano.elementoQueSale ?? (elementos.length === 1 ? elementos[0]!.nombre : contrato.subjectIdentity);
      elementoQueSale = buscar(indice(elementos, e => normalizarTexto(e.nombre), 'elementos del plano'),
        normalizarTexto(nombre), 'el elemento confirmado que sale').nombre;
    }
    planos.push({
      planoId: contrato.shotId, bandaId: banda.id, ancho, alto, aspecto, contrato, referencias, real, estilo, elementos, elementoQueSale,
      exigirOtraToma: opcionesPlano.exigirOtraToma ?? false,
      promptFoto: Texto.parse(plano.prompts.fotograma),
      magi: magi ? {
        modo: magi.modo, audio: magi.audio, duracion: magi.duracion,
        fotogramas: magi.fotogramas ?? [contrato.shotId], prompt: compilarPromptMagi(contrato, magi.duracion),
      } : undefined,
    });
  }
  const porId = indice(planos, p => p.planoId, 'el plan de dirección');
  for (const plano of planos) {
    const magi = plano.magi;
    if (!magi) continue;
    const referencias = magi.fotogramas.map(id => buscar(porId, id, 'el fotograma previsto'));
    if (referencias.some(p => p.aspecto !== plano.aspecto)) throw new Error(`Los fotogramas de ${plano.planoId} deben respetar su banda.`);
    PeticionVideo.parse({
      modo: magi.modo, aspecto: plano.aspecto, resolucion: '1080p', duracion: magi.duracion, audio: magi.audio, prompt: magi.prompt,
      fotogramas: referencias.map(p => p.real),
    });
  }
  const videos = planos.filter(p => p.magi);
  const mayorRiesgo = buscar(porId, entrada.plan.riesgo.shotId, 'el plano de mayor riesgo');
  if (videos.length && !mayorRiesgo.magi) throw new Error('El control de 4 s requiere un plano de riesgo en vídeo.');
  const promptControl = mayorRiesgo.magi ? compilarPromptMagi(mayorRiesgo.contrato, 4) : undefined;
  const revisionHash = entrada.plan.revisionHash;
  return { revisionHash, planos, videos, mayorRiesgo, promptControl, huellaPlan: huella([revisionHash, planos, promptControl]) };
}

export type PlanoParaGenerar = Awaited<ReturnType<typeof prepararGeneracion>>['planos'][number];
