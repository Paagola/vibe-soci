/**
 * Fase 3b, paso 4 (prueba controlada de contrato y prompt): mide una skill interna de Dirección
 * (strategist o photo_art_director) inyectándola en el pipeline real de la Fase 5
 * (`proponerConceptos` → `planificar` → `compilarDireccion`) frente a la línea base de producción
 * (las skills ya aprobadas del rol `director`). Mismo modelo (Hydrogen, modo económico) y mismas entradas.
 *
 *   GEMINI_TOPE_USD_REEL=1 npx tsx --env-file-if-exists=.env src/herramientas/medirSkillDireccion.ts <rol>/<id> [repeticiones=3]
 *
 * Usa el análisis del pin público de cócteles y un inventario sintético (sin datos de cliente).
 * La «elección humana» del concepto es simulada (primer concepto) y solo sirve a la medición.
 * Escribe diseno/reel/construccion/skills/mediciones/<id>.json.
 */
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CatalogoTipografico } from '../adaptadores/compositor/tipografias.js';
import { crearModelRouterGemini } from '../adaptadores/gemini/crearModelRouterGemini.js';
import { crearDirectorCreativoReel } from '../aplicacion/reel/directorCreativo.js';
import { PresupuestoDeModelos, type EventoDeModelo } from '../aplicacion/reel/modelRouter.js';
import { SkillResolver } from '../aplicacion/reel/skillResolver.js';
import { leerConfig } from '../config.js';
import { huellaDelInventario } from '../dominio/inventario.js';
import { Marca } from '../dominio/modelos.js';
import { AnalisisDeReferencia } from '../dominio/reel/contratos/index.js';
import type { PlanDeDireccionReel } from '../dominio/reel/contratos/direccion.js';
import type { EntradaDireccionReel } from '../puertos/DirectorCreativo.js';

const [rutaSkill, repeticionesTexto] = process.argv.slice(2);
const [rol, id] = rutaSkill?.split('/') ?? [];
if (!rol || !id) throw new Error('Uso: medirSkillDireccion.ts <rol>/<id> [repeticiones]');
const repeticiones = Number(repeticionesTexto ?? 3);

const raizReal = 'recursos/reel/skills';
const contenido = await readFile(join(raizReal, rol, id, 'SKILL.md'));
const sha256 = createHash('sha256').update(contenido).digest('hex');
const indiceReal = JSON.parse(await readFile(join(raizReal, 'indice.json'), 'utf8')) as Array<Record<string, unknown> & { rol: string; id: string; estado: string }>;
const base = indiceReal.filter(s => s.rol === 'director' && s.estado === 'aprobada');

/** Raíz temporal: la línea base (skills aprobadas del director) y, si procede, la candidata como skill del director. */
async function resolverPara(condicion: 'sin' | 'con'): Promise<{ resolver: SkillResolver; limpiar: () => Promise<void> }> {
  const raiz = await mkdtemp(join(tmpdir(), 'medir-direccion-'));
  for (const s of base) await cp(join(raizReal, s.rol, s.id), join(raiz, s.rol, s.id), { recursive: true });
  const indice = [...base];
  if (condicion === 'con') {
    await mkdir(join(raiz, 'director', id!), { recursive: true });
    await writeFile(join(raiz, 'director', id!, 'SKILL.md'), contenido);
    indice.push({
      id: id!, rol: 'director', version: '1.0.0', sha256, tiposDeMaterial: ['producto'], estado: 'aprobada',
      licencia: 'medición', usoComercial: 'si', revisadaEl: '2026-11-28',
      origen: { repositorio: 'pase-hydrogen', version: 'medicion', archivos: [`${rol}/${id}/SKILL.md`], licencia: 'medición' },
    });
  }
  return { resolver: new SkillResolver({ raiz, indice }), limpiar: () => rm(raiz, { recursive: true, force: true }) };
}

const referencia = AnalisisDeReferencia.parse(JSON.parse(await readFile('diseno/reel/piloto-cocteles/referencia/analisis.json', 'utf8')));
const elementos = [
  { nombre: 'old fashioned', estado: 'servido', recuento: 1, origen: 'NOTA' as const },
  { nombre: 'espresso martini', estado: 'servido', recuento: 1, origen: 'NOTA' as const },
  { nombre: 'clover club', estado: 'servido', recuento: 1, origen: 'NOTA' as const },
  { nombre: 'rodaja de naranja', estado: 'cortada', recuento: 1, origen: 'NOTA' as const },
];
const config = leerConfig();
const routerReal = crearModelRouterGemini(config);
/**
 * El límite de tokens de `directorCreativo` (3.000 en conceptos) cuenta también la entrada y el
 * análisis real de cócteles ya ocupa ~9.400: la línea base no llega a ejecutarse. Para medir,
 * se eleva el límite por igual en ambas condiciones. Incidencia anotada para la Fase 5.
 */
const LIMITE_MEDICION = 48_000;
const router = new Proxy(routerReal, {
  get(objetivo, propiedad, receptor) {
    if (propiedad !== 'ejecutar') return Reflect.get(objetivo, propiedad, receptor);
    return (tarea: Parameters<typeof routerReal.ejecutar>[0], ...resto: unknown[]) => (routerReal.ejecutar as (...a: unknown[]) => unknown)
      .call(routerReal, { ...tarea, budget: { ...tarea.budget, maxTokens: Math.max(tarea.budget.maxTokens, LIMITE_MEDICION) } }, ...resto);
  },
});
const catalogo = new CatalogoTipografico('recursos/tipografias');

/** Métrica 0–10 sobre lo que los validadores de la Fase 5 y el piloto exigen. */
function puntuar(conceptosOk: boolean, plan?: PlanDeDireccionReel): { total: number; desglose: Record<string, number> } {
  const planos = plan?.planos ?? [];
  const videoEn = (tramo: string) => planos.some(p => p.tramoId === tramo && p.contrato.medio === 'video');
  const riesgo = planos.find(p => p.contrato.shotId === plan?.riesgo.shotId);
  const conTexto = planos.filter(p => p.contrato.capas?.texto?.length);
  const medidas = referencia.tipografia.length;
  const usadas = new Set(plan?.rotulos.flatMap(r => r.medida === undefined ? [] : [r.medida]) ?? []);
  const omitidas = plan?.desviaciones.filter(d => d.tipo === 'omision_rotulo').length ?? 0;
  const desglose = {
    conceptosValidos: conceptosOk ? 2 : 0,
    planValido: plan ? 3 : 0,
    tramo2EnVideo: videoEn('tramo-2') ? 1 : 0,
    riesgoEnTramoDificil: riesgo && ['tramo-2', 'tramo-3'].includes(riesgo.tramoId) ? 1 : 0,
    rotulosMedidos: plan && usadas.size + omitidas >= medidas ? 1 : 0,
    textoConCapasYMascara: plan && conTexto.every(p => p.contrato.capas?.sujeto?.mascaraRef) ? 1 : 0,
    prohibicionesDeMovimiento: plan && planos.filter(p => p.contrato.medio === 'video')
      .every(p => p.contrato.movimientoSujeto.prohibiciones.length > 0) ? 1 : 0,
  };
  return { total: Object.values(desglose).reduce((a, b) => a + b, 0), desglose };
}

const ejecuciones: Array<{ condicion: string; repeticion: number; puntuacion: number; desglose: Record<string, number>; error?: string; usd: number }> = [];
for (let repeticion = 1; repeticion <= repeticiones; repeticion++) {
  for (const condicion of ['sin', 'con'] as const) {
    const { resolver, limpiar } = await resolverPara(condicion);
    const eventos: EventoDeModelo[] = [];
    const entrada: EntradaDireccionReel = {
      reelId: `medicion-${id}`, revisionHash: sha256, privacidad: 'sintetico',
      brief: { nota: 'Reel de tres cócteles de la carta: old fashioned, espresso martini y clover club.', marca: Marca.parse({
        slug: 'piloto', nombre: 'Piloto', ciudad: 'Madrid', tonos: ['editorial'],
      }) },
      referencia, inventario: { estado: 'CONFIRMADO', elementos, huella: huellaDelInventario(elementos),
        confirmadoEn: '2026-11-28', confirmadoPor: { via: 'terminal' } },
      presupuesto: new PresupuestoDeModelos(config.geminiTopeUsdReel ?? 1, 0, evento => eventos.push(evento)), economico: true,
    };
    const director = crearDirectorCreativoReel({ router, catalogo, recetas: [], skillResolver: resolver });
    let conceptosOk = false;
    let plan: PlanDeDireccionReel | undefined;
    let error: string | undefined;
    try {
      const lote = await director.proponerConceptos(entrada);
      conceptosOk = true;
      plan = await director.planificar(entrada, lote, {
        conceptoId: lote.conceptos[0].id, revisionHash: entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'terminal',
      });
    } catch (e) {
      error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
    } finally {
      await limpiar();
    }
    const usd = eventos.reduce((a, e) => a + ((e as { cargoUsd?: number }).cargoUsd ?? 0), 0);
    const { total, desglose } = puntuar(conceptosOk, plan);
    ejecuciones.push({ condicion, repeticion, puntuacion: total, desglose, error, usd: Number(usd.toFixed(4)) });
    console.log(`${condicion} #${repeticion}: ${total}/10${error ? ` · ${error.slice(0, 120)}` : ''} · ${usd.toFixed(4)} USD`);
  }
}

const media = (c: string, campo: 'puntuacion' | 'usd') => {
  const xs = ejecuciones.filter(e => e.condicion === c).map(e => e[campo]);
  return Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3));
};
const resumen = {
  skill: `${rol}/${id}`, sha256, fecha: new Date().toISOString().slice(0, 10),
  fixture: 'piloto-cocteles/analisis.json + inventario sintético', metrica: 'medirSkillDireccion.puntuar (0–10)',
  lineaBase: base.map(s => `${s.rol}/${s.id}`),
  ajuste: `budget.maxTokens elevado a ${LIMITE_MEDICION} en ambas condiciones (el de directorCreativo no cubre la entrada real)`,
  sin: { puntuacion: media('sin', 'puntuacion'), usd: media('sin', 'usd') },
  con: { puntuacion: media('con', 'puntuacion'), usd: media('con', 'usd') },
  ejecuciones,
};
await mkdir('diseno/reel/construccion/skills/mediciones', { recursive: true });
await writeFile(`diseno/reel/construccion/skills/mediciones/${id}.json`, `${JSON.stringify(resumen, null, 2)}\n`);
console.log(JSON.stringify({ sin: resumen.sin, con: resumen.con }));
