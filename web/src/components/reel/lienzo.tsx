/**
 * El lienzo inmersivo del reel: cuando hay un reel activo ocupa toda la ventana detrás del chat (que flota encima, a la
 * derecha, y se puede plegar). Una retícula de puntos con profundidad, los nueve pasos como nodos unidos por curvas que
 * se dibujan al llegar, los cursores de los agentes sobre el nodo en el que trabajan, las peticiones en cola como notas
 * adhesivas y una barra de cristal con el paso, el gasto, el avance y el zoom.
 * Navegación: arrastrar desplaza; la rueda (o el pellizco) acerca y aleja; la cámara sigue al nodo activo hasta que la
 * persona mueve el lienzo («Seguir» la devuelve). Sin reel activo no pinta nada y el fondo de la web no cambia.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { Crosshair, Maximize2, MessageSquare, Minus, Play, Plus, X } from 'lucide-react';
import {
  NODOS, accionDeAvance, accionRetenidaPorReserva, avisoEnSeccion, esMaximoPrevisto, etiquetaDeEstado, curva, disposicion, estadoDeConexion, estadosDeNodos, formatoUsd, limitesDelMundo,
  contenidoDe, informesDe, nodoActivo, nodoDelAgente, nodoDelPaso, type AgenteEnElLienzo, type NodoId, type VistaDeReelWeb,
} from '@/lib/lienzoReel';
import { CursoresDeAgentes, reducido, type PresenciaDeAgente } from '@/components/ui/cursor-agente';
import { cn } from '@/lib/utils';
import { useReel } from './contexto';
import { EtiquetaSimulado, useModoSimulado } from './modo';
import { NotaDePeticion } from './decisiones';
import { NodoDelLienzo } from './nodos';
import { MandosDeReferencia } from './paradaReferencia';
import { MandosDePlanificacion } from './planificacion';
import { MandosDeRevisionCreativa } from './revisionCreativa';

// ------------------------------------------------------------------ Quién trabaja en el reel

const OFICIOS: Record<string, { nombre: string; color: string; tinta: string }> = {
  reference_analyst: { nombre: 'Analista', color: '#9ba8ff', tinta: '#141414' },
  strategist: { nombre: 'Estratega', color: '#ff5a36', tinta: '#ffffff' },
  director: { nombre: 'Director', color: '#2440e0', tinta: '#ffffff' },
  image_operator: { nombre: 'Operador de imagen', color: '#f5c518', tinta: '#141414' },
  editor: { nombre: 'Montador', color: '#12a36b', tinta: '#ffffff' },
  visual_fidelity: { nombre: 'Crítico de fidelidad', color: '#e8467c', tinta: '#ffffff' },
  editorial_social: { nombre: 'Crítico editorial', color: '#ece8dc', tinta: '#141414' },
};

/** Cada crítico en su mitad del máster, para que sus notas no se tapen. */
const ZONA_DEL_CRITICO: Record<string, { x: number; y: number; w: number; h: number }> = {
  visual_fidelity: { x: 0.05, y: 0.08, w: 0.4, h: 0.25 },
  editorial_social: { x: 0.4, y: 0.52, w: 0.4, h: 0.25 },
};

function presencias(agentes: AgenteEnElLienzo[], v: VistaDeReelWeb, critica: string): PresenciaDeAgente[] {
  const r: PresenciaDeAgente[] = agentes.map((a) => {
    const o = OFICIOS[a.rol] ?? { nombre: a.rol, color: '#2440e0', tinta: '#ffffff' };
    const operador = a.rol === 'image_operator';
    return {
      id: a.id, nombre: o.nombre, color: o.color, tinta: o.tinta, accion: a.accion, desde: a.desde,
      destino: `[data-nodo="${nodoDelAgente(a, v)}"] [data-medio]`,
      ...(operador ? { zona: { x: 0.04, y: 0.04, w: 0.92, h: 0.55 }, disparando: true } : {}),
      zonaPorDefecto: ZONA_DEL_CRITICO[a.rol] ?? { x: 0.2, y: 0.15, w: 0.6, h: 0.5 },
    };
  });
  // Los dos críticos se quedan sobre el máster con su nota en cuanto hay informe.
  const informes = informesDe(v);
  if (critica !== 'pendiente') {
    for (const [rol, inf] of [['visual_fidelity', informes.fidelidad], ['editorial_social', informes.editorial]] as const) {
      if (!inf || r.some((p) => p.id === rol)) continue;
      const o = OFICIOS[rol]!;
      r.push({
        id: `critico-${rol}`, nombre: o.nombre, color: o.color, tinta: o.tinta, desde: '0',
        accion: `${inf.score}/10 · ${inf.verdict === 'passes' ? 'pasa' : inf.verdict === 'blocked' ? 'bloquea' : 'hay que corregir'}${inf.issues.length ? ` · ${inf.issues.length} incidencias` : ''}`,
        destino: '[data-nodo="critica"] [data-medio-critica]', zonaPorDefecto: ZONA_DEL_CRITICO[rol]!,
      });
    }
  }
  return r;
}

// ------------------------------------------------------------------ La cámara

interface Camara { x: number; y: number; k: number }
const K_MIN = 0.15;
const K_MAX = 2.2;
const limitar = (k: number) => Math.min(K_MAX, Math.max(K_MIN, k));
/** Lo que no se arrastra: controles, vídeos con controles, enlaces y notas. */
const INTERACTIVO = 'button, a, input, textarea, select, label, video[controls], [role="radio"], .lr-nota, .lr-controles';

/** El hueco libre del lienzo (sin la navegación, los mandos ni el chat flotante), en píxeles de la ventana. */
function hueco(plegado: boolean): { izq: number; der: number; arr: number; aba: number } {
  const chat = document.querySelector('.estudio-mesa')?.getBoundingClientRect();
  const ancho = window.innerWidth;
  const estrecho = ancho < 768;
  const barra = document.querySelector('.estudio-navegacion')?.getBoundingClientRect();
  const mandos = document.querySelector('.lr-mandos')?.getBoundingClientRect();
  const limiteDerecho = ancho >= 640 && barra ? barra.left : ancho;
  return {
    izq: mandos?.left ?? 12,
    der: (!plegado && chat && !estrecho ? chat.left : limiteDerecho) - 16,
    arr: (mandos?.bottom ?? 56) + 16,
    aba: !plegado && chat && estrecho ? chat.top - 8 : (ancho < 640 && barra ? barra.top : window.innerHeight) - 16,
  };
}

// ------------------------------------------------------------------ El lienzo

export function LienzoDeReel() {
  const reel = useReel();
  if (!reel.reelId) return null;
  return <Lienzo key={reel.reelId} />;
}

function Lienzo() {
  const { reelId, vista: v, conexion, agentes, aviso, descartarAviso, avanzar, cerrar, chatPlegado: plegado, plegarChat } = useReel();
  const simulado = useModoSimulado();
  const posiciones = useMemo(disposicion, []);
  const mundo = useMemo(() => limitesDelMundo(posiciones), [posiciones]);
  const ventana = useRef<HTMLDivElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const botonSeguir = useRef<HTMLButtonElement>(null);
  // La cámara vive en una ref y se pinta directamente en el estilo (una vez por cuadro): arrastrar o acercar no vuelve a
  // pintar React; solo el porcentaje del HUD cambia de estado.
  const cam = useRef<Camara>({ x: 120, y: 200, k: window.innerWidth < 768 ? 0.55 : 0.8 });
  const [porcentaje, setPorcentaje] = useState(Math.round(cam.current.k * 100));
  const cuadro = useRef(0);
  const pintar = useCallback(() => {
    cuadro.current = 0;
    const { x, y, k } = cam.current;
    if (raiz.current) raiz.current.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    if (ventana.current) {
      ventana.current.style.backgroundSize = `${24 * k}px ${24 * k}px`;
      ventana.current.style.backgroundPosition = `${x}px ${y}px`;
    }
    setPorcentaje(Math.round(k * 100));
  }, []);
  const setCam = useCallback((c: Camara | ((c: Camara) => Camara)) => {
    cam.current = typeof c === 'function' ? c(cam.current) : c;
    if (!cuadro.current) cuadro.current = requestAnimationFrame(pintar);
  }, [pintar]);
  useLayoutEffect(() => {
    pintar();
    return () => cancelAnimationFrame(cuadro.current);
  }, [pintar]);
  const [suave, setSuave] = useState(false);
  const [seguir, setSeguir] = useState(true);
  const punteros = useRef(new Map<number, { x: number; y: number }>());

  const estados = useMemo(() => (v ? estadosDeNodos(v) : undefined), [v]);
  const activo: NodoId = v ? nodoActivo(v) : 'referencia';

  /** Lleva la cámara a un nodo (centrado en el hueco libre). */
  const centrar = useCallback((id: NodoId, k?: number) => {
    const p = posiciones[id];
    const h = hueco(plegado);
    setCam((c) => {
      const kk = limitar(k ?? c.k);
      // Centrado en horizontal; en vertical, la cabecera del nodo cerca de arriba si no cabe entero.
      const y = Math.max(h.arr - p.y * kk, (h.arr + h.aba) / 2 - (p.y + 230) * kk);
      return { k: kk, x: (h.izq + h.der) / 2 - (p.x + p.ancho / 2) * kk, y };
    });
    setSuave(!reducido());
  }, [posiciones, plegado, setCam]);

  const encajar = useCallback(() => {
    const h = hueco(plegado);
    const k = limitar(Math.min((h.der - h.izq) / (mundo.ancho + 120), (h.aba - h.arr) / 900));
    setCam({ k, x: (h.izq + h.der) / 2 - (mundo.ancho / 2) * k, y: (h.arr + h.aba) / 2 - 300 * k });
    setSuave(!reducido());
    setSeguir(false);
  }, [mundo, plegado, setCam]);

  // En el móvil la hoja del chat taparía los botones: cada parada o petición nueva pliega el chat (el botón del HUD lo
  // vuelve a abrir). Solo al llegar una nueva, para no pelear con quien lo abre a propósito.
  const espera = v ? [v.paradaPendiente?.huella, ...v.peticiones.filter((p) => p.estado === 'pendiente').map((p) => p.huella)].filter(Boolean).join(',') : '';
  useEffect(() => {
    if (espera && window.innerWidth < 768) plegarChat(true);
  }, [espera, plegarChat]);

  // Seguir al nodo activo (al abrir, al cambiar de paso, al plegar el chat).
  useEffect(() => {
    if (seguir && v) centrar(activo);
  }, [activo, seguir, Boolean(v), plegado]); // eslint-disable-line react-hooks/exhaustive-deps

  // La rueda acerca y aleja alrededor del puntero; un desplazamiento de panel táctil (sin ctrl) desplaza.
  useEffect(() => {
    const el = ventana.current;
    if (!el) return;
    const alGirar = (e: WheelEvent) => {
      const t = e.target as HTMLElement;
      const desplazable = t.closest<HTMLElement>('[data-desplazable]');
      if (desplazable && desplazable.scrollHeight > desplazable.clientHeight) return;
      e.preventDefault();
      setSeguir(false);
      setSuave(false);
      const raton = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 40 && Number.isInteger(e.deltaY));
      if (!e.ctrlKey && !raton) {
        setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
        return;
      }
      const r = el.getBoundingClientRect();
      const px = e.clientX - r.left;
      const py = e.clientY - r.top;
      setCam((c) => {
        const k = limitar(c.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)));
        return { k, x: px - ((px - c.x) / c.k) * k, y: py - ((py - c.y) / c.k) * k };
      });
    };
    el.addEventListener('wheel', alGirar, { passive: false });
    return () => el.removeEventListener('wheel', alGirar);
  }, [setCam]);

  // Arrastrar desplaza; con dos dedos, pellizcar acerca y aleja.
  const alBajar = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(INTERACTIVO)) return;
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    setSeguir(false);
    setSuave(false);
  };
  const alMover = (e: React.PointerEvent) => {
    const previo = punteros.current.get(e.pointerId);
    if (!previo) return;
    const otros = [...punteros.current.entries()].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const otro = otros[0];
    if (!otro) {
      setCam((c) => ({ ...c, x: c.x + e.clientX - previo.x, y: c.y + e.clientY - previo.y }));
      return;
    }
    const antes = Math.hypot(previo.x - otro.x, previo.y - otro.y);
    const ahora = Math.hypot(e.clientX - otro.x, e.clientY - otro.y);
    if (!antes) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX + otro.x) / 2 - r.left;
    const py = (e.clientY + otro.y) / 2 - r.top;
    setCam((c) => {
      const k = limitar(c.k * (ahora / antes));
      return { k, x: px - ((px - c.x) / c.k) * k, y: py - ((py - c.y) / c.k) * k };
    });
  };
  const alSoltar = (e: React.PointerEvent) => void punteros.current.delete(e.pointerId);

  const zoom = (f: number) => {
    const el = ventana.current!;
    const px = el.clientWidth / 2;
    const py = el.clientHeight / 2;
    setSeguir(false);
    setSuave(!reducido());
    setCam((c) => {
      const k = limitar(c.k * f);
      return { k, x: px - ((px - c.x) / c.k) * k, y: py - ((py - c.y) / c.k) * k };
    });
  };

  const accion = v ? accionDeAvance(v) : undefined;
  const retenida = v ? accionRetenidaPorReserva(v) : undefined;
  const leyendoReferencia = v && contenidoDe(v, 'concepto')?.fase === 'lectura';
  const pendientes = v?.peticiones.filter((p) => p.estado === 'pendiente') ?? [];
  const problema = v && (v.trabajo.error?.message ?? v.bloqueo?.motivo);
  const nodoDePeticion = (origen: string): NodoId => (origen === 'critica' ? 'critica' : origen === 'generacion' && v ? nodoDelPaso('generacion', v) : 'concepto');

  return (
    <div className="lienzo-reel" data-chat-plegado={plegado ? '' : undefined}>
      <div ref={ventana} role="region" aria-label={`Lienzo del reel ${reelId}`} className="lr-ventana absolute inset-0"
        onPointerDown={alBajar} onPointerMove={alMover} onPointerUp={alSoltar} onPointerCancel={alSoltar}
        onErrorCapture={(e) => (e.target as HTMLElement).tagName === 'IMG' && (e.target as HTMLElement).classList.add('lr-roto')}>
        <div ref={raiz} className={cn('lr-mundo absolute left-0 top-0 origin-top-left', suave && 'lr-mundo--suave')}
          style={{ width: mundo.ancho, height: mundo.alto }}
          onTransitionEnd={() => setSuave(false)}>
          {v && estados && (
            <>
              <svg aria-hidden="true" className="pointer-events-none absolute left-0 top-0 overflow-visible" width={mundo.ancho} height={mundo.alto}>
                {NODOS.slice(1).map((n, i) => {
                  const previo = NODOS[i]!;
                  const c = curva(posiciones[previo.id], posiciones[n.id]);
                  const e = estadoDeConexion(estados[n.id]);
                  return (
                    <g key={n.id} className={`lr-conexion lr-conexion--${e}`}>
                      <path d={c.d} className="lr-conexion__base" />
                      {e !== 'pendiente' && <path key={e} d={c.d} pathLength={1} className="lr-conexion__trazo" />}
                      {e === 'activa' && <path d={c.d} className="lr-conexion__flujo" />}
                    </g>
                  );
                })}
              </svg>
              {NODOS.map((n, i) => (
                <NodoDelLienzo key={n.id} id={n.id} titulo={n.titulo} {...(n.numeroDeParada ? { numeroDeParada: n.numeroDeParada } : {})}
                  posicion={posiciones[n.id]} estado={estados[n.id]} v={v} indice={i} />
              ))}
              {pendientes.map((p, i) => {
                const q = posiciones[nodoDePeticion(p.origen)];
                return (
                  <div key={p.id} className="absolute" style={{ left: q.x + 30 + i * 46, top: q.y - 250 - i * 14 }}>
                    <NotaDePeticion p={p} giro={i % 2 ? 2.5 : -2} />
                  </div>
                );
              })}
              {problema && (
                <aside role="alert" className="lr-nota lr-nota--alerta absolute w-64 p-3.5 text-tinta" style={{ left: posiciones[activo].x + posiciones[activo].ancho - 120, top: posiciones[activo].y - 190, '--giro': '-2deg' } as React.CSSProperties}>
                  <p className="font-display text-lg">{v.bloqueo ? 'Bloqueado' : 'Se ha parado'}</p>
                  <p className="mt-1 text-xs leading-snug">{problema}</p>
                </aside>
              )}
              <CursoresDeAgentes presentes={presencias(agentes, v, estados.critica)} raiz={raiz} entrada="destino" />
            </>
          )}
        </div>
      </div>

      <div className="lr-mandos">
        <div className="lr-hud cristal pointer-events-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[1.25rem] px-3.5 py-2 text-papel">
          <span className="flex items-baseline gap-1.5">
            <span className="font-display text-xl">Reel</span>
            <span className="font-medium max-w-40 truncate text-base">{reelId}</span>
          </span>
          <span className="flex items-center gap-1.5 text-xs text-papel/80" aria-live="polite">
            <span className={cn('size-2 rounded-full', conexion === 'abierta' ? 'bg-[#12a36b]' : conexion === 'cerrada' ? 'bg-[#ff5a36]' : 'lr-parpadeo bg-mostaza')} title={`Conexión ${conexion}`} />
            {v ? (leyendoReferencia ? 'Parada 1 · lectura' : etiquetaDeEstado(v)) : conexion === 'cerrada' ? 'Sin conexión' : 'Conectando…'}
            {v?.trabajo.avanzando && !v.bloqueo && <span className="text-papel/60">· trabajando</span>}
          </span>
          {v && <span className="text-xs tabular-nums text-papel/80">Gasto {formatoUsd(v.gasto.totalUsd)}{v.gasto.estimado ? <span className="text-papel/50"> / {esMaximoPrevisto(v.gasto.estimado) ? 'hasta ' : ''}{formatoUsd(v.gasto.estimado.totalUsd)}</span> : null}<EtiquetaSimulado activa={simulado} /></span>}
          <div className="lr-hud__controles flex flex-wrap items-center gap-1">
            {accion && (
              <button type="button" onClick={() => void avanzar()} className="inline-flex items-center gap-1 rounded-full bg-mostaza px-3 py-1 text-xs font-semibold text-tinta">
                <Play className="size-3" /> {accion}
              </button>
            )}
            {retenida && (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <button type="button" aria-disabled="true" aria-describedby="retenida-por-reserva" onClick={(e) => e.preventDefault()}
                  className="inline-flex cursor-not-allowed items-center gap-1 rounded-full bg-mostaza/40 px-3 py-1 text-xs font-semibold text-tinta/70">
                  <Play className="size-3" /> {retenida}
                </button>
                <span id="retenida-por-reserva" className="text-[11px] text-papel/80">Hay una reserva de gasto abierta: declárala antes de seguir.</span>
              </span>
            )}
            {v && <MandosDeReferencia v={v} />}
            <MandosDePlanificacion planificacion={v?.planificacion} focoAlternativo={botonSeguir} />
            {v && <MandosDeRevisionCreativa v={v} focoAlternativo={botonSeguir} />}
            <BotonHud ref={botonSeguir} etiqueta="Seguir el paso activo" activo={seguir} onClick={() => { setSeguir(true); centrar(activo); }}><Crosshair className="size-3.5" /></BotonHud>
            <BotonHud etiqueta="Alejar" onClick={() => zoom(1 / 1.25)}><Minus className="size-3.5" /></BotonHud>
            <span className="w-10 text-center text-[11px] tabular-nums text-papel/70">{porcentaje}%</span>
            <BotonHud etiqueta="Acercar" onClick={() => zoom(1.25)}><Plus className="size-3.5" /></BotonHud>
            <BotonHud etiqueta="Ver todo el recorrido" onClick={encajar}><Maximize2 className="size-3.5" /></BotonHud>
            <BotonHud etiqueta={plegado ? 'Mostrar el chat' : 'Plegar el chat'} activo={!plegado} onClick={() => plegarChat(!plegado)}><MessageSquare className="size-3.5" /></BotonHud>
            <BotonHud etiqueta="Cerrar el reel" onClick={cerrar}><X className="size-3.5" /></BotonHud>
          </div>
        </div>

        {aviso && (
          <div role={avisoEnSeccion(v) ? undefined : 'status'} className="lr-aviso cristal pointer-events-auto flex items-start gap-2 rounded-xl px-3.5 py-2 text-sm text-papel">
            <span className="min-w-0 flex-1">{aviso}</span>
            <button type="button" aria-label="Cerrar el aviso" onClick={descartarAviso} className="shrink-0 text-papel/70 hover:text-papel"><X className="size-4" /></button>
          </div>
        )}
      </div>
    </div>
  );
}

function BotonHud({ etiqueta, activo, onClick, children, ref }: { etiqueta: string; activo?: boolean; onClick: () => void; children: React.ReactNode; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button ref={ref} type="button" title={etiqueta} aria-label={etiqueta} aria-pressed={activo} onClick={onClick}
      className={cn('flex size-7 items-center justify-center rounded-full text-papel/80 transition-colors hover:bg-papel/15 hover:text-papel', activo && 'bg-papel/15 text-papel')}>
      {children}
    </button>
  );
}
