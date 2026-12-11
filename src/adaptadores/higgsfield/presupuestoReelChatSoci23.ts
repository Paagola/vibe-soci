import { z } from 'zod';
import { huella } from '../../dominio/reel/huella.js';
import type { OpcionesDelRegistro } from '../ficheros/RegistroDePilotoVideoFicheros.js';
import { HistorialDePilotoNoConciliado } from '../../puertos/RegistroDePilotoVideo.js';

const HISTORICO_CENTAVOS = 920;
const PRESUPUESTO_NUEVO_CENTAVOS = 718;
const EntradaConciliada = z.strictObject({
  clave: z.string().min(1), requestId: z.string().min(1), importeUsd: z.number().positive(),
});
const ConciliacionSoci23 = z.strictObject({
  cuentaId: z.string(),
  historico: z.array(EntradaConciliada).min(1),
});
export const SaldoConciliadoSoci23 = ConciliacionSoci23.extend({
  saldoTrasHistoricoUsd: z.number().nonnegative(),
});
export type ConciliacionSoci23 = z.input<typeof ConciliacionSoci23>;

/** Política exclusiva para la cuenta conciliada. El manifiesto de SOCI-23 se compara con el registro durante la reserva. */
export function presupuestoReelChatSoci23(cuentaId: string, entrada: ConciliacionSoci23) {
  const { cuentaId: cuentaConciliada, historico } = ConciliacionSoci23.parse(entrada);
  const diezmilesDeDolar = (importe: number) => Math.round(importe * 10_000);
  if (cuentaConciliada !== cuentaId
    || new Set(historico.map(e => e.clave)).size !== historico.length
    || new Set(historico.map(e => e.requestId)).size !== historico.length
    || historico.reduce((total, e) => total + diezmilesDeDolar(e.importeUsd), 0) !== HISTORICO_CENTAVOS * 100) {
    throw new HistorialDePilotoNoConciliado();
  }
  const validarHistorial: NonNullable<OpcionesDelRegistro['validarHistorial']> = entradas => {
    if (!historico.every(anterior => {
      const actual = Object.hasOwn(entradas, anterior.clave) ? entradas[anterior.clave] : undefined;
      return actual?.estado === 'completado' && actual.requestId === anterior.requestId
        && diezmilesDeDolar(actual.estimadoUsd) === diezmilesDeDolar(anterior.importeUsd);
    })) throw new HistorialDePilotoNoConciliado();
  };
  return {
    historicoConciliadoUsd: HISTORICO_CENTAVOS / 100,
    topeUsd: (HISTORICO_CENTAVOS + PRESUPUESTO_NUEVO_CENTAVOS) / 100,
    identidad: huella(['soci-23', cuentaConciliada, [...historico].sort((a, b) => a.clave.localeCompare(b.clave))]),
    validarHistorial,
  };
}
