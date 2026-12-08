/**
 * SOCI-57 · Rótulos que el montaje no pudo anclar. Por cada uno: su motivo, «Situar en…» (lista de planos; los que ya
 * ocupa otro rótulo salen deshabilitados y explicados) y «Quitar rótulo». Ambos van por `cambiar_mezcla` y desbloquean
 * la parada del máster. Se opera con teclado: cada rótulo es un grupo con su lista y sus dos botones.
 */
import { useEffect, useRef, useState } from 'react';
import { candidatosDeFoco, cuerpoDeSituar, etiquetaDePlano, planoElegidoLibre, rotulosSinAnclarDe, type ControlDeRotulo, type RotuloDeMezclaWeb, type RotuloSinAnclarWeb, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO, Firma } from './decisiones';

function Rotulo({ r, actual, usar }: { r: RotuloSinAnclarWeb; actual?: RotuloDeMezclaWeb; usar: (c: ControlDeRotulo, r: string, cambio: Record<string, unknown>) => void }) {
  const { ocupado } = useReel();
  const texto = actual?.texto ?? '';
  const libres = r.planosPosibles.filter((p) => !p.ocupadoPor?.length);
  const [planoId, setPlanoId] = useState('');
  const elegido = planoElegidoLibre(r, planoId);
  return (
    <li className="min-w-0">
      <fieldset className="grid min-w-0 gap-1.5 rounded-lg border border-tinta/15 p-2">
        <legend className="px-1 font-semibold">Rótulo {r.rotuloId}{texto ? ` · «${texto}»` : ''}</legend>
        <p className="text-tinta/80">{r.motivo}</p>
        <label className="grid min-w-0 gap-0.5">Situar en…
          <select data-foco={`plano:${r.rotuloId}`} value={elegido} onChange={(e) => setPlanoId(e.target.value)} disabled={!libres.length} className="w-full min-w-0 max-w-full truncate rounded-lg border border-tinta/20 bg-white/80 px-2 py-1.5 text-xs">
            {!libres.length && <option value="">Ningún plano disponible</option>}
            {r.planosPosibles.map((p) => <option key={p.planoId} value={p.planoId} disabled={Boolean(p.ocupadoPor?.length)}>{etiquetaDePlano(p)}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" data-foco={`situar:${r.rotuloId}`} className={BOTON_PRINCIPAL} disabled={ocupado || !elegido}
            onClick={() => usar('situar', r.rotuloId, cuerpoDeSituar(r, actual, elegido))}>
            Situar en el plano
          </button>
          <button type="button" data-foco={`quitar:${r.rotuloId}`} className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => usar('quitar', r.rotuloId, { tipo: 'quitar_rotulo', rotuloId: r.rotuloId })}>
            Quitar rótulo
          </button>
        </div>
      </fieldset>
    </li>
  );
}

export function RotulosSinAnclar({ v }: { v: VistaDeReelWeb }) {
  const lista = rotulosSinAnclarDe(v);
  const { aviso, decidir, ocupado } = useReel();
  const seccion = useRef<HTMLElement>(null);
  // Control usado a la espera de recuperar el foco: al decidir, los botones se deshabilitan (`ocupado`) y el foco cae en
  // <body>. Se devuelve cuando el render ya refleja la respuesta, sin temporizadores: un efecto, no un `setTimeout`.
  const enMaster = useRef(false);
  const [volverA, setVolverA] = useState<{ control: ControlDeRotulo; rotuloId: string }>();
  const usar = (control: ControlDeRotulo, rotuloId: string, cambio: Record<string, unknown>) => {
    void decidir({ tipo: 'cambiar_mezcla', cambio }).then((ok) => { if (ok) setVolverA({ control, rotuloId }); });
  };
  // La respuesta final del montaje llega después (por el SSE) y puede quitar el control donde estaba el foco: mientras
  // haya un control pendiente, cada cambio de vista lo recoloca si el foco se ha perdido. Cualquier clic lo da por resuelto.
  useEffect(() => {
    if (!volverA) return;
    const soltar = () => setVolverA(undefined);
    document.addEventListener('pointerdown', soltar, { once: true });
    return () => document.removeEventListener('pointerdown', soltar);
  }, [volverA]);
  useEffect(() => {
    if (!volverA || ocupado) return;
    const activo = document.activeElement;
    const master = document.getElementById('master-foco');
    // Con el foco en el máster solo se insiste si lo puse yo como refugio mientras el montaje no tenía rótulos: si el
    // bloqueo vuelve, el foco debe volver al control equivalente.
    const perdido = !activo || activo === document.body || !activo.isConnected || (activo as HTMLButtonElement).disabled || (enMaster.current && activo === master);
    if (!perdido) return;
    const libre = (sel: string) => seccion.current?.querySelector<HTMLElement>(`${sel}:not(:disabled)`) ?? undefined;
    const control = candidatosDeFoco(volverA).map(libre).find(Boolean);
    enMaster.current = !control;
    (control ?? master)?.focus();
  }, [volverA, ocupado, v]);
  if (!lista.length) return null;
  return (
    <section ref={seccion} aria-label="Rótulos sin anclar" className="mt-3 grid gap-2 rounded-lg border border-[#b8321c]/40 bg-white/60 p-2 text-[11px] leading-snug" onPointerDown={(e) => e.stopPropagation()}>
      <p className="font-semibold text-[#b8321c]">{lista.length === 1 ? 'Un rótulo no se pudo anclar' : `${lista.length} rótulos no se pudieron anclar`}</p>
      <ul className="grid min-w-0 gap-2">{lista.map((r) => <Rotulo key={r.rotuloId} r={r} usar={usar} actual={v.mezcla.rotulos.find((x) => x.rotuloId === r.rotuloId)} />)}</ul>
      {aviso && <p role="alert" className="font-semibold text-[#b8321c]">{aviso}</p>}
      <Firma />
    </section>
  );
}
