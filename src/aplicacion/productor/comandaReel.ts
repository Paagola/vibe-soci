/**
 * Fase 9 · La comanda del reel en el Productor de El Pase: encadena análisis → dirección → generación → montaje →
 * crítica con cuatro paradas humanas (concepto, fotogramas, control y tanda, máster), una sola cola de peticiones al
 * Productor y el tablero de activos. Todo el estado vive en el expediente y se escribe con `almacen.conExpediente`
 * (un solo escritor): avanzar es idempotente y reanudable sin repetir gasto.
 *
 * API: `crearComanda`, `avanzarComanda`, `decidir`, `vista` y `alEvento` (eventos `agente` y `comanda` para SSE).
 * Termina en el paso `entregado`: tras la parada 4 vigente escribe el paquete de entrega (`entregarReel`) y lo enlaza
 * desde la comanda (`comanda.entrega`).
 */

import { join, resolve } from 'node:path';
import { z } from 'zod';
import { ViaDeConfirmacion } from '../../dominio/brief.js';
import {
  CambioDePlato, ComandaDeEntrada, ComandaDeReel, ErrorDeComanda, MENSAJE_SIN_VIA, PARADAS_DE_COMANDA, PeticionEnCola,
  aplicarCambioDeMezcla, aprobacionVigente, aprobarParada, crearComanda as crearComandaDeDominio, huellaDePeticion,
  rechazarParada, resolverPeticion, siguientePasoDeComanda, type AprobacionDeParada, type CambioDeMezcla, type ParadaDeComanda,
  type PasoDeComanda, confirmarInventarios,
} from '../../dominio/reel/comanda.js';
import { Texto } from '../../dominio/reel/contratos/comun.js';
import { ExpedienteDeReel } from '../../dominio/reel/expediente.js';
import { gastoDeGeneracion } from '../../dominio/reel/generacion.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { huella } from '../../dominio/reel/huella.js';
import { ProduccionDeReel, type BloqueoDeComanda, type EstimacionDeGasto } from '../../dominio/reel/produccionDeComanda.js';
import type { RolDeHerramienta } from '../../dominio/reel/roles.js';
import { type ActivoDeReel } from '../../dominio/reel/tableroDeActivos.js';
import type { AlmacenExpedientesReel, SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { ContextoDeEtapa, EtapasDelReel } from '../../puertos/EtapasDelReel.js';
import type { Via } from '../post/ganchos.js';
import { esBloqueoHistoricoDeInserto } from '../reel/entregarReel.js';
import { type Conciliacion } from '../reel/productorGeneracion.js';
import { editarBrief } from './edicionDeBriefReel.js';
import { editarPlano, vistaDePlanEditable, type CambiosDePlano } from './edicionDePlanoReel.js';
import { crearEtapasDeComanda } from './etapasDeComandaReel.js';
import { decidirLectura, lecturaConfirmada, vistaDeLectura, type DecisionDeLectura } from './lecturaDeComandaReel.js';
import { vistaDePlanificacion } from './planificacionDeComanda.js';
import { redondearUsd, reservasDeLaBitacora, type ReservaDeBitacora } from '../reel/presupuestoDeModelos.js';
import { conformidadDelEncargo, type ConformidadDelEncargo, type EncargoDeReel } from '../../dominio/reel/encargo.js';
import { estimarGastoDeComanda, exigirEncargoAdmisible, exigirRutasDeSonido } from './piezasDeComandaReel.js';
import {
  magiEnCursoDelPlato, comoJson, corta, redondear, leerEstado, huellasDe, aplicar, aprobarEnTablero, vigentesDeTipo, encolar,
  bloquear, desbloquearSiResuelta, loteDe, existe, type Estado, type Resultado,
  enExclusiva, obsoletarDescartados, obsoletarRotulosRetirados, analisisDe, planDe,
} from './estadoDeComandaReel.js';

// ---------------------------------------------------------------------------------------------------------------------
// Contrato público

export interface DependenciasProductorReel {
  almacen: AlmacenExpedientesReel;
  etapas: EtapasDelReel;
  /** Carpeta de datos: el reel trabaja en `<carpetaDatos>/reels/<reelId>`. */
  carpetaDatos: string;
  /** Catálogo tipográfico contra el que se valida la tipografía de marca del encargo (por defecto, el del repositorio). */
  carpetaTipografias?: string;
  ahora?: () => Date;
}

type Humana = { persona: string; via: Via };
/** Decisión humana sobre la comanda. Todas exigen una vía humana (`web` o `terminal`). */
export type DecisionDeComanda =
  /** Primer tiempo de la parada 1: confirma los inventarios mostrados (no aprueba la parada). */
  | ({ tipo: 'confirmar_inventario'; revision: string } & Humana)
  | (DecisionDeLectura & Humana)
  | ({ tipo: 'aprobar'; parada: ParadaDeComanda; revision: string; conceptoId?: string } & Humana)
  | ({ tipo: 'rechazar'; parada: ParadaDeComanda; revision: string; motivo: string } & Humana)
  | ({
    tipo: 'resolver_peticion'; peticionId: string; revision: string; autorizar?: boolean; respuesta?: string;
    /** Solo para conciliar una respuesta perdida de la generación (trabajo Magi, sin trabajo o regenerar el fotograma). */
    conciliacion?: Conciliacion;
  } & Humana)
  | ({ tipo: 'cambiar_plato'; platoId: string; cambios: z.input<typeof CambioDePlato> } & Humana)
  | ({ tipo: 'editar_brief'; revision: string; nota: string } & Humana)
  | ({ tipo: 'editar_plano'; revision: string; shotId: string; cambios: z.input<typeof CambiosDePlano> } & Humana)
  | ({ tipo: 'cambiar_mezcla'; cambio: CambioDeMezcla } & Humana)
  /**
   * Resuelve una reserva de gasto abierta del Planificador tras una caída. «cobrada»: se liquida por `importeUsd` (por defecto, lo
   * reservado; nunca más). «no_cobrada»: se libera. Sin `reservaId` vale si solo hay una abierta. Después, la comanda reanuda.
   */
  | ({ tipo: 'resolver_reserva'; resultado: 'cobrada' | 'no_cobrada'; reservaId?: string; importeUsd?: number } & Humana)
  | ({ tipo: 'mensaje'; texto: string } & Humana);

/**
 * SOCI-64 · Importe (estimado, es un tope) de lo que continuar volverá a pedir: la reserva abierta, o resuelta por una persona, cuya llamada
 * no se ha repetido todavía (no hay una reserva posterior de la misma tarea). Campo de vista opcional: no entra en ninguna huella.
 */
function conImporteARepetir(reservas: ReservaDeBitacora[]): (ReservaDeBitacora & { repetirUsd?: number })[] {
  return reservas.map((r, i) => {
    const pendiente = (r.estado === 'abierta' || r.decision) && !reservas.slice(i + 1).some(o => o.taskId === r.taskId);
    return pendiente ? { ...r, repetirUsd: r.estimadoUsd } : r;
  });
}

/**
 * SOCI-64 · Totales de las reservas con la misma precisión que el registro (`redondearUsd`, 9 decimales) en todos los campos: la suma
 * del detalle cuadra con `abiertasUsd`, `liquidadasUsd`, `repetirUsd` y `comprometidoUsd`.
 */
export function importesDeReservas(reservas: readonly (ReservaDeBitacora & { repetirUsd?: number })[], modelosUsd: number) {
  const suma = (valores: number[]) => redondearUsd(valores.reduce((t, v) => t + v, 0));
  const abiertasUsd = suma(reservas.filter(r => r.estado === 'abierta').map(r => r.estimadoUsd));
  return {
    abiertasUsd,
    liquidadasUsd: suma(reservas.filter(r => r.estado === 'liquidada').map(r => r.cargoUsd ?? 0)),
    repetirUsd: suma(reservas.map(r => r.repetirUsd ?? 0)),
    comprometidoUsd: redondearUsd(modelosUsd + abiertasUsd),
  };
}

function conImporteDelBloqueo(b: BloqueoDeComanda, reservas: { reservaId: string; repetirUsd?: number }[]): BloqueoDeComanda {
  if (!b.reservaIds?.length) return b;
  const repetirUsd = redondearUsd(reservas.filter(r => b.reservaIds!.includes(r.reservaId)).reduce((t, r) => t + (r.repetirUsd ?? 0), 0));
  return repetirUsd > 0 ? { ...b, repetirUsd } : b;
}

export interface ReservasEnVista {
  /** Reservas sin cargo conocido: cuentan contra el tope y esperan a `resolver_reserva`. */
  abiertasUsd: number;
  /** Reservas ya cerradas (por el proveedor o por una persona), con su cargo. */
  liquidadasUsd: number;
  detalle: (ReservaDeBitacora & { repetirUsd?: number })[];
  /** SOCI-64 · Suma de `repetirUsd` del detalle: lo que continuar volverá a pedir (hasta ese importe), si hay algo pendiente de repetir. */
  repetirUsd?: number;
}

export interface AgenteEnCurso { rol: RolDeHerramienta; accion: string; desde: string; zona?: string }

export type EventoDelProductor =
  | ({ tipo: 'agente'; reelId: string; estado: 'en_curso' | 'terminado' } & AgenteEnCurso)
  | { tipo: 'comanda'; reelId: string; vista: VistaDeComanda };

export type EstadoDeParadaEnVista = 'sin_mostrar' | 'pendiente' | 'aprobada' | 'caducada';

/** Proyección de la comanda para la web y la terminal. */
export interface VistaDeComanda {
  reelId: string;
  paso: PasoDeComanda;
  /** La parada que espera una decisión humana, con la huella que hay que citar como `revision`. */
  paradaPendiente?: { parada: ParadaDeComanda; huella: string; contenido: unknown };
  lecturaReferencia?: NonNullable<ReturnType<typeof vistaDeLectura>>;
  planEditable?: NonNullable<ReturnType<typeof vistaDePlanEditable>>;
  planificacion?: NonNullable<ReturnType<typeof vistaDePlanificacion>>;
  paradas: Record<ParadaDeComanda, {
    estado: EstadoDeParadaEnVista; huellaVigente: string; huellaMostrada?: string;
    aprobacion?: AprobacionDeParada; rechazos: ComandaDeReel['paradas'][ParadaDeComanda]['rechazos'];
  }>;
  /** Cola única de peticiones al Productor; `huella` es la `revision` que pide `resolver_peticion`. */
  peticiones: (PeticionEnCola & { huella: string })[];
  bloqueo?: BloqueoDeComanda;
  cambiosPendientes: ProduccionDeReel['cambiosPendientes'];
  tablero: ActivoDeReel[];
  gasto: {
    /**
     * `modelosUsd` es el gasto confirmado en modelos (cargos de la bitácora, incluidos los que una persona liquidó); `reservas` es
     * lo reservado sin cargo conocido y lo ya resuelto, marcado como tal; `comprometidoUsd` = confirmado + reservas abiertas.
     */
    gemini: { imagenesUsd: number; modelosUsd: number; totalUsd: number; reservas?: ReservasEnVista; comprometidoUsd?: number };
    higgsfield: { magiUsd: number; totalUsd: number };
    totalUsd: number;
    estimado?: EstimacionDeGasto;
  };
  agentes: AgenteEnCurso[];
  master?: { ruta: string; sha256: string; version: number; obsoleto?: { motivo: string; fecha: string } };
  mezcla: ComandaDeReel['mezcla'];
  /** Encargo por planos de la comanda (eco) y su conformidad con el plan vigente (SOCI-58). Ausentes sin encargo. */
  encargo?: EncargoDeReel;
  conformidad?: ConformidadDelEncargo;
}

export interface ProductorDeReel {
  /** Crea el expediente con la comanda; si ya existe con la misma comanda, la reanuda (devuelve su vista). */
  crearComanda(entrada: z.input<typeof ComandaDeEntrada>): Promise<VistaDeComanda>;
  /** Ejecuta etapas hasta la siguiente parada humana, bloqueo o entrega. Idempotente y reanudable. */
  avanzarComanda(reelId: string, opciones?: { maxEtapas?: number }): Promise<VistaDeComanda>;
  decidir(reelId: string, decision: DecisionDeComanda): Promise<VistaDeComanda>;
  vista(reelId: string): Promise<VistaDeComanda>;
  /** Suscribe a los eventos del Productor; devuelve la función para dejar de escuchar. */
  alEvento(fn: (evento: EventoDelProductor) => void): () => void;
}

export function crearProductorDeReel(deps: DependenciasProductorReel): ProductorDeReel {
  const { almacen, etapas } = deps;
  const ahora = () => (deps.ahora?.() ?? new Date()).toISOString();
  const oyentes = new Set<(evento: EventoDelProductor) => void>();
  const agentes = new Map<string, AgenteEnCurso[]>();
  const avanzando = new Set<string>();
  const carpetaDe = (reelId: string) => resolve(deps.carpetaDatos, 'reels', reelId);

  const emitir = (evento: EventoDelProductor) => {
    for (const fn of oyentes) {
      try { fn(evento); } catch { /* un oyente que falla no detiene al Productor */ }
    }
  };

  async function conAgente<T>(reelId: string, rol: RolDeHerramienta, accion: string, zona: string, fn: () => Promise<T>): Promise<T> {
    const agente: AgenteEnCurso = { rol, accion, desde: ahora(), zona };
    agentes.set(reelId, [...(agentes.get(reelId) ?? []), agente]);
    emitir({ tipo: 'agente', reelId, estado: 'en_curso', ...agente });
    try {
      return await fn();
    } finally {
      agentes.set(reelId, (agentes.get(reelId) ?? []).filter(a => a !== agente));
      emitir({ tipo: 'agente', reelId, estado: 'terminado', ...agente });
    }
  }

  async function contexto(e: Estado, sesion: SesionDeExpedienteReel): Promise<ContextoDeEtapa> {
    return {
      reelId: e.exp.reelId, revisionHash: e.exp.revisionHash, privacidad: e.exp.privacidad, carpeta: carpetaDe(e.exp.reelId),
      gastoModelosUsd: await sesion.gastoRegistradoUsd(), reservasModelosUsd: await sesion.reservasDeModeloUsd?.(),
      registrar: evento => sesion.registrar(evento),
    };
  }

  async function guardar(e: Estado, sesion: SesionDeExpedienteReel): Promise<void> {
    const gastoModelosUsd = redondearUsd(await sesion.gastoRegistradoUsd());
    await sesion.guardar({
      ...e.exp, comanda: ComandaDeReel.parse(e.comanda), produccion: ProduccionDeReel.parse({ ...e.prod, gastoModelosUsd }),
    });
    for (const evento of e.eventos) sesion.registrar(evento);
    e.eventos = [];
  }

  /** Abre la sesión de escritura del expediente, ejecuta `fn` con su estado y guarda si `fn` lo pide. */
  function conEstado<T>(reelId: string, fn: (e: Estado, sesion: SesionDeExpedienteReel) => Promise<T>): Promise<T> {
    return enExclusiva(() => almacen.conExpediente(reelId, async sesion => fn(leerEstado(await sesion.leer()), sesion)));
  }

  async function puedeReintentarEntregaHistorica(e: Estado, paso: PasoDeComanda): Promise<boolean> {
    // El paso entrega exige que todas las aprobaciones sigan vigentes.
    return paso === 'entrega' && !e.prod.cambiosPendientes.length
      && esBloqueoHistoricoDeInserto({ ...e.exp, comanda: e.comanda, produccion: e.prod }, carpetaDe(e.exp.reelId));
  }

  async function vista(reelId: string): Promise<VistaDeComanda> {
    const e = leerEstado(await almacen.leer(reelId));
    const { comanda, prod, exp } = e;
    const h = huellasDe(e);
    const paso = siguientePasoDeComanda(comanda, h);
    const bloqueo = prod.bloqueo && (await puedeReintentarEntregaHistorica(e, paso)
      ? { ...prod.bloqueo, reintentable: true as const }
      : prod.bloqueo);
    const paradas = Object.fromEntries(PARADAS_DE_COMANDA.map(p => {
      const s = comanda.paradas[p];
      const vigente = aprobacionVigente(comanda, p, h);
      // Una parada que se vuelve a enseñar con otra cifra está pendiente aunque conserve su aprobación caducada.
      const estado: EstadoDeParadaEnVista = vigente ? 'aprobada' : s.huellaMostrada === h[p] ? 'pendiente' : s.aprobacion ? 'caducada' : 'sin_mostrar';
      return [p, {
        estado, huellaVigente: h[p], ...(s.huellaMostrada ? { huellaMostrada: s.huellaMostrada } : {}),
        ...(s.aprobacion ? { aprobacion: s.aprobacion } : {}), rechazos: s.rechazos,
      }];
    })) as VistaDeComanda['paradas'];
    const pendiente = PARADAS_DE_COMANDA.find(p => paradas[p].estado === 'pendiente');
    const lecturaReferencia = vistaDeLectura(e);
    const planEditable = vistaDePlanEditable(e);
    const eventosDeModelo = await almacen.eventosDePlanificacion?.(reelId) ?? [];
    const planificacion = vistaDePlanificacion(prod.analisis?.resultado, eventosDeModelo);
    const reservas = conImporteARepetir(reservasDeLaBitacora(eventosDeModelo));
    const gen = gastoDeGeneracion(exp.generacion ?? { fotogramas: [], videos: [] });
    const modelosUsd = prod.gastoModelosUsd;
    const geminiTotal = redondearUsd(gen.geminiUsd + modelosUsd);
    const encargo = e.comanda.entrada.encargo;
    const versionDelMaster = comanda.master
      ? exp.montajes?.find(m => m.master.ruta === comanda.master!.ruta)?.version ?? comanda.versionMaster : undefined;
    return {
      reelId, paso,
      ...(pendiente ? { paradaPendiente: { parada: pendiente, huella: h[pendiente], contenido: comanda.paradas[pendiente].contenido } } : {}),
      ...(lecturaReferencia ? { lecturaReferencia } : {}),
      ...(planificacion ? { planificacion } : {}),
      ...(planEditable ? { planEditable } : {}),
      paradas,
      peticiones: comanda.peticiones.map(p => ({ ...p, huella: huellaDePeticion(p) })),
      ...(bloqueo ? { bloqueo: conImporteDelBloqueo(bloqueo, reservas) } : {}),
      cambiosPendientes: prod.cambiosPendientes,
      tablero: comanda.tablero.activos,
      gasto: {
        gemini: {
          imagenesUsd: gen.geminiUsd, modelosUsd, totalUsd: geminiTotal,
          ...(reservas.length ? (() => {
            const t = importesDeReservas(reservas, modelosUsd);
            return {
              reservas: { abiertasUsd: t.abiertasUsd, liquidadasUsd: t.liquidadasUsd, detalle: reservas, ...(t.repetirUsd > 0 ? { repetirUsd: t.repetirUsd } : {}) },
              comprometidoUsd: t.comprometidoUsd,
            };
          })() : {}),
        },
        higgsfield: { magiUsd: gen.higgsfieldUsd, totalUsd: gen.higgsfieldUsd },
        totalUsd: redondearUsd(geminiTotal + gen.higgsfieldUsd),
        ...(prod.gastoEstimado ? { estimado: prod.gastoEstimado } : {}),
      },
      agentes: [...(agentes.get(reelId) ?? [])],
      ...(comanda.master && versionDelMaster !== undefined ? { master: { ...comanda.master, version: versionDelMaster } } : {}),
      mezcla: comanda.mezcla,
      ...(encargo ? { encargo, conformidad: conformidadDelEncargo(encargo, planDe(prod)) } : {}),
    };
  }

  const s = crearEtapasDeComanda({ etapas, almacen, ahora, carpetaDe, conAgente, contexto, guardar, conEstado });

  async function emitirVista(reelId: string): Promise<VistaDeComanda> {
    const v = await vista(reelId);
    emitir({ tipo: 'comanda', reelId, vista: v });
    return v;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Un paso del bucle de avance

  async function unaEtapa(reelId: string): Promise<Resultado> {
    const r = await conEstado<Resultado | 'generacion'>(reelId, async (e, sesion) => {
      // Cola única: las peticiones que el orquestador de encargos dejó en el expediente entran también en la comanda.
      e.exp.orquestacion.peticionesAlProductor.forEach((peticion, i) => {
        encolar(e, { id: `orquestacion:${i}:${corta(huella(peticion))}`, origen: 'orquestacion', peticion });
      });
      if (obsoletarDescartados(e, ahora())) {
        await guardar(e, sesion);
        return 'sigue';
      }
      const aplicables = e.prod.cambiosPendientes.filter(c => !magiEnCursoDelPlato(e, c.platoId).length);
      if (aplicables.length) {
        for (const c of aplicables) {
          e.eventos.push({ tipo: 'cambio_de_plato_aplicado', quien: 'productor', registro: 'DECISION', platoId: c.platoId, motivo: `Terminó el Magi en curso: se aplica el cambio de ${c.platoId}.` } as { tipo: string });
          s.aplicarPlato(e, c.platoId, c.cambios, ahora());
        }
        e.prod = { ...e.prod, cambiosPendientes: e.prod.cambiosPendientes.filter(c => !aplicables.includes(c)) };
        await guardar(e, sesion);
        return 'sigue';
      }
      if (e.prod.bloqueo?.reintentable) {
        const { reanudarEn, motivo } = e.prod.bloqueo;
        if (reanudarEn && e.comanda.paso === 'bloqueado') e.comanda = { ...e.comanda, paso: reanudarEn };
        e.eventos.push({ tipo: 'reintento', quien: 'productor', registro: 'DECISION', motivo: `Se reintenta tras un bloqueo pendiente: ${motivo}` } as { tipo: string });
        e.prod = { ...e.prod, bloqueo: undefined };
        await guardar(e, sesion);
        return 'sigue';
      }
      const paso = siguientePasoDeComanda(e.comanda, huellasDe(e));
      if (e.prod.bloqueo) {
        const gen = e.exp.generacion;
        // Las versiones anteriores volvían a bloquear sin asociar la aclaración ya contestada.
        if (!e.prod.bloqueo.peticionId && gen?.motivo?.startsWith('Fotogramas descartados por la comprobación de salida:')
          && e.prod.bloqueo.motivo.startsWith('La generación está bloqueada:')
          && e.comanda.peticiones.some(p => p.id === `generacion:bloqueo:${corta(huella(gen.motivo ?? ''))}` && p.estado === 'respondida')) {
          return 'generacion';
        }
        const p = e.prod.bloqueo.peticionId && e.comanda.peticiones.find(x => x.id === e.prod.bloqueo!.peticionId);
        if (!p || p.estado === 'pendiente') {
          return await puedeReintentarEntregaHistorica(e, paso) ? s.comprobarEntrega(e, sesion) : 'para';
        }
        desbloquearSiResuelta(e, p.id);
        await guardar(e, sesion);
        return 'sigue';
      }
      if (e.prod.cambiosPendientes.length && paso !== 'generacion') return 'para';
      switch (paso) {
        case 'parada_concepto':
          if (loteDe(e.prod) && e.prod.gastoEstimado?.totalUsd !== estimarGastoDeComanda(analisisDe(e.prod), etapas.modelosUsd, etapas.costeVideo, e.comanda.entrada.encargo).totalUsd) {
            return s.etapaDeConceptos(e, sesion);
          }
          return 'para';
        case 'bloqueado': case 'entregado': case 'parada_fotogramas': case 'parada_control_tanda':
          return 'para';
        case 'parada_master':
          return e.comanda.paradas.master.huellaMostrada === huellasDe(e).master ? 'para' : s.mostrarMaster(e, sesion);
        case 'entrega': return s.comprobarEntrega(e, sesion);
        case 'analisis': return s.etapaDeAnalisis(e, sesion);
        case 'direccion': return s.etapaDeConceptos(e, sesion);
        case 'generacion': return 'generacion';
        case 'montaje': return s.etapaDeMontaje(e, sesion);
        case 'critica': return s.etapaDeCritica(e, sesion);
      }
    });
    return r === 'generacion' ? s.etapaDeGeneracion(reelId) : r;
  }

  // -------------------------------------------------------------------------------------------------------------------
  // Decisiones humanas

  async function decidir(reelId: string, decision: DecisionDeComanda): Promise<VistaDeComanda> {
    if ((decision.tipo === 'confirmar_lectura' || decision.tipo === 'editar_lectura') && avanzando.has(reelId)) {
      throw new ErrorDeComanda('TRABAJO_EN_CURSO', `El reel ${reelId} ya está avanzando.`);
    }
    const via = ViaDeConfirmacion.safeParse(decision.via);
    if (!via.success) throw new ErrorDeComanda('SIN_VIA', MENSAJE_SIN_VIA);
    const persona = Texto.safeParse(decision.persona);
    if (!persona.success) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'La decisión necesita el nombre de una persona.');
    const humana = { persona: persona.data, via: via.data };
    await conEstado(reelId, async (e, sesion) => {
      const fecha = ahora();
      switch (decision.tipo) {
        case 'confirmar_inventario': {
          aplicar(e, confirmarInventarios(e.comanda, { huella: decision.revision, ...humana, fecha }, huellasDe(e)));
          break;
        }
        case 'editar_lectura': case 'confirmar_lectura': {
          decidirLectura(e, { ...decision, ...humana, fecha });
          break;
        }
        case 'aprobar': {
          if (decision.parada === 'concepto' && e.comanda.entrada.platos.some(p => p.inventario.estado === 'PROPUESTO')) {
            throw new ErrorDeComanda('FUERA_DE_PASO', 'Confirma antes el inventario (confirmar_inventario): la parada 1 aún no enseña los conceptos.');
          }
          if (decision.parada === 'concepto' && e.prod.lecturaReferencia && !lecturaConfirmada(e)) {
            throw new ErrorDeComanda('FUERA_DE_PASO', 'Confirma la lectura de la referencia antes de aprobar un concepto.');
          }
          if (decision.parada === 'concepto' && decision.conceptoId && !loteDe(e.prod)?.conceptos.some(c => c.id === decision.conceptoId)) {
            throw new ErrorDeComanda('DATOS_NO_VALIDOS', `El concepto ${decision.conceptoId} no está en el lote mostrado.`);
          }
          const h = huellasDe(e);
          aplicar(e, aprobarParada(e.comanda, decision.parada, { huella: decision.revision, ...humana, fecha, ...(decision.conceptoId ? { conceptoId: decision.conceptoId } : {}) }, h));
          const a = e.comanda.paradas[decision.parada].aprobacion!;
          if (decision.parada === 'fotogramas') {
            const shas = new Set(e.prod.insumos.shaFotogramas ?? []);
            aprobarEnTablero(e, e.comanda.tablero.activos.filter(x => x.activoId.startsWith('fotograma:') && !x.obsoleto && shas.has(x.sha256)).map(x => x.activoId), a, h.fotogramas);
          } else if (decision.parada === 'control_tanda') {
            aprobarEnTablero(e, vigentesDeTipo(e.comanda, 'bruto_magi').filter(x => x.activoId.startsWith('bruto:control:')).map(x => x.activoId), a, h.control_tanda);
          } else if (decision.parada === 'master') {
            // Los expedientes anteriores pueden conservar capas retiradas aún vigentes en el tablero.
            obsoletarRotulosRetirados(e, fecha);
            // Todas las capas de rótulo vigentes: una capa idéntica a la del máster anterior se conserva con su versión antigua (`:v1`
            // aunque el máster sea v2) y también debe quedar aprobada, o la entrega la rechaza («la capa del rótulo no está aprobada»).
            aprobarEnTablero(e, vigentesDeTipo(e.comanda, 'rotulo').map(x => x.activoId), a, h.master);
          }
          break;
        }
        case 'rechazar': {
          if (decision.parada === 'concepto' && e.prod.lecturaReferencia && !lecturaConfirmada(e)) {
            throw new ErrorDeComanda('FUERA_DE_PASO', 'Corrige o confirma la lectura antes de rechazar un concepto.');
          }
          aplicar(e, rechazarParada(e.comanda, decision.parada, { huella: decision.revision, ...humana, fecha, motivo: decision.motivo }, huellasDe(e)));
          if (decision.parada === 'concepto') {
            e.prod = {
              // Un lote rechazado se lleva su replan: un concepto nuevo nunca hereda planos del anterior.
              ...e.prod, lote: undefined, replan: undefined, motivosDeRechazo: [...e.prod.motivosDeRechazo, decision.motivo],
              insumos: { ...e.prod.insumos, huellaDelLote: null },
            };
          } else {
            bloquear(e, { motivo: `Parada ${decision.parada} rechazada por ${humana.persona}: ${decision.motivo}. Cambia el plato o la mezcla para seguir.`, parada: decision.parada }, fecha);
          }
          break;
        }
        case 'resolver_peticion': {
          aplicar(e, resolverPeticion(e.comanda, decision.peticionId, {
            huella: decision.revision, ...humana, fecha,
            ...(decision.autorizar !== undefined ? { autorizar: decision.autorizar } : {}), ...(decision.respuesta !== undefined ? { respuesta: decision.respuesta } : {}),
          }));
          if (decision.conciliacion) e.prod = { ...e.prod, conciliacion: { peticionId: decision.peticionId, resolucion: comoJson(decision.conciliacion) as never, persona: humana.persona } };
          desbloquearSiResuelta(e, decision.peticionId);
          break;
        }
        case 'cambiar_plato': {
          if (!e.comanda.entrada.platos.some(p => p.platoId === decision.platoId)) throw new ErrorDeComanda('PLATO_DESCONOCIDO', `Plato desconocido: ${decision.platoId}.`);
          const enCurso = magiEnCursoDelPlato(e, decision.platoId);
          if (enCurso.length) {
            // Un Magi en vuelo ya está cobrado: el cambio espera a que termine (no se descarta ni se reenvía).
            const cambios = CambioDePlato.parse(decision.cambios);
            e.prod = { ...e.prod, cambiosPendientes: [...e.prod.cambiosPendientes, { platoId: decision.platoId, cambios, ...humana, fecha }] };
            e.eventos.push({
              tipo: 'cambio_de_plato_pendiente', quien: 'productor', registro: 'DECISION', platoId: decision.platoId, ...humana,
              motivo: `Cambio de ${decision.platoId} pendiente: hay Magi en curso (${enCurso.map(v => `${v.clase} de ${v.planoId}`).join(', ')}); se aplica al terminar.`,
            } as { tipo: string });
          } else {
            e.eventos.push({ tipo: 'decision_humana', quien: 'usuario', registro: 'DECISION', ...humana, motivo: `Cambio del plato ${decision.platoId}.` } as { tipo: string });
            s.aplicarPlato(e, decision.platoId, decision.cambios, fecha);
          }
          break;
        }
        case 'editar_brief': {
          editarBrief(e, { ...decision, ...humana, fecha });
          break;
        }
        case 'editar_plano': {
          editarPlano(e, { ...decision, ...humana, fecha });
          break;
        }
        case 'cambiar_mezcla': {
          if (decision.cambio.tipo === 'audio') await exigirRutasDeSonido([decision.cambio.audio?.ruta], deps.carpetaDatos, e.comanda.entrada.reelId);
          const delPlan = (e.prod.plan?.plan as PlanDeDireccionReel | undefined)?.rotulos.map(rotulo => rotulo.id) ?? [];
          const r = aplicarCambioDeMezcla(e.comanda, decision.cambio, fecha, undefined, delPlan);
          aplicar(e, r);
          if (decision.cambio.tipo === 'quitar_rotulo') obsoletarRotulosRetirados(e, fecha);
          if (r.invalidado.paradas.length) {
            e.eventos.push({ tipo: 'decision_humana', quien: 'usuario', registro: 'DECISION', ...humana, motivo: `Cambio de mezcla (${decision.cambio.tipo}).` } as { tipo: string });
            e.prod = {
              ...e.prod, insumos: { ...e.prod.insumos, shaMaster: null, huellaInforme: null },
              ...(e.prod.bloqueo?.parada === 'master' ? { bloqueo: undefined } : {}),
            };
          }
          break;
        }
        case 'resolver_reserva': {
          const abiertas = (await sesion.reservasDeModelo?.() ?? []).filter(r => r.estado === 'abierta');
          if (!abiertas.length) throw new ErrorDeComanda('FUERA_DE_PASO', 'No hay ninguna reserva de gasto abierta que resolver.');
          const reserva = decision.reservaId ? abiertas.find(r => r.reservaId === decision.reservaId) : abiertas.length === 1 ? abiertas[0] : undefined;
          if (!reserva) {
            throw new ErrorDeComanda('DATOS_NO_VALIDOS', decision.reservaId
              ? `La reserva ${decision.reservaId} no está abierta.`
              : `Hay ${abiertas.length} reservas abiertas: indica cuál con reservaId (${abiertas.map(r => r.reservaId).join(', ')}).`);
          }
          if (decision.resultado !== 'cobrada' && decision.resultado !== 'no_cobrada') throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'El resultado debe ser «cobrada» o «no_cobrada».');
          const importe = decision.resultado === 'no_cobrada' ? 0 : decision.importeUsd ?? reserva.estimadoUsd;
          if (decision.resultado === 'no_cobrada' && decision.importeUsd) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'Una reserva «no cobrada» no lleva importe.');
          const importeUsd = redondearUsd(importe);
          // El importe se valida ya redondeado a la precisión del registro: uno que se redondea a 0 liquidaría «cobrada» por 0 USD.
          if (decision.resultado === 'cobrada' && !(importe > 0 && importeUsd > 0 && importe <= reserva.estimadoUsd + 1e-9)) {
            throw new ErrorDeComanda('DATOS_NO_VALIDOS', importe > 0 && importeUsd === 0
              ? `El importe cobrado debe ser mayor que 0 con la precisión del registro (${redondearUsd(1e-9)} USD como mínimo); «no cobrada» libera la reserva sin cargo.`
              : `El importe cobrado debe ser mayor que 0 y no superar lo reservado (${reserva.estimadoUsd} USD).`);
          }
          // La liquidación va a la misma bitácora y con el mismo `reservaId` que cierra cualquier reserva: el gasto y el
          // comprometido se calculan igual que siempre, y la decisión (quién, cuándo, resultado, importe) queda en el propio evento.
          const reservaDeBitacora = (await almacen.eventosDePlanificacion?.(e.exp.reelId) ?? [])
            .find(ev => (ev as { tipo?: string; reservaId?: string }).tipo === 'reserva_modelo' && (ev as { reservaId?: string }).reservaId === reserva.reservaId) as
            { agente?: string; modelo?: string; intento?: number; estimadoUsd: number; taskId: string } | undefined;
          // Primero se retira la marca y después se cierra la reserva: una caída entre las dos deja la reserva abierta sin marca
          // (se puede volver a resolver), nunca una marca con la reserva ya cerrada y nada que resolver.
          await etapas.analisis.liberarEnvio?.(e.exp.reelId, reserva.reservaId);
          sesion.registrar({
            tipo: 'llamada_modelo', agente: reservaDeBitacora?.agente ?? 'reference_analyst', modelo: reservaDeBitacora?.modelo ?? 'desconocido',
            taskId: reserva.taskId, reelId: e.exp.reelId, intento: reservaDeBitacora?.intento ?? 0, estimadoUsd: reserva.estimadoUsd,
            reservaId: reserva.reservaId, cargoUsd: importeUsd,
            error: decision.resultado === 'cobrada' ? 'resuelta por una persona: cobrada' : 'resuelta por una persona: no cobrada',
            conciliacion: { resultado: decision.resultado, ...humana, fecha, importeUsd },
          } as { tipo: string });
          e.eventos.push({
            tipo: 'reserva_resuelta', quien: 'usuario', registro: 'DECISION', ...humana, reservaId: reserva.reservaId, resultado: decision.resultado, importeUsd,
            motivo: `Reserva de ${reserva.estimadoUsd} USD de ${reserva.taskId} resuelta como ${decision.resultado === 'cobrada' ? `cobrada (${importeUsd} USD)` : 'no cobrada'}.`,
          } as { tipo: string });
          const b = e.prod.bloqueo;
          if (b?.reservaIds?.includes(reserva.reservaId)) {
            const restantes = b.reservaIds.filter(id => id !== reserva.reservaId);
            if (restantes.length) e.prod = { ...e.prod, bloqueo: { ...b, reservaIds: restantes } };
            else {
              if (b.reanudarEn && e.comanda.paso === 'bloqueado') e.comanda = { ...e.comanda, paso: b.reanudarEn };
              e.prod = { ...e.prod, bloqueo: undefined };
            }
          }
          break;
        }
        case 'mensaje': {
          const texto = Texto.safeParse(decision.texto);
          if (!texto.success) throw new ErrorDeComanda('DATOS_NO_VALIDOS', 'El mensaje está vacío.');
          e.eventos.push({ tipo: 'mensaje', quien: 'usuario', registro: 'DECISION', ...humana, texto: texto.data, motivo: texto.data } as { tipo: string });
          const aclaracion = e.comanda.peticiones.find(p => p.estado === 'pendiente' && p.peticion.tipo === 'aclaracion');
          if (aclaracion) {
            aplicar(e, resolverPeticion(e.comanda, aclaracion.id, { huella: huellaDePeticion(aclaracion), ...humana, fecha, respuesta: texto.data }));
            desbloquearSiResuelta(e, aclaracion.id);
          }
          break;
        }
      }
      await guardar(e, sesion);
    });
    return emitirVista(reelId);
  }

  return {
    async crearComanda(entrada) {
      const comanda = crearComandaDeDominio(entrada);
      await exigirEncargoAdmisible(comanda.entrada, etapas.costeVideo, deps.carpetaDatos, deps.carpetaTipografias);
      const { reelId } = comanda.entrada;
      const huellaEntrada = huella(['comanda-reel', comanda.entrada]);
      await enExclusiva(() => almacen.conExpediente(reelId, async sesion => {
        const previo = await sesion.leer().catch((error: unknown) => {
          if (error instanceof Error && /ENOENT/.test(error.message)) return undefined;
          throw error;
        });
        if (previo) {
          if (previo.produccion?.huellaEntrada === huellaEntrada) return;
          throw new ErrorDeComanda('DATOS_NO_VALIDOS', `Ya existe el expediente ${reelId} con otra comanda.`);
        }
        // La revisión del expediente no cambia nunca: la clave de idempotencia de Magi la incluye.
        await sesion.guardar(ExpedienteDeReel.parse({
          reelId, revisionHash: huellaEntrada, privacidad: comanda.entrada.privacidad, contenido: {}, comanda,
          produccion: { huellaEntrada },
        }));
        sesion.registrar({ tipo: 'comanda_creada', quien: 'usuario', registro: 'ENCARGO', motivo: `Comanda de ${comanda.entrada.platos.length} platos.` } as { tipo: string });
      }));
      return emitirVista(reelId);
    },

    async avanzarComanda(reelId, opciones = {}) {
      if (avanzando.has(reelId)) throw new ErrorDeComanda('TRABAJO_EN_CURSO', `El reel ${reelId} ya está avanzando.`);
      avanzando.add(reelId);
      try {
        for (let i = 0; i < (opciones.maxEtapas ?? 40); i++) {
          // La generación abre sus propias sesiones: también ahí un expediente ocupado sale como TRABAJO_EN_CURSO.
          const r = await enExclusiva(() => unaEtapa(reelId));
          await emitirVista(reelId);
          if (r === 'para') break;
        }
      } finally {
        avanzando.delete(reelId);
      }
      return vista(reelId);
    },

    decidir,
    vista,
    alEvento(fn) {
      oyentes.add(fn);
      return () => { oyentes.delete(fn); };
    },
  };
}
