import type { BloqueoPresupuesto, PresupuestoEtapa } from '@/lib/reelEnChat';

const usd = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 9 });
export const importeReelChat = (importe: number) => `${usd.format(importe)} USD`;

const estadoDePresupuesto: Record<PresupuestoEtapa['estado'], string> = {
  cotizando: 'Calculando presupuesto',
  por_autorizar: 'Pendiente de autorización',
  reservado: 'Reservado',
  en_curso: 'En curso',
  liquidado: 'Liquidado',
  liberado: 'Reserva liberada',
  incierto: 'Pendiente de conciliación',
};

export function PresupuestoDeEtapa({ etapa, presupuesto }: { etapa: 'Preparación' | 'Vídeo'; presupuesto: PresupuestoEtapa }) {
  return (
    <div className="space-y-2 rounded-xl border border-border p-3">
      <h3 className="font-semibold">Presupuesto de {etapa.toLowerCase()}</h3>
      <p className="text-muted-foreground">{estadoDePresupuesto[presupuesto.estado]}</p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">
        {presupuesto.estimadoUsd !== undefined && <div><dt>Estimado</dt><dd>{importeReelChat(presupuesto.estimadoUsd)}</dd></div>}
        {presupuesto.maximoUsd !== undefined && <div><dt>Máximo</dt><dd className="font-semibold">{importeReelChat(presupuesto.maximoUsd)}</dd></div>}
        <div><dt>Reserva</dt><dd>{importeReelChat(presupuesto.reservadoUsd)}</dd></div>
        <div><dt>Cargo confirmado</dt><dd>{presupuesto.cargoUsd === undefined ? 'Pendiente de confirmar' : importeReelChat(presupuesto.cargoUsd)}</dd></div>
      </dl>
      {presupuesto.partidas.length > 0 && (
        <ul aria-label={`Partidas de ${etapa.toLowerCase()}`} className="space-y-1 text-muted-foreground">
          {presupuesto.partidas.map((partida) => <li key={partida.id}>{partida.concepto} · {importeReelChat(partida.estimadoUsd)}</li>)}
        </ul>
      )}
      <p className="wrap-anywhere text-muted-foreground">Revisión · {presupuesto.revision}</p>
    </div>
  );
}

export function LimiteDeEtapa({ bloqueo, motivoId }: { bloqueo: BloqueoPresupuesto; motivoId: string }) {
  const etapa = bloqueo.etapa === 'video' ? 'el vídeo' : 'la preparación';
  return (
    <div className="space-y-1 rounded-xl border border-border p-3">
      {bloqueo.motivo !== 'incertidumbre' && (
        <p id={motivoId} className="font-semibold">{bloqueo.motivo === 'saldo' ? 'Saldo insuficiente' : 'Tope insuficiente'} para {etapa}.</p>
      )}
      {bloqueo.solicitadoUsd !== undefined && <p>Solicitado · {importeReelChat(bloqueo.solicitadoUsd)}</p>}
      {bloqueo.disponibleUsd !== undefined ? <p>Disponible · {importeReelChat(bloqueo.disponibleUsd)}</p>
        : bloqueo.motivo === 'saldo' && <p>Saldo desconocido</p>}
      {bloqueo.topeUsd !== undefined && <p>Tope · {importeReelChat(bloqueo.topeUsd)}</p>}
    </div>
  );
}
