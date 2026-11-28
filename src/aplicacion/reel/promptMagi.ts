import type { ShotContract } from '../../dominio/reel/contratos/plano.js';
import { bordeDeSalidaMagi, tiemposMagi } from '../../dominio/reel/movimientoMagi.js';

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
