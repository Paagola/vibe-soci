import { useRef, useState, type RefObject } from 'react';
import { revisionCreativaDe, type RevisionCreativaWeb, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { ControlesDeParada } from './decisiones';
import { DialogoDeParada } from './dialogoDeParada';

type Similitud = RevisionCreativaWeb['similitud'];

const VEREDICTO = {
  dentro_del_limite: 'Dentro del límite',
  supera_el_limite: 'Suspendido · supera el límite',
  sin_evidencia: 'Sin evidencia para evaluar',
} satisfies Record<Similitud['estado'], string>;

const RASGO = { conservado: 'Conservado', no_conservado: 'No conservado', sin_evidencia: 'Sin evidencia' };
const EJE = { idea: 'Idea', fotografia: 'Fotografía', edicion: 'Edición' };
const VALOR = { mejora: 'Mejora', neutro: 'Neutro', empeora: 'Empeora' };
const SEGUNDOS = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });

export function ResumenDeSimilitud({ similitud }: { similitud: Similitud }) {
  return (
    <div className="mb-3 rounded-xl border border-tinta/15 px-3 py-2 text-sm [overflow-wrap:anywhere]">
      <p className="text-xs font-semibold">Límite de similitud</p>
      <p className="font-bold">{VEREDICTO[similitud.estado]}</p>
      <p className="mt-1 text-xs">{similitud.evidencia[0] ?? 'No se registraron motivos.'}</p>
    </div>
  );
}

function DetalleDeRevision({ revision }: { revision: RevisionCreativaWeb }) {
  const { similitud, fidelidad, cambios } = revision;
  return (
    <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      <section className="rounded-xl bg-tinta/5 p-3">
        <h3 className="text-base font-bold">Límite de similitud</h3>
        <p className="font-bold">{VEREDICTO[similitud.estado]}</p>
        {similitud.evidencia.length > 0 ? (
          <ul className="mt-1 list-disc space-y-1 ps-5">
            {similitud.evidencia.map((motivo, i) => <li key={i}>{motivo}</li>)}
          </ul>
        ) : <p className="mt-1">No se registraron motivos.</p>}
      </section>

      <section>
        <h3 className="text-base font-bold">Rasgos elegidos de la referencia</h3>
        {fidelidad.rasgos.length > 0 ? (
          <ul role="list" className="mt-1 divide-y divide-tinta/15">
            {fidelidad.rasgos.map((rasgo) => (
              <li key={rasgo.id} className="py-2">
                <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <strong>{rasgo.nombre}</strong>
                  <span className="rounded-full bg-tinta/5 px-2 py-0.5 text-xs font-bold">{RASGO[rasgo.estado]}</span>
                </p>
                {rasgo.evidencia && <p className="mt-1">{rasgo.evidencia}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="mt-1">No hay rasgos evaluados.</p>}
      </section>

      <section>
        <h3 className="text-base font-bold">Cambios y su valor</h3>
        {cambios.length > 0 ? (
          <ul role="list" className="mt-2 grid gap-2">
            {cambios.map((cambio, i) => (
              <li key={i} className="rounded-xl border border-tinta/15 p-3">
                <h4 className="font-bold">{EJE[cambio.eje]}</h4>
                {(cambio.tramo || cambio.banda) && <p className="text-xs">{[cambio.tramo, cambio.banda].filter(Boolean).join(' · ')}</p>}
                <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                  <div className="min-w-0 rounded-lg bg-tinta/5 px-3 py-2">
                    <dt className="text-xs font-bold">Referencia</dt>
                    <dd>{cambio.referencia}</dd>
                  </div>
                  <div className="min-w-0 rounded-lg bg-tinta/5 px-3 py-2">
                    <dt className="text-xs font-bold">Propuesta</dt>
                    <dd>{cambio.propuesta}</dd>
                  </div>
                  <div className="min-w-0 sm:col-span-2">
                    <dt className="text-xs font-bold">Valor del cambio · {cambio.verificacion?.estado === 'pendiente' ? 'Pendiente de verificar' : VALOR[cambio.evaluacion]}</dt>
                    <dd>{cambio.valor}</dd>
                  </div>
                  {cambio.verificacion?.estado === 'verificada' && (
                    <div className="min-w-0 sm:col-span-2">
                      <dt className="text-xs font-bold">Verificado a los {SEGUNDOS.format(cambio.verificacion.tiempoS)} s</dt>
                      <dd>{cambio.verificacion.observacion}</dd>
                    </div>
                  )}
                </dl>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1">No hay cambios evaluados.</p>}
      </section>
    </div>
  );
}

export function MandosDeRevisionCreativa({ v, focoAlternativo }: { v: VistaDeReelWeb; focoAlternativo: RefObject<HTMLButtonElement | null> }) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const { descartarAviso } = useReel();
  const revision = revisionCreativaDe(v);
  const pendiente = v.paradaPendiente?.parada === 'master' ? v.paradaPendiente : undefined;
  const cerrar = () => {
    setAbierto(false);
    requestAnimationFrame(() => (boton.current ?? focoAlternativo.current)?.focus());
  };

  return (
    <>
      {revision && (
        <button ref={boton} type="button" aria-haspopup="dialog"
          className={`min-h-8 rounded-full px-3 text-xs font-semibold ${pendiente ? 'bg-mostaza text-tinta' : 'bg-papel/15 text-papel'}`}
          onClick={() => { descartarAviso(); setAbierto(true); }}>Revisión creativa</button>
      )}
      {abierto && (
        <DialogoDeParada titulo="Revisión creativa del máster" cerrar={cerrar} revisionDeAcciones={pendiente?.huella}>
          {revision ? (
            <>
              <DetalleDeRevision revision={revision} />
              <ControlesDeParada key={v.paradas.master.huellaVigente} v={v} parada="master" aprobar="Aprobar el máster" firmaEnCampo alDecidir={cerrar} />
            </>
          ) : <p role="status">La revisión de este corte ya no está disponible.</p>}
        </DialogoDeParada>
      )}
    </>
  );
}
