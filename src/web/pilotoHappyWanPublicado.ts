import { readFile } from 'node:fs/promises';
import { guiaDeVertidoCasaClassic } from '../adaptadores/guia3d/casaClassic.js';
import { ClienteHiggsfield } from '../adaptadores/higgsfield/ClienteHiggsfield.js';
import { crearPilotoHappyWanDeReelChat } from '../adaptadores/higgsfield/pilotoHappyWanDeReelChat.js';
import { SaldoConciliadoSoci23 } from '../adaptadores/higgsfield/presupuestoReelChatSoci23.js';
import type { PilotoHappyWanDeReelChat } from '../aplicacion/productor/presupuestoReelChat.js';
import type { Config } from '../config.js';

export async function prepararPilotoHappyWanPublicado(
  config: Config,
  simulado: boolean,
  crearCliente = (credencial: string) => new ClienteHiggsfield(credencial),
): Promise<{ real?: PilotoHappyWanDeReelChat; motivo?: string }> {
  const activacion = config.happyWanChat;
  if (!activacion || simulado) return {};
  const credencial = config.hfKey;
  if (!credencial) return { motivo: 'falta HF_KEY.' };
  if (!activacion.topeUsd || !activacion.conciliacion) return { motivo: 'faltan el tope o el manifiesto de SOCI-23.' };

  try {
    const conciliacion = SaldoConciliadoSoci23.parse(JSON.parse(await readFile(activacion.conciliacion, 'utf8')));
    const { saldoTrasHistoricoUsd, ...presupuestoSoci23 } = conciliacion;
    const cliente = crearCliente(credencial);
    const real = crearPilotoHappyWanDeReelChat(config, {
      cliente, credencial, presupuestoSoci23,
      saldo: cuenta => cuenta === presupuestoSoci23.cuentaId ? saldoTrasHistoricoUsd : undefined,
      ...guiaDeVertidoCasaClassic(),
    });
    if (real.topeUsd !== activacion.topeUsd) return { motivo: 'el tope discrepa de la conciliación de SOCI-23.' };
    await real.registro.comprometidoUsd();
    return { real };
  } catch {
    return { motivo: 'el manifiesto, la cuenta o el registro de SOCI-23 no se han podido verificar.' };
  }
}
