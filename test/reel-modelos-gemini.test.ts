import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { z } from 'zod';
import { ClienteGemini } from '../src/adaptadores/gemini/ClienteGemini.js';
import { AgentTask } from '../src/dominio/reel/contratos/agentes.js';

const modelo = 'gemini-4-hydrogen';
const fecha = new Date('2026-11-27T12:00:00Z');
const tarea = AgentTask.parse({
  taskId: 'tarea-1', reelId: 'reel-1', revisionHash: 'a'.repeat(64), agentRole: 'reference_analyst',
  objective: 'Describe el plano', inputs: ['plano-1'], allowedTools: [], allowedEffects: [],
  outputSchema: 'analisis/v1', modelPolicy: { preferred: 'hydrogen' },
  budget: { maxTokens: 100, maxToolCalls: 0, maxRenderSeconds: 0 },
});
const esquema = z.strictObject({ sujeto: z.string() });
const resultado = { status: 'completed', artifactRefs: [], evidence: [], issues: [], confidence: 0.9, salida: { sujeto: 'copa' } };
const contexto = { privacidad: 'sintetico' as const, datos: { referencia: 'plano-1' }, fechaTarifa: fecha };

function respuesta(text: string, version = modelo) {
  return Response.json({
    modelVersion: version,
    candidates: [{ content: { parts: [{ text: 'pensamiento', thought: true }, { text }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 7, thoughtsTokenCount: 3, totalTokenCount: 30 },
  });
}

function entorno(t: TestContext, generar: typeof fetch) {
  const carpetaDatos = mkdtempSync(join(tmpdir(), 'reel-modelos-gemini-'));
  t.after(() => rmSync(carpetaDatos, { recursive: true, force: true }));
  const pedidos: { url: string; cuerpo: any }[] = [];
  const fetchFalso: typeof fetch = (url, init) => {
    pedidos.push({ url: String(url), cuerpo: JSON.parse(String(init?.body)) });
    return String(url).endsWith(':countTokens') ? Promise.resolve(Response.json({ totalTokens: 20 })) : generar(url, init);
  };
  return {
    opciones: { apiKey: 'k', carpetaDatos, facturacion: true, fetch: fetchFalso, ahora: () => fecha },
    pedidos,
    leerUso: () => readFileSync(join(carpetaDatos, 'gasto', 'gemini-texto.jsonl'), 'utf8').trim().split('\n').map(linea => JSON.parse(linea)),
  };
}

test('ClienteGemini con presupuesto cuenta las mismas entradas que envía y limita la generación al remanente', async () => {
  const pedidos: { url: string; cuerpo: any }[] = [];
  const cliente = new ClienteGemini('k', [modelo], {
    maxTokens: 100,
    reintentos: false,
    fetch: async (url, init) => {
      pedidos.push({ url: String(url), cuerpo: JSON.parse(String(init?.body)) });
      return pedidos.length === 1 ? Response.json({ totalTokens: 20 }) : respuesta('{"sujeto":"copa"}');
    },
  });
  await cliente.generarJson('Describe el plano', [{ text: 'plano-1' }], esquema);
  const [conteo, generacion] = pedidos;
  assert.equal(conteo?.url.split(':').at(-1), 'countTokens');
  assert.equal(generacion?.url.split(':').at(-1), 'generateContent');
  const { model, ...entradaContada } = conteo?.cuerpo.generateContentRequest;
  const { maxOutputTokens, ...configuracion } = generacion?.cuerpo.generationConfig;
  assert.equal(model, `models/${modelo}`);
  assert.equal(maxOutputTokens, 80);
  assert.deepEqual(entradaContada, { ...generacion?.cuerpo, generationConfig: configuracion });
});

test('los tres adaptadores cuentan fotos y vídeo, especifican el esquema JSON y registran el uso de pensamiento', async t => {
  const { GeminiHydrogen, GeminiNeon, GeminiArgon } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const medio = [{ mimeType: 'image/jpeg', data: 'YQ==' }, { mimeType: 'video/mp4', data: 'Yg==' }];
  const servido = 'gemini-4-neon';
  for (const Adaptador of [GeminiHydrogen, GeminiNeon, GeminiArgon]) {
    const { opciones, pedidos, leerUso } = entorno(t, async () => respuesta(JSON.stringify(resultado), servido));
    const salida = await new Adaptador(modelo, opciones).ejecutar(tarea, { ...contexto, medios: medio }, esquema);
    assert.deepEqual(salida.salida, { sujeto: 'copa' });
    assert.equal(salida.usage.inputTokens, 20);
    assert.equal(salida.usage.outputTokens, 10);
    assert.equal(salida.usage.model, servido);
    assert.equal(salida.usage.requestedModel, modelo);
    assert.equal(salida.durationMs, 0);
    assert.deepEqual(pedidos[1]?.cuerpo.contents[0].parts.slice(1), medio.map(inlineData => ({ inlineData })));
    assert.match(pedidos[1]?.cuerpo.systemInstruction.parts[0].text, /"sujeto":\{"type":"string"\}/);
    const [registro] = leerUso();
    assert.equal(registro.modeloPedido, modelo);
    assert.equal(registro.modeloServido, servido);
    assert.equal(registro.agente, 'reference_analyst');
    assert.equal(registro.reelId, 'reel-1');
    assert.equal(registro.taskId, 'tarea-1');
    assert.equal(registro.tokensSalida, 7);
    assert.equal(registro.tokensRazonamiento, 3);
    assert.ok(registro.tarifa.version);
    assert.equal(salida.usage.usd, 0.00021);
    assert.equal(registro.costeUsd, salida.usage.usd);
  }
});

test('el adaptador corta antes de generar si la entrada consume el presupuesto', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify(resultado)));
  await assert.rejects(new GeminiHydrogen(modelo, opciones).ejecutar({ ...tarea, budget: { ...tarea.budget, maxTokens: 20 } }, contexto, esquema), /tokens/i);
  assert.deepEqual(pedidos.map(pedido => pedido.url.split(':').at(-1)), ['countTokens']);
});

test('una respuesta inválida conserva el error, el artefacto bruto y el gasto sin corregir por su cuenta', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, pedidos, leerUso } = entorno(t, async () => respuesta('{"salida":'));
  await assert.rejects(new GeminiHydrogen(modelo, opciones).ejecutar(tarea, contexto, esquema), (error: Error & { detalles?: any }) => {
    assert.match(error.message, /no es JSON válido.*STOP/);
    assert.equal(error.detalles?.artefacto, '{"salida":');
    assert.equal(error.detalles?.uso?.outputTokens, 10);
    return true;
  });
  assert.equal(pedidos.length, 2);
  assert.equal(leerUso().length, 1);
});

test('el adaptador marca el gasto incierto de una transmisión interrumpida sin repetirla', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, pedidos } = entorno(t, async () => { throw new Error('conexión interrumpida'); });
  await assert.rejects(new GeminiHydrogen(modelo, opciones).ejecutar(tarea, contexto, esquema), (error: Error & { detalles?: any }) => {
    assert.match(error.message, /conexión interrumpida/);
    assert.equal(error.detalles?.incierto, true);
    return true;
  });
  assert.equal(pedidos.length, 2);
});

test('una revisión conserva el error exacto en el contexto y anuncia el esquema de entrada de las transformaciones', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const revision = { error: 'evidence.0.note: falta «ubicación»\nConserva el resto', referencias: ['plano-1'], evidencias: [] };
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify({ ...resultado, salida: tarea })));
  await new GeminiHydrogen(modelo, opciones).ejecutar(tarea, { ...contexto, revision }, AgentTask);
  assert.deepEqual(JSON.parse(pedidos[1]?.cuerpo.contents[0].parts[0].text).revision, revision);
  assert.match(pedidos[1]?.cuerpo.systemInstruction.parts[0].text, /"revisionHash":\{"type":"string"/);
});

test('el rechazo explícito por cuota no consume una reserva incierta ni activa un reintento local', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, pedidos } = entorno(t, async () => Response.json({ error: { message: 'límite de cuota' } }, { status: 429 }));
  await assert.rejects(new GeminiHydrogen(modelo, opciones).ejecutar(tarea, contexto, esquema), (error: Error & { detalles?: any }) => {
    assert.match(error.message, /HTTP 429.*límite de cuota/);
    assert.notEqual(error.detalles?.incierto, true);
    return true;
  });
  assert.equal(pedidos.length, 2);
});

test('el tier gratuito registra la tarifa de referencia y devuelve coste cero', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, leerUso } = entorno(t, async () => respuesta(JSON.stringify(resultado)));
  const salida = await new GeminiHydrogen(modelo, { ...opciones, facturacion: false }).ejecutar(tarea, contexto, esquema);
  assert.equal(salida.usage.usd, 0);
  const [registro] = leerUso();
  assert.equal(registro.tier, 'GRATUITO');
  assert.equal(registro.costeUsd, 0);
  assert.equal(registro.costeEstandarUsd, 0.000105);
});

test('un adaptador gratuito rechaza datos reales antes del conteo de tokens', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify(resultado)));
  const proveedor = new GeminiHydrogen(modelo, { ...opciones, facturacion: false });
  await assert.rejects(proveedor.ejecutar(tarea, { ...contexto, privacidad: 'real_cliente' }, esquema), /datos reales.*facturaci[oó]n/i);
  assert.equal(pedidos.length, 0);
});

test('la composición de producción enruta al ID configurado y aplica el tope de reels', async t => {
  const { leerConfig } = await import('../src/config.js');
  const { crearModelRouterGemini } = await import('../src/adaptadores/gemini/crearModelRouterGemini.js');
  const director = 'gemini-4-neon-001';
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify(resultado), director));
  const config = leerConfig({
    GEMINI_API_KEY: 'prueba', GEMINI_FACTURACION: 'si', GEMINI_TOPE_USD_REEL: '0.01', GEMINI_MODELO_DIRECTOR: director,
    ESTUDIO_DATOS: opciones.carpetaDatos,
  });
  const router = crearModelRouterGemini(config, { fetch: opciones.fetch, ahora: () => fecha });
  const salida = await router.ejecutar(
    { ...tarea, agentRole: 'director' }, contexto, esquema, router.crearPresupuesto(0, () => {}),
  );
  assert.equal(salida.usage.requestedModel, director);
  assert.ok(pedidos.every(pedido => pedido.url.includes(`/models/${director}:`)));

  const topeAgotado = router.crearPresupuesto(0.01, () => {});
  await assert.rejects(router.ejecutar({ ...tarea, agentRole: 'director' }, contexto, esquema, topeAgotado), /quedan USD 0/);
  assert.equal(pedidos.length, 2);
});
