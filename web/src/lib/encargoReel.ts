/**
 * SOCI-58 · Encargo de reel por planos: del formulario a `comanda.encargo` y `mezcla.pistas` (contrato en
 * `src/dominio/reel/encargo.ts`) y textos de la vista `conformidad` (pedido frente a plan). Puro y sin importaciones
 * de React; lo prueba `test/web-encargo-reel-soci58.test.ts`. Las reglas replican las del servidor para avisar antes de
 * gastar; el servidor sigue siendo quien decide.
 */

export const FPS_DEL_ENCARGO = 25;
export const DURACION_MIN_S = 12;
export const DURACION_MAX_S = 15;
export const MAX_PLANOS = 8;

export type UsoComercialWeb = 'si' | 'no' | 'pendiente';
export type TipoDeTransicionWeb = 'corte' | 'coincidencia_de_forma' | 'fundido' | 'barrido';

/** La coincidencia de forma se declara y se monta como corte; hoy no se mide, así que nunca se presenta como garantizada. */
export const AVISO_DE_FORMA = 'Se pide y se monta como un corte, pero hoy no se mide: no está garantizada.';

/** Las transiciones con solape aún no se montan (el servidor las rechaza): se enseñan, deshabilitadas y explicadas. */
export const TRANSICIONES: { tipo: TipoDeTransicionWeb; etiqueta: string; disponible: boolean; nota?: string }[] = [
  { tipo: 'corte', etiqueta: 'Corte', disponible: true },
  { tipo: 'coincidencia_de_forma', etiqueta: 'Coincidencia de forma', disponible: true, nota: AVISO_DE_FORMA },
  { tipo: 'fundido', etiqueta: 'Fundido', disponible: false, nota: 'Aún no se monta: el montaje no solapa segmentos.' },
  { tipo: 'barrido', etiqueta: 'Barrido', disponible: false, nota: 'Aún no se monta: el montaje no solapa segmentos.' },
];

export interface PlanoDelFormulario {
  /** Posición del plato en `FormularioDeReel.platos`. */
  plato: number;
  duracionS: string;
  medio: 'video' | 'foto';
  accion: string;
  tamano: string; angulo: string; movimiento: string;
  transicion: TipoDeTransicionWeb;
  forma: string;
}
export interface PistaDelFormulario { ruta: string; licencia: string; usoComercial: UsoComercialWeb | '' }
export interface TramoDelFormulario { pista: number; desdeS: string; hastaS: string; descripcion: string; gananciaDb: string }
export interface TipografiaDelFormulario { familia: string; archivo: string; peso: string; color: string }
export interface EncargoDelFormulario {
  duracionFinalS: string;
  planos: PlanoDelFormulario[];
  pistas: PistaDelFormulario[];
  sonido: TramoDelFormulario[];
  tipografia?: TipografiaDelFormulario;
}

export const nuevoPlanoDelEncargo = (plato = 0): PlanoDelFormulario => ({
  plato, duracionS: '', medio: 'video', accion: '', tamano: '', angulo: '', movimiento: '', transicion: 'corte', forma: '',
});
export const nuevoEncargo = (): EncargoDelFormulario => ({ duracionFinalS: '14', planos: [nuevoPlanoDelEncargo()], pistas: [], sonido: [] });

/** Cuerpo que viaja en `comanda.encargo` (contrato `EncargoDeReel`). */
export interface EncargoDeComanda {
  duracionFinalS: number;
  planos: {
    planoId: string; platoId: string; duracionS: number; medio: 'video' | 'foto'; accion?: string;
    camara: { tamano: string; angulo: string; movimiento: string };
    transicionSalida?: { tipo: 'corte' | 'coincidencia_de_forma'; duracionFrames?: number; forma?: string };
  }[];
  sonido: { desdeS: number; hastaS: number; pistaId: string; descripcion?: string; gananciaDb?: number }[];
  tipografia?: { familia: string; archivo: string; peso?: number; color?: string };
}
export interface PistaDeComanda { pistaId: string; ruta: string; licencia: string; usoComercial: UsoComercialWeb }

const numero = (t: string): number => Number(t.trim().replace(',', '.'));
const frames = (s: number) => Math.round(s * FPS_DEL_ENCARGO);
const HEX = /^#[0-9a-fA-F]{6}$/;

/** Id del dominio a partir de un nombre (mismo criterio que `aId` del formulario). */
function aSlug(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
}

/** Id de cada pista a partir del nombre de su archivo, sin repetirse. */
export function idsDePistas(pistas: readonly { ruta: string }[]): string[] {
  const usados = new Set<string>();
  return pistas.map((p, i) => {
    const archivo = p.ruta.trim().split(/[\\/]/).pop() ?? 'pista';
    const base = aSlug(archivo.replace(/\.[^.]+$/, '')) || `pista-${i + 1}`;
    let id = base;
    for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
    usados.add(id);
    return id;
  });
}

/** Suma de los planos frente a la duración final, para avisar mientras se escribe (tolerancia de un fotograma). */
export function resumenDeSuma(e: Pick<EncargoDelFormulario, 'duracionFinalS' | 'planos'>): { sumaS: number; totalS: number | undefined; cuadra: boolean; diferenciaS: number } {
  const totalS = Number.isFinite(numero(e.duracionFinalS)) && e.duracionFinalS.trim() ? numero(e.duracionFinalS) : undefined;
  const sumaFrames = e.planos.reduce((s, p) => s + (Number.isFinite(numero(p.duracionS)) && p.duracionS.trim() ? frames(numero(p.duracionS)) : 0), 0);
  const sumaS = sumaFrames / FPS_DEL_ENCARGO;
  if (totalS === undefined) return { sumaS, totalS, cuadra: false, diferenciaS: 0 };
  return { sumaS, totalS, cuadra: Math.abs(sumaFrames - frames(totalS)) <= 1, diferenciaS: Number((totalS - sumaS).toFixed(2)) };
}

/** Reparto por igual en fotogramas; el último plano absorbe el redondeo, como hace el planificador. */
export function repartirPorIgual(totalS: number, n: number): string[] {
  if (!Number.isFinite(totalS) || n < 1) return [];
  const total = frames(totalS);
  const base = Math.floor(total / n);
  const partes = Array.from({ length: n }, (_, i) => (i < n - 1 ? base : total - base * (n - 1)));
  return partes.map((f) => String(Number((f / FPS_DEL_ENCARGO).toFixed(2))));
}

export type ResultadoDelEncargo =
  | { ok: true; encargo: EncargoDeComanda; pistas: PistaDeComanda[] }
  | { ok: false; errores: string[] };

/** `platoIds`: los ids que la comanda dará a los platos del formulario, en su orden. */
export function encargoDelFormulario(e: EncargoDelFormulario, platoIds: readonly string[]): ResultadoDelEncargo {
  const errores: string[] = [];
  const total = numero(e.duracionFinalS);
  if (!e.duracionFinalS.trim() || !Number.isFinite(total) || total < DURACION_MIN_S || total > DURACION_MAX_S) {
    errores.push(`Encargo: la duración final debe estar entre ${DURACION_MIN_S} y ${DURACION_MAX_S} s (control de entrega).`);
  }
  if (!e.planos.length) errores.push('Encargo: añade al menos un plano.');
  if (e.planos.length > MAX_PLANOS) errores.push(`Encargo: máximo ${MAX_PLANOS} planos.`);

  const planos: EncargoDeComanda['planos'] = e.planos.map((p, i) => {
    const n = i + 1;
    const platoId = platoIds[p.plato];
    if (!platoId) errores.push(`Plano ${n}: elige un plato.`);
    const duracionS = numero(p.duracionS);
    if (!p.duracionS.trim() || !Number.isFinite(duracionS) || duracionS < 0.5 || duracionS > 45) errores.push(`Plano ${n}: la duración va de 0,5 a 45 s.`);
    if (!p.tamano.trim() || !p.angulo.trim() || !p.movimiento.trim()) errores.push(`Plano ${n}: indica el tamaño, el ángulo y el movimiento de cámara.`);
    if (p.accion.trim().length > 500) errores.push(`Plano ${n}: la acción admite hasta 500 caracteres.`);
    const ultimo = i === e.planos.length - 1;
    let transicionSalida: EncargoDeComanda['planos'][number]['transicionSalida'];
    if (!ultimo) {
      if (p.transicion === 'fundido' || p.transicion === 'barrido') errores.push(`Plano ${n}: el ${p.transicion} aún no se monta; usa corte o coincidencia de forma.`);
      else if (p.transicion === 'coincidencia_de_forma') {
        if (!p.forma.trim()) errores.push(`Plano ${n}: indica qué forma se conserva en la coincidencia de forma.`);
        transicionSalida = { tipo: 'coincidencia_de_forma', forma: p.forma.trim() };
      } else transicionSalida = { tipo: 'corte' };
    }
    return {
      planoId: `p${n}`, platoId: platoId ?? '', duracionS, medio: p.medio,
      ...(p.accion.trim() ? { accion: p.accion.trim() } : {}),
      camara: { tamano: p.tamano.trim(), angulo: p.angulo.trim(), movimiento: p.movimiento.trim() },
      ...(transicionSalida ? { transicionSalida } : {}),
    };
  });
  const { cuadra, sumaS } = resumenDeSuma(e);
  if (e.planos.length && Number.isFinite(total) && !cuadra) errores.push(`Encargo: los planos suman ${Number(sumaS.toFixed(2))} s y la duración final es ${total} s; deben coincidir.`);

  const ids = idsDePistas(e.pistas);
  const pistas: PistaDeComanda[] = [];
  e.pistas.forEach((p, i) => {
    if (!p.licencia.trim() || !p.usoComercial) errores.push(`Pista ${i + 1}: indica la licencia y el uso comercial (sin ellos el montaje se bloquea).`);
    else if (p.usoComercial !== 'si') errores.push(`Pista ${i + 1}: con uso comercial «${p.usoComercial}» el montaje se bloquea.`);
    else pistas.push({ pistaId: ids[i]!, ruta: p.ruta.trim(), licencia: p.licencia.trim(), usoComercial: p.usoComercial });
  });

  const sonido: EncargoDeComanda['sonido'] = e.sonido.map((s, i) => {
    const n = i + 1;
    const desdeS = numero(s.desdeS);
    const hastaS = numero(s.hastaS);
    const pistaId = ids[s.pista];
    if (!pistaId) errores.push(`Tramo de sonido ${n}: elige una pista (súbela antes).`);
    if (!s.desdeS.trim() || !Number.isFinite(desdeS) || desdeS < 0) errores.push(`Tramo de sonido ${n}: «desde» es un número de segundos desde 0.`);
    if (!s.hastaS.trim() || !Number.isFinite(hastaS) || hastaS <= desdeS) errores.push(`Tramo de sonido ${n}: «hasta» debe ser mayor que «desde».`);
    else if (Number.isFinite(total) && hastaS > total + 1e-9) errores.push(`Tramo de sonido ${n}: acaba después de la duración final (${total} s).`);
    const g = s.gananciaDb.trim() ? numero(s.gananciaDb) : undefined;
    if (g !== undefined && (!Number.isFinite(g) || g < -60 || g > 12)) errores.push(`Tramo de sonido ${n}: la ganancia va de −60 a 12 dB.`);
    return {
      desdeS, hastaS, pistaId: pistaId ?? '',
      ...(s.descripcion.trim() ? { descripcion: s.descripcion.trim() } : {}),
      ...(g !== undefined && Number.isFinite(g) ? { gananciaDb: g } : {}),
    };
  });
  const ordenados = sonido.map((s, i) => ({ s, i })).filter(({ s }) => Number.isFinite(s.desdeS) && Number.isFinite(s.hastaS)).sort((a, b) => a.s.desdeS - b.s.desdeS);
  ordenados.forEach(({ s, i }, k) => {
    const anterior = ordenados[k - 1]?.s;
    if (anterior && s.desdeS < anterior.hastaS - 1e-9) errores.push(`Tramo de sonido ${i + 1}: se solapa con otro; los tramos no pueden solaparse.`);
  });

  let tipografia: EncargoDeComanda['tipografia'];
  if (e.tipografia?.familia) {
    const peso = e.tipografia.peso.trim() ? numero(e.tipografia.peso) : undefined;
    const color = e.tipografia.color.trim();
    if (peso !== undefined && (!Number.isFinite(peso) || peso < 1 || peso > 1000)) errores.push('Tipografía: el peso va de 1 a 1000.');
    if (color && !HEX.test(color)) errores.push('Tipografía: el color es #RRGGBB (p. ej. #F5E8D2).');
    tipografia = { familia: e.tipografia.familia, archivo: e.tipografia.archivo, ...(peso !== undefined && Number.isFinite(peso) ? { peso } : {}), ...(color && HEX.test(color) ? { color } : {}) };
  }

  if (errores.length) return { ok: false, errores };
  return { ok: true, encargo: { duracionFinalS: total, planos, sonido, ...(tipografia ? { tipografia } : {}) }, pistas };
}

// ------------------------------------------------------------------ Conformidad: pedido frente a plan

export type EstadoDeConformidadWeb = 'pendiente' | 'cumple' | 'declarada_sin_medir' | 'no_cumple';
export interface CamaraWeb { tamano: string; angulo: string; movimiento: string }
export interface TransicionWeb { tipo: string; duracionFrames: number; forma?: string }
export interface ConformidadWeb {
  estado: EstadoDeConformidadWeb;
  planos: {
    planoId: string;
    pedido: { duracionS: number; camara: CamaraWeb; transicion: TransicionWeb | null; medio: 'video' | 'foto' };
    plan: { frames: number; camera: CamaraWeb; transicion: TransicionWeb | null; medio: 'video' | 'foto' } | null;
    estado: EstadoDeConformidadWeb;
    motivo?: string;
  }[];
  sonido: { cubiertoS: number; huecos: { desdeS: number; hastaS: number }[] };
  tipografia: { pedida: { familia: string; archivo: string; peso?: number; color?: string } | null; aplicada: { familia: string; archivo: string } | null };
}
export interface EncargoWeb { duracionFinalS: number; planos: unknown[]; sonido: unknown[]; tipografia?: unknown }

export const ETIQUETA_DE_CONFORMIDAD: Record<EstadoDeConformidadWeb, string> = {
  pendiente: 'Pendiente del plan',
  cumple: 'Cumple',
  declarada_sin_medir: 'Declarada, sin medir',
  no_cumple: 'No cumple',
};

const NOMBRE_DE_TRANSICION: Record<string, string> = { corte: 'Corte', coincidencia_de_forma: 'Coincidencia de forma', fundido: 'Fundido', barrido: 'Barrido' };

export function textoDeTransicion(t: TransicionWeb | null | undefined): string {
  if (!t) return 'Sin transición';
  const nombre = NOMBRE_DE_TRANSICION[t.tipo] ?? t.tipo;
  const forma = t.forma ? ` · «${t.forma}»` : '';
  return t.duracionFrames > 0 ? `${nombre}${forma} (${t.duracionFrames} f)` : `${nombre}${forma}`;
}
export const textoDeCamara = (c: CamaraWeb): string => [c.tamano, c.angulo, c.movimiento].filter(Boolean).join(' · ');
export const segundosDeFrames = (f: number): number => Number((f / FPS_DEL_ENCARGO).toFixed(2));

/** Hay una coincidencia de forma pedida: la vista recuerda que hoy no se mide. */
export const pideCoincidenciaDeForma = (c: Pick<ConformidadWeb, 'planos'>): boolean => c.planos.some((p) => p.pedido.transicion?.tipo === 'coincidencia_de_forma');

/** Lectura del sonido: «Cubierto 9 de 14 s» y los huecos sin sonido. */
export function textoDeSonido(c: ConformidadWeb['sonido'], totalS: number | undefined): string {
  const huecos = c.huecos.map((h) => `${h.desdeS}–${h.hastaS} s`).join(', ');
  const base = totalS !== undefined ? `Cubierto ${c.cubiertoS} de ${totalS} s` : `Cubierto ${c.cubiertoS} s`;
  return huecos ? `${base}. Sin sonido: ${huecos}.` : `${base}.`;
}

/** Estimación por planos (`gasto.estimado.planos`, solo con encargo) y modelo que la sostiene. */
export interface GastoPorPlanoWeb { planoId: string; segundos: number; usd: number }
export const NOMBRE_DE_MODELO: Record<string, string> = { 'magi-2': 'Magi 2', 'happy-wan': 'Happy Wan' };

/**
 * Texto de una familia del catálogo en el selector. Varias comparten nombre (p. ej. Bodoni Moda y su cursiva): se
 * distinguen por la clasificación `italica` y, si aun así se repiten, por el nombre del archivo.
 */
export function etiquetaDeFamilia(x: { familia: string; archivo: string; clasificacion?: string[] }, todas: readonly { familia: string }[]): string {
  if (todas.filter((o) => o.familia === x.familia).length < 2) return x.familia;
  if (x.clasificacion?.includes('italica')) return `${x.familia} (cursiva)`;
  const repetidas = todas.filter((o) => o.familia === x.familia && !(o as { clasificacion?: string[] }).clasificacion?.includes('italica'));
  return repetidas.length > 1 ? `${x.familia} (${x.archivo.split('/').pop()?.replace(/\.[^.]+$/, '') ?? x.archivo})` : x.familia;
}
