/**
 * SOCI-57 · Rótulos que el montaje no pudo anclar. Por cada uno: su motivo, «Situar en…» (lista de planos; los que ya
 * ocupa otro rótulo salen deshabilitados y explicados) y «Quitar rótulo». Ambos van por `cambiar_mezcla` y desbloquean
 * la parada del máster. Se opera con teclado: cada rótulo es un grupo con su lista y sus dos botones.
 */
import { useState } from 'react';
import { cuerpoDeSituar, etiquetaDePlano, planoElegidoLibre, rotulosSinAnclarDe, type RotuloDeMezclaWeb, type RotuloSinAnclarWeb, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO, Firma } from './decisiones';

/** Al decidir, la sección (o el rótulo) se desmonta y el foco caería en <body>: lo devuelvo al siguiente control o al máster. */
function recuperarFoco() {
  window.setTimeout(() => {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    const siguiente = document.querySelector<HTMLElement>('section[aria-label="Rótulos sin anclar"] select:not(:disabled), section[aria-label="Rótulos sin anclar"] button:not(:disabled)');
    (siguiente ?? document.getElementById('master-foco'))?.focus();
  }, 60);
}

function Rotulo({ r, actual }: { r: RotuloSinAnclarWeb; actual?: RotuloDeMezclaWeb }) {
  const { decidir, ocupado } = useReel();
  const texto = actual?.texto ?? '';
  const libres = r.planosPosibles.filter((p) => !p.ocupadoPor?.length);
  const [planoId, setPlanoId] = useState('');
  const elegido = planoElegidoLibre(r, planoId);
  const actuar = (cambio: Record<string, unknown>) => void decidir({ tipo: 'cambiar_mezcla', cambio }).then((ok) => { if (ok) recuperarFoco(); });
  return (
    <li className="min-w-0">
      <fieldset className="grid min-w-0 gap-1.5 rounded-lg border border-tinta/15 p-2">
        <legend className="px-1 font-semibold">Rótulo {r.rotuloId}{texto ? ` · «${texto}»` : ''}</legend>
        <p className="text-tinta/80">{r.motivo}</p>
        <label className="grid min-w-0 gap-0.5">Situar en…
          <select value={elegido} onChange={(e) => setPlanoId(e.target.value)} disabled={!libres.length} className="w-full min-w-0 max-w-full truncate rounded-lg border border-tinta/20 bg-white/80 px-2 py-1.5 text-xs">
            {!libres.length && <option value="">Ningún plano disponible</option>}
            {r.planosPosibles.map((p) => <option key={p.planoId} value={p.planoId} disabled={Boolean(p.ocupadoPor?.length)}>{etiquetaDePlano(p)}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BOTON_PRINCIPAL} disabled={ocupado || !elegido}
            onClick={() => actuar(cuerpoDeSituar(r, actual, elegido))}>
            Situar en el plano
          </button>
          <button type="button" className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => actuar({ tipo: 'quitar_rotulo', rotuloId: r.rotuloId })}>
            Quitar rótulo
          </button>
        </div>
      </fieldset>
    </li>
  );
}

export function RotulosSinAnclar({ v }: { v: VistaDeReelWeb }) {
  const lista = rotulosSinAnclarDe(v);
  const { aviso } = useReel();
  if (!lista.length) return null;
  return (
    <section aria-label="Rótulos sin anclar" className="mt-3 grid gap-2 rounded-lg border border-[#b8321c]/40 bg-white/60 p-2 text-[11px] leading-snug" onPointerDown={(e) => e.stopPropagation()}>
      <p className="font-semibold text-[#b8321c]">{lista.length === 1 ? 'Un rótulo no se pudo anclar' : `${lista.length} rótulos no se pudieron anclar`}</p>
      <ul className="grid min-w-0 gap-2">{lista.map((r) => <Rotulo key={r.rotuloId} r={r} actual={v.mezcla.rotulos.find((x) => x.rotuloId === r.rotuloId)} />)}</ul>
      {aviso && <p role="alert" className="font-semibold text-[#b8321c]">{aviso}</p>}
      <Firma />
    </section>
  );
}
