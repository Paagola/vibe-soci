/**
 * Las paradas humanas del reel en el lienzo: los botones del nodo que espera (Confirmar inventario, Aprobar, Rechazar con
 * motivo) y las notas adhesivas de las peticiones en cola (gasto, aclaración, escalado a Argon). Cada decisión cita la
 * `revision` vigente (la huella de la parada o de la petición) y la firma la persona; `via` la pone el servidor.
 */
import { useRef, useState } from 'react';
import { Check, PenLine, X } from 'lucide-react';
import {
  decisionDeConciliacion, formatoUsd, resolucionesDeConciliacion, restriccionesDeAprobacionDelMaster, type EleccionDeConciliacion, type ParadaDeReel, type PeticionWeb,
  type VistaDeReelWeb,
} from '@/lib/lienzoReel';
import { cn } from '@/lib/utils';
import { useReel } from './contexto';

const boton = 'inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-[transform,opacity] active:scale-[0.97] disabled:opacity-45 disabled:active:scale-100';
export const BOTON_PRINCIPAL = cn(boton, 'bg-mostaza text-tinta shadow-[0_6px_18px_-8px_rgb(245_197_24/0.9)] hover:brightness-105');
export const BOTON_SECUNDARIO = cn(boton, 'border border-tinta/25 bg-white/60 text-tinta hover:bg-white');

/** La firma de quien decide: un campo pequeño si aún no se sabe. */
export function Firma({ campoFijo = false }: { campoFijo?: boolean }) {
  const { persona, setPersona } = useReel();
  const [editando, setEditando] = useState(!persona);
  if (!campoFijo && !editando && persona) {
    return (
      <button type="button" onClick={() => setEditando(true)} className="inline-flex items-center gap-1 text-[11px] text-mesa-tenue hover:text-tinta">
        <PenLine className="size-3" /> Firma {persona}
      </button>
    );
  }
  return (
    <label className="flex items-center gap-2 text-[11px] text-mesa-tenue">
      Firma
      <input value={persona} onChange={(e) => setPersona(e.target.value.slice(0, 80))} onBlur={() => !campoFijo && persona.trim() && setEditando(false)}
        placeholder="Tu nombre" className="w-32 rounded-md border border-tinta/20 bg-white/70 px-2 py-1 text-xs text-tinta outline-none focus:border-cobalto" />
    </label>
  );
}

/** Los controles de la parada pendiente del nodo. `conceptoId` es la tarjeta elegida en la parada 1. */
export function ControlesDeParada({ v, parada, conceptoId, aprobar = 'Aprobar', alDecidir, firmaEnCampo }: {
  v: VistaDeReelWeb; parada: ParadaDeReel; conceptoId?: string; aprobar?: string; alDecidir?: () => void;
  firmaEnCampo?: boolean;
}) {
  const { decidir, ocupado } = useReel();
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const botonRechazar = useRef<HTMLButtonElement>(null);
  const p = v.paradaPendiente;
  if (!p || p.parada !== parada) return null;
  const revision = p.huella;
  const fase = parada === 'concepto' ? (p.contenido as { fase?: string }).fase : undefined;
  if (fase === 'lectura') return null;
  const inventario = fase === 'inventario';
  const { porSimilitud, porCambiosSinVerificar } = restriccionesDeAprobacionDelMaster(v);
  const puedeAprobar = !porSimilitud && !porCambiosSinVerificar;
  const motivoValido = motivo.trim().length >= 3 && motivo.trim().length <= 500;

  return (
    <div className="lr-controles mt-3 grid gap-2 border-t border-tinta/10 pt-3" onPointerDown={(e) => e.stopPropagation()}>
      {porCambiosSinVerificar && <p className="text-xs font-semibold">Hay cambios pendientes de verificar. Pide cambios antes de aprobar.</p>}
      {inventario ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BOTON_PRINCIPAL} disabled={ocupado} onClick={() => void decidir({ tipo: 'confirmar_inventario', revision })}>
            <Check className="size-3.5" /> Confirmar inventario
          </button>
          <Firma />
        </div>
      ) : rechazando ? (
        <form className="grid gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (motivoValido) void decidir({ tipo: 'rechazar', parada, revision, motivo: motivo.trim() }).then(ok => {
            if (ok) { setRechazando(false); alDecidir?.(); }
          });
        }}>
          <textarea autoFocus aria-label="Motivo del rechazo" value={motivo} onChange={(e) => setMotivo(e.target.value.slice(0, 500))} rows={2} placeholder="¿Qué hay que cambiar? (mín. 3 caracteres)"
            className="resize-none rounded-lg border border-tinta/20 bg-white/80 px-2.5 py-2 text-xs text-tinta outline-none focus:border-cobalto" />
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" className={BOTON_PRINCIPAL} disabled={ocupado || !motivoValido}>Enviar rechazo</button>
            <button type="button" className={BOTON_SECUNDARIO} onClick={() => {
              setRechazando(false);
              requestAnimationFrame(() => botonRechazar.current?.focus());
            }}>Cancelar</button>
            <Firma campoFijo={firmaEnCampo} />
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {puedeAprobar && (
            <button type="button" className={BOTON_PRINCIPAL} disabled={ocupado || (parada === 'concepto' && !conceptoId)}
              onClick={() => void decidir({ tipo: 'aprobar', parada, revision, ...(conceptoId ? { conceptoId } : {}) }).then(ok => { if (ok) alDecidir?.(); })}>
              <Check className="size-3.5" /> {parada === 'concepto' && !conceptoId ? 'Elige un concepto' : aprobar}
            </button>
          )}
          <button ref={botonRechazar} type="button" className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => setRechazando(true)}>
            <X className="size-3.5" /> Rechazar
          </button>
          <Firma campoFijo={firmaEnCampo} />
        </div>
      )}
    </div>
  );
}

const ROTULO_DE_PETICION = (p: PeticionWeb) =>
  p.conciliacion ? (p.conciliacion.objeto === 'video' ? 'Conciliar un envío Magi' : 'Conciliar un fotograma')
    : p.origen === 'critica' && p.peticion.tipo === 'gasto' ? 'Escalar a Argon'
    : p.peticion.tipo === 'gasto' ? 'Gasto' : p.peticion.tipo === 'aclaracion' ? 'Aclaración' : 'Revisión creativa';

/** Una petición en cola como nota adhesiva, con su acción. */
export function NotaDePeticion({ p, giro }: { p: PeticionWeb; giro: number }) {
  const { decidir, ocupado } = useReel();
  const [respuesta, setRespuesta] = useState('');
  const conciliar = resolucionesDeConciliacion(p);
  const aclaracion = p.peticion.tipo === 'aclaracion';
  const resolver = (r: { autorizar?: boolean; respuesta?: string }) => void decidir({ tipo: 'resolver_peticion', peticionId: p.id, revision: p.huella, ...r });
  return (
    <aside aria-label={`Petición: ${ROTULO_DE_PETICION(p)}`} className="lr-nota w-60 p-3.5 text-tinta" style={{ '--giro': `${giro}deg` } as React.CSSProperties} onPointerDown={(e) => e.stopPropagation()}>
      <p className="font-display text-lg">{ROTULO_DE_PETICION(p)}</p>
      <p className="mt-1 text-xs leading-snug">{p.peticion.objetivo}</p>
      {p.peticion.pregunta && <p className="italic mt-1.5 text-sm">«{p.peticion.pregunta}»</p>}
      {p.peticion.estimadoUsd !== undefined && <p className="mt-1.5 text-xs font-semibold">{formatoUsd(p.peticion.estimadoUsd)}</p>}
      {conciliar.length ? (
        <Conciliacion p={p} opciones={conciliar} />
      ) : aclaracion ? (
        <form className="mt-2 grid gap-1.5" onSubmit={(e) => { e.preventDefault(); if (respuesta.trim()) resolver({ respuesta: respuesta.trim() }); }}>
          <textarea value={respuesta} onChange={(e) => setRespuesta(e.target.value)} rows={2} placeholder="Tu respuesta"
            className="resize-none rounded-md border border-tinta/20 bg-white/60 px-2 py-1.5 text-xs outline-none focus:border-cobalto" />
          <button type="submit" className={BOTON_SECUNDARIO} disabled={ocupado || !respuesta.trim()}>Responder</button>
        </form>
      ) : (
        <div className="mt-2.5 flex gap-1.5">
          <button type="button" className={BOTON_PRINCIPAL} disabled={ocupado} onClick={() => resolver({ autorizar: true })}>Autorizar</button>
          <button type="button" className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => resolver({ autorizar: false })}>Denegar</button>
        </div>
      )}
      <div className="mt-2"><Firma /></div>
    </aside>
  );
}

/** Una petición de conciliación: un envío Magi sin respuesta se concilia indicando el trabajo que la persona encontró
 * en el proveedor (request_id y URL de estado) o confirmando que no existe; un fotograma perdido, autorizando
 * regenerarlo. Cada opción manda `conciliacion` con la huella de la petición. */
function Conciliacion({ p, opciones }: { p: PeticionWeb; opciones: ReturnType<typeof resolucionesDeConciliacion> }) {
  const { decidir, ocupado } = useReel();
  const [requestId, setRequestId] = useState('');
  const [urlEstado, setUrlEstado] = useState('');
  const [fallo, setFallo] = useState<string>();
  const enviar = (e: EleccionDeConciliacion) => {
    try {
      setFallo(undefined);
      void decidir(decisionDeConciliacion(p, e));
    } catch (error) {
      setFallo((error as Error).message);
    }
  };
  const campo = 'rounded-md border border-tinta/20 bg-white/60 px-2 py-1.5 text-xs outline-none focus:border-cobalto';
  return (
    <div className="mt-2 grid gap-1.5">
      {opciones.includes('trabajo') && (
        <form className="grid gap-1.5" onSubmit={(e) => { e.preventDefault(); enviar({ tipo: 'trabajo', requestId, urlEstado }); }}>
          <input aria-label="request_id del trabajo" value={requestId} onChange={(e) => setRequestId(e.target.value)} placeholder="request_id" className={campo} />
          <input aria-label="URL de estado del trabajo" value={urlEstado} onChange={(e) => setUrlEstado(e.target.value)} placeholder="https://…/status" className={campo} />
          <button type="submit" className={BOTON_PRINCIPAL} disabled={ocupado || !requestId.trim() || !urlEstado.trim()}>Indicar el trabajo</button>
        </form>
      )}
      {opciones.includes('sinTrabajo') && (
        <button type="button" className={BOTON_SECUNDARIO} disabled={ocupado} onClick={() => enviar({ tipo: 'sinTrabajo' })}>No existe en el proveedor</button>
      )}
      {opciones.includes('regenerarFotograma') && (
        <button type="button" className={BOTON_PRINCIPAL} disabled={ocupado} onClick={() => enviar({ tipo: 'regenerarFotograma' })}>Regenerar (nuevo cargo)</button>
      )}
      {fallo && <p role="alert" className="text-[11px] font-semibold text-[#b8321c]">{fallo}</p>}
    </div>
  );
}
