/**
 * Fase 9 · Etapas reales del reel para el Productor: análisis (`AnalistaDeReferencias`), dirección
 * (`DirectorCreativoReel`), generación (`ProductorGeneracionReel` con Nano Banana Pro y Magi 2 por API), montaje
 * (`montarReel`) y crítica (`ejecutarBucleDeCritica` con `medir` por FFmpeg, `prepararCriticos` y `reparar`).
 * Recibe los objetos ya construidos (claves y adaptadores los monta el contenedor de la CLI o la web). Nunca se ejecuta
 * en `npm test`: las pruebas usan las etapas simuladas.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, realpath } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, resolve } from 'node:path';
import { adquirirReferenciaLocal, descargarReferencia } from '../../adaptadores/video/descargarReferencia.js';
import { generarHojaComparada, generarPreviewMovil } from '../../adaptadores/video/hojaComparada.js';
import { extraerFotogramas } from '../../adaptadores/video/herramientasReel.js';
import { medirEvidenciaComparada } from '../../adaptadores/video/metricasComparadas.js';
import { BANDA_LIENZO, type PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import type { z } from 'zod';
import { medirMaster, rotulosDesdePaquete } from '../../adaptadores/video/medicionesMaster.js';
import type { Marca } from '../../dominio/modelos.js';
import type { ComandaDeEntrada } from '../../dominio/reel/comanda.js';
import type { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import type { Medidas } from '../../dominio/reel/validadorTecnico.js';
import type { DirectorCreativoReel, EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
import type { ContextoDeEtapa, EntradaDeCritica, EntradaDeDireccion, EtapaDeEntrega, EtapasDelReel } from '../../puertos/EtapasDelReel.js';
import type { LectorDeTexto } from '../../puertos/LectorDeTexto.js';
import type { RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import { activosDeLaComanda, inventarioDeLaComanda } from '../productor/piezasDeComandaReel.js';
import type { AnalistaDeReferencias } from './analistaDeReferencias.js';
import { ejecutarBucleDeCritica } from './arbitroDeReparacion.js';
import { huellaDelLote } from './directorCreativo.js';
import { cotejarDireccion } from './planDeDireccion.js';
import { identidadDeArchivo } from './prepararGeneracion.js';
import type { EntradaCriticoEditorial, EntradaCriticoFidelidad } from './criticosComparados.js';
import type { ModelRouter } from './modelRouter.js';
import type { CosteDeVideo } from '../../dominio/reel/modelosDeVideo.js';
import { montarReel, type DependenciasMontarReel } from './montarReel.js';
import type { ProductorGeneracionReel } from './productorGeneracion.js';

export interface DependenciasEtapasReales {
  router: ModelRouter;
  /** Tope de gasto en modelos del router para el reel: lo que la parada 1 estima para modelos. */
  modelosUsd: number;
  analista: Pick<AnalistaDeReferencias, 'analizar'> & { liberarEnvio?(reelId: string, reservaId: string): Promise<boolean> };
  /** URL de procedencia de una referencia local (si no, `https://local.invalid/referencia/<sha256>.mp4`). */
  urlDeReferencia?: (entrada: ComandaDeEntrada) => string | undefined;
  /**
   * Carpetas de las que puede venir una referencia local (p. ej. `diseno/` y las subidas). Sin ellas solo vale una URL
   * http(s). La referencia se adquiere siempre en la carpeta del reel con las garantías de la descarga de la Fase 4.
   */
  raicesDeReferencia?: readonly string[];
  /** Rótulos medidos de la referencia (0 o al menos 2). */
  rotulosDeReferencia?: (entrada: ComandaDeEntrada) => z.input<typeof RotuloDeReferencia>[];
  director: DirectorCreativoReel;
  marcaDelLocal: (local: string) => Promise<Marca>;
  economico?: boolean;
  generacion: ProductorGeneracionReel;
  /** Tarifa y duración del vídeo si no es Magi 2 (piloto Happy Wan). */
  costeVideo?: CosteDeVideo;
  montaje: DependenciasMontarReel;
  /** Medidas, inspección del contenedor y portada del paquete de entrega (real: `crearEntregaFFmpeg()`). */
  entrega: EtapaDeEntrega;
  critica: {
    /** Lector OCR de los rótulos del máster (medición técnica). */
    lector: LectorDeTexto;
    /**
     * Entradas de los dos críticos para un corte. Por defecto, `prepararCriticosFFmpeg` (mediciones reales de Fase 8:
     * evidencia comparada, hoja comparada, preview móvil y fotogramas del máster).
     */
    prepararCriticos?: (p: { rutaMaster: string; ronda: number; medidas: Medidas; entrada: EntradaDeCritica; contexto: ContextoDeEtapa }) =>
      Promise<{ fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial }>;
    /**
     * Aplica las tareas localizadas del árbitro al paquete de montaje. Sin ella no hay reparación automática: el bucle
     * para en la ronda en curso («reparación automática no disponible») y lo decide la parada 4, sin volver a criticar
     * el mismo corte. La traducción de `AgentTask` a cambios del paquete queda fuera de la Fase 9.
     */
    aplicarTareas?: (paquete: PaqueteDeMontaje, tareas: AgentTask[]) => Promise<PaqueteDeMontaje>;
  };
}

/**
 * La referencia de la comanda, adquirida en `<reel>/referencia/` antes de analizar, con la duración declarada:
 * - URL http(s): `descargarReferencia` (MP4 íntegro, HLS solo con duración declarada, duración igual a la declarada);
 * - archivo local bajo `raicesDeReferencia`: `adquirirReferenciaLocal` (copia propia con las mismas comprobaciones;
 *   sin red). Su procedencia es `urlDeReferencia` o `https://local.invalid/referencia/<sha256>.mp4`, que nunca resuelve.
 * Una copia ya adquirida (misma URL o mismo SHA-256, con la misma duración declarada) se reutiliza.
 */
async function adquirirReferencia(d: DependenciasAnalisis, entrada: ComandaDeEntrada, carpeta: string): Promise<{ url: string; rutaVideo: string }> {
  const { ruta, duracionS } = entrada.referencia;
  await mkdir(carpeta, { recursive: true });
  if (/^https?:\/\//i.test(ruta)) {
    const rutaVideo = join(carpeta, `descargada-${huellaDeTexto(`${ruta}\n${duracionS}`).slice(0, 16)}.mp4`);
    if (!existsSync(rutaVideo)) await descargarReferencia({ url: ruta, rutaSalida: rutaVideo, duracionDeclaradaSegundos: duracionS });
    return { url: ruta, rutaVideo };
  }
  const origen = await realpath(resolve(ruta)).catch(() => undefined);
  if (!origen) throw new Error(`La referencia ${ruta} no existe.`);
  const raices = await Promise.all((d.raicesDeReferencia ?? []).map(r => realpath(resolve(r)).catch(() => undefined)));
  if (!raices.some(r => r !== undefined && dentroDe(r, origen))) {
    throw new Error(`La referencia ${ruta} está fuera de las carpetas permitidas para referencias locales.`);
  }
  const sha256 = createHash('sha256').update(await readFile(origen)).digest('hex');
  // La copia se nombra por contenido y duración declarada: otra duración se vuelve a verificar.
  const rutaVideo = join(carpeta, `local-${huellaDeTexto(`${sha256}\n${duracionS}`).slice(0, 16)}.mp4`);
  if (!existsSync(rutaVideo)) await adquirirReferenciaLocal({ rutaOrigen: origen, rutaSalida: rutaVideo, duracionDeclaradaSegundos: duracionS });
  return { url: d.urlDeReferencia?.(entrada) ?? `https://local.invalid/referencia/${sha256}.mp4`, rutaVideo };
}

const huellaDeTexto = (texto: string) => createHash('sha256').update(texto).digest('hex');
const dentroDe = (raiz: string, ruta: string) => {
  const r = relative(raiz, ruta);
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
};

function presupuestoDe(d: Pick<DependenciasEtapasReales, 'router'>, contexto: ContextoDeEtapa) {
  const comprometidoUsd = contexto.gastoModelosUsd + (contexto.reservasModelosUsd ?? 0);
  return d.router.crearPresupuesto(comprometidoUsd, evento => contexto.registrar(evento));
}

type DependenciasAnalisis = Pick<DependenciasEtapasReales, 'router' | 'raicesDeReferencia' | 'urlDeReferencia' | 'rotulosDeReferencia'>
  & { analista: DependenciasEtapasReales['analista'] & { liberarEnvio?(reelId: string, reservaId: string): Promise<boolean> } };

export function crearEtapaDeAnalisisReel(d: DependenciasAnalisis): EtapasDelReel['analisis'] {
  return {
    async analizar(entrada, contexto) {
      const inicio = performance.now();
      const directorioSalida = join(contexto.carpeta, 'referencia');
      const { url, rutaVideo } = await adquirirReferencia(d, entrada, directorioSalida);
      const resultado = await d.analista.analizar({
        url, rutaVideo, directorioSalida, rotulos: d.rotulosDeReferencia?.(entrada) ?? [],
      }, { reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad, presupuesto: presupuestoDe(d, contexto) });
      if (resultado.analisis?.lecturaTemporal) {
        const evento = { tipo: 'lectura_nativa_finalizada', durationMs: Math.round(performance.now() - inicio) };
        contexto.registrar(evento);
      }
      return resultado;
    },
    ...(d.analista.liberarEnvio ? { liberarEnvio: (reelId: string, reservaId: string) => d.analista.liberarEnvio!(reelId, reservaId) } : {}),
  };
}

type DependenciasDireccion = Pick<DependenciasEtapasReales, 'router' | 'director' | 'marcaDelLocal' | 'economico' | 'costeVideo'>;

export function crearEtapaDeDireccionReel(d: DependenciasDireccion): EtapasDelReel['direccion'] {
  async function entradaDelDirector(e: EntradaDeDireccion, contexto: ContextoDeEtapa): Promise<EntradaDireccionReel> {
    const nota = [e.comanda.nota, ...e.motivosDeRechazo.map(m => `Lote anterior rechazado: ${m}`)].join('\n');
    return {
      reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad,
      brief: { nota, marca: await d.marcaDelLocal(e.comanda.local), activos: Object.keys(activosDeLaComanda(e.comanda)) },
      inventario: inventarioDeLaComanda(e.comanda), referencia: e.analisis, presupuesto: presupuestoDe(d, contexto),
      ...(e.lecturaReferencia ? { lecturaReferencia: e.lecturaReferencia } : {}),
      ...(d.economico ? { economico: true } : {}),
      ...(e.comanda.encargo ? { encargo: e.comanda.encargo } : {}),
      ...(d.costeVideo?.fase ? { faseA: true } : {}),
      carpetaPlanificacion: join(contexto.carpeta, 'planificacion'),
    };
  }

  return {
    async proponerConceptos(entrada, contexto) {
      return d.director.proponerConceptos(await entradaDelDirector(entrada, contexto));
    },
    async cotejarConcepto(entrada, concepto, contexto) {
      try {
        cotejarDireccion(await entradaDelDirector(entrada, contexto), [concepto.titular, concepto.gancho, concepto.prueba, ...concepto.escaletaResumida], concepto.fuenteInventario);
        return [];
      } catch (error) {
        return (error instanceof Error ? error.message : String(error)).split('\n').filter(Boolean);
      }
    },
    async planificar(entrada, lote, eleccion, contexto) {
      // La persona aprobó en la parada 1 este lote con el inventario vigente (la huella de la parada cubre los dos):
      // tras confirmar el inventario o cambiar un plato, el lote se vuelve a firmar para la entrada vigente.
      const e = await entradaDelDirector(entrada, contexto);
      const firma = huellaDelLote(e, lote.conceptos, lote.peticionesAlProductor ?? []);
      return d.director.planificar(e, { ...lote, huellaDelLote: firma }, { ...eleccion, huellaDelLote: firma });
    },
  };
}

export function crearEtapasReales(d: DependenciasEtapasReales): EtapasDelReel {
  return {
    modelosUsd: d.modelosUsd,
    ...(d.costeVideo ? { costeVideo: d.costeVideo } : {}),
    analisis: crearEtapaDeAnalisisReel(d),
    direccion: crearEtapaDeDireccionReel(d),
    generacion: d.generacion,
    montaje: {
      montar: (paquete, { version, salida, raiz, raicesDeSonido }) => montarReel(paquete, { raiz, salida, version, ...(raicesDeSonido ? { raicesDeSonido } : {}) }, d.montaje),
    },
    entrega: d.entrega,
    critica: {
      async criticar(entrada, contexto) {
        let paquete = entrada.paquete;
        return ejecutarBucleDeCritica({
          router: d.router, presupuesto: presupuestoDe(d, contexto),
          autorizarArgon: (encargo, _problema, estimadoUsd) => entrada.autorizarArgon(encargo.taskId, estimadoUsd),
          medir: async (rutaMaster, ronda) => (await medirMaster({
            rutaMaster, rotulos: rotulosDesdePaquete(paquete), lector: d.critica.lector,
            carpetaTrabajo: join(contexto.carpeta, 'critica', `medidas-r${ronda}-${basename(rutaMaster, '.mp4')}`),
          })).medidas,
          prepararCriticos: (rutaMaster, ronda, medidas) =>
            (d.critica.prepararCriticos ?? prepararCriticosFFmpeg)({
              rutaMaster, ronda, medidas, entrada: { ...entrada, paquete, manifiesto: paquete.manifest }, contexto,
            }),
          reparar: repararConAplicador(d.critica.aplicarTareas && (async (p, tareas) => (paquete = await d.critica.aplicarTareas!(p, tareas))), entrada, () => paquete),
        }, {
          reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad,
          rutaMaster: entrada.registro.master.ruta, manifiesto: entrada.manifiesto, contrato: entrada.contrato,
          contextoCreativo: entrada.contextoCreativo,
        });
      },
    },
  };
}


/**
 * `reparar` del bucle real: sin tareas devuelve el mismo corte (sin reparación posible); con tareas y sin aplicador,
 * `null` (el bucle para sin volver a criticar el mismo corte); con aplicador, monta la versión siguiente del máster.
 */
export function repararConAplicador(
  aplicarTareas: ((paquete: PaqueteDeMontaje, tareas: AgentTask[]) => Promise<PaqueteDeMontaje>) | undefined,
  entrada: Pick<EntradaDeCritica, 'reparar'>,
  paqueteVigente: () => PaqueteDeMontaje,
): (tareas: AgentTask[], contexto: { ronda: number; rutaMaster: string }) => Promise<string | null> {
  return async (tareas, { ronda, rutaMaster }) => {
    if (!tareas.length) return rutaMaster;
    if (!aplicarTareas) return null;
    const reparado = await aplicarTareas(paqueteVigente(), tareas);
    return (await entrada.reparar(reparado, { ronda, tareas })).master.ruta;
  };
}

/** Puntos de la hoja comparada por celda: uno (≈ 1,3 s por franja en FFmpeg). */
const PUNTOS_HOJA = [0.5];

/**
 * Entradas reales de los dos críticos para un corte, con las funciones de Fase 8 (como `test/regresion-cocteles.test.ts`):
 * evidencia comparada contra la referencia, hoja comparada, preview móvil a 360 px y un fotograma del máster por tramo.
 * Tramos del máster desde el manifiesto (por el tramo de la referencia de cada plano), bandas desde el paquete. El plan
 * se anota sin desviaciones aceptadas: nada se anula sin una decisión explícita.
 */
export async function prepararCriticosFFmpeg(p: {
  rutaMaster: string; ronda: number; medidas: Medidas; entrada: EntradaDeCritica; contexto: ContextoDeEtapa;
}): Promise<{ fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial }> {
  const { entrada, contexto, rutaMaster, medidas } = p;
  const { analisis, paquete, plan } = entrada;
  const carpeta = join(contexto.carpeta, 'critica', `r${p.ronda}-${basename(rutaMaster, '.mp4')}`);
  await mkdir(join(carpeta, 'fotogramas'), { recursive: true });
  const fps = paquete.manifest.format.fps;
  const segmentos = paquete.manifest.segments;
  const tramoDe = (shotId: string) => plan.planos.find(x => x.contrato.shotId === shotId)?.tramoId;
  const tramos = analisis.tramos.flatMap(t => {
    const del = segmentos.filter(s => tramoDe(s.shotId) === t.id);
    return del.length ? [{ id: t.id, tIn: Math.min(...del.map(s => s.timelineInFrame)) / fps, tOut: Math.max(...del.map(s => s.timelineOutFrame)) / fps }] : [];
  });
  const bandas = paquete.bandas.length ? paquete.bandas.map(b => ({ id: b.bandaId, y: b.y, alto: b.alto })) : [{ id: BANDA_LIENZO, y: 0, alto: 1920 }];
  const segmento = (tramo: string, banda: string) =>
    segmentos.find(s => (s.bandaId ?? BANDA_LIENZO) === banda && tramoDe(s.shotId) === tramo)?.segmentId;
  const rotulos = rotulosDesdePaquete(paquete);
  const referencia = analisis.fuente.rutaLocal;
  const pares = Math.min(bandas.length, analisis.bandas.length);
  const [evidencia, hoja, preview, { fotogramas }] = await Promise.all([
    medirEvidenciaComparada({
      referencia: { ruta: referencia, analisis }, master: { ruta: rutaMaster, tramos, bandas, segmento },
      rotulos: rotulos.flatMap(r => {
        const s = segmentos.find(x => x.segmentId === r.id);
        return [{ id: r.id, texto: r.texto, banda: s?.bandaId ?? BANDA_LIENZO, ...(s ? { segmentId: s.segmentId } : {}), color: r.color,
          region: r.region, frameIn: r.frameIn, frameOut: r.frameOut, fundidoSalidaFrames: r.fundidoSalidaFrames }];
      }),
    }),
    generarHojaComparada({
      rutaReferencia: referencia, rutaMaster, rutaSalida: join(carpeta, 'hoja-comparada.png'), puntos: PUNTOS_HOJA,
      tramos: tramos.map(t => {
        const r = analisis.tramos.find(x => x.id === t.id)!;
        return { id: t.id, referencia: { tIn: r.tIn, tOut: r.tOut }, master: { tIn: t.tIn, tOut: t.tOut } };
      }),
      bandas: bandas.slice(0, pares).map((b, i) => ({
        id: b.id, referencia: { y: analisis.bandas[i]!.y, alto: analisis.bandas[i]!.alto }, master: { y: b.y, alto: b.alto },
      })),
    }),
    generarPreviewMovil({ rutaMaster, rutaSalida: join(carpeta, 'preview-360.mp4'), rutaHoja: join(carpeta, 'preview-360.png') }),
    extraerFotogramas({ rutaVideo: rutaMaster, tiemposSegundos: tramos.map(t => (t.tIn + t.tOut) / 2), directorioSalida: join(carpeta, 'fotogramas') }),
  ]);
  const comun = {
    reelId: contexto.reelId, revisionHash: (await identidadDeArchivo(rutaMaster)).sha256, privacidad: contexto.privacidad,
    assetId: `${contexto.reelId}-v${entrada.registro.version}`, plan: { desviacionesAnotadas: [] }, desviaciones: [],
    hojaComparada: { png: await readFile(hoja.rutaSalida), indice: hoja.celdas }, evidencia, analisisReferencia: analisis,
  };
  return {
    fidelidad: {
      ...comun, inventario: inventarioDeLaComanda(entrada.comanda),
      fotogramasMaster: await Promise.all(fotogramas.map(async f => ({ fotograma: Math.round(f.tiempoSegundos * fps), png: await readFile(f.rutaImagen) }))),
    },
    editorial: { ...comun, previewHoja: await readFile(preview.rutaHoja!), audio: { lufs: medidas.lufs, dbtp: medidas.dbtp } },
  };
}
