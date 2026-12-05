import { useId, useLayoutEffect, useRef, useState } from 'react';
import { accionDeLectura, decisionDeLectura, type LecturaReferenciaWeb, type RasgoDeLectura, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { BOTON_PRINCIPAL, BOTON_SECUNDARIO, Firma } from './decisiones';

const segundos = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
const etiquetas = { gancho: 'Gancho', revelado: 'Revelado', ritmo: 'Ritmo', contraste: 'Contraste', emocion: 'Emoción' };

function ListaDeRasgos({ rasgos, seleccion, marcar }: {
  rasgos: (RasgoDeLectura & { tipo?: keyof typeof etiquetas })[];
  seleccion: string[];
  marcar?: (id: string, seleccionado: boolean) => void;
}) {
  const prefijo = useId();
  return (
    <ul className="grid gap-2">
      {rasgos.map(({ id, tipo, descripcion, evidencia }) => (
        <li key={id} className="rounded-xl border border-tinta/15 bg-white/55 px-3 py-2">
          {marcar ? (
            <label className="flex min-h-8 cursor-pointer items-start gap-2 font-semibold">
              <input type="checkbox" className="mt-1 size-4 shrink-0 accent-cobalto" checked={seleccion.includes(id)}
                aria-describedby={evidencia.length ? `${prefijo}-${id}` : undefined}
                onChange={(e) => marcar(id, e.currentTarget.checked)} />
              <span>{tipo && `${etiquetas[tipo]} · `}{descripcion}</span>
            </label>
          ) : (
            <p className="font-semibold">{tipo && `${etiquetas[tipo]} · `}{descripcion}
              {seleccion.includes(id) && <span className="ml-2 text-xs text-cobalto">Conservar</span>}
            </p>
          )}
          {evidencia.length > 0 && (
            <ul id={`${prefijo}-${id}`} className="mt-1 grid gap-1 pl-2 text-xs text-tinta/75 tabular-nums">
              {evidencia.map(({ tramoId, tIn, tOut, bandaId }, i) => (
                <li key={i}>{tramoId} · {segundos.format(tIn)}–{segundos.format(tOut)} s{bandaId && ` · Banda ${bandaId}`}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ul>
  );
}

function borradorDe(lectura: LecturaReferenciaWeb) {
  return {
    huella: lectura.huella, confirmada: lectura.confirmada, conservarIds: lectura.lectura.conservarIds,
    gusto: lectura.lectura.gustoManager ?? '',
  };
}

export function LecturaDeReferencia({ v, lectura, cerrar }: { v: VistaDeReelWeb; lectura: LecturaReferenciaWeb; cerrar: () => void }) {
  const { decidir, ocupado, descartarAviso } = useReel();
  const [borrador, setBorrador] = useState(() => borradorDe(lectura));
  const estado = useRef<HTMLParagraphElement>(null);
  const vigente = borrador.huella === lectura.huella && borrador.confirmada === lectura.confirmada;
  useLayoutEffect(() => {
    if (!vigente && document.activeElement === document.body) estado.current?.focus();
  }, [vigente]);
  const accion = accionDeLectura(v);
  const datos = lectura.lectura;
  const seleccion = vigente ? borrador.conservarIds : datos.conservarIds;
  const descartes = datos.descartes.filter(d => !seleccion.includes(d.id));
  const cambios = borrador.gusto.trim() !== (datos.gustoManager ?? '')
    || borrador.conservarIds.length !== datos.conservarIds.length
    || borrador.conservarIds.some(id => !datos.conservarIds.includes(id));
  const marcar = (id: string, marcado: boolean) => setBorrador((anterior) => ({
    ...anterior,
    conservarIds: marcado ? [...anterior.conservarIds, id] : anterior.conservarIds.filter(x => x !== id),
  }));
  const puedeEnviar = accion && vigente && !ocupado && (accion === 'confirmar_lectura' || cambios);

  return (
    <form className="grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (puedeEnviar) void decidir(decisionDeLectura(accion, borrador.huella, borrador.conservarIds, borrador.gusto)).then(ok => { if (ok) cerrar(); });
    }}>
      {!vigente ? (
        <div className="grid justify-items-start gap-2 rounded-xl border border-tinta/25 p-3">
          <p ref={estado} role="status" tabIndex={-1}>La lectura cambió. Carga la versión actual para revisar la selección.</p>
          <button type="button" className={`${BOTON_SECUNDARIO} min-h-9`} onClick={() => {
            setBorrador(borradorDe(lectura));
            descartarAviso();
            requestAnimationFrame(() => estado.current?.focus());
          }}>Cargar lectura actual</button>
        </div>
      ) : (
        <p ref={estado} role="status" tabIndex={-1}>{ocupado ? 'Guardando la lectura…' : v.trabajo.avanzando
          ? 'El reel está avanzando. Podrás editar la lectura cuando termine.'
          : accion === 'confirmar_lectura' ? 'Marca los rasgos que quieres conservar y confirma la lectura.'
          : accion === 'editar_lectura' ? 'Guardar cambios deja la lectura por confirmar y caduca las aprobaciones que dependen de ella.'
          : 'La lectura está disponible para consultar.'}</p>
      )}
      <fieldset disabled={ocupado} className="grid min-w-0 gap-4">
        <legend className="sr-only">Rasgos que quieres conservar</legend>
        {datos.mecanismos.length > 0 && (
          <section className="grid gap-2">
            <h3 className="font-display text-lg">Mecanismos</h3>
            <ListaDeRasgos rasgos={datos.mecanismos} seleccion={seleccion} marcar={accion && vigente ? marcar : undefined} />
          </section>
        )}
        {datos.recursos.length > 0 && (
          <section className="grid gap-2">
            <h3 className="font-display text-lg">Recursos</h3>
            <ListaDeRasgos rasgos={datos.recursos} seleccion={seleccion} marcar={accion && vigente ? marcar : undefined} />
          </section>
        )}
        {accion && vigente ? (
          <label className="grid gap-1.5 font-semibold">
            <span>¿Qué te gustó de la referencia? <span className="text-xs font-normal">(opcional)</span></span>
            <textarea rows={3} maxLength={2000} value={borrador.gusto} onChange={(e) => setBorrador(anterior => ({ ...anterior, gusto: e.target.value }))}
              className="w-full rounded-xl border border-tinta/25 bg-white/85 px-3 py-2 font-normal" />
          </label>
        ) : datos.gustoManager ? <p><strong>Qué te gustó</strong> · {datos.gustoManager}</p> : null}
      </fieldset>
      {descartes.length > 0 && (
        <section>
          <h3 className="font-display text-lg">Descartes</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {descartes.map(({ id, descripcion, motivo }) => <li key={id}><strong>{descripcion}</strong> · {motivo}</li>)}
          </ul>
        </section>
      )}
      {datos.fichas.length > 0 && (
        <details className="rounded-xl border border-tinta/15 px-3 py-1">
          <summary className="min-h-8 cursor-pointer py-1 font-semibold">Fichas por tramo y banda</summary>
          <ul className="mt-1 grid gap-2 pb-2">
            {datos.fichas.map(({ tramoId, bandaId, ficha }) => (
              <li key={`${tramoId}:${bandaId}`}><strong>{ficha.titulo}</strong> · {tramoId}, banda {bandaId}<p>{ficha.porQueFunciona}</p></li>
            ))}
          </ul>
        </details>
      )}
      {accion && vigente && (
        <div className="flex flex-wrap items-center gap-3 border-t border-tinta/15 pt-3">
          <Firma campoFijo />
          <button type="submit" className={`${BOTON_PRINCIPAL} min-h-9`} disabled={!puedeEnviar}>
            {accion === 'confirmar_lectura' ? 'Confirmar lectura' : 'Guardar cambios'}
          </button>
        </div>
      )}
    </form>
  );
}
