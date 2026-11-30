/**
 * Fase 9 · Etapas reales del reel para el Productor: análisis (`AnalistaDeReferencias`), dirección
 * (`DirectorCreativoReel`), generación (`ProductorGeneracionReel` con Nano Banana Pro y Magi 2 por API), montaje
 * (`montarReel`) y crítica (`ejecutarBucleDeCritica` con `medir` por FFmpeg, `prepararCriticos` y `reparar`).
 * Recibe los objetos ya construidos (claves y adaptadores los monta el contenedor de la CLI o la web). Nunca se ejecuta
 * en `npm test`: las pruebas usan las etapas simuladas.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { generarHojaComparada, generarPreviewMovil } from '../../adaptadores/video/hojaComparada.js';
import { extraerFotogramas } from '../../adaptadores/video/herramientasReel.js';
import { medirEvidenciaComparada } from '../../adaptadores/video/metricasComparadas.js';
import { BANDA_LIENZO, type PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import type { z } from 'zod';
import { medirMaster, rotulosDesdePaquete } from '../../adaptadores/video/medicionesMaster.js';
import { Inventario } from '../../dominio/brief.js';
import { huellaDelInventario, normalizarTexto } from '../../dominio/inventario.js';
import type { Marca } from '../../dominio/modelos.js';
import type { ComandaDeEntrada } from '../../dominio/reel/comanda.js';
import type { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import type { Medidas } from '../../dominio/reel/validadorTecnico.js';
import type { DirectorCreativoReel, EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
import type { ContextoDeEtapa, EntradaDeCritica, EntradaDeDireccion, EtapasDelReel } from '../../puertos/EtapasDelReel.js';
import type { LectorDeTexto } from '../../puertos/LectorDeTexto.js';
import type { RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import { activosDeLaComanda } from '../productor/piezasDeComandaReel.js';
import type { AnalistaDeReferencias } from './analistaDeReferencias.js';
import { ejecutarBucleDeCritica } from './arbitroDeReparacion.js';
import { huellaDelLote } from './directorCreativo.js';
import { identidadDeArchivo } from './prepararGeneracion.js';
import type { EntradaCriticoEditorial, EntradaCriticoFidelidad } from './criticosComparados.js';
import type { ModelRouter } from './modelRouter.js';
import { montarReel, type DependenciasMontarReel } from './montarReel.js';
import type { ProductorGeneracionReel } from './productorGeneracion.js';

export interface DependenciasEtapasReales {
  router: ModelRouter;
  /** Tope de gasto en modelos del router para el reel: lo que la parada 1 estima para modelos. */
  modelosUsd: number;
  analista: Pick<AnalistaDeReferencias, 'analizar'>;
  /** URL pública de la referencia (el analista la exige). Por defecto, la ruta de la comanda si es http(s). */
  urlDeReferencia?: (entrada: ComandaDeEntrada) => string | undefined;
  /** Rótulos medidos de la referencia (0 o al menos 2). */
  rotulosDeReferencia?: (entrada: ComandaDeEntrada) => z.input<typeof RotuloDeReferencia>[];
  director: DirectorCreativoReel;
  marcaDelLocal: (local: string) => Promise<Marca>;
  economico?: boolean;
  generacion: ProductorGeneracionReel;
  montaje: DependenciasMontarReel;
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

function presupuestoDe(d: DependenciasEtapasReales, contexto: ContextoDeEtapa) {
  return d.router.crearPresupuesto(contexto.gastoModelosUsd, evento => contexto.registrar(evento));
}

/** El Director real trabaja con un inventario confirmado: el de todos los platos de la comanda, sin repetir elementos. */
function inventarioDeLaComanda(comanda: ComandaDeEntrada): Inventario {
  const sinConfirmar = comanda.platos.filter(p => p.inventario.estado !== 'CONFIRMADO').map(p => p.platoId);
  if (sinConfirmar.length) {
    throw new Error(`El Director creativo necesita los inventarios confirmados; faltan: ${sinConfirmar.join(', ')}.`);
  }
  const vistos = new Set<string>();
  const elementos = comanda.platos.flatMap(p => p.inventario.elementos).filter(e => {
    const clave = normalizarTexto(e.nombre);
    if (vistos.has(clave)) return false;
    vistos.add(clave);
    return true;
  });
  const { confirmadoEn, confirmadoPor } = comanda.platos[0]!.inventario;
  return Inventario.parse({ estado: 'CONFIRMADO', elementos, huella: huellaDelInventario(elementos), confirmadoEn, confirmadoPor });
}

export function crearEtapasReales(d: DependenciasEtapasReales): EtapasDelReel {
  async function entradaDelDirector(e: EntradaDeDireccion, contexto: ContextoDeEtapa): Promise<EntradaDireccionReel> {
    const nota = [e.comanda.nota, ...e.motivosDeRechazo.map(m => `Lote anterior rechazado: ${m}`)].join('\n');
    return {
      reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad,
      brief: { nota, marca: await d.marcaDelLocal(e.comanda.local), activos: Object.keys(activosDeLaComanda(e.comanda)) },
      inventario: inventarioDeLaComanda(e.comanda), referencia: e.analisis, presupuesto: presupuestoDe(d, contexto),
      ...(d.economico ? { economico: true } : {}),
    };
  }

  return {
    modelosUsd: d.modelosUsd,
    analisis: {
      async analizar(entrada, contexto) {
        const ruta = entrada.referencia.ruta;
        const url = d.urlDeReferencia?.(entrada) ?? (/^https?:\/\//.test(ruta) ? ruta : undefined);
        if (!url) throw new Error('El análisis real necesita la URL pública de la referencia (urlDeReferencia).');
        return d.analista.analizar({
          url, ...(url === ruta ? {} : { rutaVideo: ruta }), directorioSalida: join(contexto.carpeta, 'referencia'),
          rotulos: d.rotulosDeReferencia?.(entrada) ?? [],
        }, { reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad, presupuesto: presupuestoDe(d, contexto) });
      },
    },
    direccion: {
      async proponerConceptos(entrada, contexto) {
        return d.director.proponerConceptos(await entradaDelDirector(entrada, contexto));
      },
      async planificar(entrada, lote, eleccion, contexto) {
        // La persona aprobó en la parada 1 este lote con el inventario vigente (la huella de la parada cubre los dos):
        // tras confirmar el inventario o cambiar un plato, el lote se vuelve a firmar para la entrada vigente.
        const e = await entradaDelDirector(entrada, contexto);
        const firma = huellaDelLote(e, lote.conceptos, lote.peticionesAlProductor ?? []);
        return d.director.planificar(e, { ...lote, huellaDelLote: firma }, { ...eleccion, huellaDelLote: firma });
      },
    },
    generacion: d.generacion,
    montaje: {
      montar: (paquete, { version, salida, raiz }) => montarReel(paquete, { raiz, salida, version }, d.montaje),
    },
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
            (d.critica.prepararCriticos ?? prepararCriticosFFmpeg)({ rutaMaster, ronda, medidas, entrada, contexto }),
          reparar: repararConAplicador(d.critica.aplicarTareas && (async (p, tareas) => (paquete = await d.critica.aplicarTareas!(p, tareas))), entrada, () => paquete),
        }, {
          reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad,
          rutaMaster: entrada.registro.master.ruta, manifiesto: entrada.manifiesto, contrato: entrada.contrato,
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
