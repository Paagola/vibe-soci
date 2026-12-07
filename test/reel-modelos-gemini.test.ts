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
    assert.equal(error.detalles?.rechazadoSinGenerar, true);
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

test('la ventana de salida suma JSON y thinking con independencia de la entrada', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify(resultado)));
  const generacion = { maxOutputTokens: 12, margenThinkingTokens: 5, timeoutMs: 240_000 };
  await new GeminiHydrogen(modelo, opciones).ejecutar({ ...tarea, generacion }, contexto, esquema);
  assert.equal(pedidos[1]?.cuerpo.generationConfig.maxOutputTokens, 17);
});

test('el adaptador distingue MAX_TOKENS aunque el JSON parezca válido y el timeout', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const truncado = entorno(t, async () => {
    const datos = await respuesta(JSON.stringify(resultado)).json();
    datos.candidates[0].finishReason = 'MAX_TOKENS';
    return Response.json(datos);
  });
  await assert.rejects(new GeminiHydrogen(modelo, truncado.opciones).ejecutar(tarea, contexto, esquema), {
    codigo: 'max_tokens', message: /MAX_TOKENS/,
  });
  const lento = entorno(t, async () => { throw new DOMException('timeout', 'TimeoutError'); });
  await assert.rejects(new GeminiHydrogen(modelo, lento.opciones).ejecutar(tarea, contexto, esquema), {
    codigo: 'timeout', message: /generateContent.*ms/,
  });
});

test('el router reserva la entrada medida y el límite de salida antes de generar', async t => {
  const { GeminiHydrogen, GeminiNeon, GeminiArgon } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { ModelRouter, PresupuestoDeModelos, PresupuestoDeModeloInsuficiente } = await import('../src/aplicacion/reel/modelRouter.js');
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify(resultado)));
  const router = new ModelRouter({
    hydrogen: new GeminiHydrogen(modelo, opciones),
    neon: new GeminiNeon('gemini-4-neon', opciones),
    argon: new GeminiArgon('gemini-4-argon', opciones),
  }, { facturacion: true });
  const nueva = { ...tarea, generacion: { maxOutputTokens: 12, margenThinkingTokens: 5, timeoutMs: 240_000 } };
  const presupuesto = new PresupuestoDeModelos(0.00015);
  // La salida cuesta hasta 0,0001275. Añadir 20 tokens de entrada supera el tope.
  await assert.rejects(router.ejecutar(nueva, contexto, esquema, presupuesto), PresupuestoDeModeloInsuficiente);
  assert.deepEqual(pedidos.map(pedido => pedido.url.split(':').at(-1)), ['countTokens']);
  assert.equal(presupuesto.restanteUsd, 0.00015);
});

test('Hydrogen 2 recibe el motivo de truncado, JSON malformado con STOP o timeout antes de reparar', async t => {
  const { GeminiHydrogen, GeminiNeon, GeminiArgon } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { ModelRouter, PresupuestoDeModelos } = await import('../src/aplicacion/reel/modelRouter.js');
  const casos = [
    { codigo: 'max_tokens', error: /MAX_TOKENS/, ventana: 22, primera: async () => {
      const datos = await respuesta(JSON.stringify(resultado)).json();
      datos.candidates[0].finishReason = 'MAX_TOKENS';
      return Response.json(datos);
    } },
    { codigo: 'formato', error: /no es JSON válido.*STOP/, ventana: 17,
      primera: async () => respuesta('{"salida":{"sujeto":"copa" "fondo":"bar"}}') },
    { codigo: 'timeout', error: /generateContent.*240000 ms/, ventana: 17,
      primera: async () => { throw new DOMException('timeout', 'TimeoutError'); } },
  ];
  for (const caso of casos) {
    let intento = 0;
    const { opciones, pedidos } = entorno(t, async () => !intento++ ? caso.primera() : respuesta(JSON.stringify(resultado)));
    const router = new ModelRouter({
      hydrogen: new GeminiHydrogen(modelo, opciones),
      neon: new GeminiNeon('gemini-4-neon', opciones),
      argon: new GeminiArgon('gemini-4-argon', opciones),
    }, { facturacion: true });
    const nueva = { ...tarea, generacion: { maxOutputTokens: 12, margenThinkingTokens: 5, timeoutMs: 240_000 } };
    const salida = await router.ejecutar(nueva, contexto, esquema, new PresupuestoDeModelos(1));
    assert.equal(salida.salida.sujeto, 'copa');
    const reparacion = pedidos[3]?.cuerpo;
    const { revision, tarea: tareaEnviada } = JSON.parse(reparacion.contents[0].parts[0].text);
    assert.equal(revision.codigo, caso.codigo);
    assert.match(revision.error, caso.error);
    assert.equal(reparacion.generationConfig.maxOutputTokens, caso.ventana);
    assert.equal(tareaEnviada.generacion.timeoutMs, caso.codigo === 'timeout' ? 360_000 : 240_000);
  }
});

test('Argon reconfirma el coste medido y la tarifa que cambia durante la autorización', async t => {
  const { GeminiArgon } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { ProveedorModeloSimulado } = await import('../src/adaptadores/simulado/ProveedorModeloSimulado.js');
  const { ModelRouter, PresupuestoDeModelos } = await import('../src/aplicacion/reel/modelRouter.js');
  const { opciones, pedidos } = entorno(t, async () => respuesta(JSON.stringify(resultado)));
  const resultadoIncompleto = { status: 'needs_correction' as const,
    issues: [{ issueId: 'luz', severity: 'critical' as const, description: 'Falta prueba de luz' }] };
  let ahora = fecha;
  const router = new ModelRouter({
    hydrogen: new ProveedorModeloSimulado(modelo, []),
    neon: new ProveedorModeloSimulado('gemini-4-neon', [{ salida: resultado.salida, resultado: resultadoIncompleto }]),
    argon: new GeminiArgon('gemini-4-argon', opciones),
  }, { facturacion: true, ahora: () => ahora });
  const cotizaciones: number[] = [];
  const pendientes: number[] = [];
  const presupuesto = new PresupuestoDeModelos(1);
  const salida = await router.ejecutar({
    ...tarea, agentRole: 'arbiter', modelPolicy: { preferred: 'neon', maxEscalation: 'argon' },
    generacion: { maxOutputTokens: 12, margenThinkingTokens: 5, timeoutMs: 240_000 },
  }, contexto, esquema, presupuesto, {
    autorizarArgon: (_tarea, _problema, estimado) => {
      cotizaciones.push(estimado);
      if (cotizaciones.length === 2) ahora = new Date('2026-12-01T00:00:00Z');
      return cotizaciones.length < 3;
    },
    alPedirEscaladoArgon: (_problema, estimado) => pendientes.push(estimado),
  });
  assert.equal(salida.status, 'needs_correction');
  assert.deepEqual(cotizaciones, [0.00017, 0.00021, 0.00042]);
  assert.deepEqual(pendientes, [0.00042]);
  assert.deepEqual(pedidos.map(pedido => pedido.url.split(':').at(-1)), ['countTokens']);
  assert.equal(presupuesto.restanteUsd, 1);
});

test('vídeo del planificador usa una extracción REST y no reenvía tras JSON inválido', async t => {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { ModelRouter } = await import('../src/aplicacion/reel/modelRouter.js');
  const { opciones, pedidos } = entorno(t, async () => respuesta('JSON inválido'));
  const proveedor = new GeminiHydrogen(modelo, opciones);
  const router = new ModelRouter({ hydrogen: proveedor, neon: proveedor, argon: proveedor }, { facturacion: true, topeUsdReel: 1 });
  const entrada = {
    ...contexto, salidaEstructurada: true, tokensEntradaEstimados: 4000,
    medios: [{ mimeType: 'video/mp4', data: 'YQ==', videoMetadata: { fps: 4 } }],
    archivos: [{ mimeType: 'video/mp4', fileUri: 'https://generativelanguage.googleapis.com/v1beta/files/prueba',
      videoMetadata: { fps: 24, startOffset: '1.2s', endOffset: '2.1s' } }],
  };
  const encargo = { ...tarea, generacion: { maxOutputTokens: 100, margenThinkingTokens: 0, timeoutMs: 120_000 } };
  const presupuesto = router.crearPresupuesto(0, () => {});
  await assert.rejects(router.ejecutar(encargo, entrada, esquema, presupuesto, { unIntento: true }), { codigo: 'formato' });
  assert.equal(pedidos.length, 1);
  assert.match(pedidos[0]?.url ?? '', /:generateContent$/);
  assert.equal(pedidos[0]?.cuerpo.generationConfig.responseJsonSchema.properties.salida.properties.sujeto.type, 'string');
  assert.deepEqual(pedidos[0]?.cuerpo.contents[0].parts.slice(1), [
    { inlineData: { mimeType: 'video/mp4', data: 'YQ==' }, videoMetadata: { fps: 4 } },
    { fileData: { mimeType: 'video/mp4', fileUri: entrada.archivos[0]!.fileUri },
      videoMetadata: { fps: 24, startOffset: '1.2s', endOffset: '2.1s' } },
  ]);
  assert.equal(presupuesto.restanteUsd, 0.999895);
});
