/**
 * SOCI-65 · el esquema que se envía a Gemini (salida estructurada del análisis nativo) no provoca el 400 «too many states»,
 * un 400 que no genera libera la reserva con cargo 0 y la web recibe un error comprensible.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { z } from 'zod';
import { esquemaParaGemini, MAX_VALORES_DE_ENUM, medidasDelEsquema } from '../src/adaptadores/gemini/esquemaParaGemini.js';
import { ErrorDeRechazoGemini, ErrorHttpGemini, TimeoutGemini } from '../src/adaptadores/gemini/ClienteGemini.js';
import { Detalle, PrimeraLectura } from '../src/aplicacion/reel/visionNativaReferencia.js';
import { AgentResult, AgentTask } from '../src/dominio/reel/contratos/agentes.js';
import { FalloDeModelo } from '../src/puertos/ProveedorDeModelos.js';
import { describirError } from '../src/web/errores.js';

const RespuestaDeAgente = AgentResult.omit({ usage: true, durationMs: true });
const enviado = (salida: z.ZodType) => esquemaParaGemini(z.toJSONSchema(RespuestaDeAgente.extend({ salida }), { io: 'input', unrepresentable: 'any' }));

// Límites del esquema ENVIADO. Si alguien lo complica, esta prueba falla antes de gastar una llamada real. Gemini no publica cifras:
// son las medidas del esquema que se probó con el vídeo nativo más un margen corto.
const LIMITES = { caracteres: 10_000, profundidad: 8, mayorEnum: MAX_VALORES_DE_ENUM, valoresDeEnum: 80, propiedades: 110, listas: 26 };

for (const [nombre, esquema] of [['PrimeraLectura (referencia:video y :reparacion)', PrimeraLectura], ['Detalle (referencia:detalle)', Detalle]] as const) {
  test(`el esquema enviado de ${nombre} no lleva cotas ni patrones y respeta el límite de tamaño`, () => {
    const m = medidasDelEsquema(enviado(esquema));
    assert.deepEqual(m.acotadores, [], 'ni patrones, ni mínimos/máximos, ni longitudes, ni límites de lista');
    for (const [clave, tope] of Object.entries(LIMITES)) assert.ok((m as unknown as Record<string, number>)[clave]! <= tope, `${clave}: ${(m as unknown as Record<string, number>)[clave]} > ${tope}`);
  });
}

test('sin el saneado, el esquema del análisis sí lleva lo que Gemini rechaza (la prueba detecta la regresión)', () => {
  const crudo = medidasDelEsquema(z.toJSONSchema(RespuestaDeAgente.extend({ salida: PrimeraLectura }), { io: 'input', unrepresentable: 'any' }));
  assert.ok(crudo.acotadores.some(a => a.endsWith('.pattern')) && crudo.acotadores.some(a => a.endsWith('.maximum')) && crudo.acotadores.some(a => a.endsWith('.maxItems')));
  assert.ok(crudo.mayorEnum > MAX_VALORES_DE_ENUM);
});

test('el saneado solo quita lo acotador: la estructura, los obligatorios y los enums cortos se conservan; las cotas pasan a la descripción', () => {
  const esquema = esquemaParaGemini({
    type: 'object', required: ['a'], additionalProperties: false,
    properties: {
      a: { type: 'array', maxItems: 6, minItems: 1, items: { type: 'string', maxLength: 320, minLength: 3, pattern: '^x$' } },
      n: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER, default: 1 },
      e: { type: 'string', enum: ['x', 'y'] },
      largo: { type: 'string', enum: Array.from({ length: 20 }, (_, i) => `VALOR_${i}`), description: 'Una clase.' },
      format: { type: 'string', format: 'date-time' },
    },
  }) as any;
  assert.deepEqual(esquema.required, ['a']);
  assert.equal(esquema.additionalProperties, false);
  assert.deepEqual(esquema.properties.a.items, { type: 'string', description: '(máx. 320 caracteres)' });
  assert.equal(esquema.properties.a.description, '(máx. 6 elementos)');
  assert.deepEqual(esquema.properties.n, { type: 'integer' });
  assert.deepEqual(esquema.properties.e.enum, ['x', 'y']);
  assert.equal(esquema.properties.largo.enum, undefined);
  assert.match(esquema.properties.largo.description, /^Una clase\. Valores permitidos, exactamente: VALOR_0, VALOR_1,.*VALOR_19\.$/);
  assert.deepEqual(esquema.properties.format, { type: 'string' });
});

test('el contrato de dominio no se debilita: lo que el esquema enviado ya no impone lo sigue exigiendo zod al volver', () => {
  const ficha = { tramoId: 't1', encuadre: 'e', angulo: 'a', elementos: [], capas: [], efectoOTransicion: 'x', funcionNarrativa: 'n', inferencias: [], incognitas: [] };
  const evidencia = (n: number) => Array.from({ length: n }, (_, i) => ({ segundo: i, observacion: 'o' }));
  const con = (n: number) => PrimeraLectura.safeParse({ tramos: [{ ...ficha, evidencia: evidencia(n) }], celdas: [], dudas: [], contradicciones: [] }).success;
  assert.equal(con(7), false, 'más de 6 evidencias: sigue rechazado');
  assert.equal(con(0), false, 'sin evidencia: sigue rechazado');
  assert.equal(con(3), true);
  assert.equal(PrimeraLectura.safeParse({ tramos: [{ ...ficha, tramoId: 'no válido!', evidencia: evidencia(1) }], celdas: [], dudas: [], contradicciones: [] }).success, false, 'el patrón de los ids sigue en el dominio');
});

// --- Un 400 del proveedor: nada generado, reserva liberada con cargo 0 ---

const modelo = 'gemini-4-hydrogen';
const fecha = new Date('2026-11-27T12:00:00Z');
const tarea = AgentTask.parse({
  taskId: 'referencia:video', reelId: 'reel-1', revisionHash: 'a'.repeat(64), agentRole: 'reference_analyst',
  objective: 'Lee el vídeo', inputs: ['referencia'], allowedTools: [], allowedEffects: [],
  outputSchema: 'video-nativo/1', modelPolicy: { preferred: 'hydrogen', maxEscalation: 'hydrogen' },
  budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
  generacion: { maxOutputTokens: 100, margenThinkingTokens: 0, timeoutMs: 120_000 },
});
const CUERPO_CLAVE = JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT', message: 'API key not valid. Please pass a valid API key.' } });
const CUERPO_400 = JSON.stringify({ error: { code: 400, status: 'INVALID_ARGUMENT',
  message: 'The specified schema produces a constraint that has too many states for serving. Typical causes of this error are schemas with lots of text.' } });

async function con400(t: TestContext, estado = 400, cuerpo400 = CUERPO_400) {
  const { GeminiHydrogen } = await import('../src/adaptadores/gemini/ProveedoresGeminiReel.js');
  const { ModelRouter } = await import('../src/aplicacion/reel/modelRouter.js');
  const carpetaDatos = mkdtempSync(join(tmpdir(), 'soci65-'));
  t.after(() => rmSync(carpetaDatos, { recursive: true, force: true }));
  const pedidos: any[] = [];
  const fetchFalso: typeof fetch = async (url, init) => {
    const cuerpo = JSON.parse(String(init?.body));
    if (String(url).endsWith(':countTokens')) return Response.json({ totalTokens: 20 });
    pedidos.push(cuerpo);
    return new Response(cuerpo400, { status: estado });
  };
  const proveedor = new GeminiHydrogen(modelo, { apiKey: 'k', carpetaDatos, facturacion: true, fetch: fetchFalso, ahora: () => fecha });
  const router = new ModelRouter({ hydrogen: proveedor, neon: proveedor, argon: proveedor }, { facturacion: true, topeUsdReel: 1 });
  const eventos: any[] = [];
  const presupuesto = router.crearPresupuesto(0, e => eventos.push(e));
  const contexto = { privacidad: 'sintetico' as const, datos: {}, fechaTarifa: fecha, salidaEstructurada: true, tokensEntradaEstimados: 4000, antesDeGenerar: async () => {} };
  const error = await router.ejecutar(tarea, contexto, PrimeraLectura, presupuesto, { unIntento: true }).then(() => undefined, e => e as FalloDeModelo);
  return { error, pedidos, eventos, presupuesto };
}

test('un 400 INVALID_ARGUMENT no genera: se marca rechazado sin generar y la reserva se libera sola con cargo 0', async t => {
  const { error, pedidos, eventos, presupuesto } = await con400(t);
  assert.ok(error instanceof FalloDeModelo, String(error));
  assert.equal(error.detalles?.rechazadoSinGenerar, true);
  assert.notEqual(error.detalles?.incierto, true);
  assert.ok(error.cause instanceof ErrorDeRechazoGemini && error.cause.esDeEsquema);
  const reservas = eventos.filter(e => e.tipo === 'reserva_modelo');
  assert.ok(reservas.length >= 1, 'hubo reserva antes de enviar');
  for (const r of reservas) {
    const cierre = eventos.find(e => e.tipo === 'llamada_modelo' && e.reservaId === r.reservaId);
    assert.ok(cierre, 'la reserva se cierra sola');
    assert.equal(cierre.cargoUsd, 0);
  }
  assert.equal(presupuesto.restanteUsd, 1, 'no queda gasto comprometido');
  // Lo que se envió ya no lleva cotas ni patrones.
  assert.equal(pedidos.length, 1);
  assert.deepEqual(medidasDelEsquema(pedidos[0].generationConfig.responseJsonSchema).acotadores, []);
});

test('la web recibe un error comprensible (no ERROR_INTERNO) cuando Gemini rechaza el formato de respuesta', async t => {
  const { error } = await con400(t);
  const { status, error: api } = describirError(error);
  assert.equal(status, 502);
  assert.equal(api.code, 'FORMATO_RECHAZADO_POR_GEMINI');
  assert.match(api.message, /Gemini rechazó el formato de respuesta del análisis/);
  assert.match(api.message, /No se generó nada: no hay cargo y la reserva de gasto se libera sola/);
  assert.equal(api.retryable, false);
  assert.match(api.detalles.join(' '), /too many states/);
  assert.doesNotMatch(api.message, /Error inesperado/);
  // Otros fallos del modelo tampoco acaban en ERROR_INTERNO.
  const otro = describirError(new FalloDeModelo('boom', { rechazadoSinGenerar: false }, 'timeout', new TimeoutGemini('generateContent', 1000)));
  assert.equal(otro.error.code, 'MODELO_NO_DISPONIBLE');
  assert.match(otro.error.message, /no contestó a tiempo/);
});

test('SOCI-65 · una clave de API inválida (400 INVALID_ARGUMENT) no se presenta como esquema complejo: pide revisar la clave y no la muestra', async t => {
  const { error } = await con400(t, 400, CUERPO_CLAVE);
  assert.ok(error instanceof FalloDeModelo);
  assert.equal(error.detalles?.rechazadoSinGenerar, true);
  const { error: api } = describirError(error);
  assert.equal(api.code, 'GEMINI_CLAVE_NO_VALIDA');
  assert.match(api.message, /revisa GEMINI_API_KEY/);
  assert.doesNotMatch(api.message, /esquema|formato/);
  assert.deepEqual(api.detalles, [], 'sin el cuerpo del proveedor');
  // Un esquema que sí es demasiado complejo sigue dando su propio código; un 400 genérico, el genérico.
  assert.equal(describirError((await con400(t)).error).error.code, 'FORMATO_RECHAZADO_POR_GEMINI');
  const generico = describirError((await con400(t, 400, JSON.stringify({ error: { status: 'FAILED_PRECONDITION', message: 'región no admitida' } }))).error).error;
  assert.equal(generico.code, 'GEMINI_RECHAZA_LA_PETICION');
  assert.match(generico.detalles.join(' '), /región no admitida/);
});

test('SOCI-65 · solo 400 y 404 liberan la reserva; un 403 queda incierto con la reserva abierta para una persona', async t => {
  const r404 = await con400(t, 404, JSON.stringify({ error: { message: 'modelo no encontrado' } }));
  assert.equal(r404.error?.detalles?.rechazadoSinGenerar, true);
  assert.equal(r404.presupuesto.restanteUsd, 1);
  const r403 = await con400(t, 403, JSON.stringify({ error: { status: 'PERMISSION_DENIED', message: 'sin permiso' } }));
  assert.ok(r403.error instanceof FalloDeModelo);
  assert.notEqual(r403.error.detalles?.rechazadoSinGenerar, true);
  assert.equal(r403.error.detalles?.incierto, true);
  const reserva = r403.eventos.find(e => e.tipo === 'reserva_modelo');
  assert.ok(reserva, 'hubo reserva');
  assert.equal(r403.eventos.some(e => e.tipo === 'llamada_modelo' && e.reservaId === reserva.reservaId), false, 'la reserva sigue abierta');
  assert.ok(r403.presupuesto.restanteUsd < 1, 'y cuenta contra el tope');
  const { error: api } = describirError(r403.error);
  assert.equal(api.code, 'GEMINI_RECHAZA_LA_PETICION');
  assert.match(api.message, /la reserva de gasto sigue abierta y una persona debe resolverla/);
});

test('SOCI-65 · un fallo de programación dentro del proveedor sigue siendo ERROR_INTERNO y deja su traza en la consola', t => {
  const log = t.mock.method(console, 'error', () => {});
  const interno = describirError(new FalloDeModelo('x is not a function', undefined, 'proveedor', new TypeError('x is not a function')));
  assert.equal(interno.status, 500);
  assert.equal(interno.error.code, 'ERROR_INTERNO');
  assert.equal(log.mock.callCount(), 1);
  // Con estado del proveedor sí se mapea (y no ensucia el log).
  const conEstado = describirError(new FalloDeModelo('HTTP 503', undefined, 'proveedor', new ErrorHttpGemini(503, 'saturado', true)));
  assert.equal(conEstado.error.code, 'MODELO_NO_DISPONIBLE');
  assert.equal(log.mock.callCount(), 1);
});
