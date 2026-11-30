/**
 * El reel activo de la web: cuál es (`?reel=<id>` en la URL), su vista viva por SSE, los agentes que trabajan en él y
 * las acciones (avanzar y decidir). Lo comparten el lienzo de fondo y el chat (la tarea 3 de la interfaz lo usa para
 * crear y activar reels desde el chat): `useReel()`.
 *
 * Reglas: la vista es siempre la del servidor; tras una decisión aceptada se pide avanzar (salvo un rechazo que bloquea);
 * un 409 `REVISION_OBSOLETA` o `FUERA_DE_PASO` relee la vista y avisa para que se decida otra vez sobre lo vigente.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  aplicarEventoDeAgente, agentesVisibles, contenidoDe, type AgenteEnElLienzo, type ConceptoDeReel, type EventoDeAgente,
  type InformeDeCritica, type InventarioDePlato, type VistaDeReelWeb,
} from '@/lib/lienzoReel';
import { ErrorDeReel, reels, type DecisionDeReel } from '@/lib/reels';

/** Lo que se vio en una parada ya decidida (la vista deja de traerlo al aprobarla): para seguir enseñándolo. */
export interface RecuerdoDelReel {
  conceptos?: ConceptoDeReel[];
  inventarios?: InventarioDePlato[];
  informes?: { fidelidad?: InformeDeCritica; editorial?: InformeDeCritica };
}

export type EventoDelReel =
  | { tipo: 'agente'; evento: EventoDeAgente }
  | { tipo: 'error'; error: { code: string; message: string; fecha: string } }
  | { tipo: 'vista'; vista: VistaDeReelWeb };

export interface ReelActivo {
  reelId?: string;
  vista?: VistaDeReelWeb;
  conexion: 'cerrada' | 'conectando' | 'abierta' | 'reconectando';
  agentes: AgenteEnElLienzo[];
  recuerdo: RecuerdoDelReel;
  /** Mensaje para la persona (un 409, un error del avance…); se borra con `descartarAviso`. */
  aviso?: string;
  ocupado: boolean;
  /** Quién decide (se guarda en el navegador): el servidor la exige en cada decisión. */
  persona: string;
  setPersona(p: string): void;
  /** Pone el reel en el fondo (y en la URL). */
  activar(id: string): void;
  cerrar(): void;
  /** Crea (o reanuda) la comanda, la activa y lanza el primer avance. Devuelve el id. */
  crear(entrada: Record<string, unknown>): Promise<string>;
  avanzar(): Promise<void>;
  /** Manda una decisión con la persona; devuelve si se aceptó. */
  decidir(d: DecisionDeReel): Promise<boolean>;
  refrescar(): Promise<void>;
  descartarAviso(): void;
  /** Escucha lo que llega del reel activo (agentes, errores, instantáneas). Devuelve cómo dejar de escuchar. */
  alEvento(fn: (e: EventoDelReel) => void): () => void;
}

const Contexto = createContext<ReelActivo | null>(null);

export function useReel(): ReelActivo {
  const c = useContext(Contexto);
  if (!c) throw new Error('useReel va dentro de <ProveedorDeReel>.');
  return c;
}

const idDeLaUrl = () => new URLSearchParams(location.search).get('reel') ?? undefined;
const CLAVE_PERSONA = 'estudio.persona';

function ponerEnLaUrl(id?: string) {
  const u = new URL(location.href);
  if (id) u.searchParams.set('reel', id);
  else u.searchParams.delete('reel');
  if (u.href !== location.href) history.replaceState(history.state, '', u);
}

/** Los conflictos que se arreglan releyendo la vista. */
const RELEER = new Set(['REVISION_OBSOLETA', 'FUERA_DE_PASO', 'TRABAJO_EN_CURSO']);

export function ProveedorDeReel({ children }: { children: React.ReactNode }) {
  const [reelId, setReelId] = useState(idDeLaUrl);
  const [vista, setVista] = useState<VistaDeReelWeb>();
  const [conexion, setConexion] = useState<ReelActivo['conexion']>('cerrada');
  const [eventos, setEventos] = useState<AgenteEnElLienzo[]>([]);
  const [ahora, setAhora] = useState(() => Date.now());
  const [aviso, setAviso] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const [persona, setPersonaEstado] = useState(() => localStorage.getItem(CLAVE_PERSONA) ?? '');
  const [recuerdo, setRecuerdo] = useState<RecuerdoDelReel>({});
  const oyentes = useRef(new Set<(e: EventoDelReel) => void>());
  const emitir = (e: EventoDelReel) => oyentes.current.forEach((fn) => fn(e));

  const setPersona = useCallback((p: string) => {
    setPersonaEstado(p);
    localStorage.setItem(CLAVE_PERSONA, p);
  }, []);

  // Atrás/adelante del navegador: el reel sigue a la URL.
  useEffect(() => {
    const alVolver = () => setReelId(idDeLaUrl());
    window.addEventListener('popstate', alVolver);
    return () => window.removeEventListener('popstate', alVolver);
  }, []);

  // La vista viva del reel activo.
  useEffect(() => {
    setVista(undefined);
    setEventos([]);
    setRecuerdo({});
    setAviso(undefined);
    if (!reelId) {
      setConexion('cerrada');
      return;
    }
    setConexion('conectando');
    let parar: (() => void) | undefined;
    let vivo = true;
    // Primero se comprueba que existe (un 404 no se reintenta); luego, el SSE (que manda su instantánea al conectar).
    reels.leer(reelId).then(
      (v) => {
        if (!vivo) return;
        setVista(v);
        parar = reels.escuchar(reelId, {
          vista: (w) => {
            setVista(w);
            emitir({ tipo: 'vista', vista: w });
          },
          agente: (e) => {
            setEventos((l) => aplicarEventoDeAgente(l, e, Date.now()));
            setAhora(Date.now());
            emitir({ tipo: 'agente', evento: e });
          },
          error: (e) => {
            setAviso(e.message);
            emitir({ tipo: 'error', error: e });
          },
          conexion: setConexion,
        });
      },
      (e: Error) => {
        if (!vivo) return;
        setConexion('cerrada');
        setAviso(e instanceof ErrorDeReel && e.status === 404 ? `No hay ningún reel «${reelId}».` : e.message);
      },
    );
    return () => {
      vivo = false;
      parar?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reelId]);

  // Lo que muestra cada parada se recuerda al decidirla.
  useEffect(() => {
    if (!vista) return;
    const concepto = contenidoDe(vista, 'concepto');
    const conceptos = (concepto?.lote as { conceptos?: ConceptoDeReel[] } | undefined)?.conceptos;
    const inventarios = concepto?.inventarios as InventarioDePlato[] | undefined;
    const informes = contenidoDe(vista, 'master')?.informes as RecuerdoDelReel['informes'] | undefined;
    if (conceptos || inventarios || informes) {
      setRecuerdo((r) => ({ ...r, ...(conceptos ? { conceptos } : {}), ...(inventarios ? { inventarios } : {}), ...(informes ? { informes } : {}) }));
    }
  }, [vista]);

  // Los cursores que se quedan un rato tras terminar se van a su hora.
  const agentes = useMemo(() => agentesVisibles(eventos, vista?.agentes ?? [], ahora), [eventos, vista?.agentes, ahora]);
  useEffect(() => {
    const proxima = Math.min(...eventos.map((a) => a.hasta ?? Infinity));
    if (!Number.isFinite(proxima)) return;
    const t = window.setTimeout(() => setAhora(Date.now()), Math.max(50, proxima - Date.now() + 20));
    return () => window.clearTimeout(t);
  }, [eventos, ahora]);

  const activar = useCallback((id: string) => {
    ponerEnLaUrl(id);
    setReelId(id);
  }, []);
  const cerrar = useCallback(() => {
    ponerEnLaUrl(undefined);
    setReelId(undefined);
  }, []);

  const refrescar = useCallback(async () => {
    if (!reelId) return;
    setVista(await reels.leer(reelId));
  }, [reelId]);

  const contar = useCallback(async (e: unknown) => {
    const m = e instanceof Error ? e.message : String(e);
    if (e instanceof ErrorDeReel && e.code && RELEER.has(e.code)) {
      setAviso(e.code === 'TRABAJO_EN_CURSO' ? 'El estudio está trabajando en este reel; espera a que termine el paso.' : `La parada ha cambiado: revísala y decide otra vez. (${m})`);
      await refrescar().catch(() => {});
    } else setAviso(m);
  }, [refrescar]);

  const avanzar = useCallback(async () => {
    if (!reelId) return;
    try {
      await reels.avanzar(reelId);
    } catch (e) {
      if (!(e instanceof ErrorDeReel && e.code === 'TRABAJO_EN_CURSO')) await contar(e);
    }
  }, [reelId, contar]);

  const decidir = useCallback(async (d: DecisionDeReel) => {
    if (!reelId) return false;
    if (!persona.trim()) {
      setAviso('Escribe tu nombre para firmar la decisión.');
      return false;
    }
    setOcupado(true);
    try {
      const v = await reels.decidir(reelId, d, persona.trim());
      setVista(v);
      setAviso(undefined);
      // Un rechazo de fotogramas, control o máster bloquea hasta que cambie el plato o la mezcla: no se avanza solo.
      const bloquea = d.tipo === 'rechazar' && d.parada !== 'concepto';
      const sigue = ['confirmar_inventario', 'aprobar', 'rechazar', 'resolver_peticion'].includes(d.tipo);
      if (sigue && !bloquea && !v.trabajo.avanzando && v.paso !== 'entregado') await avanzar();
      return true;
    } catch (e) {
      await contar(e);
      return false;
    } finally {
      setOcupado(false);
    }
  }, [reelId, persona, avanzar, contar]);

  const crear = useCallback(async (entrada: Record<string, unknown>) => {
    const { reelId: id, vista: v } = await reels.crear(entrada);
    activar(id);
    setVista(v);
    if (!v.trabajo.avanzando && !v.paradaPendiente && v.paso !== 'entregado') await reels.avanzar(id).catch(() => {});
    return id;
  }, [activar]);

  const alEvento = useCallback((fn: (e: EventoDelReel) => void) => {
    oyentes.current.add(fn);
    return () => void oyentes.current.delete(fn);
  }, []);

  const valor: ReelActivo = {
    ...(reelId ? { reelId } : {}), ...(vista ? { vista } : {}), ...(aviso ? { aviso } : {}),
    conexion, agentes, recuerdo, ocupado, persona, setPersona, activar, cerrar, crear, avanzar, decidir, refrescar,
    descartarAviso: () => setAviso(undefined), alEvento,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
