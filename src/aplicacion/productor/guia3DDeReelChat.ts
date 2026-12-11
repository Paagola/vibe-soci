import { lstat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { ErrorDePresupuestoReelChat, MaterialDeGuia3D, type ExpedienteDeReelChat } from '../../dominio/reel/reelDeChat.js';
import { huella } from '../../dominio/reel/huella.js';
import { identidadDeArchivo } from '../reel/prepararGeneracion.js';
import type { PilotoHappyWanDeReelChat } from './presupuestoReelChat.js';

type Guia = NonNullable<ExpedienteDeReelChat['guia3D']>;
type GuiaVigente = Extract<Guia, { estado: 'vigente' }>;
type GuiaNoVigente = Exclude<Guia, GuiaVigente>;
const ausente = (): GuiaNoVigente => ({ estado: 'ausente', motivo: 'Falta una guía 3D para esta escena.' });
const fallida = (): GuiaNoVigente => ({ estado: 'fallida', motivo: 'No se pudo preparar la guía 3D de esta escena.' });
const obsoleta = (): GuiaNoVigente => ({ estado: 'obsoleta', motivo: 'La guía 3D no coincide con la escena o la revisión vigente.' });

export async function prepararGuia3D(e: ExpedienteDeReelChat, piloto: PilotoHappyWanDeReelChat): Promise<Guia> {
  try {
    const entrada = await piloto.prepararGuia(e);
    if (!entrada) return ausente();
    const material = MaterialDeGuia3D.parse(entrada);
    const referencias = material.fotogramas.map(({ etiqueta, sha256 }) => ({ etiqueta, sha256 }));
    const guia: GuiaVigente = {
      ...material, estado: 'vigente', revisionPropuesta: e.propuesta.revision,
      revision: huella(['guia-3d-reel-chat', e.propuesta.revision, material.escena, material.restricciones, referencias]),
    };
    return await archivosVigentes(guia, piloto) ? guia : fallida();
  } catch {
    return fallida();
  }
}

export function vigenciaDeGuia3D(e: ExpedienteDeReelChat, piloto: PilotoHappyWanDeReelChat, video = false): Guia {
  const guia = e.guia3D ?? ausente();
  if (guia.estado !== 'vigente') return guia;
  try {
    if (guia.escena !== piloto.revisionEscena(e) || guia.revisionPropuesta !== e.propuesta.revision
      || (video && guia.revisionVideo !== e.presupuesto?.video?.revision)) return obsoleta();
  } catch {
    return fallida();
  }
  return guia;
}

async function archivosVigentes(guia: GuiaVigente, piloto: PilotoHappyWanDeReelChat): Promise<boolean> {
  for (const { ruta, sha256 } of guia.fotogramas) {
    if (!isAbsolute(ruta) || !(await lstat(ruta)).isFile() || (await identidadDeArchivo(ruta)).sha256 !== sha256) return false;
  }
  return piloto.verificarEscena ? piloto.verificarEscena(guia) : true;
}

export async function exigirGuia3D(e: ExpedienteDeReelChat, piloto: PilotoHappyWanDeReelChat, video = false): Promise<GuiaVigente> {
  let guia = vigenciaDeGuia3D(e, piloto, video);
  if (guia.estado === 'vigente') {
    try {
      guia = await archivosVigentes(guia, piloto) ? vigenciaDeGuia3D(e, piloto, video) : obsoleta();
    } catch {
      guia = fallida();
    }
  }
  if (guia.estado === 'vigente') return guia;
  e.guia3D = guia;
  const codigo = guia.estado === 'obsoleta' ? 'GUIA_3D_OBSOLETA' : 'GUIA_3D_NO_DISPONIBLE';
  e.bloqueo = { codigo, mensaje: guia.motivo, reintentable: false };
  throw new ErrorDePresupuestoReelChat(codigo, e, guia.motivo);
}

export function instruccionesDeGuia3D(guia: GuiaVigente): string {
  const { camara, posicion, continuidad, objetos } = guia.restricciones;
  return [
    'Respeta las imágenes de la guía 3D y sus restricciones.',
    `Cámara: ${camara}`, `Posición: ${posicion}`, `Continuidad: ${continuidad}`, `Objetos: ${objetos}`,
  ].join('\n');
}
