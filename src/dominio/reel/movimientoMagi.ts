import type { ShotContract } from './contratos/plano.js';

export const bordesDeSalidaMagi = {
  izquierda: { nombre: 'screen left', eje: 'x', signo: -1 },
  derecha: { nombre: 'screen right', eje: 'x', signo: 1 },
  arriba: { nombre: 'the top of the screen', eje: 'y', signo: -1 },
  abajo: { nombre: 'the bottom of the screen', eje: 'y', signo: 1 },
} as const;

type Direccion = ShotContract['movimientoSujeto']['direccion'];

export function bordeDeSalidaMagi(direccion: Direccion) {
  return Object.hasOwn(bordesDeSalidaMagi, direccion)
    ? bordesDeSalidaMagi[direccion as keyof typeof bordesDeSalidaMagi]
    : undefined;
}

export function tiemposMagi(contrato: ShotContract, duracionSegundos?: number) {
  const { targetFrames, fps } = contrato.duration;
  const { contactoFrame, salidaCompleta, antesDelFrame } = contrato.movimientoSujeto;
  const duracion = duracionSegundos ?? targetFrames / fps;
  if (!Number.isFinite(duracion) || duracion <= 0) throw new Error('La duración de Magi debe ser positiva.');
  if (contactoFrame !== undefined && contactoFrame >= targetFrames) {
    throw new Error('El fotograma de contacto debe estar dentro del plano.');
  }
  if (salidaCompleta && antesDelFrame !== undefined && antesDelFrame > targetFrames) {
    throw new Error('El plazo de salida no puede exceder la duración del plano.');
  }
  return {
    contacto: ((contactoFrame ?? targetFrames / 2) / targetFrames) * duracion,
    salida: ((antesDelFrame ?? targetFrames) / targetFrames) * duracion,
  };
}

/** Lo que el mate por diferencia mide en un instante: píxeles del sujeto, su caja y su centro. */
export interface MuestraDeMate {
  t: number;
  area: number;
  caja?: { minX: number; maxX: number; minY: number; maxY: number };
  centro?: { x: number; y: number };
}

export interface DecisionDeDireccion { aprobada: boolean; motivo: string }

const fmt = (t: number) => String(Number(t.toFixed(2)));

/**
 * Regla determinista de la dirección de salida de un bruto Magi.
 * Con salida completa: el sujeto está al inicio, su borde activo avanza hacia el lado declarado sin retroceder,
 * cruza ese borde y no queda nada suyo en cuadro desde el plazo. Si gira en el sitio, se queda o sale por otro
 * lado, se rechaza. Sin salida declarada solo se rechaza un desplazamiento claro en sentido contrario.
 */
export function decidirDireccionMagi(
  contrato: ShotContract,
  muestras: readonly MuestraDeMate[],
  cuadro: { ancho: number; alto: number },
  plazoSalida: number,
): DecisionDeDireccion {
  if (!muestras.length) return { aprobada: false, motivo: 'El bruto no tiene muestras que analizar.' };
  const { direccion, salidaCompleta } = contrato.movimientoSujeto;
  const borde = bordeDeSalidaMagi(direccion);
  if (salidaCompleta && !borde) return { aprobada: false, motivo: 'La salida completa no declara un borde del cuadro medible.' };
  if (!borde) return { aprobada: true, motivo: 'Sin salida lateral declarada: no se exige desplazamiento hacia un borde.' };

  const minimo = Math.max(6, Math.round(cuadro.ancho * cuadro.alto * 0.0004));
  const presente = (m: MuestraDeMate) => m.area >= minimo && m.caja !== undefined && m.centro !== undefined;
  const vistas = muestras.filter(presente);
  const dimension = borde.eje === 'x' ? cuadro.ancho : cuadro.alto;
  const margen = Math.max(1, Math.round(dimension * 0.012));
  const centro = (m: MuestraDeMate) => borde.eje === 'x' ? m.centro!.x : m.centro!.y;
  const desplazamiento = vistas.length > 1 ? (centro(vistas.at(-1)!) - centro(vistas[0]!)) * borde.signo : 0;
  if (!salidaCompleta) {
    return desplazamiento < -0.15 * dimension
      ? { aprobada: false, motivo: `El sujeto se desplaza en sentido contrario a ${borde.nombre}.` }
      : { aprobada: true, motivo: 'El sujeto no se desplaza en sentido contrario al declarado.' };
  }

  if (!presente(muestras[0]!)) {
    return { aprobada: false, motivo: 'No se detecta el sujeto en movimiento al inicio: permanece quieto o no se separa del fondo.' };
  }
  const ultima = muestras.findLastIndex(presente);
  const tardia = muestras.find(m => presente(m) && m.t >= plazoSalida - 1e-6);
  if (tardia) {
    return { aprobada: false, motivo: `El sujeto sigue en cuadro a ${fmt(tardia.t)} s; debía salir antes de ${fmt(plazoSalida)} s.` };
  }
  const hueco = muestras.slice(0, ultima + 1).find(m => !presente(m));
  if (hueco) return { aprobada: false, motivo: `El sujeto desaparece a ${fmt(hueco.t)} s y reaparece.` };
  if (desplazamiento < 0.15 * dimension) {
    return { aprobada: false, motivo: `El sujeto no se desplaza hacia ${borde.nombre}: gira, se queda en el centro o va al lado contrario.` };
  }
  for (let i = 1; i < vistas.length; i++) {
    if ((centro(vistas[i]!) - centro(vistas[i - 1]!)) * borde.signo < -0.1 * dimension) {
      return { aprobada: false, motivo: `El sujeto retrocede a ${fmt(vistas[i]!.t)} s.` };
    }
  }
  const toca = (m: MuestraDeMate, signo: number) => {
    const { minX, maxX, minY, maxY } = m.caja!;
    if (borde.eje === 'x') return signo > 0 ? maxX >= cuadro.ancho - 1 - margen : minX <= margen;
    return signo > 0 ? maxY >= cuadro.alto - 1 - margen : minY <= margen;
  };
  const contraria = vistas.slice(1).find(m => toca(m, -borde.signo));
  if (contraria) return { aprobada: false, motivo: `El sujeto toca el borde contrario a ${borde.nombre} a ${fmt(contraria.t)} s.` };
  if (!toca(muestras[ultima]!, borde.signo)) {
    return { aprobada: false, motivo: `El sujeto desaparece a ${fmt(muestras[ultima]!.t)} s sin cruzar ${borde.nombre}.` };
  }
  return { aprobada: true, motivo: `El borde activo avanza hacia ${borde.nombre} y el sujeto sale antes de ${fmt(plazoSalida)} s.` };
}
