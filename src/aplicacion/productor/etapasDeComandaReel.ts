/**
 * Fase 9 · Etapas de la comanda del reel dentro del Productor: análisis, conceptos (parada 1), plan, generación
 * (paradas 2 y 3, gasto vigilado), montaje, crítica y parada 4, y la entrega (`entregarReel`). Cada etapa trabaja
 * en la sesión de escritura del expediente; la generación abre las suyas (el Productor de generación es otro escritor).
 */
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import {
  CambioDePlato, ErrorDeComanda, aplicarCambioDePlato, aprobacionVigente, caducarPeticion, mostrarParada,
} from '../../dominio/reel/comanda.js';
import { PeticionAlProductor } from '../../dominio/reel/contratos/agentes.js';
import { Sha256 } from '../../dominio/reel/contratos/comun.js';
import { ConceptosDeReel } from '../../dominio/reel/contratos/conceptos.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { PaqueteDeMontaje } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import { magiSinAcceso, videosDeMontaje, type GeneracionDeReel } from '../../dominio/reel/generacion.js';
import { agruparPlanosMagi } from '../../dominio/reel/multitoma.js';
import { huella } from '../../dominio/reel/huella.js';
import { validarConceptoParaLectura } from '../../dominio/reel/lecturaDeReferencia.js';
import { pautaDeTomas } from '../../dominio/reel/pautaDeTomas.js';
import { RegistroDeMontaje } from '../../dominio/reel/registroMontaje.js';
import type { RolDeHerramienta } from '../../dominio/reel/roles.js';
import { puertaDelTimeline, sustituirActivo } from '../../dominio/reel/tableroDeActivos.js';
import { ExpedienteOcupado, type AlmacenExpedientesReel, type SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { ContextoDeEtapa, EntradaDeDireccion, EtapasDelReel } from '../../puertos/EtapasDelReel.js';
import type { Via } from '../post/ganchos.js';
import type { ResultadoBucle } from '../reel/arbitroDeReparacion.js';
import { RespuestaDeReferenciaPendiente } from '../reel/analistaDeReferencias.js';
import { controlarMasterAntesDeAprobar, entregarReel } from '../reel/entregarReel.js';
import { prepararGeneracion } from '../reel/prepararGeneracion.js';
import { huellaDeEntradaFoto, type Conciliacion } from '../reel/productorGeneracion.js';
import { lecturaConfirmada, mostrarLecturaSiPendiente } from './lecturaDeComandaReel.js';
import {
  activosDeLaComanda, construirPaquete, contratoDelMaster, entradaDeBruto, entradaDeFotograma, entradaDeFuente,
  entradaDeGeneracion, entradaDeRotulo, estimadoTandaPendiente, estimarFotogramaUsd, estimarGastoDeComanda, idDeBruto,
  fusionarPlanPorPlato, idDeFotograma, motivoDeAudioNoComercial, platoDelPlano, type BrutoParaMontaje,
} from './piezasDeComandaReel.js';
import {
  deTablero, comoJson, corta, MARGEN_USD, redondear, huellasDe, aplicar, registrarEnTablero, aprobarEnTablero, vigentesDeTipo,
  encolar, bloquear, analisisDe, loteDe, planDe, existe, escribirNuevo, type Estado, type Resultado,
} from './estadoDeComandaReel.js';

/** Lo que las etapas necesitan del Productor: sus etapas inyectadas, el reloj, la carpeta y la sesión. */
export interface TallerDeComanda {
  etapas: EtapasDelReel;
  almacen: AlmacenExpedientesReel;
  ahora: () => string;
  carpetaDe: (reelId: string) => string;
  conAgente: <T>(reelId: string, rol: RolDeHerramienta, accion: string, zona: string, fn: () => Promise<T>) => Promise<T>;
  contexto: (e: Estado, sesion: SesionDeExpedienteReel) => Promise<ContextoDeEtapa>;
  guardar: (e: Estado, sesion: SesionDeExpedienteReel) => Promise<void>;
  conEstado: <T>(reelId: string, fn: (e: Estado, sesion: SesionDeExpedienteReel) => Promise<T>) => Promise<T>;
}

export function crearEtapasDeComanda(t: TallerDeComanda) {
  const { etapas, almacen, ahora, carpetaDe, conAgente, contexto, guardar, conEstado } = t;

  async function etapaDeAnalisis(e: Estado, sesion: SesionDeExpedienteReel): Promise<Resultado> {
    const fecha = ahora();
    let resultado;
    try {
      resultado = await conAgente(e.exp.reelId, 'reference_analyst', 'Analiza la referencia por tramos y bandas', 'analisis',
        async () => etapas.analisis.analizar(e.comanda.entrada, await contexto(e, sesion)));
    } catch (error) {
      if (!(error instanceof RespuestaDeReferenciaPendiente)) throw error;
      const abiertas = (await sesion.reservasDeModelo?.() ?? []).filter(r => r.estado === 'abierta');
      const detalle = abiertas.length
        ? ` Antes de decidir, comprueba en el panel de uso y facturación de Gemini del proyecto si alguna de estas peticiones aparece cobrada: `
          + `${abiertas.map(r => `${r.taskId} (reservada por ${r.estimadoUsd} USD${r.fecha ? ` el ${r.fecha}` : ''})`).join('; ')}. `
          + 'Si aparece, resuelve la reserva como «cobrada» (por el importe que figure, hasta el reservado); si no, como «no cobrada». '
          + 'Mientras no lo decidas, ese importe sigue reservado y cuenta contra el tope.'
        : '';
      e.comanda = { ...e.comanda, paso: 'bloqueado' };
      bloquear(e, {
        motivo: `${error.message}${detalle}`, reanudarEn: 'analisis', reintentable: true,
        ...(abiertas.length ? { reservaIds: abiertas.map(r => r.reservaId) } : {}),
      }, fecha);
      await guardar(e, sesion);
      return 'para';
    }
    const analisis = AnalisisDeReferencia.parse(resultado.analisis);
    const huellaAnalisis = huella(analisis);
    e.prod = { ...e.prod, analisis: { huella: huellaAnalisis, resultado: comoJson(resultado) as never }, insumos: { ...e.prod.insumos, analisis: huellaAnalisis } };
    const ultimo = analisis.tramos.at(-1)!;
    const esperada = e.comanda.entrada.referencia.duracionS;
    const truncada = analisis.fuente.duracion + 0.5 < esperada || ultimo.tOut + 0.5 < analisis.fuente.duracion;
    e.eventos.push({ tipo: 'etapa_terminada', quien: 'analista', registro: 'COTEJO', motivo: `Análisis: cotejo ${resultado.cotejo.estado}${truncada ? ', referencia truncada' : ''}.` } as { tipo: string });
    if (resultado.cotejo.estado === 'coincide' && !truncada) {
      e.comanda = { ...e.comanda, paso: 'direccion' };
      await guardar(e, sesion);
      return 'sigue';
    }
    const motivo = truncada
      ? `La referencia analizada dura ${analisis.fuente.duracion} s y sus tramos llegan a ${ultimo.tOut} s; la comanda dice ${esperada} s: parece truncada.`
      : `El cotejo del análisis da «${resultado.cotejo.estado}» (${resultado.cotejo.contradicciones.length} contradicciones, `
        + `${resultado.cotejo.tramosSinMuestra.length} tramos sin muestra).`;
    const peticion = encolar(e, {
      id: `analisis:${corta(huellaAnalisis)}`, origen: 'orquestacion',
      peticion: { tipo: 'aclaracion', objetivo: motivo, pregunta: '¿Seguimos con este análisis de la referencia o la cambias por otra?' },
    });
    e.comanda = { ...e.comanda, paso: 'bloqueado' };
    bloquear(e, { motivo, peticionId: peticion.id, reanudarEn: 'direccion' }, fecha);
    await guardar(e, sesion);
    return 'para';
  }

  /**
   * Un error del Director (modelo sin respuesta válida, cotejo que falla…) no deja la comanda atascada: queda bloqueada
   * con el motivo y una aclaración en la cola; al responderla se vuelve a intentar (cada fallo, una petición nueva).
   */
  async function conDirector<T>(e: Estado, sesion: SesionDeExpedienteReel, que: string, fn: () => Promise<T>): Promise<T | 'para'> {
    try {
      return await fn();
    } catch (error) {
      if (error instanceof ErrorDeComanda || error instanceof ExpedienteOcupado) throw error;
      const motivo = `El Director no pudo ${que}: ${error instanceof Error ? error.message : String(error)}`;
      const intento = e.comanda.peticiones.filter(p => p.id.startsWith('direccion:')).length + 1;
      const peticion = encolar(e, {
        id: `direccion:${intento}:${corta(huella(motivo))}`, origen: 'orquestacion',
        peticion: { tipo: 'aclaracion', objetivo: motivo.slice(0, 2000), pregunta: '¿Lo intento de nuevo, cambias el plato o rechazas el concepto?' },
      });
      bloquear(e, { motivo, peticionId: peticion.id }, ahora());
      await guardar(e, sesion);
      return 'para';
    }
  }

  const entradaDeDireccion = (e: Estado): EntradaDeDireccion => {
    const comanda = e.comanda.entrada;
    const idDelCotejo = e.prod.analisis && `analisis:${corta(e.prod.analisis.huella)}`;
    const respuesta = e.comanda.peticiones.find(p => p.id === idDelCotejo && p.estado === 'respondida')?.resolucion?.respuesta;
    const analisis = analisisDe(e.prod);
    const notas = [comanda.nota];
    if (respuesta) notas.push(`Revisión humana del análisis de la referencia (prevalece en los puntos que corrige): ${respuesta}`);
    if (pautaDeTomas(analisis) && comanda.mezcla.rotulos.length) {
      notas.push(`Rótulos a situar en la escaleta. Conserva cada identificador y texto: ${JSON.stringify(comanda.mezcla.rotulos.map(({ rotuloId, texto }) => ({ rotuloId, texto })))}`);
    }
    return {
      comanda: { ...comanda, nota: notas.join('\n') }, analisis, motivosDeRechazo: e.prod.motivosDeRechazo,
      lecturaReferencia: lecturaConfirmada(e),
    };
  };
  const inventariosDe = (e: Estado) =>
    e.comanda.entrada.platos.map(p => ({ platoId: p.platoId, nombre: p.nombre, estado: p.inventario.estado, elementos: p.inventario.elementos }));

  /**
   * Parada 1 en tres tiempos: inventario, lectura y lote de conceptos con el gasto estimado.
   */
  async function etapaDeConceptos(e: Estado, sesion: SesionDeExpedienteReel): Promise<Resultado> {
    const fecha = ahora();
    if (e.comanda.entrada.platos.some(p => p.inventario.estado === 'PROPUESTO')) {
      const contenido = comoJson({ fase: 'inventario', inventarios: inventariosDe(e), ...(e.prod.replan ? { replan: e.prod.replan.platos } : {}) });
      aplicar(e, mostrarParada(e.comanda, 'concepto', huellasDe(e), contenido, fecha));
      await guardar(e, sesion);
      return 'para';
    }
    const conservado = loteDe(e.prod);
    if (conservado && e.prod.replan) {
      // Tras un cambio de plato, el lote conservado solo vale si sus conceptos se sostienen con el inventario nuevo
      // (el mismo cotejo que aplica el Director); si no, se descarta (con su replan) y se proponen conceptos nuevos.
      const ctx = await contexto(e, sesion);
      const problemas = await conDirector(e, sesion, 'cotejar el lote conservado', async () => {
        const todos: string[] = [];
        for (const c of conservado.conceptos) todos.push(...(await etapas.direccion.cotejarConcepto(entradaDeDireccion(e), c, ctx)).map(p => `${c.id}: ${p}`));
        return todos;
      });
      if (problemas === 'para') return 'para';
      if (problemas.length) {
        e.eventos.push({
          tipo: 'lote_descartado', quien: 'productor', registro: 'COTEJO',
          motivo: `El lote conservado ya no se sostiene con el inventario confirmado; se proponen conceptos nuevos. ${problemas.join(' ')}`,
        } as { tipo: string });
        e.prod = { ...e.prod, lote: undefined, replan: undefined, insumos: { ...e.prod.insumos, huellaDelLote: null } };
      }
    }
    if (mostrarLecturaSiPendiente(e, fecha)) {
      await guardar(e, sesion);
      return 'para';
    }
    if (!e.prod.lote) {
      const entrada = entradaDeDireccion(e);
      const lote = await conDirector(e, sesion, 'proponer conceptos', () => conAgente(e.exp.reelId, 'strategist', 'Propone tres conceptos', 'direccion', async () => {
        const propuesto = await etapas.direccion.proponerConceptos(entrada, await contexto(e, sesion));
        for (const concepto of ConceptosDeReel.parse({ conceptos: propuesto.conceptos }).conceptos) validarConceptoParaLectura(concepto, entrada.lecturaReferencia);
        return propuesto;
      }));
      if (lote === 'para') return 'para';
      const firma = Sha256.safeParse(lote.huellaDelLote).success ? lote.huellaDelLote : huella(lote);
      const huellaLote = e.prod.insumos.lecturaReferencia ? huella([firma, e.prod.insumos.lecturaReferencia]) : firma;
      e.prod = {
        ...e.prod, lote: { huella: huellaLote, lote: comoJson(lote) as never },
        insumos: { ...e.prod.insumos, huellaDelLote: huellaLote },
      };
      (lote.peticionesAlProductor ?? []).forEach((peticion, i) => {
        encolar(e, { id: `lote:${corta(huellaLote)}:${i}`, origen: 'orquestacion', peticion: PeticionAlProductor.parse(peticion) });
      });
    }
    const gastoEstimado = estimarGastoDeComanda(analisisDe(e.prod), etapas.modelosUsd, etapas.costeVideo, e.comanda.entrada.encargo);
    e.prod = { ...e.prod, gastoEstimado, insumos: { ...e.prod.insumos, gastoEstimadoUsd: gastoEstimado.totalUsd } };
    const lote = loteDe(e.prod)!;
    const replan = e.prod.replan;
    const contenido = comoJson({
      fase: 'conceptos',
      lote: { conceptos: lote.conceptos, huellaDelLote: lote.huellaDelLote, peticionesAlProductor: lote.peticionesAlProductor ?? [] },
      inventarios: inventariosDe(e), gastoEstimado,
      ...(replan ? {
        replan: {
          platos: replan.platos, conceptoId: replan.conceptoId,
          nota: `Con el concepto ${replan.conceptoId} se conservan los planos de los demás platos y se regeneran solo los de `
            + `${replan.platos.join(', ')}. Con otro concepto, o si un plano no se puede atribuir a un plato, se regenera todo `
            + `(hasta ${gastoEstimado.totalUsd} USD estimados).`,
        },
      } : {}),
    });
    aplicar(e, mostrarParada(e.comanda, 'concepto', huellasDe(e), contenido, fecha));
    await guardar(e, sesion);
    return 'para';
  }

  /** Plan de dirección para el concepto aprobado (se rehace si cambia la aprobación de la parada 1). */
  async function asegurarPlan(e: Estado, sesion: SesionDeExpedienteReel): Promise<'listo' | Resultado> {
    const h = huellasDe(e);
    const a1 = aprobacionVigente(e.comanda, 'concepto', h);
    if (!a1?.conceptoId) throw new ErrorDeComanda('FUERA_DE_PASO', 'La generación necesita la parada 1 aprobada con un concepto.');
    if (e.prod.plan && e.prod.plan.aprobacionConcepto === a1.huella && e.prod.plan.conceptoId === a1.conceptoId) return 'listo';
    const lote = loteDe(e.prod);
    if (!lote || !e.prod.lote) throw new ErrorDeComanda('FUERA_DE_PASO', 'No hay lote de conceptos que planificar.');
    const delLote = e.comanda.peticiones.filter(p => p.id.startsWith(`lote:${corta(e.prod.lote!.huella)}:`));
    const pendiente = delLote.find(p => p.estado === 'pendiente');
    if (pendiente) {
      bloquear(e, { motivo: `El Director espera respuesta a: ${pendiente.peticion.objetivo}`, peticionId: pendiente.id }, ahora());
      await guardar(e, sesion);
      return 'para';
    }
    const respuestasAlProductor = delLote.map(p => ({
      peticion: Number(p.id.split(':').at(-1)), respuesta: p.resolucion?.respuesta ?? p.estado,
    }));
    const entrada = entradaDeDireccion(e);
    const eleccion = { conceptoId: a1.conceptoId, revisionHash: e.exp.revisionHash, huellaDelLote: lote.huellaDelLote, via: a1.via, respuestasAlProductor };
    const nuevo = await conDirector(e, sesion, `planificar el concepto ${a1.conceptoId}`, () => conAgente(e.exp.reelId, 'director',
      `Planifica el concepto ${a1.conceptoId}`, 'direccion', async () => etapas.direccion.planificar(entrada, lote, eleccion, await contexto(e, sesion))));
    if (nuevo === 'para') return 'para';
    if (nuevo.revisionHash !== e.exp.revisionHash || nuevo.reelId !== e.exp.reelId) {
      throw new ErrorDeComanda('ETAPA_INCOHERENTE', 'El plan de dirección no corresponde a la revisión vigente del expediente.');
    }
    // Tras un cambio de plato con el mismo concepto: solo cambian los planos de ese plato (no se regenera ni se paga lo demás).
    const replan = e.prod.replan;
    // Solo se fusiona con un plan del mismo lote y del mismo concepto (un id de concepto se puede repetir entre lotes).
    const fusionado = replan && replan.conceptoId === a1.conceptoId && replan.huellaDelLote !== undefined && replan.huellaDelLote === e.prod.lote.huella
      ? fusionarPlanPorPlato(replan.anterior as unknown as PlanDeDireccionReel, nuevo, e.comanda.entrada, new Set(replan.platos)) : undefined;
    if (replan) {
      e.eventos.push({
        tipo: 'plan_tras_cambio_de_plato', quien: 'productor', registro: 'DECISION',
        motivo: fusionado ? `Plan fusionado: se conservan los planos de los demás platos y se toman del plan nuevo los de ${replan.platos.join(', ')}.`
          : 'Regeneración completa: otro concepto o planos que no se pueden atribuir a un plato.',
      } as { tipo: string });
    }
    const plan = fusionado ?? nuevo;
    for (const plano of plan.planos) platoDelPlano(e.comanda.entrada, plano);
    e.prod = { ...e.prod, replan: undefined };
    e.prod = { ...e.prod, plan: { huella: huella(plan), conceptoId: a1.conceptoId, aprobacionConcepto: a1.huella, plan: comoJson(plan) as never } };
    const fecha = ahora();
    for (const [idEnComanda, activo] of Object.entries(activosDeLaComanda(e.comanda.entrada))) {
      const nueva = await entradaDeFuente(activo.platoId, activo.ruta, idEnComanda);
      const anterior = vigentesDeTipo(e.comanda, 'fuente_local').find(a => a.procedencia.fuente === nueva.procedencia.fuente);
      if (anterior && anterior.sha256 !== nueva.sha256) {
        const r = sustituirActivo(e.comanda.tablero, anterior.activoId, nueva, `nueva fuente de ${idEnComanda}`, 'productor', fecha);
        e.comanda = { ...e.comanda, tablero: r.tablero };
        e.eventos.push(...deTablero(r.eventos, 'productor'));
      } else registrarEnTablero(e, nueva, fecha);
    }
    e.eventos.push({ tipo: 'plan_de_direccion', quien: 'productor', registro: 'INFORME', motivo: `Plan del concepto ${a1.conceptoId}: ${plan.planos.length} planos.` } as { tipo: string });
    await guardar(e, sesion);
    return 'sigue';
  }

  type AccionDeGeneracion =
    | { hacer: 'avanzar'; entrada: ReturnType<typeof entradaDeGeneracion>; antes: string }
    | { hacer: 'aprobar'; huella: string; persona: string; via: Via }
    | { hacer: 'conciliar'; huella: string; resolucion: Conciliacion; persona: string };

  /** Comprueba lo autorizado en la parada 1 antes de una etapa con coste; si se supera, pide gasto a la cola. */
  function autorizado(e: Estado, tarea: 'fotogramas' | 'control', estimadoUsd: number, limiteUsd: number, fecha: string): boolean {
    if (estimadoUsd <= limiteUsd + MARGEN_USD) return true;
    const lectura = e.prod.insumos.lecturaReferencia;
    const id = `gasto:${tarea}:${corta(huella([e.prod.plan?.huella ?? null, redondear(estimadoUsd), ...(lectura ? [lectura] : [])]))}`;
    const previa = e.comanda.peticiones.find(p => p.id === id);
    if (previa?.estado === 'autorizada') return true;
    const peticion = encolar(e, {
      id, origen: 'generacion',
      peticion: {
        tipo: 'gasto', taskId: `generacion:${tarea}`, estimadoUsd: redondear(estimadoUsd),
        objetivo: `La generación de ${tarea} estima ${redondear(estimadoUsd)} USD y la parada 1 autorizó ${redondear(limiteUsd)} USD.`,
      },
    });
    // Denegada: no se gasta y la comanda queda parada hasta otro cambio (sin petición pendiente que resolver).
    bloquear(e, peticion.estado === 'pendiente' ? { motivo: peticion.peticion.objetivo, peticionId: id }
      : { motivo: `Gasto de ${tarea} ${peticion.estado}: no se genera por encima de lo autorizado en la parada 1.` }, fecha);
    return false;
  }

  function contenidoFotogramas(e: Estado, gen: GeneracionDeReel, plan: PlanDeDireccionReel) {
    return comoJson({
      solicitud: gen.solicitud?.peticion,
      fotogramas: gen.fotogramas.map(f => {
        const plano = plan.planos.find(p => p.contrato.shotId === f.planoId);
        return {
          planoId: f.planoId, platoId: plano ? platoDelPlano(e.comanda.entrada, plano).platoId : undefined, ruta: f.normalizado.ruta,
          sha256: f.normalizado.sha256, revision: f.revision.final, motivos: f.revision.motivos, prompt: f.prompt, costeUsd: f.costeUsd,
        };
      }),
    });
  }

  function contenidoControl(gen: GeneracionDeReel, estimadoTandaUsd: number, plan: PlanDeDireccionReel) {
    const control = gen.videos.find(v => v.clase === 'control');
    return comoJson({
      control: control && { planoId: control.planoId, estado: control.estado, bruto: control.bruto, revision: control.revision,
        recortes: control.recortes, gasto: control.gasto, prompt: control.parametros.prompt },
      estimadoTandaUsd,
      tanda: agruparPlanosMagi(plan.planos, plan.montajeCompacto).map(g => g[0]!.contrato.shotId)
        .filter(id => !(control?.estado === 'verificado' && control.recortes && control.planoId === id)),
    });
  }

  /** Activos de los fotogramas y del control registrados en el tablero con su procedencia. */
  function registrarGeneracion(e: Estado, gen: GeneracionDeReel, plan: PlanDeDireccionReel, fecha: string): void {
    const platoDe = (planoId: string) => {
      const plano = plan.planos.find(p => p.contrato.shotId === planoId);
      if (!plano) throw new Error(`El plano ${planoId} no está en el plan vigente.`);
      return platoDelPlano(e.comanda.entrada, plano).platoId;
    };
    const fuenteDe = (platoId: string) => vigentesDeTipo(e.comanda, 'fuente_local').filter(a => a.procedencia.platoId === platoId).map(a => a.activoId);
    for (const f of gen.fotogramas) {
      const platoId = platoDe(f.planoId);
      const fuentes = f.fuentesDocumentales
        ? vigentesDeTipo(e.comanda, 'fuente_local').filter(a => f.fuentesDocumentales!.some(fuente => fuente.sha256 === a.sha256)).map(a => a.activoId)
        : fuenteDe(platoId);
      registrarEnTablero(e, entradaDeFotograma(f, platoId, fuentes), fecha);
    }
    for (const v of gen.videos.filter(x => x.estado === 'verificado' && x.bruto)) {
      registrarEnTablero(e, entradaDeBruto(v, platoDe(v.planoId), gen.fotogramas), fecha);
    }
  }

  async function etapaDeGeneracion(reelId: string): Promise<Resultado> {
    const accion = await conEstado<AccionDeGeneracion | Resultado>(reelId, async (e, sesion) => {
      const plan0 = await asegurarPlan(e, sesion);
      if (plan0 !== 'listo') return plan0;
      const fecha = ahora();
      const plan = planDe(e.prod)!;
      const entrada = entradaDeGeneracion(plan, e.comanda.entrada, analisisDe(e.prod), etapas.costeVideo);
      const prep = await prepararGeneracion(entrada);
      const gen = e.exp.generacion;
      const antes = huella(gen ?? null);
      const h = huellasDe(e);
      const a2 = aprobacionVigente(e.comanda, 'fotogramas', h);
      const a3 = aprobacionVigente(e.comanda, 'control_tanda', h);
      const estimado = e.prod.gastoEstimado;

      const avanzarConGasto = (): AccionDeGeneracion | Resultado => {
        // Tras un reinicio pendiente (plan nuevo) las aprobaciones de la generación se vacían: se vuelve a comprobar todo.
        const aprobadas = new Set(gen?.huellaPlan === prep.huellaPlan ? gen.aprobaciones.map(a => a.parada) : []);
        if (!aprobadas.has('fotogramas')) {
          const hechas = new Set(gen?.fotogramas.map(f => f.huellaEntrada) ?? []);
          const pendientes = prep.planos.filter(p => !hechas.has(huellaDeEntradaFoto(p)));
          const nanoUsd = pendientes.reduce((s, p) => s + estimarFotogramaUsd(p.promptFoto, p.referencias.length), 0);
          if (!autorizado(e, 'fotogramas', nanoUsd, estimado?.geminiImagenesUsd ?? 0, fecha)) return 'para';
        } else if (prep.videos.length && !aprobadas.has('control')) {
          const conservado = gen?.videos.some(v => v.clase === 'control' && v.estado !== 'cotizado');
          const controlUsd = conservado ? 0 : (etapas.costeVideo?.controlS ?? 4) * (estimado?.tarifas.magiUsdPorSegundo ?? 0);
          if (!autorizado(e, 'control', controlUsd, estimado?.higgsfieldControlUsd ?? 0, fecha)) return 'para';
        }
        return { hacer: 'avanzar', entrada, antes };
      };

      if (!gen || gen.huellaPlan !== prep.huellaPlan) {
        const r = avanzarConGasto();
        if (r === 'para') await guardar(e, sesion);
        return r;
      }
      registrarGeneracion(e, gen, plan, fecha);
      const solicitud = gen.solicitud;
      if (solicitud?.parada === 'conciliacion') {
        const id = `generacion:conciliacion:${corta(solicitud.huella)}`;
        const peticion = encolar(e, { id, origen: 'generacion', peticion: solicitud.peticion });
        if (peticion.estado !== 'pendiente') {
          const indicada = e.prod.conciliacion?.peticionId === id ? e.prod.conciliacion.resolucion as unknown as Conciliacion : undefined;
          const resolucion = indicada ?? (solicitud.objeto?.tipo === 'foto' && peticion.estado === 'autorizada' ? { regenerarFotograma: true as const } : undefined);
          if (resolucion) return { hacer: 'conciliar', huella: solicitud.huella, resolucion, persona: peticion.resolucion!.persona };
        }
        bloquear(e, { motivo: peticion.estado === 'pendiente' ? solicitud.peticion.objetivo : `Falta indicar cómo conciliar: ${solicitud.peticion.objetivo}`, ...(peticion.estado === 'pendiente' ? { peticionId: id } : {}) }, fecha);
        await guardar(e, sesion);
        return 'para';
      }
      if (solicitud?.parada === 'fotogramas') {
        e.prod = { ...e.prod, insumos: { ...e.prod.insumos, solicitudFotogramas: solicitud.huella, shaFotogramas: gen.fotogramas.map(f => f.normalizado.sha256) } };
        const vigente = aprobacionVigente(e.comanda, 'fotogramas', huellasDe(e));
        if (vigente) {
          await guardar(e, sesion);
          return { hacer: 'aprobar', huella: solicitud.huella, persona: vigente.persona, via: vigente.via };
        }
        aplicar(e, mostrarParada(e.comanda, 'fotogramas', huellasDe(e), contenidoFotogramas(e, gen, plan), fecha));
        await guardar(e, sesion);
        return 'para';
      }
      if (solicitud?.parada === 'control') {
        const estimadoTandaUsd = estimadoTandaPendiente(plan, gen.videos, etapas.costeVideo);
        e.prod = { ...e.prod, insumos: { ...e.prod.insumos, solicitudControl: solicitud.huella, estimadoTandaUsd } };
        const vigente = aprobacionVigente(e.comanda, 'control_tanda', huellasDe(e));
        if (vigente) {
          await guardar(e, sesion);
          return { hacer: 'aprobar', huella: solicitud.huella, persona: vigente.persona, via: vigente.via };
        }
        aplicar(e, mostrarParada(e.comanda, 'control_tanda', huellasDe(e), contenidoControl(gen, estimadoTandaUsd, plan), fecha));
        await guardar(e, sesion);
        return 'para';
      }
      if (solicitud?.parada === 'tanda' && solicitud.peticion.tipo === 'gasto') {
        const pedido = solicitud.peticion.estimadoUsd;
        const aprobado = e.prod.insumos.estimadoTandaUsd ?? 0;
        if (a3 && pedido <= aprobado + MARGEN_USD) {
          e.eventos.push({
            tipo: 'tanda_aprobada_por_parada', quien: 'productor', registro: 'CONFIRMACION', persona: a3.persona, via: a3.via,
            motivo: `Tanda Magi aprobada con la aprobación vigente de la parada 3 de ${a3.persona} (${a3.via}): ${pedido} USD ≤ ${aprobado} USD`
              + (pedido === 0 ? ' (sin gasto nuevo: no se crea otra parada).' : '.'),
          } as { tipo: string });
          await guardar(e, sesion);
          return { hacer: 'aprobar', huella: solicitud.huella, persona: a3.persona, via: a3.via };
        }
        // La tanda pide más de lo que se aprobó (o la parada 3 caducó): la parada 3 vuelve a quedar pendiente con la cifra nueva.
        e.prod = { ...e.prod, insumos: { ...e.prod.insumos, estimadoTandaUsd: pedido } };
        aplicar(e, mostrarParada(e.comanda, 'control_tanda', huellasDe(e), contenidoControl(gen, pedido, plan), fecha));
        await guardar(e, sesion);
        return 'para';
      }
      if (gen.estado === 'bloqueado') {
        const id = `generacion:bloqueo:${corta(huella(gen.motivo ?? ''))}`;
        const recuperable = prep.montajeCompacto && !gen.videos.length
          && gen.motivo?.startsWith('Fotogramas descartados por la comprobación de salida:')
          && prep.planos.some(p => p.contrato.medio === 'foto'
            && gen.fotogramas.some(f => f.planoId === p.planoId && f.revision.final === 'DESCARTA'));
        if ((recuperable || gen.videos.some(magiSinAcceso)) && e.comanda.peticiones.some(p => p.id === id && p.estado === 'respondida')) {
          e.prod = { ...e.prod, bloqueo: undefined };
          await guardar(e, sesion);
          return avanzarConGasto();
        }
        const peticion = encolar(e, {
          id, origen: 'generacion',
          peticion: { tipo: 'aclaracion', objetivo: `La generación se detuvo: ${gen.motivo ?? 'sin motivo'}`, pregunta: '¿Cambias el plato afectado o cómo seguimos?' },
        });
        bloquear(e, { motivo: `La generación está bloqueada: ${gen.motivo ?? 'sin motivo'}. Cambia el plato afectado para regenerarlo.`, ...(peticion.estado === 'pendiente' ? { peticionId: id } : {}) }, fecha);
        await guardar(e, sesion);
        return 'para';
      }
      if (gen.estado === 'completo') {
        // Generación terminada: las paradas 2 y 3 caducadas (p. ej. tras otro cambio) se vuelven a enseñar sin generar nada.
        if (!a2) {
          e.prod = { ...e.prod, insumos: { ...e.prod.insumos, shaFotogramas: gen.fotogramas.map(f => f.normalizado.sha256) } };
          aplicar(e, mostrarParada(e.comanda, 'fotogramas', huellasDe(e), contenidoFotogramas(e, gen, plan), fecha));
          await guardar(e, sesion);
          return 'para';
        }
        if (!a3) {
          const estimadoTandaUsd = estimadoTandaPendiente(plan, gen.videos, etapas.costeVideo);
          e.prod = { ...e.prod, insumos: { ...e.prod.insumos, estimadoTandaUsd } };
          aplicar(e, mostrarParada(e.comanda, 'control_tanda', huellasDe(e), contenidoControl(gen, estimadoTandaUsd, plan), fecha));
          await guardar(e, sesion);
          return 'para';
        }
        const tanda = videosDeMontaje(gen.videos);
        aprobarEnTablero(e, tanda.map(idDeBruto), a3, h.control_tanda);
        e.prod = { ...e.prod, insumos: { ...e.prod.insumos, shaBrutos: tanda.map(v => v.bruto!.sha256) } };
        e.comanda = { ...e.comanda, paso: 'montaje' };
        e.eventos.push({ tipo: 'etapa_terminada', quien: 'generador', registro: 'INFORME', motivo: `Generación completa: ${gen.fotogramas.length} fotogramas y ${tanda.length} brutos verificados.` } as { tipo: string });
        await guardar(e, sesion);
        return 'sigue';
      }
      const r = avanzarConGasto();
      await guardar(e, sesion);
      return r;
    });
    if (accion === 'sigue' || accion === 'para') return accion;
    const g = etapas.generacion;
    if (accion.hacer === 'aprobar') {
      await g.aprobar(reelId, accion.huella, accion.persona, accion.via);
      return 'sigue';
    }
    if (accion.hacer === 'conciliar') {
      await g.conciliar(reelId, accion.huella, accion.resolucion, accion.persona);
      return 'sigue';
    }
    try {
      await conAgente(reelId, 'image_operator', 'Genera fotogramas Nano y vídeos Magi', 'generacion', () => g.avanzar(accion.entrada));
      // Sin cambios (p. ej. un Magi aún pendiente en el proveedor): se vuelve más tarde.
      return huella((await almacen.leer(reelId)).generacion ?? null) === accion.antes ? 'para' : 'sigue';
    } catch (error) {
      if (!(error instanceof ErrorDeComanda) || error.codigo !== 'MAGI_EN_CURSO') throw error;
      await conEstado(reelId, async (e, sesion) => {
        bloquear(e, { motivo: error.message }, ahora());
        await guardar(e, sesion);
      });
      return 'para';
    }
  }

  function siguienteVersion(e: Estado, carpeta: string): Promise<number> {
    const registradas = Math.max(0, ...(e.exp.montajes ?? []).map(m => m.version));
    const buscar = async (v: number): Promise<number> => (await existe(join(carpeta, `v${v}`)) ? buscar(v + 1) : v);
    return buscar(registradas + 1);
  }

  async function montarVersion(e: Estado, sesion: SesionDeExpedienteReel, paquete: PaqueteDeMontaje, version: number): Promise<RegistroDeMontaje> {
    const carpeta = join(carpetaDe(e.exp.reelId), 'montaje');
    const ctx = await contexto(e, sesion);
    const registro = await conAgente(e.exp.reelId, 'editor', `Monta la versión ${version} del máster`, 'montaje',
      () => etapas.montaje.montar(paquete, { version, salida: join(carpeta, `v${version}`), raiz: carpetaDe(e.exp.reelId), raicesDeSonido: [resolve(carpetaDe(e.exp.reelId), '..', '..')] }, ctx));
    const r = RegistroDeMontaje.parse(registro);
    e.exp = { ...e.exp, montajes: [...(e.exp.montajes ?? []), r] };
    e.eventos.push({ tipo: 'montaje', quien: 'codigo', registro: 'INFORME', version, cumple: r.cumple, motivo: `Máster v${version}${r.cumple ? '' : `: ${r.incidencias.join(' · ')}`}.` } as { tipo: string });
    return r;
  }

  async function etapaDeMontaje(e: Estado, sesion: SesionDeExpedienteReel): Promise<Resultado> {
    const fecha = ahora();
    const h = huellasDe(e);
    // Regla 7: además de la puerta del timeline, las aprobaciones de las que salen los activos deben seguir vigentes.
    if (!aprobacionVigente(e.comanda, 'fotogramas', h) || !aprobacionVigente(e.comanda, 'control_tanda', h)) {
      throw new ErrorDeComanda('FUERA_DE_PASO', 'El montaje necesita vigentes las paradas de fotogramas y de control y tanda.');
    }
    // §12.2: una pista sin licencia comercial verificada no entra en la ruta comercial (nunca «si» por defecto).
    const audioNoComercial = motivoDeAudioNoComercial(e.comanda.mezcla.audio)
      ?? (e.comanda.entrada.encargo?.sonido ?? []).map(t => (e.comanda.mezcla.pistas ?? []).find(p => p.pistaId === t.pistaId))
        .map(p => motivoDeAudioNoComercial(p ?? null)).find(Boolean)
      ?? (e.comanda.entrada.encargo?.sonido ?? []).filter(t => !(e.comanda.mezcla.pistas ?? []).some(p => p.pistaId === t.pistaId) && e.comanda.mezcla.audio?.pistaId !== t.pistaId)
        .map(t => `La pista ${t.pistaId} del encargo no está en la mezcla.`)[0];
    if (audioNoComercial) {
      const peticion = encolar(e, {
        id: `mezcla:audio:${corta(huella(e.comanda.mezcla.audio))}`, origen: 'orquestacion',
        peticion: { tipo: 'aclaracion', objetivo: audioNoComercial, pregunta: 'Indica la licencia de la pista con uso comercial, o quítala de la mezcla.' },
      });
      bloquear(e, { motivo: audioNoComercial, parada: 'master', ...(peticion.estado === 'pendiente' ? { peticionId: peticion.id } : {}) }, fecha);
      await guardar(e, sesion);
      return 'para';
    }
    const gen = e.exp.generacion;
    const plan = planDe(e.prod)!;
    const videos = videosDeMontaje(gen?.videos ?? []).filter(v => v.estado === 'verificado' && v.bruto);
    const activos: BrutoParaMontaje[] = [];
    for (const plano of plan.planos) {
      const id = plano.contrato.shotId;
      const bruto = videos.find(v => v.recortes ? v.recortes.some(r => r.planoId === id) : v.planoId === id);
      const fotograma = gen?.fotogramas.find(f => f.planoId === id);
      if (bruto) activos.push({ planoId: id, activoId: idDeBruto(bruto), ruta: bruto.bruto!.ruta, sha256: bruto.bruto!.sha256, origen: 'magi',
        recorte: bruto.recortes?.find(r => r.planoId === id) });
      else if (plano.contrato.medio === 'foto' && fotograma) {
        activos.push({ planoId: id, activoId: idDeFotograma(fotograma), ruta: fotograma.normalizado.ruta, sha256: fotograma.normalizado.sha256,
          origen: fotograma.fuentesDocumentales ? 'local' : 'nano' });
      }
    }
    if (activos.length !== plan.planos.length) {
      bloquear(e, { motivo: 'Faltan brutos o fotogramas aprobados del plan de montaje.' }, fecha);
      await guardar(e, sesion);
      return 'para';
    }
    const carpeta = join(carpetaDe(e.exp.reelId), 'montaje');
    const version = await siguienteVersion(e, carpeta);
    const { paquete, sinAnclar } = construirPaquete({ plan, comanda: e.comanda, analisis: analisisDe(e.prod), activos, version });
    if (sinAnclar.length) {
      bloquear(e, {
        motivo: `Rótulos de la mezcla sin anclar en el máster: ${sinAnclar.map(r => r.motivo).join(' · ')}.`, parada: 'master',
        rotulosSinAnclar: sinAnclar.map(({ rotuloId, motivo, planosPosibles }) => ({ rotuloId, motivo, planosPosibles })),
      }, fecha);
      await guardar(e, sesion);
      return 'para';
    }
    const puerta = puertaDelTimeline(e.comanda.tablero, paquete.manifest);
    if (!puerta.ok) {
      bloquear(e, { motivo: `Puerta del timeline: ${puerta.incidencias.map(i => `${i.segmentId} (${i.activoId}): ${i.motivo}`).join(' · ')}` }, fecha);
      await guardar(e, sesion);
      return 'para';
    }
    const archivo = await escribirNuevo(join(carpeta, `paquete-v${version}.json`), paquete);
    const registro = await montarVersion(e, sesion, paquete, version);
    e.comanda = { ...e.comanda, master: { ruta: registro.master.ruta, sha256: registro.master.sha256 }, versionMaster: version };
    // Las peticiones de Argon de másteres anteriores que nadie usó dejan de valer con el máster nuevo.
    for (const p of e.comanda.peticiones) {
      const deArgon = p.origen === 'critica' && p.peticion.tipo === 'gasto';
      if (deArgon && (p.estado === 'pendiente' || (p.estado === 'autorizada' && !e.prod.peticionesUsadas.includes(p.id)))) {
        aplicar(e, caducarPeticion(e.comanda, p.id, `máster v${version} nuevo: la petición era para un máster anterior`, fecha));
      }
    }
    e.prod = {
      ...e.prod, montaje: { version, paquete: archivo }, argonPendiente: undefined,
      insumos: { ...e.prod.insumos, shaMaster: registro.master.sha256, huellaInforme: null },
    };
    await guardar(e, sesion);
    return 'sigue';
  }

  async function etapaDeCritica(e: Estado, sesion: SesionDeExpedienteReel): Promise<Resultado> {
    const fecha = ahora();
    const montaje = e.prod.montaje;
    const registro = e.exp.montajes?.find(m => m.version === montaje?.version);
    if (!montaje || !registro) throw new ErrorDeComanda('FUERA_DE_PASO', 'La crítica necesita un montaje vigente.');
    const paquete = PaqueteDeMontaje.parse(JSON.parse(await readFile(montaje.paquete.ruta, 'utf8')));
    const reparaciones: RegistroDeMontaje[] = [];
    const paquetes = new Map([[montaje.version, montaje.paquete]]);
    const usadas = new Set(e.prod.peticionesUsadas);
    const plan = planDe(e.prod)!;
    const analisis = analisisDe(e.prod);
    const lectura = lecturaConfirmada(e);
    const concepto = loteDe(e.prod)?.conceptos.find(c => c.id === e.comanda.paradas.concepto.aprobacion?.conceptoId);
    const carpeta = join(carpetaDe(e.exp.reelId), 'montaje');
    const resultado: ResultadoBucle = await conAgente(e.exp.reelId, 'visual_fidelity', `Critica el máster v${montaje.version}`, 'critica', async () =>
      etapas.critica.criticar({
        comanda: e.comanda.entrada, paquete, manifiesto: paquete.manifest, registro, contrato: contratoDelMaster(e.comanda.entrada),
        analisis, plan, contextoCreativo: {
          ...(lectura ? { lectura } : {}), ...(concepto ? { concepto } : {}), shaReferencia: analisis.fuente.sha256,
        },
        // Solo la petición que paró esta crítica (por id de la cola), para este máster, autorizada y sin usar; el uso se
        // guarda antes de que el router llame a Argon (si el proceso muere después, no se vuelve a conceder).
        autorizarArgon: async (taskId, estimadoUsd) => {
          const nombrada = e.prod.argonPendiente;
          const p = nombrada?.version === montaje.version ? e.comanda.peticiones.find(x => x.id === nombrada.peticionId) : undefined;
          if (!p || p.estado !== 'autorizada' || usadas.has(p.id) || p.peticion.tipo !== 'gasto' || p.peticion.taskId !== taskId
            || estimadoUsd > p.peticion.estimadoUsd + MARGEN_USD) return false;
          usadas.add(p.id);
          e.prod = { ...e.prod, peticionesUsadas: [...usadas] };
          await guardar(e, sesion);
          return true;
        },
        reparar: async (reparado, { ronda, tareas }) => {
          const version = await siguienteVersion(e, carpeta);
          const valido = PaqueteDeMontaje.parse(reparado);
          paquetes.set(version, await escribirNuevo(join(carpeta, `paquete-v${version}.json`), valido));
          const r = await montarVersion(e, sesion, valido, version);
          e.eventos.push({
            tipo: 'reparacion_localizada', quien: 'codigo', registro: 'DECISION', ronda, version,
            motivo: `Reparación localizada de la ronda ${ronda} (${tareas.map(t => t.taskId).join(', ') || 'sin tareas'}): máster v${version}.`,
          } as { tipo: string });
          reparaciones.push(r);
          return r;
        },
      }, await contexto(e, sesion)));
    e.prod = { ...e.prod, peticionesUsadas: [...usadas] };
    // Peticiones de escalado que quedaron dentro de rondas con tareas: a la cola, sin detener nada.
    for (const a of resultado.arbitrajes) {
      if (!a.peticionEscalado) continue;
      encolar(e, { id: `critica:${a.peticionEscalado.taskId ?? 'arbitraje'}:${corta(huella([montaje.version, a.peticionEscalado]))}`, origen: 'critica', peticion: a.peticionEscalado });
    }
    if (resultado.estado === 'parada_humana' && resultado.peticion.tipo !== 'revision_creativa') {
      const id = `critica:${resultado.peticion.taskId ?? resultado.peticion.tipo}:${corta(huella([montaje.version, resultado.peticion]))}`;
      const peticion = encolar(e, { id, origen: 'critica', peticion: resultado.peticion });
      if (peticion.estado === 'pendiente') {
        if (resultado.peticion.tipo === 'gasto') e.prod = { ...e.prod, argonPendiente: { peticionId: peticion.id, version: montaje.version } };
        bloquear(e, { motivo: resultado.motivo, peticionId: peticion.id }, fecha);
        await guardar(e, sesion);
        return 'para';
      }
      // Ya resuelta (p. ej. Argon denegado): el bucle no puede seguir; la parada 4 enseña el corte con su motivo.
    }
    const final = [registro, ...reparaciones].find(r => r.master.ruta === resultado.corte);
    if (!final) throw new ErrorDeComanda('ETAPA_INCOHERENTE', `La crítica devolvió un corte que el Productor no montó: ${resultado.corte}.`);
    const informe = await escribirNuevo(join(carpetaDe(e.exp.reelId), 'critica', `informe-v${final.version}-${corta(huella(comoJson(resultado)))}.json`), comoJson({
      version: final.version, master: final.master, estado: resultado.estado, rondas: resultado.ronda, desviacionesAceptadas: resultado.desviacionesAceptadas,
      informes: { fidelidad: resultado.criticas?.fidelidad.informe ?? null, editorial: resultado.criticas?.editorial.informe ?? null },
      validador: resultado.validacion ?? null,
      ...(resultado.revisionCreativa ? { revisionCreativa: resultado.revisionCreativa } : {}),
      ...(resultado.estado === 'parada_humana' ? { motivo: resultado.motivo, incidencias: resultado.incidencias, peticion: resultado.peticion } : {}),
    }));
    // Capas de rótulo de esta versión en el tablero, con el SHA-256 del PNG que compuso el montaje (la de la versión
    // anterior queda sustituida, nunca en silencio). Si la capa compuesta es idéntica a la vigente, se conserva esa.
    for (const rotulo of e.comanda.mezcla.rotulos) {
      const compuesta = final.capas?.find(c => c.ref.endsWith(`/rotulo-${rotulo.rotuloId}`));
      const conCapa = compuesta && entradaDeRotulo(rotulo, final.version, compuesta);
      const yaEsta = conCapa && e.comanda.tablero.activos.find(a => a.sha256 === conCapa.sha256);
      if (yaEsta && !yaEsta.obsoleto && yaEsta.procedencia.fuente === conCapa.procedencia.fuente) continue;
      // Un PNG idéntico a una capa ya obsoleta no puede repetir su SHA-256 en el tablero: consta por su definición.
      const nueva = conCapa && !yaEsta ? conCapa : entradaDeRotulo(rotulo, final.version);
      if (e.comanda.tablero.activos.some(a => a.activoId === nueva.activoId)) continue;
      const anterior = vigentesDeTipo(e.comanda, 'rotulo').find(a => a.procedencia.fuente === nueva.procedencia.fuente);
      if (anterior) {
        const r = sustituirActivo(e.comanda.tablero, anterior.activoId, nueva, `máster v${final.version}`, 'productor', fecha);
        e.comanda = { ...e.comanda, tablero: r.tablero };
        e.eventos.push(...deTablero(r.eventos, 'productor'));
      } else registrarEnTablero(e, nueva, fecha);
    }
    e.comanda = {
      ...e.comanda, master: { ruta: final.master.ruta, sha256: final.master.sha256 }, versionMaster: final.version,
      informeCriticos: informe, desviacionesAceptadas: resultado.desviacionesAceptadas,
    };
    e.prod = {
      ...e.prod, montaje: { version: final.version, paquete: paquetes.get(final.version) ?? montaje.paquete },
      insumos: { ...e.prod.insumos, shaMaster: final.master.sha256, huellaInforme: informe.sha256 },
    };
    e.eventos.push({ tipo: 'etapa_terminada', quien: 'critico', registro: 'INFORME', motivo: `Crítica del máster v${final.version}: ${resultado.estado} en ${resultado.ronda} ronda(s).` } as { tipo: string });
    await guardar(e, sesion);
    return 'sigue';
  }

  async function mostrarMaster(e: Estado, sesion: SesionDeExpedienteReel): Promise<Resultado> {
    // El control de entrega (duración, formato, sonoridad…) va antes de la aprobación: un máster que no lo supera no llega a la parada 4.
    const paquete = e.prod.montaje?.paquete;
    const manifiesto = paquete && await readFile(resolve(carpetaDe(e.exp.reelId), paquete.ruta), 'utf8').then(t => PaqueteDeMontaje.parse(JSON.parse(t)).manifest, () => undefined);
    if (!manifiesto || !e.comanda.master) {
      bloquear(e, { motivo: 'El máster no se puede controlar antes de aprobarlo: no se pudo leer el paquete de montaje o falta el máster.', reintentable: true as const }, ahora());
      await guardar(e, sesion);
      return 'para';
    }
    const control = await controlarMasterAntesDeAprobar(resolve(carpetaDe(e.exp.reelId), e.comanda.master.ruta), manifiesto.format.durationFrames / manifiesto.format.fps, etapas.entrega);
    if (!control.valido) {
      const motivos = [...control.fallos, ...control.pendientes];
      const criterios = [
        ...control.criterios.filter(c => c.estado === 'FAIL'), ...control.criterios.filter(c => c.estado === 'UNVERIFIED'),
      ].map((c, i) => ({ criterio: c.criterio, estado: c.estado as 'FAIL' | 'UNVERIFIED', medido: c.medido, esperado: c.esperado, detalle: motivos[i]! }));
      bloquear(e, {
        motivo: `El máster no pasa el control de entrega antes de aprobarlo: ${motivos.join(' · ')}`,
        ...(criterios.length ? { control: { motivo: criterios[0]!.criterio, detalle: criterios[0]!.detalle, criterios } } : {}),
        ...(control.fallos.length ? { parada: 'master' as const } : { reintentable: true as const }),
      }, ahora());
      await guardar(e, sesion);
      return 'para';
    }
    const informe = JSON.parse(await readFile(e.comanda.informeCriticos!.ruta, 'utf8')) as Record<string, unknown>;
    const contenido = comoJson({
      master: { ...e.comanda.master!, version: e.comanda.versionMaster },
      desviacionesAceptadas: e.comanda.desviacionesAceptadas,
      informes: informe.informes, validador: informe.validador, estadoBucle: informe.estado,
      ...(informe.revisionCreativa ? { revisionCreativa: informe.revisionCreativa } : {}),
      ...(informe.estado === 'parada_humana' ? { motivo: informe.motivo, incidencias: informe.incidencias } : {}),
      rotulos: e.comanda.mezcla.rotulos,
      controlDeEntrega: control.criterios,
    });
    aplicar(e, mostrarParada(e.comanda, 'master', huellasDe(e), contenido, ahora()));
    await guardar(e, sesion);
    return 'para';
  }

  /**
   * Entrega: con la parada 4 vigente, `entregarReel` comprueba sus puertas (aprobación vigente, puerta del timeline,
   * capas de rótulo aprobadas, originales íntegros y validador técnico del máster) y escribe el paquete `entrega/v<N>/`.
   * Si una puerta no pasa, la comanda queda bloqueada con el motivo y sin paquete; un cambio de mezcla la desbloquea.
   */
  async function comprobarEntrega(e: Estado, sesion: SesionDeExpedienteReel): Promise<Resultado> {
    const reelId = e.exp.reelId;
    const resultado = await conAgente(reelId, 'editor', 'Prepara el paquete de entrega', 'entrega', async () => entregarReel({
      expediente: { ...e.exp, comanda: e.comanda, produccion: e.prod }, llamadasDeModelo: await sesion.llamadasDeModelo(), carpetaReel: carpetaDe(reelId),
    }, etapas.entrega, { ahora: () => new Date(ahora()) }));
    if (resultado.estado === 'bloqueado') {
      // Un FAIL (u otra puerta) queda hasta que cambie la mezcla; una medición pendiente (UNVERIFIED) se reintenta al avanzar.
      bloquear(e, {
        motivo: `No se puede entregar: ${resultado.motivos.join(' · ')}`, ...(resultado.reintentable ? { reintentable: true as const } : { parada: 'master' as const }),
      }, ahora());
      await guardar(e, sesion);
      return 'para';
    }
    const { version, paquete, referencia } = resultado;
    e.prod = { ...e.prod, bloqueo: undefined };
    e.comanda = { ...e.comanda, entrega: referencia, paso: 'entregado' };
    e.eventos.push({
      tipo: 'entrega', quien: 'productor', registro: 'INFORME', version, ruta: referencia.ruta, sha256: referencia.sha256,
      motivo: `Paquete de entrega v${version} del máster v${paquete.expediente.versionMaster}: ${paquete.archivos.length} archivos verificados; `
        + `gasto Gemini ${paquete.gasto.geminiUsd} USD, Higgsfield ${paquete.gasto.higgsfieldUsd} USD.`,
    } as { tipo: string });
    await guardar(e, sesion);
    return 'sigue';
  }

  /** Aplica un cambio de plato: invalida sus planos, el máster y las cuatro paradas; el lote y el plan se rehacen. */
  /**
   * Aplica un cambio de plato: invalida sus planos, el máster y las cuatro paradas. El lote y la elección de concepto se
   * conservan; el plan vigente pasa a `replan` para fusionar por plato al volver a planificar.
   */
  function aplicarPlato(e: Estado, platoId: string, cambios: z.input<typeof CambioDePlato>, fecha: string): void {
    aplicar(e, aplicarCambioDePlato(e.comanda, platoId, cambios, fecha));
    const { analisis, lecturaReferencia, huellaDelLote, gastoEstimadoUsd } = e.prod.insumos;
    const sigueBloqueado = e.prod.bloqueo?.peticionId && e.comanda.peticiones.find(p => p.id === e.prod.bloqueo!.peticionId)?.origen === 'orquestacion';
    const anterior = e.prod.plan ?? (e.prod.replan && { plan: e.prod.replan.anterior, conceptoId: e.prod.replan.conceptoId });
    const platos = [...new Set([...(e.prod.replan?.platos ?? []), platoId])];
    e.prod = {
      ...e.prod, plan: undefined, insumos: { analisis, lecturaReferencia, huellaDelLote, gastoEstimadoUsd },
      replan: anterior ? {
        anterior: anterior.plan, conceptoId: anterior.conceptoId, platos,
        ...(e.prod.replan?.huellaDelLote ?? e.prod.lote?.huella ? { huellaDelLote: e.prod.replan?.huellaDelLote ?? e.prod.lote!.huella } : {}),
      } : undefined,
      ...(sigueBloqueado ? {} : { bloqueo: undefined }),
    };
  }

  return { etapaDeAnalisis, etapaDeConceptos, etapaDeGeneracion, etapaDeMontaje, etapaDeCritica, mostrarMaster, comprobarEntrega, aplicarPlato };
}
