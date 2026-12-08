/**
 * Fase 9 · Etapas simuladas del reel para el modo simulado y las pruebas: deterministas, sin red y sin gasto.
 * - Análisis: el análisis real del piloto de cócteles guardado en el repositorio, con el cotejo indicado.
 * - Dirección: tres conceptos y un plan con un plano en vídeo por plato (su foto real como referencia) y un rótulo con
 *   su TypographySpec por cada rótulo de la mezcla. Como un modelo real, cada `planificar` redacta prompts nuevos
 *   («encargo n»): un plano solo se conserva si el Productor lo conserva. Rechaza inventarios sin confirmar.
 * - Generación: el Productor de generación real con los dobles de Nano, Magi y revisor (con contadores).
 * - Montaje: escribe un máster de bytes deterministas por paquete y versión (el doble Magi no devuelve MP4 reales).
 * - Crítica: un resultado fijo del bucle (pase, o parada con petición `gasto` de escalado a Argon si no se autoriza).
 * - Montaje: además, una capa de rótulo de bytes deterministas por texto anclado (como las que conserva el real).
 * - Entrega: la sonda que el montaje simulado dejó junto al máster, sonoridad en rango, contenedor en perfil (o lo
 *   indicado) y portada de bytes deterministas; las primeras `fallarMediciones` mediciones lanzan.
 * - Con `demostracion` (solo el modo simulado del servidor): los brutos Magi, el máster (y su corte limpio y preview) y
 *   la portada son MP4/JPEG reales de demostración (`mediosDeDemostracion.ts`): el máster sigue la línea de tiempo del plan y
 *   su sonda mide el archivo (sin ffprobe, queda sin sonda y el control de entrega es UNVERIFIED).
 */
import { constants } from 'node:fs';
import { copyFile, readFile, mkdir, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ColaMagiFicheros } from '../../ficheros/ColaMagiFicheros.js';
import type { ResultadoDelAnalista } from '../../../aplicacion/reel/analistaDeReferencias.js';
import type { ResultadoBucle } from '../../../aplicacion/reel/arbitroDeReparacion.js';
import type { ResultadoCritico } from '../../../aplicacion/reel/criticosComparados.js';
import type { AnalizadorBruto } from '../../../aplicacion/reel/envioMagi.js';
import { huellaDelPaquete, type SondaDeVideo } from '../../../aplicacion/reel/montarReel.js';
import { identidadDeArchivo } from '../../../aplicacion/reel/prepararGeneracion.js';
import { ProductorGeneracionReel } from '../../../aplicacion/reel/productorGeneracion.js';
import { ShotContract } from '../../../dominio/reel/contratos/plano.js';
import type { PlanDeDireccionReel } from '../../../dominio/reel/contratos/direccion.js';
import { AnalisisDeReferencia } from '../../../dominio/reel/contratos/referencia.js';
import { VisualReviewReport } from '../../../dominio/reel/contratos/revision.js';
import { huella } from '../../../dominio/reel/huella.js';
import type { CosteDeVideo } from '../../../dominio/reel/modelosDeVideo.js';
import { sondearMaster } from '../../video/MontadorFFmpeg.js';
import type { InspeccionDelMaster } from '../../../dominio/reel/entrega.js';
import { RegistroDeMontaje } from '../../../dominio/reel/registroMontaje.js';
import { motivoDeVetoCreativo, type RevisionCreativa } from '../../../dominio/reel/revisionCreativa.js';
import type { AlmacenExpedientesReel } from '../../../puertos/AlmacenExpedientesReel.js';
import type { LoteDeConceptosReel } from '../../../puertos/DirectorCreativo.js';
import type {
  EntradaDeDireccion, EtapaDeAnalisis, EtapaDeCritica, EtapaDeDireccion, EtapaDeEntrega, EtapaDeMontaje, EtapasDelReel,
} from '../../../puertos/EtapasDelReel.js';
import { BANDA_LIENZO } from '../../../dominio/reel/contratos/paqueteMontaje.js';
import type { ConceptoDeReel } from '../../../dominio/reel/contratos/conceptos.js';
import { Marca } from '../../../dominio/modelos.js';
import { aplicarEncargo, aplicarTipografiaDeMarca, cotejarDireccion } from '../../../aplicacion/reel/planDeDireccion.js';
import { activosDeLaComanda } from '../../../aplicacion/productor/piezasDeComandaReel.js';
import { PresupuestoDeModelos } from '../../../aplicacion/reel/presupuestoDeModelos.js';
import { inventarioDeLaComanda } from '../../../aplicacion/productor/piezasDeComandaReel.js';
import type { ContextoDeEtapa } from '../../../puertos/EtapasDelReel.js';
import type { EntradaDireccionReel } from '../../../puertos/DirectorCreativo.js';
import type { TypographySpec } from '../../../dominio/reel/contratos/tipografia.js';
import { GeneradorFotoReelSimulado } from './GeneradorFotoReelSimulado.js';
import type { MediosDeDemostracion } from './mediosDeDemostracion.js';
import { analizadorBrutoSimulado, GeneradorVideoMagiSimulado } from './GeneradorVideoMagiSimulado.js';
import { RevisorVisualReelSimulado } from './RevisorVisualReelSimulado.js';

const RAIZ = fileURLToPath(new URL('../../../../', import.meta.url));
/** Análisis real del pin de cócteles (piloto de la Fase 3), guardado en el repositorio. */
export const ANALISIS_DEL_PILOTO = join(RAIZ, 'diseno/reel/piloto-cocteles/referencia/analisis.json');
/** Análisis ficticio de una referencia gastronómica (alta cocina, 12 s): fixture para probar la lectura sin cócteles. */
export const ANALISIS_GASTRONOMICO_SIMULADO = join(RAIZ, 'diseno/reel/ejemplos/analisis-gastronomico-simulado.json');
/** Platos de los que el piloto de cócteles sabe leer la referencia. */
const PLATOS_DEL_PILOTO = ['old-fashioned', 'espresso-martini', 'clover-club'] as const;

export interface DoblesDelReel {
  foto: GeneradorFotoReelSimulado;
  video: GeneradorVideoMagiSimulado;
  revisor: RevisorVisualReelSimulado;
}

export interface OpcionesEtapasSimuladas {
  almacen: AlmacenExpedientesReel;
  carpetaDatos: string;
  /** Dobles compartidos entre «procesos»: el proveedor externo recuerda sus trabajos. */
  dobles?: DoblesDelReel;
  /** Coste que declara cada fotograma Nano simulado (por defecto 0). */
  costeFotoUsd?: number;
  cotejo?: ResultadoDelAnalista['cotejo']['estado'];
  /** Con `argonUsd`, el árbitro pide escalar a Argon por ese importe y solo pasa si el Productor lo autoriza. */
  critica?: { argonUsd?: number; revisionCreativa?: RevisionCreativa };
  /** El análisis del n-ésimo bruto Magi lanza («muerte» del proceso con el bruto ya cobrado y descargado). */
  morirAlAnalizarBruto?: number;
  rutaAnalisis?: string;
  /**
   * Lectura de la referencia que devuelve `analizar`. Sin ella, automática: «gastronomica» si la comanda tiene encargo o
   * ningún plato es de los cócteles del piloto; si no, «cocteles». `rutaAnalisis`, si se da, manda sobre esto.
   */
  lectura?: 'cocteles' | 'gastronomica';
  /** Planos por plato del Director simulado (por defecto 1). */
  planosPorPlato?: number;
  /** El n-ésimo `planificar` del Director simulado falla (un error del modelo). */
  fallarPlanificar?: number;
  /** Se espera antes de analizar (para probar una etapa larga con el expediente tomado). */
  antesDeAnalizar?: () => Promise<void>;
  /** Platos cuyo plano el Director simulado deja en foto (sin vídeo Magi). */
  enFoto?: readonly string[];
  /** Gasto en modelos que se estima en la parada 1 (simulado: 0). */
  modelosUsd?: number;
  /** Tarifa, control y duración del vídeo si no es Magi 2 (piloto Happy Wan). */
  costeVideo?: CosteDeVideo;
  /** Medidas que el verificador simulado de la entrega devuelve (por defecto, las del montaje y −15 LUFS / −1,5 dBTP). */
  entrega?: {
    sonda?: Partial<SondaDeVideo>; sonoridad?: { integradoLufs: number | null; picoDbtp: number | null };
    inspeccion?: Partial<InspeccionDelMaster>;
    /** Las n primeras mediciones del máster lanzan (ffprobe inestable bajo carga). */
    fallarMediciones?: number;
  };
  ahora?: () => Date;
  /** Medios reales de demostración en lugar de bytes deterministas (modo simulado del servidor, no las pruebas). */
  demostracion?: MediosDeDemostracion;
}

export type AutorizacionVista = { taskId: string; estimadoUsd: number; autorizado: boolean };

export interface EtapasSimuladas extends EtapasDelReel {
  dobles: DoblesDelReel;
  analisis: EtapaDeAnalisis & { llamadas: number };
  direccion: EtapaDeDireccion & { llamadas: { conceptos: number; planificar: number } };
  montaje: EtapaDeMontaje & { llamadas: number };
  critica: EtapaDeCritica & { llamadas: number; autorizaciones: AutorizacionVista[] };
  entrega: EtapaDeEntrega & { llamadas: number };
}

/** Sonda que el montaje simulado deja junto a cada máster (sus bytes no son un MP4 que se pueda sondear). */
const rutaDeSonda = (master: string) => join(dirname(master), `${basename(master, '.mp4')}.sonda.json`);

/**
 * El cotejo del Director real (`cotejarDireccion`): textos del concepto frente a la nota, la marca y el inventario
 * confirmado, y su `fuenteInventario` frente a los elementos del inventario. Lanza con los problemas.
 */
function cotejar(entrada: EntradaDeDireccion, contexto: ContextoDeEtapa, c: ConceptoDeReel): void {
  const { comanda } = entrada;
  const marca = Marca.parse({ slug: 'local-simulado', nombre: comanda.marca ?? comanda.local, ciudad: comanda.local, tonos: ['cercano'] });
  const real: EntradaDireccionReel = {
    reelId: contexto.reelId, revisionHash: contexto.revisionHash, privacidad: contexto.privacidad, brief: { nota: comanda.nota, marca },
    inventario: inventarioDeLaComanda(comanda), referencia: entrada.analisis, presupuesto: new PresupuestoDeModelos(0),
  };
  cotejarDireccion(real, [c.titular, c.gancho, c.prueba, ...c.escaletaResumida], c.fuenteInventario);
}

/** El Director (real o simulado) nunca recibe un inventario sin confirmar. */
function exigirConfirmados(entrada: EntradaDeDireccion): void {
  const sin = entrada.comanda.platos.filter(p => p.inventario.estado !== 'CONFIRMADO').map(p => p.platoId);
  if (sin.length) throw new Error(`Director simulado: inventario sin confirmar (${sin.join(', ')}).`);
}

/** Tipografía de los rótulos del plan simulado: Montserrat, con posición en cada banda de la referencia y en el lienzo. */
function especificacion(ref: AnalisisDeReferencia): TypographySpec {
  return {
    familia: 'Montserrat', archivo: 'montserrat/Montserrat[wght].ttf', ejes: { wght: 700 }, cuerpoPx: 72, color: '#FFFFFF',
    posicionPorBanda: [...ref.bandas.map(b => b.id), BANDA_LIENZO].map(bandaId => ({ bandaId, x: 80, lineaDeBase: 140 })),
    aparicion: { tipo: 'directa' }, salida: { tipo: 'corte' },
  };
}

export function crearEtapasSimuladas(o: OpcionesEtapasSimuladas): EtapasSimuladas {
  const ahora = () => o.ahora?.() ?? new Date();
  const dobles: DoblesDelReel = o.dobles ?? {
    foto: new GeneradorFotoReelSimulado({ costeUsd: o.costeFotoUsd ?? 0 }),
    video: new GeneradorVideoMagiSimulado(o.demostracion ? { bruto: (p) => o.demostracion!.clip(p.fotogramas[0]!.ruta, p.duracion) } : {}),
    revisor: new RevisorVisualReelSimulado(),
  };
  let brutosAnalizados = 0;
  const base = analizadorBrutoSimulado();
  const analizarBruto: AnalizadorBruto = async entrada => {
    brutosAnalizados++;
    if (brutosAnalizados === o.morirAlAnalizarBruto) throw new Error('proceso muerto (simulado) al analizar el bruto');
    return base(entrada);
  };

  const analisis: EtapasSimuladas['analisis'] = {
    llamadas: 0,
    async analizar(entrada) {
      analisis.llamadas++;
      await o.antesDeAnalizar?.();
      const lectura = o.lectura ?? (entrada.encargo || !entrada.platos.some(p => (PLATOS_DEL_PILOTO as readonly string[]).includes(p.platoId))
        ? 'gastronomica' : 'cocteles');
      const ruta = o.rutaAnalisis ?? (lectura === 'gastronomica' ? ANALISIS_GASTRONOMICO_SIMULADO : ANALISIS_DEL_PILOTO);
      const leido = AnalisisDeReferencia.parse(JSON.parse(await readFile(ruta, 'utf8')));
      const hoja = { rutaLocal: leido.fuente.rutaLocal, fotogramas: [], paginas: [] };
      return {
        analisis: leido, hojas: { hoja, hojaDesplazada: hoja }, fichasPorCelda: [],
        cotejo: { estado: o.cotejo ?? 'coincide', contradicciones: [], tramosSinMuestra: [] },
      };
    },
  };

  const direccion: EtapasSimuladas['direccion'] = {
    llamadas: { conceptos: 0, planificar: 0 },
    async proponerConceptos(entrada, contexto) {
      direccion.llamadas.conceptos++;
      exigirConfirmados(entrada);
      const nombres = entrada.comanda.platos.map(p => p.nombre).join(', ');
      const fuenteInventario = entrada.comanda.platos.flatMap(p => p.inventario.elementos.map(e => e.nombre));
      const lectura = entrada.lecturaReferencia;
      const adaptaciones = {
        demostracion: { cambia: 'Adelantar el gesto de servicio a la apertura.', motivo: 'La prueba de servicio se entiende desde el inicio.' },
        contraste: { cambia: 'Encadenar los productos por contraste de color y textura.', motivo: 'Las diferencias se leen en cortes consecutivos.' },
        revelacion: { cambia: 'Reservar un detalle del producto para el remate.', motivo: 'El último encuadre resuelve el gancho de apertura.' },
      };
      const concepto = (id: string, mecanismo: 'demostracion' | 'contraste' | 'revelacion', titular: string, prueba: string) => ({
        id, titular, gancho: `${titular}: ${nombres}.`, mecanismo, prueba, fuenteInventario,
        escaletaResumida: lectura ? [prueba, adaptaciones[mecanismo].cambia] : entrada.comanda.platos.map(p => `${p.nombre} en su banda`),
        ...(lectura ? { conserva: lectura.conservarIds, cambia: [adaptaciones[mecanismo].cambia], porQueCambia: adaptaciones[mecanismo].motivo } : {}),
      });
      const conceptos = [
        concepto('demostracion', 'demostracion', 'Así se sirven', `Cada cóctel se sirve en plano: ${nombres}.`),
        concepto('contraste', 'contraste', 'Tres colores, una barra', `Los tres cócteles juntos muestran su diferencia: ${nombres}.`),
        concepto('revelacion', 'revelacion', 'El último sorbo', `El encuadre descubre cada cóctel al final: ${nombres}.`),
      ] as LoteDeConceptosReel['conceptos'];
      // El mismo cotejo que el Director real aplica a cada concepto que propone.
      for (const c of conceptos) cotejar(entrada, contexto, c);
      return {
        reelId: contexto.reelId, revisionHash: contexto.revisionHash, conceptos, siguientePaso: 'parada_humana',
        huellaDelLote: huella(['lote-simulado', contexto.reelId, conceptos, entrada.motivosDeRechazo]),
      };
    },
    async cotejarConcepto(entrada, concepto, contexto) {
      try {
        cotejar(entrada, contexto, concepto);
        return [];
      } catch (error) {
        return (error instanceof Error ? error.message : String(error)).split('\n').filter(Boolean);
      }
    },
    async planificar(entrada, lote, eleccion, contexto) {
      direccion.llamadas.planificar++;
      exigirConfirmados(entrada);
      if (direccion.llamadas.planificar === o.fallarPlanificar) throw new Error('Director simulado: fallo al planificar (modelo sin respuesta válida).');
      // Como el real: el concepto elegido se coteja con el inventario confirmado vigente antes de planificar.
      const elegido = lote.conceptos.find(c => c.id === eleccion.conceptoId);
      if (elegido) cotejar(entrada, contexto, elegido);
      const encargo = direccion.llamadas.planificar;
      if (eleccion.huellaDelLote !== lote.huellaDelLote || !lote.conceptos.some(c => c.id === eleccion.conceptoId)) {
        throw new Error('La elección debe corresponder al lote exacto de la revisión vigente.');
      }
      const { analisis: ref, comanda } = entrada;
      const porPlato = o.planosPorPlato ?? 1;
      const rotulosMezcla = comanda.mezcla.rotulos;
      const encargoDeReel = comanda.encargo;
      // Con encargo, el Director simulado trae exactamente los planos pedidos (shotId = planoId); sin él, uno o varios por plato.
      const pedidos = encargoDeReel
        ? encargoDeReel.planos.map(p => ({ plato: comanda.platos.find(x => x.platoId === p.platoId)!, shotId: p.planoId, medio: p.medio }))
        : comanda.platos.flatMap(plato => Array.from({ length: porPlato }, (_, k) => ({
          plato, shotId: k === 0 ? plato.platoId : `${plato.platoId}-${k + 1}`, medio: o.enFoto?.includes(plato.platoId) ? 'foto' as const : 'video' as const,
        })));
      const planosBase: PlanDeDireccionReel['planos'] = pedidos
        .map(({ plato, shotId, medio }, i) => {
        const tramo = ref.tramos[i % ref.tramos.length]!;
        const banda = ref.bandas[i % ref.bandas.length]!;
        const elementos = plato.inventario.elementos.map(e => e.nombre);
        const contrato = ShotContract.parse({
          shotId, storyFunction: `Mostrar ${plato.nombre}`, duration: { targetFrames: 150, fps: 25 },
          sourceAssets: [`foto:${plato.platoId}`], subjectIdentity: plato.platoId,
          initialState: `${plato.nombre} servido en la barra`, action: `La cámara se acerca a ${plato.nombre}`, finalState: `${plato.nombre} en primer plano`,
          camera: { size: 'Plano medio', angle: 'Frontal', movement: 'Acercamiento lento' }, lighting: { source: 'Luz de la foto real', mustPreserve: true },
          continuity: [], textSafeArea: 'Tercio superior libre', exclusions: [], acceptanceCriteria: [`Conserva ${plato.nombre} de la foto real`],
          medio,
          movimientoSujeto: { direccion: 'sin_desplazamiento', contacto: 'Sin contacto', salidaCompleta: false, prohibiciones: [] },
          magiEnIngles: {
            sujeto: `The ${plato.nombre} cocktail`, estadoInicial: 'The drink rests on the bar', gestoUnico: 'The camera slowly pushes in',
            agarreMano: 'No hand contact', estadoFinal: 'The drink fills the frame', camara: 'Slow push-in, front view', continuidad: [], prohibiciones: [],
          },
          capas: { fondo: `fondo-${shotId}`, texto: [], sujeto: null },
        });
        return {
          tramoId: tramo.id, bandaId: banda.id, inicioFrame: Math.round(tramo.tIn * 25), elementos, contrato,
          rotulosAlPaso: rotulosMezcla[i] ? [rotulosMezcla[i]!.rotuloId] : [],
          pautaDeLuz: { modo: 'ESTUDIO', lectura: 'Luz de la referencia', pauta: 'Conserva la luz de la foto real' },
          prompts: {
            fotograma: `Fotograma 2K de ${plato.nombre} (${elementos.join(', ')}) fiel a su foto real (encargo ${encargo}).`,
            movimiento: 'Slow push-in on the drink.',
          },
        };
      });
      // Como el compilador real: con encargo, el código fija fotogramas, cámara, fuentes y transiciones.
      const planos = encargoDeReel ? aplicarEncargo(planosBase, encargoDeReel, Object.keys(activosDeLaComanda(comanda))) as PlanDeDireccionReel['planos'] : planosBase;
      return {
        reelId: contexto.reelId, revisionHash: contexto.revisionHash, conceptoId: eleccion.conceptoId, planos, desviaciones: [],
        ...(encargoDeReel ? { montajeCompacto: true as const } : {}),
        rotulos: aplicarTipografiaDeMarca(rotulosMezcla.map(r => ({ id: r.rotuloId, texto: r.texto, spec: especificacion(ref) })), encargoDeReel?.tipografia),
        riesgo: { shotId: (planos.find(p => p.contrato.medio === 'video') ?? planos[0]!).contrato.shotId, motivo: 'Primer plano del reel: marca la continuidad del resto.', duracionSegundos: 4 },
      };
    },
  };

  const generacion = new ProductorGeneracionReel({
    almacen: o.almacen, foto: dobles.foto, revisor: dobles.revisor, video: dobles.video, colaMagi: new ColaMagiFicheros(o.carpetaDatos),
    carpetaDatos: o.carpetaDatos, facturacionGemini: true, analizarBruto, ...(o.ahora ? { ahora: o.ahora } : {}),
  });

  const montaje: EtapasSimuladas['montaje'] = {
    llamadas: 0,
    async montar(paquete, { version, salida }) {
      montaje.llamadas++;
      await mkdir(dirname(salida), { recursive: true });
      await mkdir(salida); // EEXIST si la versión ya existe: nunca se sobrescribe.
      const firma = huellaDelPaquete(paquete);
      // Con demostración: el máster sigue la línea de tiempo del plan. Las bandas pueden solaparse, así que cada tramo dura
      // hasta el siguiente `timelineInFrame` y el último hasta `durationFrames` (el máster mide lo que dice el plan).
      const { durationFrames: fotogramas, fps } = paquete.manifest.format;
      const ordenados = [...paquete.manifest.segments].sort((x, y) => x.timelineInFrame - y.timelineInFrame);
      const tramos = ordenados
        .filter((sg, i) => i === 0 || sg.timelineInFrame > ordenados[i - 1]!.timelineInFrame)
        .map((sg, i, todos) => ({ sg, desde: i === 0 ? 0 : sg.timelineInFrame, hasta: todos[i + 1]?.timelineInFrame ?? fotogramas }));
      const demo = o.demostracion
        ? await Promise.all(tramos.map(async ({ sg, desde, hasta }, i) => {
          const a = paquete.activos[sg.sourceAssetId];
          if (a === undefined) return undefined;
          const segundos = (hasta - desde) / fps;
          if (a.ruta.endsWith('.mp4')) return { ruta: a.ruta, segundos };
          const clip = join(salida, `demo-${i}.mp4`);
          await writeFile(clip, await o.demostracion!.clip(a.ruta, segundos), { flag: 'wx' });
          return { ruta: clip, segundos };
        })).then(l => l.filter((x): x is { ruta: string; segundos: number } => x !== undefined))
        : [];
      const archivo = async (nombre: string) => {
        const ruta = join(salida, `${nombre}-v${version}.mp4`);
        if (o.demostracion && demo.length) {
          if (nombre === 'master') await o.demostracion.master(demo, ruta);
          else await copyFile(join(salida, `master-v${version}.mp4`), ruta, constants.COPYFILE_EXCL);
        } else await writeFile(ruta, `${nombre} simulado ${firma} v${version}\n`, { flag: 'wx' });
        return identidadDeArchivo(ruta);
      };
      const master = await archivo('master');
      // Con MP4 reales la sonda simulada mide el archivo. Si ffprobe falla no se inventa: no hay sonda junto al máster y el
      // control de entrega queda UNVERIFIED. Con bytes deterministas (sin demostración) declara lo que dice el plan.
      const conMp4Real = Boolean(o.demostracion && demo.length);
      const real = conMp4Real ? await sondearMaster(master.ruta).catch(() => undefined) : undefined;
      const sonda = {
        ancho: 1080, alto: 1920, fps, fotogramas: real?.fotogramas ?? fotogramas, duracionSegundos: real?.duracionSegundos ?? fotogramas / fps,
        codecVideo: 'h264', codecAudio: 'aac',
      };
      if (!conMp4Real || real) await writeFile(rutaDeSonda(master.ruta), `${JSON.stringify(sonda)}\n`, { flag: 'wx' });
      await mkdir(join(salida, `capas-v${version}`));
      const capas = [];
      const porCapa = [
        ...paquete.manifest.segments.flatMap(s => s.textoAnclado.map(t => ({ ref: `${s.segmentId}/${t.layerId}`, texto: t.texto, firma: t.typographyRef }))),
        ...paquete.manifest.graphics.map(ref => ({ ref, texto: String(paquete.efectos[ref]?.params.texto ?? ref), firma: huella(paquete.efectos[ref] ?? null) })),
      ];
      for (const { ref, texto, firma: f } of porCapa) {
        const ruta = join(salida, `capas-v${version}`, `${ref.replace(/[^a-zA-Z0-9_-]+/g, '_')}.png`);
        await writeFile(ruta, `capa RGBA simulada ${ref} «${texto}» (${f})\n`, { flag: 'wx' });
        capas.push({ ref, texto, ...(await identidadDeArchivo(ruta)) });
      }
      return RegistroDeMontaje.parse({
        version, timelineId: paquete.manifest.timelineId, paqueteSha256: firma, fecha: ahora().toISOString(),
        corteLimpio: { ...(await archivo('corte-limpio')), sonda }, master: { ...master, sonda, motor: 'ffmpeg' },
        preview: await archivo('preview'), audio: null, efectos: [], rotulos: [], capas,
        editable: { estado: 'sin_editable', motivo: 'Montaje simulado: no hay proyecto editable.' },
        gastoGeneracion: { llamadasNanoBanana: 0, llamadasMagi: 0, usd: 0 }, incidencias: [], cumple: true,
      });
    },
  };

  const critica: EtapasSimuladas['critica'] = {
    llamadas: 0,
    autorizaciones: [],
    async criticar(entrada) {
      critica.llamadas++;
      const corte = entrada.registro.master.ruta;
      const { contextoCreativo } = entrada;
      const elegidos = new Set(contextoCreativo?.lectura?.conservarIds);
      const revisionCreativa = o.critica?.revisionCreativa ?? (contextoCreativo ? {
        fidelidad: { rasgos: [...(contextoCreativo.lectura?.mecanismos ?? []), ...(contextoCreativo.lectura?.recursos ?? [])]
          .filter(r => elegidos.has(r.id)).map(r => ({
            id: r.id, nombre: r.descripcion, estado: 'conservado' as const,
            evidencia: `Lectura simulada: ${r.evidencia.map(i => `${i.tIn}–${i.tOut} s`).join(', ')}.`,
          })) },
        cambios: (contextoCreativo.concepto?.cambia ?? []).map(propuesta => ({
          eje: 'idea' as const, referencia: 'Idea de la referencia.', propuesta, evaluacion: 'mejora' as const,
          valor: contextoCreativo.concepto?.porQueCambia ?? 'Mejora ilustrada por la crítica simulada.',
          verificacion: { estado: 'verificada' as const, fotograma: 0, tiempoS: 0, observacion: 'Observación ficticia del máster simulado.' },
        })),
        similitud: { estado: 'dentro_del_limite' as const, evidencia: ['La crítica simulada representa un corte con planos propios.'] },
      } : undefined);
      const veto = motivoDeVetoCreativo(revisionCreativa);
      const informe = (reviewerRole: 'visual_fidelity' | 'editorial_social') => VisualReviewReport.parse({
        reviewId: `${reviewerRole}:v${entrada.registro.version}`, assetId: `master-v${entrada.registro.version}`, reviewerRole,
        model: 'simulado', verdict: veto ? 'needs_correction' : 'passes', score: 9, issues: [],
        ...(revisionCreativa ? { criterio: 'oficio' } : {}),
        parecidoConReferencia: revisionCreativa ? [] : entrada.analisis.tramos.flatMap(t => entrada.analisis.bandas.map(b => ({
          tramoId: t.id, bandaId: b.id, score: 9, motivo: 'Crítica simulada: parecido conforme.', evidenceRefs: [`${t.id}/${b.id}`],
        }))),
      });
      const resultadoDe = (critico: 'fidelidad' | 'editorial', rol: 'visual_fidelity' | 'editorial_social'): ResultadoCritico => ({
        critica: { critico, puntuaciones: [], incidencias: [] }, informe: informe(rol), desglose: [],
      });
      const comun = {
        ronda: 1, corte, arbitrajes: [], desviacionesAceptadas: [],
        rondas: [{ ronda: 1, criterio: { aprobado: !veto, motivos: veto ? [veto] : [] }, incidencias: [], corte, desviacionesAceptadas: [] }],
        criticas: { fidelidad: resultadoDe('fidelidad', 'visual_fidelity'), editorial: resultadoDe('editorial', 'editorial_social') },
        validacion: { valido: true, fallos: [] },
        ...(revisionCreativa ? { revisionCreativa } : {}),
      };
      if (veto) return {
        ...comun, estado: 'parada_humana', incidencias: [], motivo: veto,
        peticion: { tipo: 'revision_creativa', artefactoRef: `master-v${entrada.registro.version}`, objetivo: veto },
      } satisfies ResultadoBucle;
      const argonUsd = o.critica?.argonUsd;
      if (argonUsd !== undefined) {
        const pedir = async (taskId: string) => {
          const autorizado = await entrada.autorizarArgon(taskId, argonUsd);
          critica.autorizaciones.push({ taskId, estimadoUsd: argonUsd, autorizado });
          return autorizado;
        };
        if (!(await pedir('arbitraje-r1'))) {
          const motivo = `escalado del árbitro a Argon pendiente de autorización (${argonUsd.toFixed(4)} USD estimados): Neon no lo resuelve con reparaciones localizadas`;
          return {
            ...comun, estado: 'parada_humana', incidencias: [], motivo,
            peticion: { tipo: 'gasto', taskId: 'arbitraje-r1', estimadoUsd: argonUsd, objetivo: `Escalar el árbitro a Argon en la ronda 1 del máster v${entrada.registro.version}.` },
          } satisfies ResultadoBucle;
        }
        await pedir('arbitraje-r1'); // un segundo escalado en la misma crítica: la autorización ya se usó
      }
      return { ...comun, estado: 'aprobado' } satisfies ResultadoBucle;
    },
  };

  const entrega: EtapasSimuladas['entrega'] = {
    llamadas: 0,
    nombre: 'simulado',
    verificador: {
      async sondear(ruta) {
        entrega.llamadas++;
        if (entrega.llamadas <= (o.entrega?.fallarMediciones ?? 0)) throw new Error('ffprobe devolvió una salida vacía (simulado)');
        const sonda = JSON.parse(await readFile(rutaDeSonda(ruta), 'utf8')) as SondaDeVideo;
        return { ...sonda, ...o.entrega?.sonda };
      },
      medirSonoridad: async () => o.entrega?.sonoridad ?? { integradoLufs: -15, picoDbtp: -1.5 },
    },
    async inspeccionar(ruta) {
      const { fps } = JSON.parse(await readFile(rutaDeSonda(ruta), 'utf8')) as SondaDeVideo;
      const bytes = (await readFile(ruta)).length;
      return { pixFmt: 'yuv420p', frecuenciaAudioHz: 48_000, faststart: true, fpsReal: fps, bytes, ...o.entrega?.inspeccion };
    },
    async extraerPortada(master, segundo, destino) {
      if (o.demostracion && await o.demostracion.portada(master, segundo, destino).then(() => true, () => false)) return;
      await writeFile(destino, `portada simulada de ${(await identidadDeArchivo(master)).sha256} en ${segundo} s\n`, { flag: 'wx' });
    },
  };

  return { dobles, analisis, direccion, generacion, montaje, critica, entrega, modelosUsd: o.modelosUsd ?? 0, ...(o.costeVideo ? { costeVideo: o.costeVideo } : {}) };
}
