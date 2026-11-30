import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import {
  arbitrar, ejecutarBucleDeCritica, type DependenciasBucle, type EntradaArbitraje,
} from '../src/aplicacion/reel/arbitroDeReparacion.js';
import type { EntradaCriticoEditorial, EntradaCriticoFidelidad, ResultadoCritico } from '../src/aplicacion/reel/criticosComparados.js';
import { ModelRouter, PresupuestoDeModelos } from '../src/aplicacion/reel/modelRouter.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { AgentTask, PeticionAlProductor } from '../src/dominio/reel/contratos/agentes.js';
import { TimelineManifest } from '../src/dominio/reel/contratos/montaje.js';
import { claveIncidencia, deduplicarIncidencias, type Incidencia, type PlanAnotado } from '../src/dominio/reel/criticaComparada.js';
import {
  compararLuz, esEquivalente, EvidenciaComparada, type EvidenciaDeTramo, type MedidaDeBanda, puntuarMovimiento, puntuarTrayectoria,
} from '../src/dominio/reel/evidenciaComparada.js';
import { HERRAMIENTAS_POR_ROL } from '../src/dominio/reel/herramientasPorRol.js';
import {
  incidenciaATarea, incidenciasDelValidador, ReparacionNoLocalizada, validarAlcance, type BaseDeTarea,
} from '../src/dominio/reel/reparacionLocalizada.js';
import type { Contrato, Medidas } from '../src/dominio/reel/validadorTecnico.js';

// Manifiesto real del montaje v3 del piloto (9 segmentos: 3 bandas × apertura/detalle/cierre).
const paquete = JSON.parse(readFileSync(
  new URL('../diseno/reel/piloto-cocteles/montaje-v3/paquete-montaje.json', import.meta.url), 'utf8'));
const manifiesto = TimelineManifest.parse(paquete.manifest);
// Emparejamiento real de la evidencia del v3: tramo de la referencia + banda del máster → segmento.
const evidenciaV3 = JSON.parse(readFileSync(new URL('./fixtures/reel/cocteles-evidencia.json', import.meta.url), 'utf8')).v3;
const segmentoDe = (tramo: string, banda: string): string | undefined =>
  evidenciaV3.tramos.find((e: { tramo: string; banda: string }) => e.tramo === tramo && e.banda === banda)?.segmentId;
// Inverso: tramo del máster + banda → tramo de la referencia.
const tramoDeReferencia = (tramoMaster: string, banda: string): string | undefined =>
  evidenciaV3.tramos.find((e: { tramoMaster: string; banda: string }) => e.tramoMaster === tramoMaster && e.banda === banda)?.tramo;

const base: BaseDeTarea = { reelId: 'reel-cocteles', revisionHash: 'a'.repeat(64), prefijo: 'reparacion-r1' };
const fecha = new Date('2026-11-27T12:00:00Z');

const incRotulo = (over: Partial<Incidencia> = {}): Incidencia => ({
  tiempo: '4.60-6.80', fotogramas: [120, 164], responsable: 'editor', gravedad: 'mayor', origen: 'critico',
  reparacion: 'Bajar el rótulo 12 px para que no pise el borde de la copa.', tramo: 'elaboracion', banda: 'old-fashioned', capa: 'texto',
  ...over,
});

describe('reparacionLocalizada (dominio)', () => {
  test('rótulo en elaboracion/old-fashioned ⇒ una tarea de editor con [segmento, capa de texto] y nada más', () => {
    const tarea = incidenciaATarea(incRotulo(), manifiesto, base);
    assert.equal(AgentTask.safeParse(tarea).success, true);
    assert.equal(tarea.agentRole, 'editor');
    assert.deepEqual(tarea.inputs, ['old-fashioned.detalle', 'rotulo-old-fashioned']);
    assert.deepEqual(tarea.allowedTools, [...HERRAMIENTAS_POR_ROL.editor]);
    for (const cita of ['old-fashioned.detalle', 'rotulo-old-fashioned', '4.60-6.80', '120', '164', 'Bajar el rótulo 12 px']) {
      assert.ok(tarea.objective.includes(cita), `el objetivo cita ${cita}: ${tarea.objective}`);
    }
    assert.ok((tarea.budget.maxTokens ?? Infinity) <= 4000);
    assert.equal(tarea.modelPolicy.maxEscalation === 'argon', false);
    validarAlcance(tarea, manifiesto);
  });

  test('el emparejamiento de la evidencia manda sobre el tiempo; el segmentId de la incidencia manda sobre todo', () => {
    const porEvidencia = incidenciaATarea(incRotulo({ tiempo: 0.2 }), manifiesto, { ...base, segmentoDe });
    assert.equal(porEvidencia.inputs[0], 'old-fashioned.detalle');
    const porId = incidenciaATarea(incRotulo({ segmentId: 'old-fashioned.cierre' }), manifiesto, { ...base, segmentoDe });
    assert.deepEqual(porId.inputs, ['old-fashioned.cierre', 'rotulo-old-fashioned']);
  });

  test('capa sujeto: el assetRef del sujeto; sin sujeto separado, el fondo que lo integra', () => {
    assert.deepEqual(incidenciaATarea(incRotulo({ capa: 'sujeto', responsable: 'image_operator', tramo: 'arrastre', tiempo: 1 }), manifiesto, base).inputs,
      ['old-fashioned.apertura', 'old-arrastre']);
    assert.deepEqual(incidenciaATarea(incRotulo({ capa: 'fondo' }), manifiesto, base).inputs, ['old-fashioned.detalle', 'old-detalle']);
    assert.deepEqual(incidenciaATarea(incRotulo({ capa: 'sujeto' }), manifiesto, base).inputs, ['old-fashioned.detalle', 'old-detalle']);
    assert.deepEqual(incidenciaATarea(incRotulo({ capa: undefined }), manifiesto, base).inputs, ['old-fashioned.detalle']);
  });

  test('sin segmento resoluble no hay tarea global: ReparacionNoLocalizada', () => {
    assert.throws(() => incidenciaATarea(incRotulo({ banda: 'negroni', tramo: 'servicio' }), manifiesto, base), ReparacionNoLocalizada);
  });

  test('validarAlcance rechaza el reel entero, ningún segmento o todos los segmentos', () => {
    const buena = incidenciaATarea(incRotulo(), manifiesto, base);
    const pedidos = [
      'Regenerar el reel entero con otra tipografía.', 'Hay que rehacer el reel.', 'Regenerar todo el reel.',
      'Reajustar todo el vídeo.', 'Regenerate the reel from scratch.', 'Fix the whole reel.', 'Volver a montar el máster completo.',
    ];
    for (const objective of pedidos) {
      assert.throws(() => validarAlcance({ ...buena, objective }, manifiesto), ReparacionNoLocalizada, objective);
    }
    assert.throws(() => validarAlcance({ ...buena, inputs: ['rotulo-old-fashioned'] }, manifiesto), ReparacionNoLocalizada);
    assert.throws(() => validarAlcance({ ...buena, inputs: ['inventado.detalle'] }, manifiesto), ReparacionNoLocalizada);
    assert.throws(() => validarAlcance({ ...buena, inputs: manifiesto.segments.map(s => s.segmentId) }, manifiesto), ReparacionNoLocalizada);
    // Regenerar el vídeo de un solo segmento sí es una reparación localizada.
    validarAlcance({ ...buena, objective: 'Regenerar el vídeo del sujeto solo en old-fashioned.detalle con Magi 2.' }, manifiesto);
  });

  test('fallos del validador ⇒ incidencias de origen validador y tareas localizadas', () => {
    const { incidencias, globales } = incidenciasDelValidador([
      { regla: 'rotulo-fuera-de-zona', detalle: 'rótulo espresso-martini.cierre fuera de su zona segura', rotuloId: 'espresso-martini.cierre' },
      { regla: 'lufs', detalle: '-19 LUFS fuera de [-16, -14]' },
      { regla: 'bloque-negro', detalle: 'bloque negro no declarado de 5s a 5.2s', tiempoS: 5 },
      { regla: 'dimensiones', detalle: '720x1280 en lugar de 1080x1920' },
    ], manifiesto);
    assert.ok(incidencias.every(i => i.incidencia.origen === 'validador' && i.incidencia.gravedad === 'mayor'));
    const [rotulo, lufs, ...negros] = incidencias.map(i => incidenciaATarea(i.incidencia, manifiesto, { ...base, layerId: i.layerId }));
    assert.equal(rotulo!.agentRole, 'editor');
    assert.deepEqual(rotulo!.inputs, ['espresso-martini.cierre', 'rotulo-espresso-martini']);
    assert.equal(lufs!.agentRole, 'sound');
    assert.deepEqual(lufs!.inputs, ['sonido']);
    assert.deepEqual(negros.map(t => [t.agentRole, t.inputs]), [
      ['editor', ['clover-club.detalle']], ['editor', ['old-fashioned.detalle']], ['editor', ['espresso-martini.detalle']],
    ]);
    for (const t of [rotulo!, lufs!, ...negros]) validarAlcance(t, manifiesto);
    assert.deepEqual(globales.map(g => g.regla), ['dimensiones']);
  });

  test('fallo del validador con tramoDeReferencia ⇒ la incidencia lleva el tramo de la referencia y conserva el segmentId', () => {
    const fallos = [{ regla: 'rotulo-ausente' as const, detalle: 'rótulo clover-club.apertura sin tinta visible en todo su intervalo', rotuloId: 'clover-club.apertura' }];
    const { incidencias } = incidenciasDelValidador(fallos, manifiesto, tramoDeReferencia);
    assert.equal(incidencias.length, 1);
    const { incidencia, layerId } = incidencias[0]!;
    assert.equal(incidencia.tramo, 'arrastre');
    assert.equal(incidencia.banda, 'clover-club');
    assert.equal(incidencia.segmentId, 'clover-club.apertura');
    // El segmentId sigue mandando en resolverSegmento: la tarea es del segmento del máster.
    assert.deepEqual(incidenciaATarea(incidencia, manifiesto, { ...base, layerId }).inputs, ['clover-club.apertura', 'rotulo-clover-club']);
    // Sin mapeo (o sin tramo equivalente) se conserva el tramo del máster.
    assert.equal(incidenciasDelValidador(fallos, manifiesto).incidencias[0]!.incidencia.tramo, 'apertura');
    assert.equal(incidenciasDelValidador(fallos, manifiesto, () => undefined).incidencias[0]!.incidencia.tramo, 'apertura');
  });
});

// ---- Aplicación: Neon simulado; ninguna llamada real ----

const PROBLEMA = { issueId: 'sin-resolver', severity: 'critical', description: 'La copa del clover-club necesita otra toma.' } as const;

/** Petición `gasto` válida para el Productor: estimado del router > 0 y un objetivo que nombra el problema sin resolver. */
function assertPeticionDeGasto(peticion: PeticionAlProductor | undefined, taskId: string): asserts peticion is Extract<PeticionAlProductor, { tipo: 'gasto' }> {
  assert.ok(peticion, 'hay petición de escalado');
  assert.deepEqual(PeticionAlProductor.parse(peticion), peticion);
  assert.equal(peticion.tipo, 'gasto');
  assert.ok(peticion.tipo === 'gasto' && peticion.estimadoUsd > 0, `estimado ${JSON.stringify(peticion)}`);
  assert.equal(peticion.taskId, taskId);
  assert.ok(peticion.objetivo.includes(PROBLEMA.description), peticion.objetivo);
  assert.match(peticion.objetivo, /Argon/);
}

function routerCon(neonGuion: ConstructorParameters<typeof ProveedorModeloSimulado>[1], hydrogenGuion: ConstructorParameters<typeof ProveedorModeloSimulado>[1] = []) {
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', hydrogenGuion);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', neonGuion);
  const argon = new ProveedorModeloSimulado('gemini-4-argon', [{ rol: 'arbiter', salida: { reparaciones: [] } }]);
  const router = new ModelRouter({ hydrogen, neon, argon }, { facturacion: true, ahora: () => fecha });
  return { hydrogen, neon, argon, router, presupuesto: new PresupuestoDeModelos(10) };
}

function resultadoCritico(critico: 'fidelidad' | 'editorial', incidencias: Incidencia[]): ResultadoCritico {
  return {
    critica: { critico, puntuaciones: [{ tramo: 'elaboracion', banda: 'old-fashioned', calidad: 7, parecido: 6 }], incidencias },
    desglose: [],
    informe: {
      reviewId: `revision-${critico}`, assetId: 'master-v3', reviewerRole: critico === 'fidelidad' ? 'visual_fidelity' : 'editorial_social',
      model: 'gemini-4-hydrogen', verdict: 'needs_correction', score: 6, issues: [],
      parecidoConReferencia: [{ tramoId: 'elaboracion', bandaId: 'old-fashioned', score: 6, motivo: 'Parecido 6/10.', evidenceRefs: ['master:f120'] }],
    },
  };
}

const entradaArbitraje = (incidencias: Incidencia[], over: Partial<EntradaArbitraje> = {}): EntradaArbitraje => ({
  reelId: 'reel-cocteles', revisionHash: 'a'.repeat(64), privacidad: 'sintetico',
  criticas: { fidelidad: resultadoCritico('fidelidad', incidencias), editorial: resultadoCritico('editorial', []) },
  validacion: { valido: true, fallos: [] }, manifiesto, rutaMaster: 'diseno/reel/piloto-cocteles/cocteles-v3.mp4', ronda: 1, segmentoDe,
  ...over,
});

describe('arbitrar (Neon simulado)', () => {
  test('Neon recibe ambos informes, los fallos y la referencia al máster; su reparación localizada pasa tal cual', async () => {
    const { neon, router, presupuesto } = routerCon([{ rol: 'arbiter', salida: { reparaciones: [{
      incidenciaIndice: 0, segmentId: 'old-fashioned.detalle', capa: 'texto', agentRole: 'editor',
      objective: 'Bajar 12 px el rótulo rotulo-old-fashioned en old-fashioned.detalle (4,60–6,80 s, fotogramas 120–164).',
    }] } }]);
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([incRotulo()]));
    assert.equal(neon.llamadas.length, 1);
    const { tarea, contexto } = neon.llamadas[0]!;
    assert.equal(tarea.agentRole, 'arbiter');
    const datos = JSON.stringify(contexto.datos);
    for (const cita of ['revision-fidelidad', 'revision-editorial', 'cocteles-v3.mp4', 'fallosDelValidador']) assert.ok(datos.includes(cita), cita);
    assert.equal(r.tareas.length, 1);
    assert.equal(r.tareas[0]!.agentRole, 'editor');
    assert.deepEqual(r.tareas[0]!.inputs, ['old-fashioned.detalle', 'rotulo-old-fashioned']);
    assert.match(r.tareas[0]!.objective, /Bajar 12 px/);
    assert.deepEqual(r.sustituciones, []);
    assert.equal(r.escaladoPendiente, false);
  });

  test('«regenerar el reel entero» se rechaza y se sustituye por la tarea localizada', async () => {
    const { router, presupuesto } = routerCon([{ rol: 'arbiter', salida: { reparaciones: [{
      incidenciaIndice: 0, segmentId: 'old-fashioned.detalle', capa: 'texto', agentRole: 'editor', objective: 'Regenerar el reel entero.',
    }] } }]);
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([incRotulo()]));
    assert.equal(r.tareas.length, 1);
    assert.deepEqual(r.tareas[0]!.inputs, ['old-fashioned.detalle', 'rotulo-old-fashioned']);
    assert.doesNotMatch(r.tareas[0]!.objective, /reel entero/);
    assert.equal(r.sustituciones.length, 1);
    assert.equal(r.sustituciones[0]!.incidenciaIndice, 0);
    assert.match(r.sustituciones[0]!.motivo, /reel|vídeo entero/i);
  });

  test('fallo rotulo-fuera-de-zona del validador ⇒ tarea de editor del segmento de ese rótulo', async () => {
    const { router, presupuesto } = routerCon([{ rol: 'arbiter', salida: { reparaciones: [] } }]);
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([], {
      validacion: { valido: false, fallos: [{ regla: 'rotulo-fuera-de-zona', detalle: 'rótulo espresso-martini.cierre fuera de su zona segura', rotuloId: 'espresso-martini.cierre' }] },
    }));
    assert.equal(r.tareas.length, 1);
    assert.equal(r.tareas[0]!.agentRole, 'editor');
    assert.deepEqual(r.tareas[0]!.inputs, ['espresso-martini.cierre', 'rotulo-espresso-martini']);
    assert.equal(r.incidencias.at(-1)!.origen, 'validador');
  });

  test('tramoDeReferencia: la incidencia del validador cae en la celda del crítico y comparte su tarea', async () => {
    const { router, presupuesto } = routerCon([{ rol: 'arbiter', salida: { reparaciones: [] } }]);
    const delCritico = incRotulo({ tramo: 'arrastre', banda: 'clover-club', tiempo: 1, fotogramas: [25],
      reparacion: 'El rótulo del clover-club no se lee sobre la copa: subir su opacidad.' });
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([delCritico], {
      tramoDeReferencia,
      validacion: { valido: false, fallos: [{ regla: 'rotulo-ausente', detalle: 'rótulo clover-club.apertura sin tinta visible en todo su intervalo', rotuloId: 'clover-club.apertura' }] },
    }));
    const [critico, validador] = r.incidencias;
    assert.equal(validador!.origen, 'validador');
    assert.equal(validador!.tramo, 'arrastre');
    assert.equal(validador!.segmentId, 'clover-club.apertura');
    assert.deepEqual([validador!.tramo, validador!.banda], [critico!.tramo, critico!.banda]);
    // Misma celda (tramo de la referencia, banda), mismo segmento, capa y rol ⇒ una sola tarea con las dos incidencias.
    assert.equal(r.tareas.length, 1);
    assert.deepEqual(r.tareas[0]!.inputs, ['clover-club.apertura', 'rotulo-clover-club']);
    assert.deepEqual(r.incidenciasPorTarea[r.tareas[0]!.taskId], [0, 1]);
    // Repetida en otra ronda, la incidencia del validador se deduplica con la misma clave que las del crítico.
    assert.equal(deduplicarIncidencias([...r.incidencias, ...r.incidencias]).length, 2);
  });

  test('problemaSinResolver sin autorización ⇒ ninguna llamada a Argon y escaladoPendiente', async () => {
    const { argon, router, presupuesto } = routerCon([{ rol: 'arbiter',
      salida: { reparaciones: [], problemaSinResolver: PROBLEMA.description },
      resultado: { status: 'needs_correction', issues: [PROBLEMA] } }]);
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([incRotulo()]));
    assert.equal(argon.llamadas.length, 0);
    assert.equal(r.escaladoPendiente, true);
    assert.equal(r.escalado, false);
    assert.equal(r.problemaSinResolver, PROBLEMA.description);
    // Aun así, la incidencia mayor no cubierta conserva su tarea determinista.
    assert.deepEqual(r.tareas.map(t => t.inputs), [['old-fashioned.detalle', 'rotulo-old-fashioned']]);
    // El escalado pendiente vuelve como petición de gasto al Productor, con el estimado del router y el problema.
    assertPeticionDeGasto(r.peticionEscalado, 'arbitraje-r1');
  });

  test('problemaSinResolver con autorización ⇒ el router escala a Argon', async () => {
    const { argon, router, presupuesto } = routerCon([{ rol: 'arbiter',
      salida: { reparaciones: [], problemaSinResolver: PROBLEMA.description },
      resultado: { status: 'needs_correction', issues: [PROBLEMA] } }]);
    const pedidas: unknown[] = [];
    const r = await arbitrar({ router, presupuesto, autorizarArgon: (_t, problema) => { pedidas.push(problema); return true; } },
      entradaArbitraje([incRotulo()]));
    assert.equal(argon.llamadas.length, 1);
    assert.equal(argon.llamadas[0]!.tarea.agentRole, 'arbiter');
    assert.deepEqual(pedidas, [PROBLEMA]);
    assert.equal(r.escalado, true);
    assert.equal(r.escaladoPendiente, false);
    assert.equal(r.modelo, 'gemini-4-argon');
    assert.equal(r.peticionEscalado, undefined);
  });
});

describe('arbitrar · completed con problemaSinResolver, fusión y fallo de Neon', () => {
  const completadoConProblema = [{ rol: 'arbiter' as const, salida: { reparaciones: [], problemaSinResolver: PROBLEMA.description } }];

  test('sin autorizador ⇒ una sola llamada (Neon), ninguna a Argon, escaladoPendiente', async () => {
    const { neon, argon, router, presupuesto } = routerCon(completadoConProblema);
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([incRotulo()]));
    assert.equal(neon.llamadas.length, 1);
    assert.equal(argon.llamadas.length, 0);
    assert.equal(r.modelo, 'gemini-4-neon');
    assert.equal(r.escaladoPendiente, true);
    assertPeticionDeGasto(r.peticionEscalado, 'arbitraje-r1');
  });

  test('autorizador que niega ⇒ se le pregunta con encargo, problema y estimado; ninguna llamada a Argon', async () => {
    const { neon, argon, router, presupuesto } = routerCon(completadoConProblema);
    const preguntas: { taskId: string; problema: unknown; usd: number }[] = [];
    const r = await arbitrar({ router, presupuesto, autorizarArgon: (t, problema, usd) => { preguntas.push({ taskId: t.taskId, problema, usd }); return false; } },
      entradaArbitraje([incRotulo()]));
    assert.equal(neon.llamadas.length, 1);
    assert.equal(argon.llamadas.length, 0);
    assert.equal(preguntas.length, 1);
    assert.equal(preguntas[0]!.taskId, 'arbitraje-r1');
    assert.deepEqual(preguntas[0]!.problema, { issueId: 'problema-sin-resolver', severity: 'critical', description: PROBLEMA.description });
    assert.ok(preguntas[0]!.usd > 0);
    assert.equal(r.modelo, 'gemini-4-neon');
    assert.equal(r.escaladoPendiente, true);
    assertPeticionDeGasto(r.peticionEscalado, 'arbitraje-r1');
    assert.equal(r.peticionEscalado!.estimadoUsd, preguntas[0]!.usd);
  });

  test('autorizador que concede ⇒ el router escala a Argon sin repetir Neon', async () => {
    const { neon, argon, router, presupuesto } = routerCon(completadoConProblema);
    const r = await arbitrar({ router, presupuesto, autorizarArgon: () => true }, entradaArbitraje([incRotulo()]));
    assert.equal(neon.llamadas.length, 1);
    assert.equal(argon.llamadas.length, 1);
    assert.equal(argon.llamadas[0]!.contexto.revision?.problema?.description, PROBLEMA.description);
    assert.equal(r.modelo, 'gemini-4-argon');
    assert.equal(r.escalado, true);
    assert.equal(r.escaladoPendiente, false);
    assert.equal(r.peticionEscalado, undefined);
  });

  test('incidencias con el mismo segmento, capa y rol ⇒ una sola tarea con los objetivos fusionados', async () => {
    const { router, presupuesto } = routerCon([{ rol: 'arbiter', salida: { reparaciones: [] } }]);
    const otra = incRotulo({ reparacion: 'Igualar el cuerpo del rótulo al de la referencia (45 px).' });
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([incRotulo(), otra]));
    assert.equal(r.tareas.length, 1);
    assert.match(r.tareas[0]!.objective, /Bajar el rótulo 12 px/);
    assert.match(r.tareas[0]!.objective, /45 px/);
    assert.deepEqual(r.incidenciasPorTarea[r.tareas[0]!.taskId], [0, 1]);
    validarAlcance(r.tareas[0]!, manifiesto);
  });

  test('FalloDeModelo de Neon ⇒ tareas deterministas de todas las incidencias', async () => {
    const { router, presupuesto } = routerCon([{ rol: 'arbiter', error: 'Neon devolvió un JSON roto.' }]);
    const menor = incRotulo({ gravedad: 'menor', capa: 'fondo' });
    const r = await arbitrar({ router, presupuesto }, entradaArbitraje([incRotulo(), menor]));
    assert.equal(r.modelo, null);
    assert.match(r.errorDelArbitro ?? '', /JSON roto/);
    assert.deepEqual(r.tareas.map(t => t.inputs), [['old-fashioned.detalle', 'rotulo-old-fashioned'], ['old-fashioned.detalle', 'old-detalle']]);
  });
});

// ---- Bucle: críticos Hydrogen simulados + árbitro Neon simulado ----

const luz = (media: number): MedidaDeBanda['luz'] => ({
  muestras: [0.1, 0.5, 0.9].map(t => ({ t, media, p10: media - 30, p90: media + 30 })),
  paleta: [{ hex: '#806040', peso: 1 }], fraccionNegra: 0,
});
const medida = (): MedidaDeBanda => ({
  movimiento: { direccion: 'izquierda', desplazamientoRel: -0.4, saleDeCuadro: true, energiaMedia: 0.04, rigidez: 0.85, duplicado: null, duplicadoDe: null },
  videoReal: { residuoLocal: 5, esVideoReal: true },
  luz: luz(80),
});
function tramo(banda: string, bandaReferencia: string): EvidenciaDeTramo {
  const [r, m] = [medida(), medida()];
  return {
    tramo: 'arrastre', banda, tramoMaster: 'apertura', bandaReferencia, segmentId: `${banda}.apertura`,
    tiempo: { referencia: { tIn: 0, tOut: 5.03 }, master: { tIn: 0, tOut: 4.6 } },
    fotogramas: [11, 57, 103], referencia: r, master: m,
    puntuacionMovimiento: puntuarMovimiento(r.movimiento, m.movimiento),
    puntuacionTrayectoria: puntuarTrayectoria(r.movimiento, m.movimiento),
    equivalente: esEquivalente(r, m), accionReferencia: 'Arrastra la copa', luz: compararLuz(r.luz, m.luz),
  };
}
const evidencia = EvidenciaComparada.parse({
  referencia: { ruta: 'ref.mp4' }, master: { ruta: 'master.mp4', fps: 25 },
  esperados: [{ tramo: 'arrastre', banda: 'clover-club' }, { tramo: 'arrastre', banda: 'old-fashioned' }],
  tramos: [tramo('clover-club', 'superior'), tramo('old-fashioned', 'central')], rotulos: [],
});
const p = (nivel: number) => ({ nivel, motivo: `Nivel ${nivel} por lo que se ve en la hoja.` });
const celda = (banda: string, nivel: number) => ({
  tramo: 'arrastre', banda,
  critica: {
    primeraLectura: 'La copa entra por la izquierda',
    puntuaciones: { idea: p(4), composicion: p(4), tipografia: p(4), relacion: p(4), identidad: p(4), acabado: p(4), referencia: p(nivel) },
    defectoPrincipal: 'Nada que cambiar en lo esencial.', parches: [],
  },
  temporales: { ritmo: p(4), aparicionDeCapas: p(4), continuidadDeLuz: p(4), parecidoPorTramo: p(nivel) },
});
const incCritico = {
  tiempo: '0.40-1.20', fotogramas: [10, 30], responsable: 'motion_director', gravedad: 'mayor',
  reparacion: 'La copa del clover-club debe salir de cuadro por la izquierda.', tramo: 'arrastre', banda: 'clover-club', capa: 'sujeto', origen: 'critico',
};
const suspende = { porTramo: [celda('clover-club', 1), celda('old-fashioned', 1)], incidencias: [incCritico] };
const aprueba = { porTramo: [celda('clover-club', 4), celda('old-fashioned', 4)], incidencias: [] };
const conLecturas = (r: { incidencias: unknown[] }) => ({
  ...r, lecturas: { enSilencio: 'Se entiende sin sonido.', conSonido: 'El hielo marca el corte.', porIncidencia: r.incidencias.map(() => 'ambas') },
});

const elementos = [{ nombre: 'Copa Clover Club', estado: 'servida', recuento: 1, origen: 'FOTO' as const }];
const inventario = { estado: 'CONFIRMADO' as const, elementos, huella: huellaDelInventario(elementos), confirmadoEn: '2026-11-20', confirmadoPor: { via: 'web' as const } };
const indice = [{ tramoId: 'arrastre', bandaId: 'clover-club', punto: 0.5, tReferencia: 2.5, tMaster: 2.3,
  referencia: { x: 0, y: 0, ancho: 240, alto: 120 }, master: { x: 240, y: 0, ancho: 240, alto: 120 } }];
function entradasCriticos(corte: string, plan: PlanAnotado = { desviacionesAnotadas: [] }): { fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial } {
  const comun = {
    reelId: 'reel-cocteles', revisionHash: 'a'.repeat(64), privacidad: 'sintetico' as const, assetId: corte,
    plan, desviaciones: [], hojaComparada: { png: Buffer.from('HOJA'), indice }, evidencia,
  };
  return {
    fidelidad: { ...comun, inventario, fotogramasMaster: [{ fotograma: 57, png: Buffer.from('F57') }] },
    editorial: { ...comun, previewHoja: Buffer.from('PREVIEW-360'), audio: { lufs: -14.6, dbtp: -1.4 } },
  };
}
const medidasConformes: Medidas = {
  ancho: 1080, alto: 1920, fps: 25, duracionS: 12, videoCodec: 'h264', audioCodec: 'aac', lufs: -15, dbtp: -1.5,
  bloquesNegros: [], rotulos: [], saltosDeTexto: [],
};
const contrato: Contrato = { ancho: 1080, alto: 1920, fps: 25, duracionMinS: 11, duracionMaxS: 13, videoCodec: 'h264', audioCodec: 'aac' };

type Guion = ConstructorParameters<typeof ProveedorModeloSimulado>[1];
interface OpcionesBucle {
  /** Respuesta de los críticos que suspenden (por defecto, con una incidencia mayor localizable). */
  suspenso?: typeof suspende;
  arbitro?: Guion;
  medidas?: Medidas;
  /** Corte que devuelve `reparar` en la llamada n (desde 1). */
  corteTras?: (n: number, actual: string) => string | null;
  plan?: PlanAnotado;
  /** Guion de Hydrogen completo (sustituye al de suspensos/aprobados). */
  hydrogen?: Guion;
}
function bucle(rondasQueSuspenden: number, o: OpcionesBucle = {}) {
  const suspenso = o.suspenso ?? suspende;
  const hydrogen: Guion = o.hydrogen ?? [
    { rol: 'visual_fidelity', salida: suspenso, veces: rondasQueSuspenden },
    { rol: 'editorial_social', salida: conLecturas(suspenso), veces: rondasQueSuspenden },
    { rol: 'visual_fidelity', salida: aprueba, veces: 3 },
    { rol: 'editorial_social', salida: conLecturas(aprueba), veces: 3 },
  ];
  const sim = routerCon(o.arbitro ?? [{ rol: 'arbiter', salida: { reparaciones: [] }, veces: 3 }], hydrogen);
  const reparaciones: AgentTask[][] = [];
  const contextos: Parameters<DependenciasBucle['reparar']>[1][] = [];
  const medidos: string[] = [];
  const deps: DependenciasBucle = {
    router: sim.router, presupuesto: sim.presupuesto,
    medir: async (ruta) => { medidos.push(ruta); return o.medidas ?? medidasConformes; },
    prepararCriticos: async (ruta) => entradasCriticos(ruta, o.plan),
    reparar: async (tareas, contexto) => {
      reparaciones.push(tareas);
      contextos.push(contexto);
      return o.corteTras ? o.corteTras(reparaciones.length, contexto.rutaMaster) : `cortes/corte-r${reparaciones.length + 1}.mp4`;
    },
  };
  const entrada = { reelId: 'reel-cocteles', revisionHash: 'a'.repeat(64), privacidad: 'sintetico' as const,
    rutaMaster: 'cortes/corte-r1.mp4', manifiesto, contrato };
  return { sim, deps, entrada, reparaciones, medidos, contextos };
}

describe('ejecutarBucleDeCritica', () => {
  test('tres suspensos ⇒ parada humana revision_creativa con el corte de la ronda 3 y las incidencias de las 3 rondas', async () => {
    const { sim, deps, entrada, reparaciones, medidos } = bucle(3);
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'parada_humana');
    assert.equal(r.ronda, 3);
    assert.equal(reparaciones.length, 2);
    assert.deepEqual(medidos, ['cortes/corte-r1.mp4', 'cortes/corte-r2.mp4', 'cortes/corte-r3.mp4']);
    assert.equal(r.corte, 'cortes/corte-r3.mp4');
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.peticion.tipo, 'revision_creativa');
    assert.equal(r.peticion.tipo === 'revision_creativa' && r.peticion.artefactoRef, 'cortes/corte-r3.mp4');
    assert.equal(r.rondas.length, 3);
    // Las incidencias de la parada se deduplican (misma clave que aplicarTechos): la de cada ronda aparece una sola vez.
    assert.deepEqual(r.incidencias, deduplicarIncidencias(r.rondas.flatMap(x => x.incidencias)));
    assert.equal(r.incidencias.filter(i => i.reparacion === incCritico.reparacion).length, 1);
    assert.equal(new Set(r.incidencias.map(claveIncidencia)).size, r.incidencias.length);
    assert.equal(r.peticion.tipo === 'revision_creativa' && /1 incidencia\(s\) acumulada\(s\)/.test(r.peticion.objetivo), true, r.peticion.objetivo);
    for (const ronda of r.rondas) assert.ok(ronda.incidencias.some(i => i.reparacion === incCritico.reparacion), `ronda ${ronda.ronda}`);
    // Las reparaciones son localizadas: el segmento de la incidencia y su capa de sujeto.
    for (const tareas of reparaciones) {
      assert.ok(tareas.length > 0);
      for (const t of tareas) validarAlcance(t, manifiesto);
      assert.ok(tareas.some(t => t.agentRole === 'motion_director' && t.inputs[0] === 'clover-club.apertura'));
    }
    assert.equal(sim.argon.llamadas.length, 0);
    assert.equal(sim.neon.llamadas.length, 2);
  });

  test('aprobado en la ronda 2 ⇒ termina sin tercera ronda', async () => {
    const { sim, deps, entrada, reparaciones, medidos } = bucle(1);
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'aprobado');
    assert.equal(r.ronda, 2);
    assert.equal(r.corte, 'cortes/corte-r2.mp4');
    assert.equal(reparaciones.length, 1);
    assert.equal(medidos.length, 2);
    assert.equal(sim.hydrogen.llamadas.length, 4);
    assert.equal(sim.neon.llamadas.length, 1);
  });

  test('sin tareas: se llama a reparar con los fallos globales y, si devuelve otro corte, el bucle sigue', async () => {
    const sinIncidencias = { ...suspende, incidencias: [] };
    const { deps, entrada, reparaciones, contextos } = bucle(1, {
      suspenso: sinIncidencias, medidas: { ...medidasConformes, ancho: 720, alto: 1280 },
    });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(reparaciones.length, 2);
    assert.deepEqual(reparaciones[0], []);
    assert.deepEqual(contextos[0]!.sinTarea.map(x => x.regla), ['dimensiones']);
    // El validador sigue fallando (720x1280) en cada corte: no hay pase, pero sí 3 rondas.
    assert.equal(r.estado, 'parada_humana');
    assert.equal(r.ronda, 3);
  });

  test('sin tareas y reparar devuelve el mismo corte ⇒ parada revision_creativa «sin reparación posible: mismo corte»', async () => {
    const sinIncidencias = { ...suspende, incidencias: [] };
    const { deps, entrada, reparaciones, medidos } = bucle(3, { suspenso: sinIncidencias, corteTras: (_n, actual) => actual });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.ronda, 1);
    assert.equal(reparaciones.length, 1);
    assert.deepEqual(medidos, ['cortes/corte-r1.mp4']);
    assert.match(r.peticion.objetivo, /sin reparación posible: mismo corte/);
    assert.equal(r.peticion.tipo === 'revision_creativa' && r.peticion.artefactoRef, 'cortes/corte-r1.mp4');
  });

  test('con tareas y el mismo corte devuelto, el bucle llega a la ronda 3', async () => {
    const { deps, entrada, reparaciones } = bucle(3, { corteTras: (_n, actual) => actual });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'parada_humana');
    assert.equal(r.ronda, 3);
    assert.equal(reparaciones.length, 2);
  });

  test('reparar sin aplicador (null) ⇒ una sola ronda y parada «reparación automática no disponible» con las incidencias', async () => {
    const { deps, entrada, reparaciones, medidos } = bucle(3, { corteTras: () => null });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'parada_humana');
    assert.equal(r.ronda, 1);
    assert.equal(medidos.length, 1, 'no se vuelve a medir ni a criticar el mismo corte');
    assert.equal(reparaciones.length, 1);
    assert.ok(r.estado === 'parada_humana' && /reparación automática no disponible/.test(r.motivo));
    assert.ok(r.estado === 'parada_humana' && r.incidencias.length > 0);
    assert.equal(r.corte, entrada.rutaMaster);
  });

  test('Neon falla en cada ronda ⇒ el bucle no se cae y repara con tareas deterministas', async () => {
    const { sim, deps, entrada, reparaciones } = bucle(1, { arbitro: [{ rol: 'arbiter', error: 'Neon caído.', veces: 3 }] });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'aprobado');
    assert.equal(r.ronda, 2);
    assert.equal(sim.neon.llamadas.length, 1);
    assert.ok(r.arbitrajes[0]!.errorDelArbitro?.includes('Neon caído'));
    assert.ok(reparaciones[0]!.some(t => t.agentRole === 'motion_director' && t.inputs[0] === 'clover-club.apertura'));
  });

  const MOTIVO = 'Decisión del montaje: la luz de la barra del bruto Magi 2 se acepta en este corte.';
  const planConLuz: PlanAnotado = { desviacionesAnotadas: [
    { tramo: 'arrastre', banda: 'clover-club', descripcion: 'Luz de la barra.', motivo: MOTIVO, anula: ['luz'] },
  ] };

  test('desviaciones aceptadas: cada ronda y el resultado aprobado las devuelven', async () => {
    const { deps, entrada } = bucle(1, { plan: planConLuz });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'aprobado');
    const esperadas = [{ tramo: 'arrastre', banda: 'clover-club', motivo: MOTIVO, anula: ['luz'] }];
    assert.deepEqual(r.desviacionesAceptadas, esperadas);
    assert.deepEqual(r.rondas.map(x => x.desviacionesAceptadas), [esperadas, esperadas]);
  });

  test('desviaciones aceptadas: la parada las lista en el resultado y en el objetivo de la PeticionAlProductor', async () => {
    const { deps, entrada } = bucle(3, { plan: planConLuz });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.ok(r.estado === 'parada_humana');
    assert.deepEqual(r.desviacionesAceptadas, [{ tramo: 'arrastre', banda: 'clover-club', motivo: MOTIVO, anula: ['luz'] }]);
    assert.match(r.peticion.objetivo, /Desviaciones aceptadas en el corte \(1\): arrastre\/clover-club anula \[luz\]/);
    assert.ok(r.peticion.objetivo.includes(MOTIVO));
    const sinPlan = await ejecutarBucleDeCritica(bucle(3).deps, bucle(3).entrada);
    assert.ok(sinPlan.estado === 'parada_humana');
    assert.deepEqual(sinPlan.desviacionesAceptadas, []);
    assert.match(sinPlan.peticion.objetivo, /Desviaciones aceptadas en el corte: ninguna\./);
  });

  test('un crítico que no completa (status blocked) ⇒ parada_humana con motivo, sin lanzar', async () => {
    const bloqueado = { rol: 'visual_fidelity' as const, salida: suspende, veces: 3,
      resultado: { status: 'blocked' as const, issues: [{ issueId: 'hoja-ilegible', severity: 'critical' as const, description: 'La hoja comparada no se lee.' }] } };
    const { deps, entrada, reparaciones, sim } = bucle(1, { hydrogen: [bloqueado, { rol: 'editorial_social', salida: conLecturas(suspende), veces: 3 }] });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.ronda, 1);
    assert.equal(r.corte, 'cortes/corte-r1.mp4');
    assert.deepEqual(r.rondas, []);
    assert.equal(reparaciones.length, 0);
    assert.equal(sim.neon.llamadas.length, 0);
    assert.match(r.motivo, /crítico de fidelidad no completó: La hoja comparada no se lee/);
    assert.match(r.peticion.objetivo, /crítico de fidelidad no completó/);
  });

  test('un crítico que falla (FalloDeModelo) en la ronda 2 ⇒ parada_humana con las incidencias de la ronda 1', async () => {
    const { deps, entrada } = bucle(1, { hydrogen: [
      { rol: 'visual_fidelity', salida: suspende }, { rol: 'editorial_social', salida: conLecturas(suspende), veces: 3 },
      { rol: 'visual_fidelity', error: 'Hydrogen caído.', veces: 4 },
    ] });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.ronda, 2);
    assert.equal(r.corte, 'cortes/corte-r2.mp4');
    assert.equal(r.rondas.length, 1);
    assert.match(r.motivo, /crítico de fidelidad no completó: Hydrogen caído/);
    assert.ok(r.incidencias.some(i => i.reparacion === incCritico.reparacion));
  });

  test('las incidencias del validador del bucle llevan el tramo de la referencia de la evidencia de la ronda', async () => {
    const medidas: Medidas = { ...medidasConformes, rotulos: [{ id: 'clover-club.apertura', caja: null, zonaSegura: { x: 120, y: 150, w: 840, h: 1390 } }] };
    const { deps, entrada } = bucle(3, { medidas });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    const delValidador = r.rondas[0]!.incidencias.filter(i => i.origen === 'validador');
    assert.equal(delValidador.length, 1);
    assert.equal(delValidador[0]!.tramo, 'arrastre');
    assert.equal(delValidador[0]!.banda, 'clover-club');
    assert.equal(delValidador[0]!.segmentId, 'clover-club.apertura');
    assert.equal(r.arbitrajes[0]!.incidencias.find(i => i.origen === 'validador')!.tramo, 'arrastre');
  });

  test('escalado a Argon sin autorización y sin tareas ⇒ parada_humana con la petición de gasto (no revision_creativa)', async () => {
    const sinIncidencias = { ...suspende, incidencias: [] };
    const arbitro: Guion = [{ rol: 'arbiter', salida: { reparaciones: [], problemaSinResolver: PROBLEMA.description }, veces: 3 }];
    const { sim, deps, entrada, reparaciones } = bucle(3, { suspenso: sinIncidencias, arbitro });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.ronda, 1);
    assert.equal(r.corte, 'cortes/corte-r1.mp4');
    assertPeticionDeGasto(r.peticion, 'arbitraje-r1');
    assert.deepEqual(r.peticion, r.arbitrajes[0]!.peticionEscalado);
    assert.match(r.motivo, /Argon/);
    assert.equal(reparaciones.length, 0);
    assert.equal(sim.argon.llamadas.length, 0);
  });

  test('escalado a Argon pendiente con tareas ⇒ el bucle repara y sigue; la petición queda en el arbitraje', async () => {
    const arbitro: Guion = [{ rol: 'arbiter', salida: { reparaciones: [], problemaSinResolver: PROBLEMA.description }, veces: 3 }];
    const { deps, entrada, reparaciones } = bucle(1, { arbitro });
    const r = await ejecutarBucleDeCritica(deps, entrada);
    assert.equal(r.estado, 'aprobado');
    assert.equal(reparaciones.length, 1);
    assertPeticionDeGasto(r.arbitrajes[0]!.peticionEscalado, 'arbitraje-r1');
  });

  test('con autorizarArgon que concede ⇒ escalado a Argon y ninguna petición de gasto', async () => {
    const sinIncidencias = { ...suspende, incidencias: [] };
    const arbitro: Guion = [{ rol: 'arbiter', salida: { reparaciones: [], problemaSinResolver: PROBLEMA.description }, veces: 3 }];
    const { sim, deps, entrada } = bucle(1, { suspenso: sinIncidencias, arbitro });
    const r = await ejecutarBucleDeCritica({ ...deps, autorizarArgon: () => true }, entrada);
    assert.equal(sim.argon.llamadas.length, 1);
    assert.equal(r.arbitrajes[0]!.escalado, true);
    assert.equal(r.arbitrajes[0]!.peticionEscalado, undefined);
    assert.equal(r.estado, 'aprobado');
  });

  test('una ruta que no es Id se cita saneada en artefactoRef', async () => {
    const sinIncidencias = { ...suspende, incidencias: [] };
    const { deps, entrada } = bucle(3, { suspenso: sinIncidencias, corteTras: (_n, actual) => actual });
    const r = await ejecutarBucleDeCritica(deps, { ...entrada, rutaMaster: '/tmp/mis cortes/corte final.mp4' });
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.peticion.tipo === 'revision_creativa' && r.peticion.artefactoRef, 'file:/tmp/mis-cortes/corte-final.mp4');
  });
});
