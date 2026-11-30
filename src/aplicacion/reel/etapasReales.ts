/**
 * Fase 9 · Etapas reales del reel para el Productor: análisis (`AnalistaDeReferencias`), dirección
 * (`DirectorCreativoReel`), generación (`ProductorGeneracionReel` con Nano Banana Pro y Magi 2 por API), montaje
 * (`montarReel`) y crítica (`ejecutarBucleDeCritica` con `medir` por FFmpeg, `prepararCriticos` y `reparar`).
 * Recibe los objetos ya construidos (claves y adaptadores los monta el contenedor de la CLI o la web). Nunca se ejecuta
 * en `npm test`: las pruebas usan las etapas simuladas.
 */
import { basename, join } from 'node:path';
import type { z } from 'zod';
import { medirMaster, rotulosDesdePaquete } from '../../adaptadores/video/medicionesMaster.js';
import { Inventario } from '../../dominio/brief.js';
import { huellaDelInventario, normalizarTexto } from '../../dominio/inventario.js';
import type { Marca } from '../../dominio/modelos.js';
import type { ComandaDeEntrada } from '../../dominio/reel/comanda.js';
import type { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import type { PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import type { Medidas } from '../../dominio/reel/validadorTecnico.js';
import type { DirectorCreativoReel, EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
import type { ContextoDeEtapa, EntradaDeCritica, EntradaDeDireccion, EtapasDelReel } from '../../puertos/EtapasDelReel.js';
import type { LectorDeTexto } from '../../puertos/LectorDeTexto.js';
import type { RotuloDeReferencia } from '../../puertos/MetrologiaDeReferencia.js';
import { activosDeLaComanda } from '../productor/piezasDeComandaReel.js';
import type { AnalistaDeReferencias } from './analistaDeReferencias.js';
import { ejecutarBucleDeCritica } from './arbitroDeReparacion.js';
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
    /** Entradas de los dos críticos para un corte (hoja comparada, preview, evidencia, plan anotado…). */
    prepararCriticos: (p: { rutaMaster: string; ronda: number; medidas: Medidas; entrada: EntradaDeCritica; contexto: ContextoDeEtapa }) =>
      Promise<{ fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial }>;
    /**
     * Aplica las tareas localizadas del árbitro al paquete de montaje. Sin ella no hay reparación automática: el
     * bucle vuelve con el mismo corte y la decisión queda para la parada 4.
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
        return d.director.planificar(await entradaDelDirector(entrada, contexto), lote, eleccion);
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
          prepararCriticos: (rutaMaster, ronda, medidas) => d.critica.prepararCriticos({ rutaMaster, ronda, medidas, entrada, contexto }),
          reparar: async (tareas, { ronda, rutaMaster }) => {
            if (!tareas.length || !d.critica.aplicarTareas) return rutaMaster;
            paquete = await d.critica.aplicarTareas(paquete, tareas);
            return (await entrada.reparar(paquete, { ronda, tareas })).master.ruta;
          },
        }, {
          reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad,
          rutaMaster: entrada.registro.master.ruta, manifiesto: entrada.manifiesto, contrato: entrada.contrato,
        });
      },
    },
  };
}
