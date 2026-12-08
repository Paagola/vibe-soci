/**
 * SOCI-64 · Reserva de gasto abierta tras una caída (contrato SOCI-59). El estudio reserva el importe antes de cada
 * llamada de pago; si el proceso cae, la reserva queda abierta y el gasto cuenta de más. La persona comprueba en el
 * panel de uso y facturación de Gemini si hubo cobro y lo declara: «Cobrada» (con importe opcional) o «No cobrada».
 * Antes de «No cobrada» hay una confirmación explícita con el importe en juego: el servidor no comprueba con el
 * proveedor, y si sí hubo cobro el gasto quedaría contado de menos y podría superar el tope.
 *
 * Teclado: todo son controles nativos (radios, campo, botones). El foco no usa temporizadores: tras cada acción lo
 * recoloca un efecto cuando la vista ya refleja la respuesta.
 */
import { useEffect, useId, useRef, useState } from 'react';
import {
  accionDeAvance, decisionDeReserva, repetirUsdDe, formatoUsdFino, importeDeCobro, reservasAbiertasDe, reservasDe, type ReservaDeGeminiWeb, type VistaDeReelWeb,
} from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO, Firma } from './decisiones';

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
};

/** Gasto de Gemini con las reservas: abiertas, liquidadas y el total comprometido. Solo existe si hay alguna reserva. */
function GastoDeReservas({ v, titulo }: { v: VistaDeReelWeb; titulo: React.Ref<HTMLHeadingElement> }) {
  const g = v.gasto.gemini;
  const r = g.reservas;
  if (!r) return null;
  return (
    <div className="grid gap-1" data-gasto-reservas>
      <h3 ref={titulo} tabIndex={-1} className="font-semibold outline-none focus-visible:outline-2 focus-visible:outline-cobalto">Gasto de Gemini</h3>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 tabular-nums">
        <dt>Cargos confirmados</dt><dd className="text-right">{formatoUsdFino(g.modelosUsd)}</dd>
        <dt>Reservas abiertas</dt><dd className="text-right">{formatoUsdFino(r.abiertasUsd)}</dd>
        <dt>Reservas liquidadas</dt><dd className="text-right">{formatoUsdFino(r.liquidadasUsd)}</dd>
        {g.comprometidoUsd !== undefined && <><dt className="font-semibold">Comprometido</dt><dd className="text-right font-semibold">{formatoUsdFino(g.comprometidoUsd)}</dd></>}
      </dl>
      <ul className="grid gap-0.5 text-tinta/80">
        {r.detalle.map((x) => (
          <li key={x.reservaId}>
            <b>{x.taskId}</b> · {x.estado === 'abierta' ? 'abierta' : 'liquidada'} · reservado {formatoUsdFino(x.estimadoUsd)}
            {x.estado === 'liquidada' ? ` · cargo ${formatoUsdFino(x.cargoUsd ?? 0)}` : ''}
            {x.decision ? ` · ${x.decision.resultado === 'cobrada' ? 'cobrada' : 'no cobrada'} por ${x.decision.persona}` : ''} · {fecha(x.fecha)}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ReservaDeGasto({ v }: { v: VistaDeReelWeb }) {
  const abiertas = reservasAbiertasDe(v);
  const { aviso, decidir, ocupado } = useReel();
  const idCampo = useId();
  const idError = useId();
  const [elegida, setElegida] = useState<string>();
  const [texto, setTexto] = useState('');
  const [errorDeImporte, setErrorDeImporte] = useState<string>();
  // La confirmación de «No cobrada» pertenece a UNA reserva: si cambia la elegida o desaparece, se cierra y se desmarca.
  const [confirmadaId, setConfirmadaId] = useState<string>();
  const [comprobado, setComprobado] = useState(false);
  // Dónde recolocar el foco cuando termine la acción pendiente: el control usado si falló, el gasto si salió bien.
  const [volverA, setVolverA] = useState<'cobrada' | 'no_cobrada' | 'comprobado' | 'gasto'>();
  const seccion = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const tituloDeConfirmacion = useRef<HTMLParagraphElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const reserva: ReservaDeGeminiWeb | undefined = abiertas.find((r) => r.reservaId === elegida) ?? abiertas[0];
  const bloqueada = Boolean(v.bloqueo?.reservaIds?.length);
  const confirmando = Boolean(reserva && confirmadaId === reserva.reservaId);
  useEffect(() => {
    if (confirmadaId && confirmadaId !== reserva?.reservaId) { setConfirmadaId(undefined); setComprobado(false); }
  }, [confirmadaId, reserva?.reservaId]);

  useEffect(() => {
    if (!volverA) return;
    const soltar = () => setVolverA(undefined);
    document.addEventListener('pointerdown', soltar, { once: true });
    return () => document.removeEventListener('pointerdown', soltar);
  }, [volverA]);
  useEffect(() => {
    if (!volverA || ocupado) return;
    const activo = document.activeElement;
    const perdido = !activo || activo === document.body || !activo.isConnected || (activo as HTMLButtonElement).disabled;
    if (perdido || volverA === 'gasto') {
      const destino = volverA === 'gasto' ? titulo.current : seccion.current?.querySelector<HTMLElement>(`[data-foco="${volverA}"]:not(:disabled)`) ?? titulo.current;
      destino?.focus();
    }
    setVolverA(undefined);
  }, [volverA, ocupado, v]);
  // Al abrir la confirmación, el foco va a su título (se lee el aviso entero); al cancelarla vuelve a «No cobrada».
  useEffect(() => {
    if (confirmando) tituloDeConfirmacion.current?.focus();
  }, [confirmando]);

  const resolver = async (resultado: 'cobrada' | 'no_cobrada') => {
    if (!reserva) return;
    if (resultado === 'no_cobrada' && confirmadaId !== reserva.reservaId) return;
    let importeUsd: number | undefined;
    if (resultado === 'cobrada') {
      const c = importeDeCobro(texto, reserva.estimadoUsd);
      if (c.error) {
        setErrorDeImporte(c.error);
        campo.current?.focus();
        return;
      }
      importeUsd = c.importeUsd;
    }
    setErrorDeImporte(undefined);
    const ok = await decidir(decisionDeReserva(resultado, reserva.reservaId, importeUsd) as never);
    // Tras cualquier resultado la casilla vuelve a estar desmarcada: cada intento de «No cobrada» se vuelve a confirmar.
    setComprobado(false);
    if (ok) {
      setConfirmadaId(undefined);
      setTexto('');
      setVolverA('gasto');
    } else setVolverA(resultado === 'no_cobrada' ? 'comprobado' : 'cobrada');
  };

  // Con trabajo en marcha, una reserva abierta es una llamada normal en vuelo: sin panel de caída ni acciones.
  if (abiertas.length && v.trabajo.avanzando) {
    return (
      <section ref={seccion} aria-label="Gasto de Gemini" className="mt-3 grid gap-1.5 rounded-lg border border-tinta/15 bg-white/50 p-2 text-[11px] leading-snug" onPointerDown={(e) => e.stopPropagation()}>
        <p className="font-semibold">En curso: hay una llamada a Gemini en marcha. Cuando termine se liquida sola.</p>
        <GastoDeReservas v={v} titulo={titulo} />
      </section>
    );
  }
  // Sin reservas abiertas solo queda el resumen del gasto, si lo hay.
  if (!abiertas.length) {
    if (!reservasDe(v).length) return null;
    const siguiente = v.paso === 'analisis' ? accionDeAvance(v) : undefined;
    const repetir = repetirUsdDe(v);
    return (
      <section ref={seccion} aria-label="Gasto de Gemini" className="mt-3 grid gap-1.5 rounded-lg border border-tinta/15 bg-white/50 p-2 text-[11px] leading-snug" onPointerDown={(e) => e.stopPropagation()}>
        <GastoDeReservas v={v} titulo={titulo} />
        {siguiente && repetir !== undefined && repetir > 0 && (
          <p className="font-semibold">«{siguiente}» volverá a pedir a Gemini la parte que se perdió (hasta {formatoUsdFino(repetir)}), solo si cabe bajo el tope de gasto.</p>
        )}
      </section>
    );
  }

  return (
    <section ref={seccion} aria-label="Reserva de gasto abierta" className="mt-3 grid gap-2.5 rounded-lg border border-[#b8321c]/40 bg-white/60 p-2 text-[11px] leading-snug"
      onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape' && confirmando) { e.stopPropagation(); setConfirmadaId(undefined); setComprobado(false); setVolverA('no_cobrada'); } }}>
      <p className="font-semibold text-[#b8321c]">
        {abiertas.length === 1 ? 'Una llamada de pago quedó a medias' : `${abiertas.length} llamadas de pago quedaron a medias`}
      </p>
      <p>{bloqueada ? v.bloqueo!.motivo : 'El estudio cayó justo antes de enviar la llamada: puede que no se enviara nada, pero el importe sigue contando.'}</p>
      {repetirUsdDe(v) ? (
        <p>Después de declararla, continuar volverá a pedir a Gemini la parte perdida (hasta {formatoUsdFino(repetirUsdDe(v)!)}), solo si cabe bajo el tope.</p>
      ) : null}
      <p><b>Qué comprobar:</b> en el panel de uso y facturación de Gemini, si la llamada se cobró y por cuánto. Decláralo aquí; el estudio no lo comprueba con el proveedor.</p>

      <fieldset className="grid min-w-0 gap-1 border-0 p-0" disabled={ocupado || confirmando}>
        <legend className="mb-0.5 font-semibold">{abiertas.length > 1 ? 'Reserva que declaras' : 'Reserva abierta'}</legend>
        {abiertas.map((r) => (
          <label key={r.reservaId} className="flex min-w-0 items-start gap-1.5 rounded-md border border-tinta/15 px-2 py-1.5">
            {abiertas.length > 1 && <input type="radio" name={`reserva-${idCampo}`} className="mt-0.5" checked={r.reservaId === reserva?.reservaId} onChange={() => { setElegida(r.reservaId); setErrorDeImporte(undefined); }} />}
            <span className="min-w-0 break-words"><b>{r.taskId}</b> · reservado {formatoUsdFino(r.estimadoUsd)} · {fecha(r.fecha)}</span>
          </label>
        ))}
      </fieldset>

      {!confirmando ? (
        <div className="grid gap-1.5">
          <label htmlFor={idCampo} className="font-semibold">Importe cobrado, si lo conoces (USD, opcional)</label>
          <input id={idCampo} ref={campo} inputMode="decimal" autoComplete="off" value={texto} disabled={ocupado} placeholder={reserva ? `Hasta ${formatoUsdFino(reserva.estimadoUsd).replace(' USD', '')}` : undefined}
            aria-invalid={errorDeImporte ? true : undefined} aria-describedby={errorDeImporte ? idError : undefined}
            onChange={(e) => { setTexto(e.target.value); setErrorDeImporte(undefined); }}
            className="w-full min-w-0 max-w-[12rem] rounded-lg border border-tinta/20 bg-white/80 px-2 py-1.5 text-xs" />
          {errorDeImporte && <p id={idError} role="alert" className="font-semibold text-[#b8321c]">{errorDeImporte}</p>}
          <p className="text-tinta/70">Vacío: se cuenta lo reservado. Mayor que 0 y no mayor que lo reservado.</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-foco="cobrada" className={BOTON_PRINCIPAL} disabled={ocupado || !reserva} onClick={() => void resolver('cobrada')}>Cobrada</button>
            <button type="button" data-foco="no_cobrada" className={BOTON_SECUNDARIO} disabled={ocupado || !reserva} onClick={() => { if (reserva) setConfirmadaId(reserva.reservaId); setComprobado(false); }}>No cobrada</button>
          </div>
        </div>
      ) : reserva && (
        <div role="group" aria-labelledby={`${idCampo}-conf`} className="grid gap-1.5 rounded-md border border-[#b8321c] bg-[#b8321c]/10 p-2">
          <p id={`${idCampo}-conf`} ref={tituloDeConfirmacion} tabIndex={-1} className="font-semibold outline-none focus-visible:outline-2 focus-visible:outline-cobalto">
            Confirmar «No cobrada»: {formatoUsdFino(reserva.estimadoUsd)} en juego
          </p>
          <p>
            Si la llamada sí se cobró, el gasto quedará contado de menos ({formatoUsdFino(reserva.estimadoUsd)} sin contar) y el estudio podrá repetir el envío por encima del tope.
            Comprueba el panel de uso y facturación de Gemini antes de confirmar.
          </p>
          <label className="flex items-start gap-1.5">
            <input type="checkbox" data-foco="comprobado" className="mt-0.5" checked={comprobado} disabled={ocupado} onChange={(e) => setComprobado(e.target.checked)} />
            <span>He comprobado en Gemini que esta llamada no se cobró.</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" data-foco="confirmar" className={BOTON_PRINCIPAL} disabled={ocupado || !comprobado} onClick={() => void resolver('no_cobrada')}>Confirmar «No cobrada»</button>
            <button type="button" className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => { setConfirmadaId(undefined); setComprobado(false); setVolverA('no_cobrada'); }}>Volver</button>
          </div>
        </div>
      )}
      {aviso && <p role="alert" className="font-semibold text-[#b8321c]">{aviso}</p>}
      <GastoDeReservas v={v} titulo={titulo} />
      <Firma />
    </section>
  );
}
