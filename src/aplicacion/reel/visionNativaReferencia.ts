import { z, type ZodType } from 'zod';
import { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { ApunteDeReferencia, DetallePendiente, MovimientoDeCamara } from '../../dominio/reel/contratos/planificacion.js';
import type { PreparacionTemporal } from '../../puertos/AnalizadorTemporal.js';
import type { RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import type { MedioDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { ContradiccionesDeReferencia, LecturaDeCelda, LecturaDeFotograma } from './contratosAnalistaTemporal.js';
import { FalloDeModelo, GeneracionNoAutorizada } from '../../puertos/ProveedorDeModelos.js';
import type { ContextoAnalista, MarcarEnvioDeReferencia } from './analistaDeReferencias.js';
import { PresupuestoDeModeloInsuficiente } from './presupuestoDeModelos.js';
import type { ModelRouter } from './modelRouter.js';

export const VERSION_LECTURA_NATIVA = 'video-nativo/1' as const;
const CeldaNativa = LecturaDeCelda.omit({ fotogramas: true }).extend(
  LecturaDeFotograma.omit({ id: true }).shape,
);
export const PrimeraLectura = z.strictObject({
  tramos: z.array(ApunteDeReferencia),
  celdas: z.array(CeldaNativa).describe('Una ficha por cada pareja tramo × banda de esperado.celdas, sin omitir ninguna, sin repetir y sin añadir otras.'),
  dudas: z.array(DetallePendiente),
  contradicciones: ContradiccionesDeReferencia.shape.contradicciones,
});
const PrimeraGuardada = z.discriminatedUnion('estado', [
  z.strictObject({ estado: z.literal('valida'), datos: PrimeraLectura }),
  z.strictObject({ estado: z.literal('reparable'), artefacto: z.json() }),
]);
export const Detalle = z.strictObject({
  aclaraciones: z.array(z.strictObject({
    indice: z.int().nonnegative(), segundo: z.number().nonnegative(), observacion: z.string().min(1), resuelta: z.boolean(),
  })),
});

type Tramo = PreparacionTemporal['tramos'][number];
export type VentanaDeVision = { inicio: number; fin: number; tipo: 'fundido' | 'texto' | 'negro' | 'congelado' | 'otro';
  region?: z.infer<typeof DetallePendiente>['textoPequeno']; };
export interface SenalesDeReferencia {
  ventanas: VentanaDeVision[];
  camara: { tramoId: string; movimiento: z.infer<typeof MovimientoDeCamara>; metodo: string }[];
}
export interface VisionNativa {
  maxPasadasDetalle: number;
  topeDetalleUsd: number;
  medir: (video: string, tramos: readonly Tramo[]) => Promise<SenalesDeReferencia>;
  medios: (video: string, base: boolean, ventanas: readonly VentanaDeVision[]) => Promise<MedioDeModelo[]>;
}

const puntosDeReferencia = (tramos: readonly Tramo[]) => tramos.map(({ id, tIn, tOut, fotogramas }) =>
  ({ id, tIn, tOut, muestras: fotogramas.map(muestra => muestra.t) }));
const clave = (tramo: string, banda: string) => JSON.stringify([tramo, banda]);
const clipsCandidatos = 4;
const anchoMaxDeTextoPequeno = 0.6;

function acotar(ventanas: readonly VentanaDeVision[], duracion: number): VentanaDeVision[] {
  return ventanas.map(v => ({
    ...v, inicio: Math.max(0, v.inicio),
    fin: Math.min(duracion, v.fin, Math.max(0, v.inicio) + 2.5),
  })).filter(v => v.fin - v.inicio >= 0.08).slice(0, clipsCandidatos);
}

function pertenece(region: NonNullable<VentanaDeVision['region']>, { ancho, alto }: PreparacionTemporal['fuente']) {
  return region.x + region.ancho <= ancho && region.y + region.alto <= alto
    && region.ancho <= ancho * anchoMaxDeTextoPequeno && region.alto <= alto * anchoMaxDeTextoPequeno;
}

interface Fase {
  taskId: 'referencia:video' | 'referencia:detalle' | 'referencia:reparacion';
  objetivo: string;
  datos: object;
  medios: MedioDeModelo[];
  salidaMaxima: number;
  maxUsd?: number;
}
function prepararConsulta<T>(router: ModelRouter, ctx: ContextoAnalista, fase: Fase,
  esquema: ZodType<T>, validarSalida: (salida: T) => void) {
  const entrada = Math.ceil(1.35 * (
    (JSON.stringify(fase.datos).length + JSON.stringify(z.toJSONSchema(esquema, { unrepresentable: 'any' })).length) / 3 + 800
    + fase.medios.reduce((suma, m) => suma + Math.ceil((m.videoMetadata?.fps ?? 0) * (m.segundosVideo ?? 0))
      * (m.mediaResolution ? 295 : 80) + 32 * (m.segundosVideo ?? 0), 0)
  ));
  const tarea = AgentTask.parse({
    reelId: ctx.reelId, revisionHash: ctx.revisionHash, taskId: fase.taskId, agentRole: 'reference_analyst',
    objective: fase.objetivo, inputs: ['referencia'], allowedTools: [], allowedEffects: [],
    outputSchema: VERSION_LECTURA_NATIVA, modelPolicy: { preferred: 'hydrogen', maxEscalation: 'hydrogen' },
    budget: { maxToolCalls: 0, maxRenderSeconds: 0, maxUsd: fase.maxUsd },
    generacion: { maxOutputTokens: fase.salidaMaxima, margenThinkingTokens: 1024, nivelThinking: 'LOW', timeoutMs: 300_000 },
  });
  return async (antesDeGenerar?: MarcarEnvioDeReferencia) => {
    const respuesta = await router.ejecutar(tarea, {
      privacidad: ctx.privacidad, datos: fase.datos, medios: fase.medios, salidaEstructurada: true,
      tokensEntradaEstimados: entrada, antesDeGenerar,
    }, esquema, ctx.presupuesto, { unIntento: true, validarSalida });
    if (respuesta.status !== 'completed') throw new Error(respuesta.issues[0]?.description ?? respuesta.status);
    return respuesta.salida;
  };
}

function consultar<T>(router: ModelRouter, ctx: ContextoAnalista, fase: Fase, esquema: ZodType<T>, validar: (salida: T) => void) {
  const generar = prepararConsulta(router, ctx, fase, esquema, validar);
  return ctx.continuacion ? ctx.continuacion(fase.taskId, esquema, generar) : generar();
}

async function leerPrimera(router: ModelRouter, ctx: ContextoAnalista, fase: Fase, validar: (salida: z.infer<typeof PrimeraLectura>) => void) {
  const enviarVideo = prepararConsulta(router, ctx, fase, PrimeraLectura, validar);
  const generar = async (alEnviar?: MarcarEnvioDeReferencia): Promise<z.infer<typeof PrimeraGuardada>> => {
    try {
      return { estado: 'valida', datos: await enviarVideo(alEnviar) };
    } catch (error) {
      if (!(error instanceof FalloDeModelo) || !['formato', 'validacion'].includes(error.codigo)) throw error;
      const artefacto = z.json().safeParse(error.detalles?.artefacto);
      if (!artefacto.success) throw error;
      return { estado: 'reparable', artefacto: artefacto.data };
    }
  };
  const registro = ctx.continuacion ? await ctx.continuacion(fase.taskId, PrimeraGuardada, generar) : await generar();
  if (registro.estado === 'valida') return registro.datos;
  return consultar(router, ctx, {
    ...fase, taskId: 'referencia:reparacion', medios: [],
    objetivo: 'Repara únicamente el JSON del análisis previo. Conserva los hechos observados y los tiempos. No inventes evidencia ni añadas tramos a partir de suposiciones.',
    datos: { artefacto: registro.artefacto, esperado: (fase.datos as { esperado?: unknown }).esperado },
  }, PrimeraLectura, validar);
}

export async function leerVideoNativo(o: {
  vision: VisionNativa; router: ModelRouter; preparada: PreparacionTemporal; rotulos: readonly RotuloDeReferencia[];
  contexto: ContextoAnalista; instrucciones: string;
}) {
  const { vision, router, preparada: p, contexto, rotulos } = o;
  const { rutaLocal, duracion, ancho, alto } = p.fuente;
  const senales = await vision.medir(rutaLocal, p.tramos);
  const duracionValida = acotar([
    ...senales.ventanas.filter(v => v.tipo === 'fundido'),
    ...rotulos.map(({ t, region }) => ({
      inicio: t - 0.3, fin: t + 0.3, tipo: 'texto' as const,
      ...(region.alto <= alto * 0.05 && pertenece(region, p.fuente) ? { region } : {}),
    })),
  ], duracion);
  const tramos = new Map(p.tramos.map(t => [t.id, t]));
  const celdas = new Set(p.tramos.flatMap(t => p.bandas.map(b => clave(t.id, b.id))));
  const validarPrimera = (s: z.infer<typeof PrimeraLectura>) => {
    const ids = s.tramos.map(t => t.tramoId);
    if (ids.length !== tramos.size || new Set(ids).size !== tramos.size || s.tramos.some(a => {
      const t = tramos.get(a.tramoId);
      return !t || a.evidencia.some(e => e.segundo < t.tIn || e.segundo >= t.tOut);
    })) throw new Error('Faltan lecturas únicas o hay evidencia fuera de su tramo.');
    const claves = s.celdas.map(c => clave(c.tramoId, c.bandaId));
    if (claves.length !== celdas.size || new Set(claves).size !== celdas.size || claves.some(c => !celdas.has(c))) {
      throw new Error('Faltan celdas únicas de tramo y banda, o se recibieron celdas ajenas.');
    }
    if (s.dudas.some(d => {
      const t = tramos.get(d.tramoId);
      return !t || d.tIn >= t.tOut || d.tOut <= t.tIn || d.tOut > duracion || (d.textoPequeno && d.tipo !== 'texto');
    })) throw new Error('Hay dudas fuera de la referencia o con región de texto inválida.');
    if (s.contradicciones.some(c => {
      const t = tramos.get(c.tramoId);
      return !t || !celdas.has(clave(c.tramoId, c.bandaId)) || c.t < t.tIn || c.t >= t.tOut;
    })) throw new Error('El cotejo cita una banda o un instante ajenos al tramo.');
  };
  const primera = await leerPrimera(router, contexto, {
    taskId: 'referencia:video',
    objetivo: 'Lee el vídeo junto con los cortes locales. Devuelve cada tramo y, en celdas, exactamente una ficha por cada pareja listada en esperado.celdas (todas, aunque se parezcan entre sí; ninguna repetida ni ajena). Cada ficha lleva evidencia en segundos de la referencia. Distingue lo observado de inferencias e incógnitas. Señala dudas de fundido, texto u otra clase solo con intervalos concretos. Revisa las fichas contra los tramos y localiza las contradicciones en contradicciones, incluso si hay dudas pendientes. El movimiento de cámara se obtiene en local.',
    datos: { instrucciones: o.instrucciones, lienzo: { ancho, alto },
      esperado: { tramos: p.tramos.length, celdas: p.tramos.flatMap(t => p.bandas.map(b => ({ tramoId: t.id, bandaId: b.id }))) }, bandas: p.bandas, tramos: puntosDeReferencia(p.tramos),
      cortes: p.cortes, senales, adjuntos: [{ inicio: 0, fin: duracion }, ...duracionValida], rotulos },
    medios: await vision.medios(rutaLocal, true, duracionValida),
    salidaMaxima: contexto.maxOutputTokensPorEncargo ?? Math.min(16384, 1000 + celdas.size * 1100),
  }, validarPrimera);
  validarPrimera(primera);

  const dudas = primera.dudas.map((duda, indice) => ({ duda, indice }));
  const pendientes = dudas.filter(({ duda }) => duda.cambiaMontaje).slice(0, clipsCandidatos);
  const ventanas = acotar(pendientes.map(({ duda }) => ({
    inicio: duda.tIn, fin: duda.tOut, tipo: duda.tipo,
    ...(duda.textoPequeno && pertenece(duda.textoPequeno, p.fuente) ? { region: duda.textoPequeno } : {}),
  })), duracion);
  const tramosConDetalle = pendientes.filter(({ duda }) => duda.tOut - duda.tIn >= 0.08);
  const resueltas = new Set<number>();
  const procedeDetalle = !primera.contradicciones.length && ventanas.length > 0;
  let detalleOmitido = procedeDetalle && vision.maxPasadasDetalle <= 0;
  if (procedeDetalle && vision.maxPasadasDetalle > 0) {
    // Solo los clips cuya lectura puede afectar el montaje. No se repite el vídeo completo.
    try {
      const validarDetalle = (s: z.infer<typeof Detalle>) => {
        if (new Set(s.aclaraciones.map(a => a.indice)).size !== s.aclaraciones.length || s.aclaraciones.some(a => {
          const i = tramosConDetalle.findIndex(c => a.indice === c.indice);
          return i < 0 || a.segundo < ventanas[i]!.inicio || a.segundo >= ventanas[i]!.fin;
        })) throw new Error('El detalle citó evidencia ajena a los clips enviados.');
      };
      const detalle = await consultar(router, contexto, {
        taskId: 'referencia:detalle',
        objetivo: 'Aclara solo las dudas de montaje señaladas. Los segundos se refieren al vídeo original. Si el clip no aporta evidencia, marca resuelta como false.',
        datos: { dudas: tramosConDetalle, adjuntos: ventanas },
        medios: await vision.medios(rutaLocal, false, ventanas),
        salidaMaxima: 1200, maxUsd: vision.topeDetalleUsd,
      }, Detalle, validarDetalle);
      validarDetalle(detalle);
      for (const a of detalle.aclaraciones.filter(a => a.resuelta)) {
        const original = pendientes.find(c => c.indice === a.indice)!.duda;
        const tramo = primera.tramos.find(t => t.tramoId === original.tramoId)!;
        const tiempos = tramos.get(tramo.tramoId)!;
        if (a.segundo >= tiempos.tIn && a.segundo < tiempos.tOut) {
          if (tramo.evidencia.length >= 6) tramo.evidencia.pop();
          tramo.evidencia.push({ segundo: a.segundo, observacion: a.observacion });
          resueltas.add(a.indice);
        }
      }
    } catch (error) {
      if (error instanceof PresupuestoDeModeloInsuficiente
        || (error instanceof FalloDeModelo && error.detalles?.rechazadoSinGenerar)) detalleOmitido = true;
      if (!(error instanceof GeneracionNoAutorizada) && !(error instanceof FalloDeModelo)) throw error;
    }
  }
  return {
    celdas: primera.celdas,
    contradicciones: primera.contradicciones,
    detalleOmitido,
    lecturaTemporal: {
      version: VERSION_LECTURA_NATIVA,
      tramos: primera.tramos.map(tramo => {
        const medicion = senales.camara.find(c => c.tramoId === tramo.tramoId);
        return { ...tramo, camara: medicion?.movimiento ?? 'incierto' as const, metodoCamara: medicion?.metodo ?? 'Sin muestra local suficiente' };
      }),
      dudas: dudas.filter(({ indice }) => !resueltas.has(indice)).map(({ duda: { tramoId, tIn, tOut, motivo } }) => ({ tramoId, tIn, tOut, motivo })),
    },
  };
}
