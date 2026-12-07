import type { AgentTask } from '../../src/dominio/reel/contratos/agentes.js';
import type { EscaletaDeDireccion } from '../../src/dominio/reel/contratos/direccion.js';
import type { ObligacionesDeDireccion } from '../../src/aplicacion/reel/obligacionesDeDireccion.js';

const roles = ['Gancho', 'Progresión', 'Cierre'];

export function dirigirSoci49(tarea: AgentTask, entrada: unknown, duracion: number) {
  const datos = entrada as { lecturaReferencia?: { conservarIds: string[] }; escaleta?: EscaletaDeDireccion;
    referencia?: { version?: string }; obligaciones?: ObligacionesDeDireccion; activosPermitidos?: string[] };
  if (tarea.taskId === 'director:conceptos') {
    return { conceptos: [
      ['demostracion', 'Así se sirve', 'demostracion', 'Adelantar el servicio.'],
      ['contraste', 'Dos encuadres', 'contraste', 'Cambiar el orden de los detalles.'],
      ['revelacion', 'El último detalle', 'revelacion', 'Cerrar sobre el detalle de la copa.'],
    ].map(([id, titular, mecanismo, cambio]) => ({ id, titular, mecanismo, gancho: 'Copa Bruma',
      prueba: 'Se ve el producto servido.', escaletaResumida: [cambio, 'Desarrollar', 'Cerrar'],
      fuenteInventario: ['Copa Bruma'], conserva: datos.lecturaReferencia?.conservarIds ?? [], cambia: [cambio],
      porQueCambia: 'El servicio se entiende desde la apertura.' })) };
  }
  if (tarea.taskId === 'director:escaleta') {
    const celdas = datos.obligaciones!.celdas;
    const planos = Array.from({ length: Math.max(celdas.length, roles.length) }, (_, i) => {
      const c = celdas[i % celdas.length]!;
      const inicioFrame = Math.round(duracion * 25 * i / Math.max(celdas.length, roles.length));
      return { shotId: `toma-${i + 1}`, tramoId: c.tramoId, bandaId: c.bandaId, inicioFrame, medio: 'video',
        storyFunction: `${roles[i] ?? 'Progresión'} de Copa Bruma`, rotulosNuevos: [], elementos: ['Copa Bruma'],
        adaptacionDeReferencia: { tecnica: 'Contraste de textura', mejora: 'El producto permanece legible.',
          recurso: 'Copa Bruma', segundoReferencia: c.inicioReferenciaFrame / 25 } };
    });
    return { planos, rotulos: [], desviaciones: [], riesgo: { shotId: 'toma-1', motivo: 'Asegurar la lectura del servicio.' } };
  }
  const planos = datos.escaleta!.planos;
  return { tipografias: [], contratos: planos.map((p, i) => ({
    shotId: p.shotId, duration: { fps: 25, targetFrames: (planos[i + 1]?.inicioFrame ?? Math.round(25 * duracion)) - p.inicioFrame },
    sourceAssets: [datos.activosPermitidos![0]], subjectIdentity: 'copa-bruma', initialState: 'Copa Bruma servida.',
    action: 'Muestra el detalle del servicio.', finalState: 'Copa Bruma sigue visible.',
    camera: { size: 'Primer plano', angle: 'Frontal', movement: i === 1 ? 'Desplazamiento lento' : 'Fija' },
    magiEnIngles: { sujeto: 'One drink in a glass', estadoInicial: 'The glass rests on the counter',
      gestoUnico: 'Reveal the surface of the drink', agarreMano: 'No hand contact',
      estadoFinal: 'The glass stays visible', camara: i === 1 ? 'Slow lateral slide' : 'Static front close-up', continuidad: [], prohibiciones: [] },
    continuity: [], textSafeArea: 'Tercio superior libre.', exclusions: [],
    acceptanceCriteria: ['La copa permanece visible.'], movimientoSujeto: { direccion: 'sin_desplazamiento', contacto: 'Sin contacto',
      salidaCompleta: false, prohibiciones: [] }, capas: { fondo: 'fondo-propio', sujeto: null },
  })) };
}
