import { join } from 'node:path';
import type { Config } from '../../config.js';
import type { PilotoHappyWanDeReelChat } from '../../aplicacion/productor/presupuestoReelChat.js';
import { RegistroDePilotoVideoFicheros } from '../ficheros/RegistroDePilotoVideoFicheros.js';
import { cuentaDeHiggsfield, type ClienteHiggsfield } from './ClienteHiggsfield.js';
import { presupuestoReelChatSoci23, type ConciliacionSoci23 } from './presupuestoReelChatSoci23.js';
import { GeneradorVideoHappyWan } from './GeneradorVideoHappyWan.js';

/** Composición compartida del piloto de chat y su único registro de vídeo. */
export function crearPilotoHappyWanDeReelChat(config: Config, opciones: {
  cliente: ClienteHiggsfield;
  credencial: string;
  revisionEscena: PilotoHappyWanDeReelChat['revisionEscena'];
  prepararGuia: PilotoHappyWanDeReelChat['prepararGuia'];
  presupuestoSoci23?: ConciliacionSoci23;
  /** Saldo conciliado después de descontar el histórico anterior al perfil; el Productor descuenta el gasto nuevo local. */
  saldo: (cuentaId: string) => number | undefined;
}): PilotoHappyWanDeReelChat {
  if (!/^[^:\s]+:[^:\s]+$/.test(opciones.credencial)) {
    throw new Error('Falta la configuración autorizada del piloto de chat.');
  }
  const cuentaId = opciones.cliente.cuentaId;
  if (cuentaId !== cuentaDeHiggsfield(opciones.credencial)) {
    throw new Error('La cuenta del cliente HTTP no coincide con la cuenta configurada para el piloto.');
  }
  const perfil = opciones.presupuestoSoci23 && presupuestoReelChatSoci23(cuentaId, opciones.presupuestoSoci23);
  const registro = new RegistroDePilotoVideoFicheros(join(config.carpetaDatos, 'gasto', 'happy-wan-piloto.json'), undefined, {
    validarHistorial: perfil?.validarHistorial,
  });
  const topeAnterior = config.happyWanTopeUsd ?? 0;
  const generador = new GeneradorVideoHappyWan(opciones.cliente, opciones.credencial, registro, {
    topeUsd: topeAnterior, conservarCargoEnFallo: true,
  });
  const enviarReservado: PilotoHappyWanDeReelChat['enviarReservado'] = async (peticion, clave, antesDelPost, comprobarVigencia) => {
    const reserva = await registro.obtener(clave);
    if (!reserva) throw new Error('No hay evidencia de reserva para enviar al piloto.');
    return generador.enviarReservado(peticion, reserva, antesDelPost, comprobarVigencia);
  };
  return {
    enviarReservado, revisionEscena: opciones.revisionEscena, prepararGuia: opciones.prepararGuia, registro,
    topeUsd: perfil?.topeUsd ?? topeAnterior, historicoConciliadoUsd: perfil?.historicoConciliadoUsd,
    identidadPresupuesto: perfil?.identidad, saldo: () => opciones.saldo(cuentaId), estimarPreparacion: () => 0, preparar: async () => 0,
    video: {
      cuentaId,
      estimar: peticion => generador.estimar(peticion),
      enviar: async () => { throw new Error('El piloto de chat exige una reserva y una guía vigentes.'); },
      consultar: trabajo => generador.consultar(trabajo),
      descargar: url => generador.descargar(url),
      recuperar: async clave => {
        const entrada = await registro.obtener(clave);
        if (entrada?.requestId && entrada.estado !== 'liberado') return opciones.cliente.trabajoPorId(entrada.requestId);
      },
    },
  };
}
