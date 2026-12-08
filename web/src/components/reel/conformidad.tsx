/**
 * SOCI-58 · Pedido frente a plan. Con un encargo por planos, el servidor adjunta `conformidad` (pedido y plan de cada
 * plano, sonido, tipografía). Aquí solo se pinta: cada estado va con su texto (no solo color) y la coincidencia de forma
 * nunca figura como «cumple», porque hoy se declara y se monta como corte pero no se mide.
 */
import { useId } from 'react';
import type { VistaDeReelWeb } from '@/lib/lienzoReel';
import {
  AVISO_DE_FORMA, ETIQUETA_DE_CONFORMIDAD, pideCoincidenciaDeForma, segundosDeFrames, textoDeCamara, textoDeSonido, textoDeTransicion,
  type EstadoDeConformidadWeb,
} from '@/lib/encargoReel';

const MARCA: Record<EstadoDeConformidadWeb, string> = { pendiente: '…', cumple: '✓', declarada_sin_medir: '~', no_cumple: '✗' };
const COLOR: Record<EstadoDeConformidadWeb, string> = {
  pendiente: 'text-tinta/70', cumple: 'text-[#12724f]', declarada_sin_medir: 'text-[#8a5a00]', no_cumple: 'text-[#b8321c]',
};

function Estado({ e }: { e: EstadoDeConformidadWeb }) {
  return <span className={`font-semibold ${COLOR[e]}`}><span aria-hidden>{MARCA[e]} </span>{ETIQUETA_DE_CONFORMIDAD[e]}</span>;
}

export function ConformidadDelEncargo({ v }: { v: VistaDeReelWeb }) {
  const titulo = useId();
  const c = v.conformidad;
  if (!c) return null;
  const nombreDeFamilia = (t: { familia: string } | null) => t?.familia ?? '—';
  return (
    <section aria-labelledby={titulo} className="mt-3 grid gap-2 rounded-lg border border-tinta/15 bg-white/60 p-2 text-[11px] leading-snug text-tinta" onPointerDown={(e) => e.stopPropagation()}>
      <p id={titulo} className="font-semibold">Pedido frente a plan · <Estado e={c.estado} /></p>
      <ul className="grid min-w-0 gap-1.5">
        {c.planos.map((p) => (
          <li key={p.planoId} className="min-w-0 rounded-md border border-tinta/10 p-1.5">
            <p className="font-semibold">Plano {p.planoId} · <Estado e={p.estado} /></p>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-0.5">
              <dt className="text-tinta/60">Pedido</dt>
              <dd className="min-w-0 break-words">{p.pedido.duracionS} s · {p.pedido.medio === 'video' ? 'vídeo' : 'foto'} · {textoDeCamara(p.pedido.camara)}{p.pedido.transicion ? ` · ${textoDeTransicion(p.pedido.transicion)}` : ''}</dd>
              <dt className="text-tinta/60">Plan</dt>
              <dd className="min-w-0 break-words">{p.plan
                ? `${segundosDeFrames(p.plan.frames)} s · ${p.plan.medio === 'video' ? 'vídeo' : 'foto'} · ${textoDeCamara(p.plan.camera)}${p.plan.transicion ? ` · ${textoDeTransicion(p.plan.transicion)}` : ''}`
                : 'Aún sin plan'}</dd>
            </dl>
            {p.motivo && <p className="mt-0.5 text-tinta/80">{p.motivo}</p>}
          </li>
        ))}
      </ul>
      {pideCoincidenciaDeForma(c) && <p className="text-tinta/80">{AVISO_DE_FORMA}</p>}
      <p><b>Sonido</b> {textoDeSonido(c.sonido, v.encargo?.duracionFinalS)}</p>
      {(c.tipografia.pedida || c.tipografia.aplicada) && (
        <p><b>Tipografía</b> pedida {nombreDeFamilia(c.tipografia.pedida)} · aplicada {nombreDeFamilia(c.tipografia.aplicada)}</p>
      )}
    </section>
  );
}
