/**
 * El cursor de un agente, como en un lienzo multijugador: una flecha de su color, su nombre en una píldora y lo que hace
 * en un bocadillo. Busca su destino dentro de la raíz (un selector CSS), va a su zona y deambula por ella mientras
 * trabaja. Lo usan la mesa del chat (`chat/mesa.tsx`, destino = la lámina) y el lienzo del reel (`reel/`, destino = el
 * nodo). Si la raíz está escalada (el lienzo con zoom), las medidas se pasan a sus coordenadas. Con «reducir
 * movimiento», el cursor salta al centro de su zona sin desplazarse ni deambular, sin ondas ni destellos.
 */
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/** Una zona del destino en fracciones (0–1). */
export interface ZonaRelativa { x: number; y: number; w: number; h: number }

export interface PresenciaDeAgente {
  id: string;
  nombre: string;
  color: string;
  tinta: string;
  accion: string;
  /** Para ordenar: lo más reciente, encima. */
  desde: string;
  /** Selector CSS del elemento, dentro de la raíz, sobre el que trabaja. Sin destino, va a `[data-mesa-cabecera]`. */
  destino?: string;
  /** La zona exacta que toca: se marca con una selección de editor (borde y cuatro tiradores). */
  zona?: ZonaRelativa;
  /** Dónde se pone dentro del destino cuando no dice zona exacta. */
  zonaPorDefecto?: ZonaRelativa;
  /** Destello de disparo sobre el destino. */
  disparando?: boolean;
}

export const reducido = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type Caja = { x: number; y: number; w: number; h: number };
/** Por dónde entra un cursor nuevo: desde la esquina de abajo a la derecha (la mesa) o directamente en su destino (un
 * lienzo grande, donde la esquina queda fuera de la vista). */
export type Entrada = 'esquina' | 'destino';
const ANCHO_ETIQUETA = 220;
const CENTRO: ZonaRelativa = { x: 0.25, y: 0.25, w: 0.5, h: 0.5 };

/** Un cursor: busca su destino en la raíz, va a su zona y deambula por ella mientras trabaja. */
export function CursorDeAgente({ a, raiz, capa, entrada = 'esquina' }: { a: PresenciaDeAgente; raiz: React.RefObject<HTMLElement | null>; capa: number; entrada?: Entrada }) {
  const [punto, setPunto] = useState<{ x: number; y: number }>();
  const [seleccion, setSeleccion] = useState<Caja>();
  const [marco, setMarco] = useState<Caja>();
  const [llegado, setLlegado] = useState(false);
  /** Cuánto se corre la etiqueta a la izquierda para no salirse de la raíz (cerca del borde o en el móvil). */
  const [corrimiento, setCorrimiento] = useState(0);
  /** Al cambiar de tarea, el bocadillo se lee entero unos segundos; luego se encoge a una línea para no tapar a nadie. */
  const [hablando, setHablando] = useState(true);
  useEffect(() => {
    setHablando(true);
    const t = window.setTimeout(() => setHablando(false), 6500);
    return () => window.clearTimeout(t);
  }, [a.accion]);
  const zona = a.zona ? `${a.zona.x},${a.zona.y},${a.zona.w},${a.zona.h}` : '';

  useEffect(() => {
    let reloj = 0;
    const medir = (primera: boolean) => {
      const r = raiz.current;
      if (!r) return;
      const r0 = r.getBoundingClientRect();
      const escala = r.offsetWidth ? r0.width / r.offsetWidth : 1;
      const objetivo = a.destino ? r.querySelector<HTMLElement>(a.destino) : null;
      const destino = objetivo ?? r.querySelector<HTMLElement>('[data-mesa-cabecera]') ?? r;
      const rd = destino.getBoundingClientRect();
      const base = { x: (rd.left - r0.left) / escala, y: (rd.top - r0.top) / escala, w: rd.width / escala, h: rd.height / escala };
      const z = objetivo ? (a.zona ?? a.zonaPorDefecto ?? CENTRO) : { x: 0.55, y: 0.2, w: 0.4, h: 0.6 };
      const caja = { x: base.x + z.x * base.w, y: base.y + z.y * base.h, w: Math.max(8, z.w * base.w), h: Math.max(8, z.h * base.h) };
      setMarco(objetivo ? base : undefined);
      setSeleccion(objetivo && a.zona ? caja : undefined);
      // Al llegar, al centro de la zona; luego, pequeños desplazamientos dentro de ella, como quien trabaja.
      const quieto = reducido() || primera;
      const fx = quieto ? 0.5 : 0.15 + Math.random() * 0.7;
      const fy = quieto ? 0.5 : 0.15 + Math.random() * 0.7;
      const x = caja.x + fx * caja.w;
      setPunto({ x, y: caja.y + fy * caja.h });
      const etiqueta = Math.min(ANCHO_ETIQUETA, r.clientWidth - 16);
      setCorrimiento(Math.max(8 - (x + 16), Math.min(0, r.clientWidth - 8 - (x + 16 + etiqueta))));
      if (!reducido()) reloj = window.setTimeout(() => medir(false), 1300 + Math.random() * 1400);
    };
    // Primera vez: entra desde la esquina de la raíz (o aparece en su destino); después, viaja.
    const r = raiz.current;
    if (!punto && r && entrada === 'esquina') setPunto({ x: r.clientWidth - 24, y: r.clientHeight + 10 });
    const inicio = window.setTimeout(() => medir(true), punto ? 0 : 60);
    const fin = window.setTimeout(() => setLlegado(true), 1000);
    const alCambiar = () => medir(true);
    window.addEventListener('resize', alCambiar);
    return () => {
      window.clearTimeout(inicio);
      window.clearTimeout(reloj);
      window.clearTimeout(fin);
      window.removeEventListener('resize', alCambiar);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [a.destino, a.id, zona, a.accion]);

  const transicion = reducido() ? 'none' : 'transform 1100ms cubic-bezier(0.45, 0.05, 0.2, 1), width 500ms ease, height 500ms ease';
  return (
    <>
      {seleccion && (
        <div aria-hidden="true" className="seleccion pointer-events-none absolute left-0 top-0 z-20" style={{ transform: `translate(${seleccion.x}px, ${seleccion.y}px)`, width: seleccion.w, height: seleccion.h, transition: transicion, '--c': a.color } as React.CSSProperties}>
          <span className="tirador -left-1 -top-1" />
          <span className="tirador -right-1 -top-1" />
          <span className="tirador -bottom-1 -left-1" />
          <span className="tirador -bottom-1 -right-1" />
        </div>
      )}
      {a.disparando && marco && <div aria-hidden="true" className="disparo pointer-events-none absolute left-0 top-0 z-20 rounded-md" style={{ transform: `translate(${marco.x}px, ${marco.y}px)`, width: marco.w, height: marco.h }} />}
      {punto && (
        <div aria-hidden="true" className="pointer-events-none absolute left-0 top-0" style={{ transform: `translate(${punto.x}px, ${punto.y}px)`, transition: transicion, zIndex: 30 + capa }}>
          {llegado && !reducido() && <span key={a.accion} className="clic" style={{ '--c': a.color } as React.CSSProperties} />}
          <svg width="20" height="22" viewBox="0 0 20 22" className="drop-shadow-[0_2px_3px_rgb(0_0_0/0.35)]">
            <path d="M1.5 1.5 L18 10.2 L10.4 12.1 L6.6 19.8 Z" fill={a.color} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
          </svg>
          <div className="absolute left-4 top-5 flex w-max flex-col items-start gap-1" style={{ maxWidth: ANCHO_ETIQUETA, transform: `translateX(${corrimiento}px)`, transition: reducido() ? 'none' : 'transform 500ms ease' }}>
            <span className="whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold shadow-md" style={{ background: a.color, color: a.tinta }}>
              {a.nombre}
            </span>
            <span key={a.accion} className={cn('relevo rounded-lg rounded-tl-sm bg-tinta/90 px-2 py-1 text-[11px] leading-snug text-papel shadow-lg backdrop-blur transition-[max-width,opacity] duration-500', hablando ? 'max-w-[220px]' : 'max-w-[150px] truncate opacity-80')}>
              {a.accion}
            </span>
          </div>
        </div>
      )}
    </>
  );
}

/** Todos los cursores. Van dentro de un contenedor con `position: relative` (la raíz o algo que la llene). */
export function CursoresDeAgentes({ presentes, raiz, entrada }: { presentes: PresenciaDeAgente[]; raiz: React.RefObject<HTMLElement | null>; entrada?: Entrada }) {
  return (
    <>
      {presentes.map((a) => (
        // Lo más reciente, encima.
        <CursorDeAgente key={a.id} a={a} raiz={raiz} capa={presentes.filter((b) => b.desde < a.desde).length} {...(entrada ? { entrada } : {})} />
      ))}
    </>
  );
}
