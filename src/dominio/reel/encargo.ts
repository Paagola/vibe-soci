import { z } from 'zod';
import { UsoComercial } from './catalogoDeHerramientas.js';
import { CATALOGO_DE_EFECTOS } from './catalogoDeEfectos.js';
import { Hex, Id, Sha256, Texto } from './contratos/comun.js';

/**
 * Encargo de reel por planos (SOCI-58): lo que la persona pide desde la web además de los platos. Es aditivo: sin `encargo`
 * la comanda se comporta como siempre. Con él, la duración del máster sale de `duracionFinalS` y el Director debe producir
 * exactamente los planos pedidos (`compilarDireccion` los valida y la conformidad compara pedido y plan).
 */
export const FPS_ENCARGO = 25;
/** Ruta de un archivo de sonido: sin «..», sin NUL ni barras invertidas. Que sea relativa a la carpeta del reel o absoluta dentro de los datos lo comprueba el Productor. */
export const RutaDeSonido = Texto.refine(r => !r.split('/').includes('..') && !/[\0\\]/.test(r), 'La ruta del sonido no puede salir de su carpeta («..», «\\» o NUL).');

export const framesDe = (segundos: number) => Math.round(segundos * FPS_ENCARGO);

/** Fotogramas de cada plano tal como los fija el planificador: el último absorbe el redondeo hasta la duración final. */
export const framesDeLosPlanos = (e: { duracionFinalS: number; planos: ReadonlyArray<{ duracionS: number }> }): number[] => {
  const previos = e.planos.slice(0, -1).map(p => framesDe(p.duracionS));
  return [...previos, framesDe(e.duracionFinalS) - previos.reduce((a, b) => a + b, 0)];
};

export const TIPOS_DE_TRANSICION = ['corte', 'fundido', 'barrido', 'coincidencia_de_forma'] as const;
export const TipoDeTransicion = z.enum(TIPOS_DE_TRANSICION);

/** Transición de salida de un plano hacia el siguiente. Misma forma en el encargo y en el plan, para compararlas sin conversión. */
export const TransicionDelPlan = z.strictObject({
  tipo: TipoDeTransicion,
  duracionFrames: z.int().nonnegative(),
  forma: Texto.optional(),
});
export type TransicionDelPlan = z.infer<typeof TransicionDelPlan>;

const TransicionPedida = z.strictObject({
  tipo: TipoDeTransicion,
  duracionFrames: z.int().nonnegative().optional(),
  forma: Texto.optional(),
});

/** Transición del catálogo de efectos (lista blanca) que monta cada tipo pedido. */
export const EFECTO_DE_TRANSICION = {
  corte: { id: 'cut', version: '1.0.0' },
  coincidencia_de_forma: { id: 'cut', version: '1.0.0' },
  fundido: { id: 'xfade', version: '1.0.0' },
  barrido: { id: 'gl-transitions/DirectionalWipe', version: 'e7afea9' },
} as const;

/** Duración por defecto de la transición de cada tipo (en fotogramas a 25 fps). */
export const DURACION_DE_TRANSICION_POR_DEFECTO = { corte: 0, coincidencia_de_forma: 0, fundido: 8, barrido: 12 } as const;

export function transicionNormalizada(t: z.infer<typeof TransicionPedida> | undefined): TransicionDelPlan {
  const tipo = t?.tipo ?? 'corte';
  return { tipo, duracionFrames: t?.duracionFrames ?? DURACION_DE_TRANSICION_POR_DEFECTO[tipo], ...(t?.forma ? { forma: t.forma } : {}) };
}

export const PlanoPedido = z.strictObject({
  planoId: Id,
  platoId: Id,
  duracionS: z.number().min(0.5).max(45),
  medio: z.enum(['video', 'foto']).default('video'),
  accion: Texto.max(500, 'La acción admite hasta 500 caracteres.').optional(),
  camara: z.strictObject({ tamano: Texto, angulo: Texto, movimiento: Texto }),
  transicionSalida: TransicionPedida.optional(),
});
export type PlanoPedido = z.infer<typeof PlanoPedido>;

export const TramoDeSonido = z.strictObject({
  desdeS: z.number().nonnegative(),
  hastaS: z.number().positive(),
  pistaId: Id,
  descripcion: Texto.optional(),
  gananciaDb: z.number().min(-60).max(12).optional(),
});

export const TipografiaDeMarca = z.strictObject({
  familia: Texto,
  archivo: Texto,
  peso: z.number().min(1).max(1000).optional(),
  color: Hex.optional(),
});

export const PistaDeMezcla = z.strictObject({
  pistaId: Id,
  ruta: RutaDeSonido.optional(),
  sha256: Sha256.optional(),
  licencia: Texto.optional(),
  usoComercial: UsoComercial.optional(),
});
export type PistaDeMezcla = z.infer<typeof PistaDeMezcla>;

export const EncargoDeReel = z.strictObject({
  /** 12–15 s: el control de entrega no admite otra duración, así que se rechaza antes de gastar. */
  duracionFinalS: z.number().min(12, 'La duración final debe estar entre 12 y 15 s (control de entrega).').max(15, 'La duración final debe estar entre 12 y 15 s (control de entrega).'),
  planos: z.array(PlanoPedido).min(1).max(8),
  sonido: z.array(TramoDeSonido).default([]),
  tipografia: TipografiaDeMarca.optional(),
});
export type EncargoDeReel = z.infer<typeof EncargoDeReel>;

/** Transiciones con solape: el montaje real todavía no las renderiza, así que se rechazan al crear (SOCI-58, revisión). */
export const TIPOS_SIN_RENDERIZAR: readonly string[] = ['fundido', 'barrido'];

type Incidencia = { path: (string | number)[]; message: string };

/**
 * Comprobaciones cruzadas del encargo con la comanda: devuelve las incidencias con su `path` para marcar el campo concreto
 * (DATOS_NO_VALIDOS). `platos` y `pistas` son los ids que la comanda ya declara.
 */
export function incidenciasDelEncargo(
  encargo: EncargoDeReel, platos: readonly string[], pistas: readonly string[],
): Incidencia[] {
  const mal: Incidencia[] = [];
  const raiz = ['encargo'];
  const total = framesDe(encargo.duracionFinalS);
  const suma = encargo.planos.reduce((s, p) => s + framesDe(p.duracionS), 0);
  if (Math.abs(suma - total) > 1) {
    mal.push({ path: [...raiz, 'planos'], message: `La suma de los planos (${suma / FPS_ENCARGO} s) no coincide con la duración final (${encargo.duracionFinalS} s).` });
  }
  const vistos = new Set<string>();
  encargo.planos.forEach((p, i) => {
    if (vistos.has(p.planoId)) mal.push({ path: [...raiz, 'planos', i, 'planoId'], message: `El plano ${p.planoId} está repetido.` });
    vistos.add(p.planoId);
    if (!platos.includes(p.platoId)) mal.push({ path: [...raiz, 'planos', i, 'platoId'], message: `El plato ${p.platoId} no está en la comanda.` });
    const t = p.transicionSalida;
    if (t && i === encargo.planos.length - 1) {
      mal.push({ path: [...raiz, 'planos', i, 'transicionSalida'], message: 'El último plano no lleva transición de salida.' });
    }
    if (t?.tipo === 'coincidencia_de_forma' && !t.forma) {
      mal.push({ path: [...raiz, 'planos', i, 'transicionSalida', 'forma'], message: 'La coincidencia de forma necesita indicar qué forma se conserva.' });
    }
    if (t?.forma && t.tipo !== 'coincidencia_de_forma') {
      mal.push({ path: [...raiz, 'planos', i, 'transicionSalida', 'forma'], message: 'Solo la coincidencia de forma lleva «forma».' });
    }
    if (t && TIPOS_SIN_RENDERIZAR.includes(t.tipo)) {
      mal.push({ path: [...raiz, 'planos', i, 'transicionSalida', 'tipo'],
        message: `La transición «${t.tipo}» aún no se puede montar (el montaje real no solapa segmentos): usa corte o coincidencia de forma.` });
    } else if (t) {
      const n = transicionNormalizada(t);
      const efecto = EFECTO_DE_TRANSICION[t.tipo];
      const entrada = CATALOGO_DE_EFECTOS.buscar(efecto.id, efecto.version);
      if (!entrada) mal.push({ path: [...raiz, 'planos', i, 'transicionSalida', 'tipo'], message: `Transición no admitida: ${t.tipo}.` });
      else if (n.duracionFrames < entrada.duracionFrames.min || n.duracionFrames > entrada.duracionFrames.max) {
        mal.push({ path: [...raiz, 'planos', i, 'transicionSalida', 'duracionFrames'],
          message: `La transición ${t.tipo} admite de ${entrada.duracionFrames.min} a ${entrada.duracionFrames.max} fotogramas.` });
      }
    }
  });
  const tramos = [...encargo.sonido.map((s, i) => ({ s, i }))].sort((a, b) => a.s.desdeS - b.s.desdeS);
  tramos.forEach(({ s, i }, k) => {
    if (s.hastaS <= s.desdeS) mal.push({ path: [...raiz, 'sonido', i, 'hastaS'], message: 'El tramo de sonido acaba antes de empezar.' });
    if (s.hastaS > encargo.duracionFinalS + 1e-9) mal.push({ path: [...raiz, 'sonido', i, 'hastaS'], message: 'El tramo de sonido sobrepasa la duración final.' });
    if (!pistas.includes(s.pistaId)) mal.push({ path: [...raiz, 'sonido', i, 'pistaId'], message: `La pista ${s.pistaId} no está en la mezcla.` });
    const anterior = tramos[k - 1]?.s;
    if (anterior && s.desdeS < anterior.hastaS - 1e-9) {
      mal.push({ path: [...raiz, 'sonido', i, 'desdeS'], message: 'Los tramos de sonido no pueden solaparse.' });
    }
  });
  return mal;
}

// --- Conformidad: pedido frente a plan ---

export const EstadoDeConformidad = z.enum(['pendiente', 'cumple', 'declarada_sin_medir', 'no_cumple']);
export type EstadoDeConformidad = z.infer<typeof EstadoDeConformidad>;

export interface ConformidadDelEncargo {
  estado: EstadoDeConformidad;
  planos: Array<{
    planoId: string;
    pedido: { duracionS: number; camara: PlanoPedido['camara']; transicion: TransicionDelPlan | null; medio: 'video' | 'foto' };
    plan: { frames: number; camera: PlanoPedido['camara']; transicion: TransicionDelPlan | null; medio: 'video' | 'foto' } | null;
    estado: EstadoDeConformidad;
    motivo?: string;
  }>;
  sonido: { cubiertoS: number; huecos: Array<{ desdeS: number; hastaS: number }> };
  tipografia: { pedida: z.infer<typeof TipografiaDeMarca> | null; aplicada: { familia: string; archivo: string } | null };
}

/** Lo mínimo del plan que la conformidad necesita (sirve el plan completo o uno de prueba). */
export interface PlanParaConformidad {
  planos: Array<{
    contrato: { shotId: string; medio: 'video' | 'foto'; duration: { targetFrames: number; fps: number }; camera: { size: string; angle: string; movement: string } };
    transicion?: TransicionDelPlan;
  }>;
  rotulos: Array<{ spec: { familia: string; archivo: string } }>;
}

/** La cámara del encargo (en español, como la web) en la forma de `ShotContract.camera`. */
export const camaraDelContrato = (c: PlanoPedido['camara']) => ({ size: c.tamano, angle: c.angulo, movement: c.movimiento });
const camaraPedida = (c: { size: string; angle: string; movement: string }): PlanoPedido['camara'] => ({ tamano: c.size, angulo: c.angle, movimiento: c.movement });

export function conformidadDelEncargo(encargo: EncargoDeReel, plan: PlanParaConformidad | undefined): ConformidadDelEncargo {
  const sonido = huecosDeSonido(encargo);
  const pedidaTipografia = encargo.tipografia ?? null;
  if (!plan) {
    return {
      estado: 'pendiente', sonido, tipografia: { pedida: pedidaTipografia, aplicada: null },
      planos: encargo.planos.map(p => ({
        planoId: p.planoId,
        pedido: { duracionS: p.duracionS, camara: p.camara, transicion: p.transicionSalida ? transicionNormalizada(p.transicionSalida) : null, medio: p.medio },
        plan: null, estado: 'pendiente' as const,
      })),
    };
  }
  const planos = encargo.planos.map((p, i) => {
    const pedido = { duracionS: p.duracionS, camara: p.camara, transicion: p.transicionSalida ? transicionNormalizada(p.transicionSalida) : null, medio: p.medio };
    const real = plan.planos.find(x => x.contrato.shotId === p.planoId);
    if (!real) return { planoId: p.planoId, pedido, plan: null, estado: 'no_cumple' as const, motivo: `El plan no incluye el plano ${p.planoId}.` };
    const frames = real.contrato.duration.targetFrames;
    const fps = real.contrato.duration.fps;
    const entrante = {
      frames, camera: camaraPedida(real.contrato.camera), medio: real.contrato.medio,
      transicion: i < encargo.planos.length - 1 ? real.transicion ?? transicionNormalizada(undefined) : null,
    };
    const motivos: string[] = [];
    if (Math.abs(frames / fps - p.duracionS) > 1 / FPS_ENCARGO + 1e-9) motivos.push(`Dura ${Number((frames / fps).toFixed(2))} s y se pidieron ${p.duracionS} s.`);
    const c = camaraDelContrato(p.camara);
    if (real.contrato.camera.size !== c.size || real.contrato.camera.angle !== c.angle || real.contrato.camera.movement !== c.movement) motivos.push('La cámara del plan no coincide con la pedida.');
    if (real.contrato.medio !== p.medio) motivos.push(`El plano es ${real.contrato.medio === 'video' ? 'vídeo' : 'foto'} y se pidió ${p.medio === 'video' ? 'vídeo' : 'foto'}.`);
    if (pedido.transicion && (entrante.transicion?.tipo !== pedido.transicion.tipo
      || entrante.transicion.duracionFrames !== pedido.transicion.duracionFrames || entrante.transicion.forma !== pedido.transicion.forma)) {
      motivos.push('La transición del plan no coincide con la pedida.');
    }
    // La coincidencia de forma se declara y se monta como corte, pero no se mide: nunca figura como «cumple».
    const sinMedir = !motivos.length && pedido.transicion?.tipo === 'coincidencia_de_forma';
    return {
      planoId: p.planoId, pedido, plan: entrante,
      estado: motivos.length ? 'no_cumple' as const : sinMedir ? 'declarada_sin_medir' as const : 'cumple' as const,
      ...(motivos.length ? { motivo: motivos.join(' ') } : sinMedir ? { motivo: 'La coincidencia de forma está declarada y montada como corte, pero no se mide.' } : {}),
    };
  });
  const extras = plan.planos.filter(x => !encargo.planos.some(p => p.planoId === x.contrato.shotId));
  const familias = new Set(plan.rotulos.map(r => `${r.spec.familia}|${r.spec.archivo}`));
  const aplicada = plan.rotulos[0]?.spec ? { familia: plan.rotulos[0].spec.familia, archivo: plan.rotulos[0].spec.archivo } : null;
  const tipografiaOk = !pedidaTipografia || (familias.size > 0 && [...familias].every(f => f === `${pedidaTipografia.familia}|${pedidaTipografia.archivo}`));
  const sinFallos = planos.every(p => p.estado === 'cumple' || p.estado === 'declarada_sin_medir') && extras.length === 0 && tipografiaOk;
  const estado: EstadoDeConformidad = !sinFallos ? 'no_cumple' : planos.some(p => p.estado === 'declarada_sin_medir') ? 'declarada_sin_medir' : 'cumple';
  return { estado, planos, sonido, tipografia: { pedida: pedidaTipografia, aplicada } };
}

function huecosDeSonido(encargo: EncargoDeReel) {
  const ordenados = [...encargo.sonido].sort((a, b) => a.desdeS - b.desdeS);
  const huecos: Array<{ desdeS: number; hastaS: number }> = [];
  let cursor = 0;
  let cubierto = 0;
  for (const s of ordenados) {
    if (s.desdeS > cursor + 1e-9) huecos.push({ desdeS: cursor, hastaS: s.desdeS });
    cubierto += Math.max(0, Math.min(s.hastaS, encargo.duracionFinalS) - Math.max(s.desdeS, cursor));
    cursor = Math.max(cursor, s.hastaS);
  }
  if (cursor < encargo.duracionFinalS - 1e-9) huecos.push({ desdeS: cursor, hastaS: encargo.duracionFinalS });
  return { cubiertoS: Number(cubierto.toFixed(3)), huecos };
}
