/**
 * La comprobación de salida de posts (comprobacionSalida.ts + RevisorVisual) aplicada a una imagen de reel:
 * un fotograma Nano frente a la foto real, o una muestra (inicio, contacto, salida) de un bruto Magi
 * frente a su fotograma aprobado. Checklist de elementos, recuento, anatomía, añadidos, texto y toma.
 */
import { decidirSalida, RevisionAutomatica } from '../../dominio/comprobacionSalida.js';
import { textoDelInventario, type ElementoComparable } from '../../dominio/inventario.js';
import type { DetectorManos } from '../../puertos/DetectorManos.js';
import type { RevisorVisual } from '../../puertos/RevisorVisual.js';

export interface OpcionesRevisionReel {
  /** La toma cuenta en la decisión solo si el plano pide otra toma distinta de la foto real. */
  exigirOtraToma?: boolean;
  detectorManos?: DetectorManos;
  /** Elemento que ha salido del cuadro (muestra de salida): no se espera en la imagen. */
  ausente?: string;
  ahora?: Date;
}

export async function revisarImagenReel(
  revisor: RevisorVisual,
  fotos: { real: string; generada: string },
  elementos: readonly ElementoComparable[],
  opciones: OpcionesRevisionReel = {},
): Promise<RevisionAutomatica> {
  const presentes = elementos.filter(e => e.nombre !== opciones.ausente);
  const lista = presentes.length
    ? textoDelInventario(presentes) + (opciones.ausente ? `. ${opciones.ausente} ya salió del cuadro: si aparece, es un añadido.` : '')
    : `Ningún elemento confirmado queda en cuadro: ${opciones.ausente ?? 'el sujeto'} ya salió. Cualquier elemento visible es un añadido.`;
  const piezas = presentes.flatMap(e => e.recuento !== null && e.recuento > 0 ? [{ nombre: e.nombre, esperado: e.recuento }] : []);
  const checklist = await revisor.comprobarElementos(fotos, lista);
  const toma = await revisor.compararToma(fotos);
  const anatomia = piezas.length ? await revisor.contarAnatomia(fotos.generada, piezas) : undefined;
  if (opciones.detectorManos) {
    const manos = await opciones.detectorManos.detectar(fotos.generada);
    for (const [i, mano] of manos.manos.entries()) {
      if (mano.dedos !== 5) checklist.anatomia.push(`mano ${i + 1} con ${mano.dedos} dedos (${opciones.detectorManos.nombre})`);
    }
    if (!manos.seguro) checklist.seguro = false;
  }
  const decision = decidirSalida(checklist, opciones.exigirOtraToma ? toma : undefined, anatomia);
  return RevisionAutomatica.parse({
    fecha: (opciones.ahora ?? new Date()).toISOString(), revisor: revisor.nombre, frente: fotos.real, lista,
    elementos: decision.elementos, toma: decision.toma, final: decision.final, motivos: decision.motivos,
    respuestas: { checklist, toma, ...(anatomia ? { anatomia } : {}) },
  });
}
