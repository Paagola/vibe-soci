import { useRef, useState, type RefObject } from 'react';
import { formatoUsd, type MetricasDePlanificacionWeb, type PlanificacionDelReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { DialogoDeParada } from './dialogoDeParada';

const FASES = { referencia: 'Referencia', detalle: 'Detalle', direccion: 'Dirección' };
const METRICAS = [
  ['llamadas', 'Llamadas'],
  ['imagenes', 'Imágenes'],
  ['segundosVideo', 'Vídeo'],
  ['tokensEntrada', 'Tokens de entrada'],
  ['tokensSalida', 'Tokens de salida'],
  ['duracionMs', 'Duración de la fase'],
] as const satisfies readonly [keyof MetricasDePlanificacionWeb, string][];
const numero = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 });

function MetricasDeFase({ datos, titulo, vacio }: { datos?: MetricasDePlanificacionWeb; titulo: string; vacio: string }) {
  const filas = METRICAS.flatMap(([campo, etiqueta]) => {
    const valor = datos?.[campo];
    if (valor === undefined) return [];
    const tiempo = campo === 'segundosVideo' || campo === 'duracionMs';
    return [{ campo, etiqueta, texto: `${numero.format(campo === 'duracionMs' ? valor / 1000 : valor)}${tiempo ? ' s' : ''}` }];
  });
  return (
    <div className="min-w-0 rounded-lg bg-tinta/5 px-3 py-2">
      <h5 className="font-bold">{titulo}</h5>
      {filas.length ? (
        <dl className="mt-1 grid gap-1">
          {filas.map(({ campo, etiqueta, texto }) => (
            <div key={campo} className="flex flex-wrap justify-between gap-x-3">
              <dt>{etiqueta}</dt>
              <dd className="font-semibold tabular-nums">{texto}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="mt-1">{vacio}</p>}
    </div>
  );
}

function DetalleDePlanificacion({ planificacion }: { planificacion: PlanificacionDelReelWeb }) {
  const { dudas, fases } = planificacion;
  return (
    <div className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
      <section>
        <h3 className="text-base font-bold">Dudas de la referencia</h3>
        {dudas?.length ? (
          <ul role="list" className="mt-1 divide-y divide-tinta/15">
            {dudas.map(({ tramoId, tIn, tOut, motivo }, i) => (
              <li key={i} className="py-2">
                <p className="font-semibold">{tramoId} <span className="whitespace-nowrap tabular-nums">· {numero.format(tIn)}–{numero.format(tOut)} s</span></p>
                <p className="mt-1">{motivo}</p>
              </li>
            ))}
          </ul>
        ) : <p className="mt-1">{dudas ? 'No se detectaron dudas.' : 'Las dudas aún no se han evaluado.'}</p>}
      </section>
      <section>
        <h3 className="text-base font-bold">Previsión y registro por fase</h3>
        {fases.length ? (
          <ul role="list" className="mt-2 grid gap-3">
            {fases.map(({ fase, previsto, registrado, estimadoUsd }) => (
              <li key={fase} className="rounded-xl border border-tinta/15 p-3">
                <h4 className="font-bold">{FASES[fase]}</h4>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <MetricasDeFase datos={previsto} titulo="Previsto" vacio="Sin previsión disponible." />
                  <MetricasDeFase datos={registrado} titulo="Registrado" vacio="Sin datos registrados." />
                </div>
                {estimadoUsd !== undefined && (
                  <p className="mt-2 text-xs">Coste estimado <strong className="tabular-nums">{estimadoUsd > 0 && estimadoUsd < 0.01 ? '< 0,01 USD' : formatoUsd(estimadoUsd)}</strong></p>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="mt-1">Todavía no hay métricas por fase.</p>}
      </section>
    </div>
  );
}

export function MandosDePlanificacion({ planificacion, focoAlternativo }: {
  planificacion?: PlanificacionDelReelWeb;
  focoAlternativo: RefObject<HTMLButtonElement | null>;
}) {
  const { conexion } = useReel();
  const [abierto, setAbierto] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const interrumpida = conexion === 'reconectando' || conexion === 'cerrada';
  const cerrar = () => {
    setAbierto(false);
    requestAnimationFrame(() => (boton.current ?? focoAlternativo.current)?.focus());
  };

  return (
    <>
      {planificacion && (
        <button ref={boton} type="button" aria-haspopup="dialog" className="min-h-8 rounded-full bg-papel/15 px-3 text-xs font-semibold text-papel"
          onClick={() => setAbierto(true)}>Planificación</button>
      )}
      {abierto && (
        <DialogoDeParada titulo="Planificación del reel" cerrar={cerrar} mostrarAviso={false}>
          <p role="status" className={interrumpida ? 'rounded-xl border border-tinta/15 bg-mostaza/20 px-3 py-2' : 'sr-only'}>
            {interrumpida && planificacion && 'Conexión interrumpida. Se muestra la última planificación recibida.'}
          </p>
          {planificacion ? <DetalleDePlanificacion planificacion={planificacion} /> : <p role="status">La planificación ya no está disponible.</p>}
        </DialogoDeParada>
      )}
    </>
  );
}
