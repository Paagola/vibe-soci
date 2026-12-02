import type { ShotContract } from '../../dominio/reel/contratos/plano.js';
import { bordeDeSalidaMagi, tiemposMagi } from '../../dominio/reel/movimientoMagi.js';
import { FPS_MULTITOMA, SEGUNDOS_MULTITOMA } from '../../dominio/reel/multitoma.js';

function segundos(instante: number): string {
  return String(Number(instante.toFixed(6)));
}

export function compilarPromptMagi(contrato: ShotContract, duracionSegundos?: number): string {
  const { medio, magiEnIngles, movimientoSujeto } = contrato;
  if (medio !== 'video') throw new Error('Magi requiere un contrato de vídeo.');
  if (!magiEnIngles) throw new Error('El contrato Magi requiere dirección técnica en inglés.');
  const { contacto, salida } = tiemposMagi(contrato, duracionSegundos);
  const { direccion, salidaCompleta, contactoFrame } = movimientoSujeto;
  const borde = bordeDeSalidaMagi(direccion);
  if (salidaCompleta && !borde) throw new Error('La salida completa de Magi debe indicar un borde del cuadro.');
  const trayectoria = borde ? 'toward ' + borde.nombre : {
    hacia_camara: 'toward the camera', se_aleja: 'away from the camera',
    sin_desplazamiento: 'without moving the subject across the frame', otra: 'along the path described above',
    izquierda: '', derecha: '', arriba: '', abajo: '',
  }[direccion];
  return [
    'Preserve the identity, shape, and appearance of ' + magiEnIngles.sujeto + ' from the approved reference frames.',
    'Initial state: ' + magiEnIngles.estadoInicial,
    'One continuous gesture only: ' + magiEnIngles.gestoUnico + '. Move ' + trayectoria + '.',
    'Hand contact' + (contactoFrame === undefined ? '' : ' at ' + segundos(contacto) + ' seconds') + ': ' + magiEnIngles.agarreMano,
    'Camera: ' + magiEnIngles.camara,
    'Keep the subject upright and never rotated. No duplicate subjects, cuts, jumps, or dissolves.',
    salidaCompleta
      ? 'The whole moving subject, including any gripping hand, must leave through ' + borde?.nombre
        + ' before ' + segundos(salida) + ' seconds and remain completely out of frame.'
      : 'Keep the subject fully inside the frame.',
    'Final state: ' + magiEnIngles.estadoFinal,
    ...magiEnIngles.continuidad, ...magiEnIngles.prohibiciones,
    'Keep the title area clear and render no text, titles, captions, or watermarks.',
  ].join('\n');
}

export function compilarPromptMultitoma(contratos: readonly ShotContract[]): string {
  const libres = FPS_MULTITOMA * SEGUNDOS_MULTITOMA - contratos.reduce((total, c) => total + c.duration.targetFrames, 0);
  let inicio = 0;
  let margenAnterior = 0;
  const tomas = contratos.flatMap((contrato, i) => {
    const ingles = contrato.magiEnIngles!;
    const margen = Math.round((i + 1) * libres / contratos.length);
    const fin = inicio + contrato.duration.targetFrames + margen - margenAnterior;
    const bloque = [
      `SHOT ${i + 1} [${segundos(inicio / FPS_MULTITOMA)}–${segundos(fin / FPS_MULTITOMA)} s] · Image ${i + 1} guides the exact camera size, angle and framing.`,
      `Start: ${ingles.estadoInicial}. Action: ${ingles.gestoUnico}. Contact: ${ingles.agarreMano}. End: ${ingles.estadoFinal}.`,
      `Camera: ${ingles.camara}. ${ingles.continuidad.join(' ')} ${ingles.prohibiciones.join(' ')}`,
    ];
    inicio = fin;
    margenAnterior = margen;
    return bloque;
  });
  return [
    `Create exactly ${contratos.length} shots in ${SEGUNDOS_MULTITOMA} seconds, in the order of the numbered reference images.`,
    'Use a clean hard cut at each listed boundary and no cuts inside shots. No morphs, fades, split screens or blended angles.',
    'Preserve the same subject, hands, props and action across cuts. Continue the gesture at the prior state. Place the important part of each action in the middle of its shot. No titles or watermarks.',
    ...tomas,
  ].join('\n');
}
