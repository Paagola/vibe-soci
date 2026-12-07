import { z } from 'zod';
import { DudaDeReferencia, type PlanificacionDeReel } from '../../dominio/reel/contratos/planificacion.js';
import { redondearUsd, reservasAbiertasDeModelo } from '../reel/presupuestoDeModelos.js';

const Numero = z.number().nonnegative();
const Llamada = z.object({
  tipo: z.literal('llamada_modelo'), taskId: z.string(), estimadoUsd: Numero,
  durationMs: Numero.optional(),
  medios: z.object({ imagenes: Numero, segundosVideo: Numero.optional() }).optional(),
  esperado: z.object({ entrada: Numero.optional(), salida: Numero.optional() }).optional(),
  uso: z.object({ inputTokens: Numero, outputTokens: Numero }).optional(),
});
const Local = z.object({ tipo: z.literal('lectura_nativa_finalizada'), durationMs: Numero });
const LecturaDelResultado = z.object({ analisis: z.object({ lecturaTemporal: z.object({ dudas: z.array(DudaDeReferencia) }) }) });

type Llamada = z.infer<typeof Llamada>;
const sumar = (n: Array<number | undefined>) => n.every(v => v !== undefined)
  ? n.reduce<number>((s, v) => s + (v ?? 0), 0) : undefined;

export function vistaDePlanificacion(resultado: unknown, eventos: readonly unknown[]): PlanificacionDeReel | undefined {
  const lectura = LecturaDelResultado.safeParse(resultado).data?.analisis.lecturaTemporal;
  const llamadas = eventos.flatMap(e => {
    const llamada = Llamada.safeParse(e);
    return llamada.success ? [llamada.data] : [];
  });
  const principal = llamadas.filter(l => l.taskId === 'referencia:video' || l.taskId === 'referencia:reparacion');
  const detalle = llamadas.filter(l => l.taskId === 'referencia:detalle');
  const reservas = reservasAbiertasDeModelo(eventos);
  if (!lectura && !principal.length && !detalle.length && !reservas.length) return undefined;
  const local = eventos.map(e => Local.safeParse(e).data?.durationMs).findLast(n => n !== undefined);
  const fila = (fase: PlanificacionDeReel['fases'][number]['fase'], registros: Llamada[],
    pendientes: typeof reservas): PlanificacionDeReel['fases'][number] => {
    const cotizaciones = [...registros, ...pendientes];
    return {
      fase,
      ...(cotizaciones.length > 0 ? {
        previsto: {
          ...(pendientes.length ? { llamadas: cotizaciones.length,
            imagenes: sumar(cotizaciones.map(l => l.medios?.imagenes)),
            segundosVideo: sumar(cotizaciones.map(l => l.medios?.segundosVideo)) } : {}),
          tokensEntrada: sumar(cotizaciones.map(l => l.esperado?.entrada)),
          tokensSalida: sumar(cotizaciones.map(l => l.esperado?.salida)),
        },
        estimadoUsd: redondearUsd(cotizaciones.reduce((usd, l) => usd + l.estimadoUsd, 0)),
      } : {}),
      ...(registros.length || !pendientes.length ? { registrado: {
        llamadas: registros.length,
        imagenes: sumar(registros.map(l => l.medios?.imagenes)),
        segundosVideo: sumar(registros.map(l => l.medios?.segundosVideo)),
        tokensEntrada: sumar(registros.map(l => l.uso?.inputTokens)),
        tokensSalida: sumar(registros.map(l => l.uso?.outputTokens)),
        duracionMs: sumar(registros.map(l => l.durationMs)),
      } } : {}),
    };
  };
  const referencia = fila('referencia', principal, reservas.filter(r => r.taskId === 'referencia:video' || r.taskId === 'referencia:reparacion'));
  // Sin llamadas, la duración de la lectura es la del acceso local a la caché.
  if (!principal.length && local !== undefined && referencia.registrado) referencia.registrado.duracionMs = local;
  return { dudas: lectura?.dudas, fases: [referencia, fila('detalle', detalle, reservas.filter(r => r.taskId === 'referencia:detalle')),
    fila('direccion', llamadas.filter(l => l.taskId.startsWith('director:')), [])] };
}
