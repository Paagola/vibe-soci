/**
 * Cliente de las rutas `/api/reels` (fase 9, interfaz, tarea 1): leer, crear, avanzar y decidir sobre una comanda de
 * reel, y escuchar su SSE (instantánea completa en `data:`, `event: agente` y `event: error`). Las decisiones no llevan
 * `via`: la pone el servidor. Un 409 llega como `ErrorDeReel` con su `code` (p. ej. `REVISION_OBSOLETA`, que obliga a
 * releer la vista antes de volver a decidir).
 */
import type { EventoDeAgente, ParadaDeReel, VistaDeReelWeb } from './lienzoReel';

export type { VistaDeReelWeb } from './lienzoReel';

export class ErrorDeReel extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly retryable?: boolean) {
    super(message);
  }
}

async function pedir<T>(ruta: string, init?: RequestInit): Promise<T> {
  const r = await fetch(ruta, { ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } });
  const cuerpo = (await r.json().catch(() => ({}))) as { error?: { code?: string; message?: string; retryable?: boolean } };
  if (!r.ok) throw new ErrorDeReel(cuerpo.error?.message ?? `Error ${r.status}`, r.status, cuerpo.error?.code, cuerpo.error?.retryable);
  return cuerpo as T;
}

export interface ResumenDeReel {
  reelId: string; paso: string; local: string; fecha: string; avanzando: boolean;
  paradaPendiente: { parada: ParadaDeReel; fase?: string } | null;
}

/** Las decisiones que manda la web (la persona va aparte; `via: 'web'` lo pone el servidor). */
export type DecisionDeReel =
  | { tipo: 'confirmar_inventario'; revision: string }
  | { tipo: 'aprobar'; parada: ParadaDeReel; revision: string; conceptoId?: string }
  | { tipo: 'rechazar'; parada: ParadaDeReel; revision: string; motivo: string }
  | {
    tipo: 'resolver_peticion'; peticionId: string; revision: string; autorizar?: boolean; respuesta?: string;
    conciliacion?: { trabajo: { requestId: string; urlEstado: string } } | { sinTrabajo: true } | { regenerarFotograma: true };
  }
  | { tipo: 'cambiar_plato'; platoId: string; cambios: Record<string, unknown> }
  | { tipo: 'cambiar_mezcla'; cambio: Record<string, unknown> }
  | { tipo: 'mensaje'; texto: string };

export interface OyentesDelReel {
  vista: (v: VistaDeReelWeb) => void;
  agente?: (e: EventoDeAgente) => void;
  error?: (e: { code: string; message: string; fecha: string }) => void;
  /** `abierta` al recibir la primera instantánea; `reconectando` mientras se recupera la conexión. */
  conexion?: (estado: 'abierta' | 'reconectando') => void;
}

const base = (id: string) => `/api/reels/${encodeURIComponent(id)}`;

export const reels = {
  listar: () => pedir<{ reels: ResumenDeReel[]; simulado: boolean }>('/api/reels'),
  /** Crea la comanda (o la reanuda si es la misma) y devuelve su vista. */
  crear: (entrada: Record<string, unknown>) =>
    pedir<{ reelId: string; vista: VistaDeReelWeb }>('/api/reels', { method: 'POST', body: JSON.stringify(entrada) }),
  leer: (id: string) => pedir<{ vista: VistaDeReelWeb }>(base(id)).then((r) => r.vista),
  /** Lanza el avance en segundo plano (202); el progreso llega por el SSE. */
  avanzar: (id: string, unPaso = false) =>
    pedir<{ trabajo: { avanzando: true; desde: string } }>(`${base(id)}/avanzar`, { method: 'POST', body: JSON.stringify(unPaso ? { unPaso } : {}) }),
  decidir: (id: string, decision: DecisionDeReel, persona: string) =>
    pedir<{ vista: VistaDeReelWeb }>(`${base(id)}/decisiones`, { method: 'POST', body: JSON.stringify({ ...decision, persona }) }).then((r) => r.vista),
  entrega: (id: string) => pedir<{ paquete: Record<string, unknown>; sha256: string; obsoleto?: unknown }>(`${base(id)}/entrega`),

  /**
   * Escucha el SSE del reel. `EventSource` se reconecta solo y el servidor manda una instantánea al volver; si el
   * navegador da la conexión por cerrada, se vuelve a abrir con espera creciente (1 s → 15 s). Devuelve cómo parar.
   */
  escuchar(id: string, o: OyentesDelReel): () => void {
    let fuente: EventSource | undefined;
    let espera = 1000;
    let reloj = 0;
    let parado = false;
    const abrir = () => {
      fuente = new EventSource(`${base(id)}/eventos`);
      fuente.onmessage = (e) => {
        espera = 1000;
        o.conexion?.('abierta');
        o.vista(JSON.parse(e.data) as VistaDeReelWeb);
      };
      fuente.addEventListener('agente', (e) => o.agente?.(JSON.parse((e as MessageEvent).data) as EventoDeAgente));
      fuente.addEventListener('error', (e) => {
        const datos = (e as MessageEvent).data;
        if (typeof datos === 'string' && datos) {
          o.error?.(JSON.parse(datos) as { code: string; message: string; fecha: string });
          return;
        }
        o.conexion?.('reconectando');
        if (fuente?.readyState === EventSource.CLOSED && !parado) {
          fuente.close();
          reloj = window.setTimeout(abrir, espera);
          espera = Math.min(15000, espera * 2);
        }
      });
    };
    abrir();
    return () => {
      parado = true;
      window.clearTimeout(reloj);
      fuente?.close();
    };
  },
};
