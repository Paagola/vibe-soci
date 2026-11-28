import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { z } from 'zod';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import { ModelRouter } from '../src/aplicacion/reel/modelRouter.js';
import { SkillResolver } from '../src/aplicacion/reel/skillResolver.js';
import { orquestarReel } from '../src/aplicacion/reel/orquestador.js';
import type { AgentTask, DecisionDelDirector } from '../src/dominio/reel/contratos/agentes.js';

const reelId = 'reel-piloto';
const revisionHash = 'a'.repeat(64);
const fecha = new Date('2026-11-27T12:00:00Z');
const entrega: DecisionDelDirector = { encargos: [], peticionesAlProductor: [], siguientePaso: 'entrega', motivo: 'Corte terminado' };
const esquema = z.object({ corte: z.string() });
const esquemas = new Map([['corte', esquema]]);

function encargo(taskId: string, cambios: Partial<AgentTask> = {}): AgentTask {
  return {
    taskId, reelId, revisionHash, agentRole: 'editor', objective: 'Preparar el corte', inputs: ['bruto'],
    allowedTools: ['ffmpeg.trim'], allowedEffects: [], outputSchema: 'corte', modelPolicy: { preferred: 'hydrogen' },
    budget: { maxTokens: 1000, maxToolCalls: 1, maxRenderSeconds: 1 }, ...cambios,
  };
}

function decision(encargos: AgentTask[]): DecisionDelDirector {
  return { encargos, peticionesAlProductor: [], siguientePaso: 'continuar', motivo: 'Preparar versiones' };
}

async function preparar(t: TestContext) {
  const carpeta = await mkdtemp(join(tmpdir(), 'expediente-reel-'));
  t.after(() => rm(carpeta, { force: true, recursive: true }));
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  await almacen.guardar({ reelId, revisionHash, privacidad: 'sintetico', contenido: { brief: 'Bebida fría' } });
  const leerBitacora = async () => (await readFile(join(carpeta, 'reels', reelId, 'bitacora.jsonl'), 'utf8'))
    .trim().split('\n').map(linea => JSON.parse(linea));
  return { almacen, leerBitacora };
}

function crearRouter(hydrogen: ProveedorModeloSimulado, neon: ProveedorModeloSimulado, topeUsdReel = 1) {
  return new ModelRouter({ hydrogen, neon, argon: new ProveedorModeloSimulado('gemini-4-argon', []) }, {
    facturacion: true, topeUsdReel, ahora: () => fecha,
  });
}

test('Neon propone una herramienta ajena a montaje y el orquestador rechaza el encargo', async t => {
  const { almacen, leerBitacora } = await preparar(t);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([encargo('prohibido', { allowedTools: ['magi.generar'] })]) },
    { rol: 'director', salida: entrega },
  ]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', []);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas });
  assert.equal(hydrogen.llamadas.length, 0);
  assert.equal(expediente.orquestacion.estado, 'entrega');
  assert.equal(expediente.orquestacion.encargos[0]?.estado, 'rechazado');
  assert.ok((await leerBitacora()).some(ev => ev.tipo === 'encargo_rechazado' && ev.motivo.includes('magi.generar')));
});

test('el encargo cuyo coste estimado supera el resto pasa al Productor y provoca parada humana', async t => {
  const { almacen, leerBitacora } = await preparar(t);
  const caro = encargo('caro', { budget: { maxTokens: 1_000_000, maxToolCalls: 1, maxRenderSeconds: 1 } });
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [{ rol: 'director', salida: decision([caro]) }]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', []);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon, 0.5), esquemas });
  assert.equal(expediente.orquestacion.estado, 'parada_humana');
  assert.deepEqual(expediente.orquestacion.peticionesAlProductor, [{
    tipo: 'gasto', objetivo: caro.objective, taskId: caro.taskId, estimadoUsd: 7.5,
  }]);
  assert.equal(hydrogen.llamadas.length, 0);
  assert.ok((await leerBitacora()).some(ev => ev.tipo === 'peticion_productor' && ev.peticion.taskId === caro.taskId));
});

test('dos encargos se solapan con límite dos y el dependiente espera el resultado persistido', { timeout: 2000 }, async t => {
  const { almacen, leerBitacora } = await preparar(t);
  const evidence = [{ artifactRef: 'fotograma-21', note: 'Aquí termina el gesto' }];
  const usage = { model: 'gemini-4-hydrogen', inputTokens: 21, outputTokens: 13, usd: 0.000129 };
  let abrirBarrera!: () => void;
  const pareja = new Promise<void>(resolver => { abrirBarrera = resolver; });
  let enLaBarrera = 0;
  const esperar = async () => {
    if (++enLaBarrera === 2) abrirBarrera();
    await pareja;
  };
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [
    { tarea: 'uno', salida: { corte: 'a' }, resultado: { evidence, usage }, esperar },
    { tarea: 'dos', salida: { corte: 'b' }, esperar },
    { tarea: 'tres', salida: { corte: 'c' } },
    { tarea: 'cuatro', salida: { corte: 'd' }, esperar: async () => {
      assert.ok((await almacen.leer(reelId)).orquestacion.encargos.some(e => e.tarea.taskId === 'uno' && e.estado === 'ejecutado'));
    } },
  ]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([encargo('uno'), encargo('dos'), encargo('tres'), encargo('cuatro', { inputs: ['uno'] })]) },
    { rol: 'director', salida: entrega },
  ]);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas, concurrencia: 2 });
  assert.equal(hydrogen.maxSimultaneas, 2);
  assert.deepEqual(hydrogen.llamadas.map(llamada => llamada.tarea.taskId), ['uno', 'dos', 'tres', 'cuatro']);
  assert.equal(expediente.orquestacion.estado, 'entrega');
  const persistido = await almacen.leer(reelId);
  assert.deepEqual(persistido.orquestacion.encargos[0]?.resultado?.evidence, evidence);
  assert.equal(persistido.orquestacion.encargos.length, 4);
  assert.equal(neon.llamadas.length, 2);
  const contextoDeEntrega = neon.llamadas[1]?.contexto.datos as typeof expediente & { restanteUsd: number };
  assert.deepEqual(contextoDeEntrega.orquestacion.encargos, persistido.orquestacion.encargos);
  assert.equal(contextoDeEntrega.restanteUsd, 1 - usage.usd);
  const llamadas = (await leerBitacora()).filter(ev => ev.tipo === 'llamada_modelo');
  assert.equal(llamadas.length, 6);
  assert.equal(llamadas.find(ev => ev.taskId === 'uno').cargoUsd, usage.usd);
  assert.ok(llamadas.every(ev => ev.modelo && ev.uso.inputTokens > 0 && ev.uso.outputTokens > 0 && ev.uso.usd >= 0));
});

test('el modo económico y la decisión de Hydrogen quedan en la bitácora del reel', async t => {
  const { almacen, leerBitacora } = await preparar(t);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', []);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'director', salida: entrega }]);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon, 0.20), esquemas });
  assert.equal(expediente.orquestacion.estado, 'entrega');
  assert.equal(neon.llamadas.length, 0);
  const eventos = await leerBitacora();
  assert.ok(eventos.some(ev => ev.tipo === 'modo_economico' && ev.modelo === 'gemini-4-hydrogen'));
  assert.ok(eventos.some(ev => ev.tipo === 'llamada_modelo' && ev.uso.model === 'gemini-4-hydrogen'));
});

test('el Director recibe los identificadores de herramientas por rol y de esquemas instalados', async t => {
  const { almacen } = await preparar(t);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [{ rol: 'director', salida: entrega }]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', []);
  await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas });
  const datos = neon.llamadas[0]?.contexto.datos as { esquemasDeSalida: string[]; herramientasPorRol: Record<string, string[]> };
  assert.deepEqual(datos.esquemasDeSalida, ['corte']);
  assert.ok(datos.herramientasPorRol.editor?.includes('ffmpeg.trim'));
  assert.ok(!datos.herramientasPorRol.editor?.includes('magi.generar'));
});

test('un taskId duplicado en otra ronda conserva la dependencia al resultado original', async t => {
  const { almacen } = await preparar(t);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [
    { tarea: 'uno', salida: { corte: 'a' } },
    { tarea: 'dos', salida: { corte: 'b' } },
  ]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([encargo('uno')]) },
    { rol: 'director', salida: decision([encargo('uno')]) },
    { rol: 'director', salida: decision([encargo('dos', { inputs: ['uno'] })]) },
    { rol: 'director', salida: entrega },
  ]);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas });
  assert.deepEqual(expediente.orquestacion.encargos.map(e => e.estado), ['ejecutado', 'rechazado', 'ejecutado']);
  assert.deepEqual(hydrogen.llamadas.map(llamada => llamada.tarea.taskId), ['uno', 'dos']);
});

test('con un problema concreto de Neon, la falta de autorización de Argon pide una parada humana', async t => {
  const { almacen, leerBitacora } = await preparar(t);
  const tarea = encargo('corte-roto', { modelPolicy: { preferred: 'hydrogen', maxEscalation: 'argon' } });
  const problema = { issueId: 'labios', severity: 'critical', description: 'El bruto carece de referencia de sincronía.' } as const;
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'editor', error: 'Sin sincronía', veces: 2 }]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([tarea]) },
    { rol: 'editor', salida: { corte: 'Parcial' }, resultado: { status: 'blocked', issues: [problema] } },
  ]);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas });
  assert.equal(expediente.orquestacion.estado, 'parada_humana');
  assert.match(expediente.orquestacion.peticionesAlProductor[0]?.objetivo ?? '', /carece de referencia de sincronía/);
  assert.equal(expediente.orquestacion.encargos[0]?.resultado?.usage.model, 'gemini-4-neon');
  assert.ok((await leerBitacora()).every(ev => ev.tipo !== 'llamada_modelo' || ev.modelo !== 'gemini-4-argon'));
});

test('el orquestador rechaza un efecto catalogado sin licencia comercial', async t => {
  const { almacen } = await preparar(t);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([encargo('efecto-restringido', { allowedEffects: ['transicion'] })]) },
    { rol: 'director', salida: entrega },
  ]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ tarea: 'efecto-restringido', salida: { corte: 'a' } }]);
  const expediente = await orquestarReel(reelId, {
    almacen, router: crearRouter(hydrogen, neon), esquemas, modo: 'comercial',
    catalogoEfectos: new Map([['transicion', { usoComercial: 'pendiente' }]]),
  });
  assert.equal(expediente.orquestacion.encargos[0]?.estado, 'rechazado');
  assert.match(expediente.orquestacion.encargos[0]?.motivo ?? '', /transicion.*uso comercial/);
  assert.equal(hydrogen.llamadas.length, 0);
});

test('el agente recibe la skill aprobada y el expediente guarda la versión y el hash', async t => {
  const { almacen } = await preparar(t);
  const texto = 'Comprueba los silencios antes de cerrar.\n';
  const sha256 = createHash('sha256').update(texto).digest('hex');
  const raiz = await mkdtemp(join(tmpdir(), 'skill-reel-orquestador-'));
  t.after(() => rm(raiz, { force: true, recursive: true }));
  const ruta = join(raiz, 'editor', 'corte-limpio');
  await mkdir(ruta, { recursive: true });
  await writeFile(join(ruta, 'SKILL.md'), texto);
  const referencia = { id: 'corte-limpio', version: '1.0.0', sha256 };
  const skillResolver = new SkillResolver({ raiz, indice: [{
    ...referencia, rol: 'editor', tiposDeMaterial: ['producto'], estado: 'aprobada', usoComercial: 'si',
    licencia: 'Interna SOCIETY', revisadaEl: '2026-11-27',
    origen: { repositorio: 'SOCIETY', version: '1.0.0', archivos: ['piloto.md'], licencia: 'Interna SOCIETY' },
  }] });
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([encargo('con-skill')]) },
    { rol: 'director', salida: entrega },
  ]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ tarea: 'con-skill', salida: { corte: 'a' } }]);
  await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas, tipoDeMaterial: 'producto', skillResolver });
  const datos = hydrogen.llamadas[0]?.contexto.datos as { skills: unknown[] };
  assert.deepEqual(datos.skills, [{ ...referencia, contenido: texto }]);
  const guardado = await almacen.leer(reelId);
  assert.deepEqual(guardado.orquestacion.encargos[0]?.skills, [referencia]);
});

test('un encargo de voz sin herramientas también requiere material talking-head', async t => {
  const { almacen } = await preparar(t);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: decision([encargo('voz', { agentRole: 'talking_head_editor', allowedTools: [] })]) },
    { rol: 'director', salida: entrega },
  ]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ tarea: 'voz', salida: { corte: 'a' } }]);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas, tipoDeMaterial: '3d' });
  assert.equal(expediente.orquestacion.encargos[0]?.estado, 'rechazado');
  assert.match(expediente.orquestacion.encargos[0]?.motivo ?? '', /tipo de material/);
  assert.equal(hydrogen.llamadas.length, 0);
});

test('la revisión creativa detiene los encargos y queda registrada en el expediente', async t => {
  const { almacen, leerBitacora } = await preparar(t);
  const peticion = { tipo: 'revision_creativa' as const, objetivo: 'Revisar el gancho', artefactoRef: 'gancho-1' };
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [
    { rol: 'director', salida: { ...decision([encargo('corte')]), peticionesAlProductor: [peticion] } },
  ]);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', []);
  const expediente = await orquestarReel(reelId, { almacen, router: crearRouter(hydrogen, neon), esquemas });
  assert.equal(expediente.orquestacion.estado, 'parada_humana');
  assert.equal(hydrogen.llamadas.length, 0);
  assert.deepEqual(expediente.orquestacion.peticionesAlProductor, [peticion]);
  assert.deepEqual(expediente.orquestacion.decisiones[0]?.decision.encargos, [encargo('corte')]);
  assert.ok((await leerBitacora()).some(ev => ev.tipo === 'peticion_productor' && ev.peticion.artefactoRef === 'gancho-1'));
});
