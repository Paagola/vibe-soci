/**
 * SOCI-55 · Control de entrega en la parada 4. Antes de aprobar el máster el servidor lo mide (duración, formato,
 * sonoridad…): si lo supera, adjunta los criterios (`controlDeEntrega`) y aquí se ven; si falla (FAIL), no hay parada
 * pendiente, la comanda queda bloqueada y la salida es `cambiar_mezcla` (quitar el audio o corregir un rótulo).
 */
import { useState } from 'react';
import { CircleAlert, CircleCheck, CircleHelp } from 'lucide-react';
import { controlDeEntregaDe, motivosDelControl, salidaDelControl, type CriterioDeEntregaWeb, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO, Firma } from './decisiones';

const ESTADO: Record<CriterioDeEntregaWeb['estado'], { texto: string; Icono: typeof CircleCheck }> = {
  pasa: { texto: 'Pasa', Icono: CircleCheck }, FAIL: { texto: 'Falla', Icono: CircleAlert }, UNVERIFIED: { texto: 'Sin medir', Icono: CircleHelp },
};

export function ResultadoDelControl({ v }: { v: VistaDeReelWeb }) {
  const criterios = controlDeEntregaDe(v);
  if (!criterios?.length) return null;
  const todos = criterios.every((c) => c.estado === 'pasa');
  return (
    <section aria-label="Control de entrega" className="mt-3 rounded-lg border border-tinta/15 bg-white/50 p-2 text-[11px] leading-snug">
      <p className="font-semibold">Control de entrega · {todos ? 'superado' : 'con incidencias'}</p>
      <ul className="mt-1 grid gap-0.5">
        {criterios.map((c) => {
          const { texto, Icono } = ESTADO[c.estado];
          return (
            <li key={c.criterio} className="flex items-start gap-1.5">
              <Icono className="mt-px size-3 shrink-0" aria-hidden />
              <span><b>{c.criterio}</b> · {texto}<span className="text-tinta/70"> (medido {c.medido === null ? '—' : String(c.medido)}; esperado {c.esperado})</span>{c.detalle ? <span className="text-tinta/70"> — {c.detalle}</span> : null}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Bloqueo del control previo: motivos por criterio y la salida (`cambiar_mezcla`) cuando falla. */
export function BloqueoDelControl({ v }: { v: VistaDeReelWeb }) {
  const { decidir, ocupado } = useReel();
  const [rotuloId, setRotuloId] = useState('');
  const [texto, setTexto] = useState('');
  const motivos = motivosDelControl(v.bloqueo);
  if (!motivos) return null;
  const { mezcla: salida, porDuracion } = salidaDelControl(v.bloqueo);
  const rotulos = v.mezcla.rotulos;
  const elegido = rotulos.find((r) => r.rotuloId === (rotuloId || rotulos[0]?.rotuloId));
  return (
    <section aria-label="El máster no pasa el control de entrega" className="mt-3 grid gap-2 rounded-lg border border-[#b8321c]/40 bg-white/60 p-2 text-[11px] leading-snug" onPointerDown={(e) => e.stopPropagation()}>
      <p className="font-semibold text-[#b8321c]">El máster no pasa el control de entrega</p>
      <ul className="grid list-disc gap-0.5 pl-4">{motivos.map((m) => <li key={m}>{m.replace(/^QC de entrega · /, '')}</li>)}</ul>
      {porDuracion && (
        <div className="grid gap-1 rounded-md border border-tinta/15 bg-white/70 p-2" data-foco="duracion">
          <p className="font-semibold">La duración no se arregla con el audio ni con los rótulos</p>
          <p>La duración del máster sale de la suma de los planos del plan. Para corregirla hay que cambiar la duración de algún plano (o quitar o añadir planos) en la escaleta y volver a montar; la mezcla no la modifica.</p>
          {!salida && <Firma />}
        </div>
      )}
      {salida ? (
        <div className="grid gap-2 border-t border-tinta/10 pt-2">
          <p className="font-semibold">{porDuracion ? 'Para el resto de criterios, cambia la mezcla y monta otro máster' : 'Cambia la mezcla para montar otro máster'}</p>
          <div className="flex flex-wrap items-center gap-2">
            {v.mezcla.audio ? (
              <button type="button" className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => void decidir({ tipo: 'cambiar_mezcla', cambio: { tipo: 'audio', audio: null } })}>Quitar el audio</button>
            ) : null}
            <Firma />
          </div>
          {rotulos.length ? (
            <form className="grid gap-1.5" onSubmit={(e) => {
              e.preventDefault();
              if (elegido && texto.trim()) void decidir({ tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: elegido.rotuloId, texto: texto.trim() } } }).then((ok) => { if (ok) setTexto(''); });
            }}>
              <label className="grid gap-0.5">Rótulo a corregir
                <select value={elegido?.rotuloId ?? ''} onChange={(e) => setRotuloId(e.target.value)} className="rounded-lg border border-tinta/20 bg-white/80 px-2 py-1.5 text-xs">
                  {rotulos.map((r) => <option key={r.rotuloId} value={r.rotuloId}>{r.rotuloId} · {r.texto}</option>)}
                </select>
              </label>
              <label className="grid gap-0.5">Texto nuevo
                <input value={texto} onChange={(e) => setTexto(e.target.value)} className="rounded-lg border border-tinta/20 bg-white/80 px-2 py-1.5 text-xs" />
              </label>
              <button type="submit" className={BOTON_PRINCIPAL} disabled={ocupado || !texto.trim()}>Aplicar el rótulo</button>
            </form>
          ) : null}
        </div>
      ) : porDuracion ? null : <p className="text-tinta/75">Una medición pendiente se reintenta con «Reintentar».</p>}
    </section>
  );
}
