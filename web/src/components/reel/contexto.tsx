/**
 * El reel activo de la web: cuál es (`?reel=<id>` en la URL), su vista viva por SSE, los agentes que trabajan en él y
 * las acciones (avanzar y decidir). Lo comparten el lienzo de fondo y el chat (la tarea 3 de la interfaz lo usa para
 * crear y activar reels desde el chat): `useReel()`.
 *
 * Reglas: la vista es siempre la del servidor, incluido `vista.decidido`. Confirmar la lectura habilita el avance.
 * un 409 `REVISION_OBSOLETA` o `FUERA_DE_PASO` relee la vista y avisa para que se decida otra vez sobre lo vigente.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { aplicarEventoDeAgente, agentesVisibles, type AgenteEnElLienzo, type EventoDeAgente, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { ErrorDeReel, reels, type DecisionDeReel } from '@/lib/reels';

export type EventoDelReel =
  | { tipo: 'agente'; evento: EventoDeAgente }
  | { tipo: 'error'; error: { code: string; message: string; fecha: string } }
  | { tipo: 'vista'; vista: VistaDeReelWeb };

export interface ReelActivo {
  reelId?: string;
  chatPlegado: boolean;
  plegarChat(plegado: boolean): void;
  vista?: VistaDeReelWeb;
  conexion: 'cerrada' | 'conectando' | 'abierta' | 'reconectando';
  agentes: AgenteEnElLienzo[];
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

function idDeLaUrl() {
  const id = new URLSearchParams(location.search).get('reel');
  if (id === '1' && /^\/c\/[a-z0-9-]+/.test(location.pathname)) return undefined;
  return id ?? undefined;
}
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
  const [{ reelId, chatPlegado }, setLienzo] = useState(() => ({ reelId: idDeLaUrl(), chatPlegado: false }));
  const cambiarReel = useCallback((id?: string) => {
    setLienzo(anterior => anterior.reelId === id ? anterior : { reelId: id, chatPlegado: false });
  }, []);
  const plegarChat = useCallback((plegado: boolean) => {
    setLienzo(anterior => anterior.chatPlegado === plegado ? anterior : { ...anterior, chatPlegado: plegado });
  }, []);
  const [vista, setVista] = useState<VistaDeReelWeb>();
  const [conexion, setConexion] = useState<ReelActivo['conexion']>('cerrada');
  const [eventos, setEventos] = useState<AgenteEnElLienzo[]>([]);
  const [ahora, setAhora] = useState(() => Date.now());
  const [aviso, setAviso] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const [persona, setPersonaEstado] = useState(() => localStorage.getItem(CLAVE_PERSONA) ?? '');
  const oyentes = useRef(new Set<(e: EventoDelReel) => void>());
  const emitir = (e: EventoDelReel) => oyentes.current.forEach((fn) => fn(e));

  const setPersona = useCallback((p: string) => {
    setPersonaEstado(p);
    localStorage.setItem(CLAVE_PERSONA, p);
  }, []);

  // Atrás/adelante del navegador: si la URL nombra un reel, se abre ese. Navegar por el resto de la web no
  // cierra el reel activo (las rutas del chat no llevan `?reel=`); solo lo cierra `cerrar()`.
  useEffect(() => {
    const alVolver = () => {
      const id = idDeLaUrl();
      if (id) cambiarReel(id);
    };
    window.addEventListener('popstate', alVolver);
    return () => window.removeEventListener('popstate', alVolver);
  }, [cambiarReel]);

  // La vista viva del reel activo.
  useEffect(() => {
    setVista(undefined);
    setEventos([]);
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
    cambiarReel(id);
  }, [cambiarReel]);
  const cerrar = useCallback(() => {
    ponerEnLaUrl(undefined);
    cambiarReel();
  }, [cambiarReel]);

  const refrescar = useCallback(async () => {
    if (!reelId) return;
    setVista(await reels.leer(reelId));
  }, [reelId]);

  const contar = useCallback(async (e: unknown) => {
    const m = e instanceof Error ? e.message : String(e);
    const detalles = e instanceof ErrorDeReel ? e.detalles : [];
    if (e instanceof ErrorDeReel && e.code && RELEER.has(e.code)) {
      // SOCI-64 · el 409 del cerrojo trae el motivo y los archivos que hay que retirar: se muestran tal cual.
      setAviso(e.code === 'TRABAJO_EN_CURSO'
        ? ['El estudio está trabajando en este reel; espera a que termine el paso.', ...new Set([m, ...detalles].filter(Boolean))].join(' ')
        : `La parada ha cambiado: revísala y decide otra vez. (${[m, ...detalles].join(' ')})`);
      await refrescar().catch(() => {});
    } else setAviso([m, ...detalles].join(' '));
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
      const sigue = ['confirmar_inventario', 'aprobar', 'rechazar', 'resolver_peticion', 'cambiar_mezcla'].includes(d.tipo)
        || (d.tipo === 'confirmar_lectura' && v.lecturaReferencia?.confirmada);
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
    chatPlegado, plegarChat, conexion, agentes, ocupado, persona, setPersona, activar, cerrar, crear, avanzar, decidir, refrescar,
    descartarAviso: () => setAviso(undefined), alEvento,
  };
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
