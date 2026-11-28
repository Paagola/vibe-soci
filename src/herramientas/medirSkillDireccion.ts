/**
 * Fase 3b, paso 4 (prueba controlada de contrato y prompt): mide una skill interna de Dirección
 * (strategist o photo_art_director) inyectándola en el pipeline real de la Fase 5
 * (`proponerConceptos` → `planificar` → `compilarDireccion`) frente a la línea base de producción
 * (las skills pertinentes ya aprobadas). Mismo modelo (Hydrogen, modo económico) y mismas entradas.
 *
 *   GEMINI_TOPE_USD_REEL=1 npx tsx --env-file-if-exists=.env src/herramientas/medirSkillDireccion.ts <rol>/<id> [repeticiones=3]
 *
 * Usa el análisis del pin público de cócteles y un inventario sintético (sin datos de cliente).
 * La «elección humana» del concepto es simulada (primer concepto) y solo sirve a la medición.
 * Usa --confirmar para ejecutar solo la condición con skill y conservar las mediciones históricas.
 */
import { createHash } from 'node:crypto';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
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

const [rutaSkill, modo] = process.argv.slice(2);
const [rol, id, sobrante] = rutaSkill?.split('/') ?? [];
const confirmacion = modo === '--confirmar';
const repeticiones = confirmacion ? 1 : Number(modo ?? 3);
if (!rol || !id || sobrante || !Number.isSafeInteger(repeticiones) || repeticiones < 1) {
  throw new Error('Uso: medirSkillDireccion.ts <rol>/<id> [repeticiones|--confirmar]');
}

const raizReal = 'recursos/reel/skills';
const indiceReal = JSON.parse(await readFile(join(raizReal, 'indice.json'), 'utf8')) as Array<{
  rol: string; id: string; estado: string; sha256: string; medicion?: unknown; revisadaEl?: string;
}>;
const candidata = indiceReal.find(s => s.rol === rol && s.id === id);
if (!candidata || !['strategist', 'photo_art_director'].includes(rol) || candidata.estado === 'rechazada') {
  throw new Error('Se requiere una skill interna de Estrategia o Fotografía que pueda medirse.');
}
const { sha256 } = candidata;
const skillCandidata = candidata;
const contenido = await readFile(join(raizReal, rol, id, 'SKILL.md'));
if (createHash('sha256').update(contenido).digest('hex') !== sha256) throw new Error('SHA-256 incorrecto para la candidata.');
const base = indiceReal.filter(s => s !== candidata && s.estado === 'aprobada'
  && ['strategist', 'photo_art_director'].includes(s.rol));

/** Habilitación temporal para medir la candidata en su rol y encargo canónicos. */
async function resolverPara(condicion: 'sin' | 'con'): Promise<{ resolver: SkillResolver; limpiar: () => Promise<void> }> {
  const raiz = await mkdtemp(join(tmpdir(), 'medir-direccion-'));
  const limpiar = () => rm(raiz, { recursive: true, force: true });
  try {
    const indice = condicion === 'sin' ? base : [
      ...base, { ...skillCandidata, estado: 'aprobada', revisadaEl: new Date().toISOString().slice(0, 10), medicion: undefined },
    ];
    for (const s of indice) await cp(join(raizReal, s.rol, s.id), join(raiz, s.rol, s.id), { recursive: true });
    return { resolver: new SkillResolver({ raiz, indice }), limpiar };
  } catch (error) {
    await limpiar();
    throw error;
  }
}

const referencia = AnalisisDeReferencia.parse(JSON.parse(await readFile('diseno/reel/piloto-cocteles/referencia/analisis.json', 'utf8')));
const elementos = [
  { nombre: 'old fashioned', estado: 'servido', recuento: 1, origen: 'NOTA' as const },
  { nombre: 'espresso martini', estado: 'servido', recuento: 1, origen: 'NOTA' as const },
  { nombre: 'clover club', estado: 'servido', recuento: 1, origen: 'NOTA' as const },
  { nombre: 'rodaja de naranja', estado: 'cortada', recuento: 1, origen: 'NOTA' as const },
];
const config = leerConfig();
const router = crearModelRouterGemini(config);
const catalogo = new CatalogoTipografico('recursos/tipografias');

/** Métrica 0–10 sobre lo que los validadores de la Fase 5 y el piloto exigen. */
function puntuar(conceptosOk: boolean, plan?: PlanDeDireccionReel): { total: number; desglose: Record<string, number> } {
  const planos = plan?.planos ?? [];
  const videoEn = (tramo: string) => planos.some(p => p.tramoId === tramo && p.contrato.medio === 'video');
  const riesgo = planos.find(p => p.contrato.shotId === plan?.riesgo.shotId);
  const conTextoAlPaso = planos.filter(p => p.rotulosAlPaso.length);
  const videos = planos.filter(p => p.contrato.medio === 'video');
  const medidas = referencia.tipografia.length;
  const usadas = new Set(plan?.rotulos.flatMap(r => r.medida === undefined ? [] : [r.medida]) ?? []);
  const omitidas = plan?.desviaciones.filter(d => d.tipo === 'omision_rotulo').length ?? 0;
  const desglose = {
    conceptosValidos: conceptosOk ? 2 : 0,
    planValido: plan ? 3 : 0,
    tramo2EnVideo: videoEn('elaboracion') ? 1 : 0,
    riesgoEnTramoDificil: riesgo && ['elaboracion', 'servicio'].includes(riesgo.tramoId) ? 1 : 0,
    rotulosMedidos: plan && usadas.size + omitidas >= medidas ? 1 : 0,
    textoConCapasYMascara: conTextoAlPaso.length > 0 && conTextoAlPaso.every(p => p.contrato.capas.sujeto?.mascaraRef) ? 1 : 0,
    prohibicionesDeMovimiento: videos.length > 0 && videos.every(p => p.contrato.movimientoSujeto.prohibiciones.length > 0) ? 1 : 0,
  };
  return { total: Object.values(desglose).reduce((a, b) => a + b, 0), desglose };
}

const ejecuciones: Array<{ condicion: string; repeticion: number; puntuacion: number; desglose: Record<string, number>; error?: string; usd: number }> = [];
for (let repeticion = 1; repeticion <= repeticiones; repeticion++) {
  for (const condicion of (confirmacion ? ['con'] : ['sin', 'con']) as readonly ('sin' | 'con')[]) {
    const { resolver, limpiar } = await resolverPara(condicion);
    const eventos: EventoDeModelo[] = [];
    const entrada: EntradaDireccionReel = {
      reelId: `medicion-${id}`, revisionHash: sha256, privacidad: 'sintetico',
      brief: { nota: 'Reel de tres cócteles de la carta: old fashioned, espresso martini y clover club.', marca: Marca.parse({
        slug: 'piloto', nombre: 'Piloto', ciudad: 'Madrid', tonos: ['editorial'],
      }) },
      referencia, inventario: { estado: 'CONFIRMADO', elementos, huella: huellaDelInventario(elementos),
        confirmadoEn: '2026-11-28', confirmadoPor: { via: 'terminal' } },
      presupuesto: new PresupuestoDeModelos(config.geminiTopeUsdReel ?? 0, 0, evento => eventos.push(evento)), economico: true, modo: 'investigacion',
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
        respuestasAlProductor: lote.peticionesAlProductor?.map((p, peticion) => ({
          peticion, respuesta: p.tipo === 'aclaracion' ? 'Usar lo que consta en el brief.' : 'Usar la propuesta del lote.',
        })),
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
  ajuste: 'Perfiles de generación de producción y skills en sus roles canónicos',
  sin: { puntuacion: media('sin', 'puntuacion'), usd: media('sin', 'usd') },
  con: { puntuacion: media('con', 'puntuacion'), usd: media('con', 'usd') },
  ejecuciones,
};
if (!confirmacion) await writeFile(`diseno/reel/construccion/skills/mediciones/${id}.json`, `${JSON.stringify(resumen, null, 2)}\n`);
console.log(JSON.stringify(confirmacion ? ejecuciones[0] : { sin: resumen.sin, con: resumen.con }));
if (confirmacion && ejecuciones[0]?.desglose.planValido !== 3) process.exitCode = 1;
