import assert from 'node:assert/strict';
import { test } from 'node:test';
import { z } from 'zod';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import { ModelRouter, PresupuestoDeModelos, type EventoDeModelo } from '../src/aplicacion/reel/modelRouter.js';
import { leerConfig } from '../src/config.js';
import type { AgentTask } from '../src/dominio/reel/contratos/agentes.js';
import { calcularCosteGemini, tarifaGemini } from '../src/dominio/reel/tarifasGemini.js';

const fecha = new Date('2026-11-27T12:00:00Z');
const contexto = { privacidad: 'sintetico', datos: { brief: 'Un reel de prueba' } } as const;
const esquema = z.object({ texto: z.string() });
const tarea: AgentTask = {
  taskId: 'encargo-1', reelId: 'reel-1', revisionHash: 'a'.repeat(64), agentRole: 'editor',
  objective: 'Preparar el corte', inputs: ['bruto-1'], allowedTools: [], allowedEffects: [],
  outputSchema: 'corte', modelPolicy: { preferred: 'hydrogen', maxEscalation: 'argon' },
  budget: { maxTokens: 2000, maxToolCalls: 0, maxRenderSeconds: 0 },
};

test('los dos fallos de Hydrogen conservan el error exacto y Neon recibe artefacto y evidencias', async () => {
  const artefacto = { texto: 'Versión con el cierre roto' };
  const evidence = [{ artifactRef: 'fotograma-15', note: 'Falta el cierre' }];
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [
    { tarea: tarea.taskId, error: 'Fotograma 15: falta exactamente el cierre.' },
    { tarea: tarea.taskId, salida: artefacto, resultado: {
      status: 'needs_correction', artifactRefs: ['corte-roto'], evidence,
      issues: [{ issueId: 'cierre', severity: 'major', description: 'Sigue faltando el cierre.' }],
    } },
  ]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [{ rol: 'editor', salida: { texto: 'Corte corregido' } }]);
  const argon = new ProveedorModeloSimulado('gemini-4-argon', []);
  const router = new ModelRouter({ hydrogen, neon, argon }, { facturacion: true, ahora: () => fecha });

  const resultado = await router.ejecutar(tarea, contexto, esquema, new PresupuestoDeModelos(1));
  assert.equal(hydrogen.llamadas[1]?.contexto.revision?.error, 'Fotograma 15: falta exactamente el cierre.');
  assert.equal(neon.llamadas[0]?.contexto.revision?.error, 'Sigue faltando el cierre.');
  assert.deepEqual(neon.llamadas[0]?.contexto.revision?.artefacto, artefacto);
  assert.deepEqual(neon.llamadas[0]?.contexto.revision?.evidencias, evidence);
  assert.equal(resultado.usage.model, 'gemini-4-neon');
  assert.equal(argon.llamadas.length, 0);
});

test('Argon exige un problema estructurado de Neon y autorización específica del Productor', async () => {
  const problema = { issueId: 'sincronizacion', severity: 'critical', description: 'El labio se adelanta doce fotogramas.' } as const;
  for (const caso of ['sin-autorizacion', 'sin-problema', 'autorizado'] as const) {
    const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ tarea: tarea.taskId, error: 'Fallo H', veces: 2 }]);
    const neon = new ProveedorModeloSimulado('gemini-4-neon', [{
      tarea: tarea.taskId, salida: { texto: 'Corte' },
      resultado: { status: 'blocked', issues: caso === 'sin-problema' ? [] : [problema] },
    }]);
    const argon = new ProveedorModeloSimulado('gemini-4-argon', [{ tarea: tarea.taskId, salida: { texto: 'Sincronizado' } }]);
    const router = new ModelRouter({ hydrogen, neon, argon }, { facturacion: true, ahora: () => fecha });
    const resultado = await router.ejecutar(tarea, contexto, esquema, new PresupuestoDeModelos(1), {
      autorizarArgon: (encargo, asunto, coste) => {
        assert.equal(encargo.revisionHash, tarea.revisionHash);
        assert.deepEqual(asunto, problema);
        assert.ok(coste > 0);
        return caso === 'autorizado';
      },
    });
    assert.equal(argon.llamadas.length, caso === 'autorizado' ? 1 : 0);
    assert.equal(resultado.usage.model, caso === 'autorizado' ? 'gemini-4-argon' : 'gemini-4-neon');
  }
});

test('el router cambia el Director a Hydrogen si el importe solo alcanza para ese perfil', async () => {
  const director = { ...tarea, agentRole: 'director' as const };
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'director', salida: { texto: 'Decisión' } }]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', []);
  const router = new ModelRouter({ hydrogen, neon, argon: neon }, { facturacion: true, ahora: () => fecha });
  const eventos: EventoDeModelo[] = [];
  const resultado = await router.ejecutar(director, contexto, esquema, new PresupuestoDeModelos(0.02, 0, ev => { eventos.push(ev); }));
  assert.equal(resultado.usage.model, 'gemini-4-hydrogen');
  assert.equal(neon.llamadas.length, 0);
  assert.ok(eventos.some(ev => ev.tipo === 'modo_economico'));
});

test('Argon aplica las dos tarifas al cruzar diciembre y cobra el razonamiento como salida', () => {
  const antes = new Date('2026-11-30T23:59:59.999Z');
  const despues = new Date('2026-12-01T00:00:00Z');
  const consumo = { entrada: 1_000_000, salida: 750_000, razonamiento: 250_000 };
  assert.equal(calcularCosteGemini('gemini-4-argon', antes, consumo), 12);
  assert.equal(calcularCosteGemini('gemini-4-argon', despues, consumo), 24);
  assert.equal(tarifaGemini('gemini-4-argon', despues).desde, '2026-12-01');
});

const consumoCarbon = { entrada: 1_000_000, salida: 500_000, razonamiento: 250_000 };

test('Carbon aplica 9,50 USD al consumo de prueba desde su estreno hasta el fin de noviembre', () => {
  const estreno = new Date('2026-11-10T00:00:00Z');
  const finNoviembre = new Date('2026-11-30T23:59:59.999Z');
  assert.equal(calcularCosteGemini('gemini-4-carbon', estreno, consumoCarbon), 9.5);
  assert.equal(calcularCosteGemini('gemini-4-carbon', finNoviembre, consumoCarbon), 9.5);
});

test('Carbon aplica 19 USD al consumo de prueba desde el comienzo de diciembre', () => {
  const diciembre = new Date('2026-12-01T00:00:00Z');
  assert.equal(calcularCosteGemini('gemini-4-carbon', diciembre, consumoCarbon), 19);
});

test('Carbon rechaza de forma explícita una fecha anterior al estreno', () => {
  const antes = new Date('2026-11-09T23:59:59.999Z');
  assert.throws(() => calcularCosteGemini('gemini-4-carbon', antes, consumoCarbon), {
    name: 'RangeError', message: /No hay tarifa Gemini para «gemini-4-carbon» el 2026-11-09/,
  });
});

test('el router bloquea datos reales de cliente antes de llamar a cualquier proveedor sin facturación', async () => {
  const proveedor = new ProveedorModeloSimulado('gemini-4-hydrogen', []);
  const router = new ModelRouter({ hydrogen: proveedor, neon: proveedor, argon: proveedor }, { facturacion: false });
  await assert.rejects(
    router.ejecutar(tarea, { ...contexto, privacidad: 'real_cliente' }, esquema, new PresupuestoDeModelos(1)),
    /datos reales de cliente/i,
  );
  assert.equal(proveedor.llamadas.length, 0);
});

test('la configuración reúne los modelos y el tope de reels sin heredar el tope de imagen', () => {
  const defaults = leerConfig({});
  assert.equal(defaults.geminiModeloDirector, 'gemini-4-neon');
  assert.equal(defaults.geminiModeloEscalado, 'gemini-4-argon');
  assert.equal(defaults.geminiTopeUsdReel, 0);
  const config = leerConfig({ GEMINI_MODELO_DIRECTOR: 'gemini-4-hydrogen', GEMINI_TOPE_USD_REEL: '0.42', GEMINI_FACTURACION: 'si' });
  assert.equal(config.geminiModeloDirector, 'gemini-4-hydrogen');
  assert.equal(config.geminiTopeUsdReel, 0.42);
  assert.equal(config.geminiFacturacion, true);
});

test('Neon conserva la última evidencia disponible si Hydrogen falla en transporte al corregir', async () => {
  const evidencias = [{ artifactRef: 'fotograma-a', note: 'Conservar la posición.' }];
  const artefacto = { texto: 'Corte inicial' };
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [
    { rol: 'editor', salida: artefacto, resultado: { status: 'needs_correction', evidence: evidencias } },
    { rol: 'editor', error: 'El proveedor agotó el tiempo.' },
  ]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [{ rol: 'editor', salida: { texto: 'Corte corregido' } }]);
  const router = new ModelRouter({ hydrogen, neon, argon: neon }, { facturacion: true, ahora: () => fecha });
  await router.ejecutar(tarea, contexto, esquema, new PresupuestoDeModelos(1));
  const revision = neon.llamadas[0]?.contexto.revision;
  assert.equal(revision?.error, 'El proveedor agotó el tiempo.');
  assert.deepEqual(revision?.artefacto, artefacto);
  assert.deepEqual(revision?.evidencias, evidencias);
});

test('una autorización de Argon que cruza la vigencia se vuelve a solicitar con el importe nuevo', async () => {
  let ahora = new Date('2026-11-30T23:59:59.999Z');
  const precio = (usd: number) => Number(usd.toFixed(4));
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'editor', error: 'Fallo H', veces: 2 }]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [{
    rol: 'editor', salida: { texto: 'Corte' },
    resultado: { status: 'blocked', issues: [{ issueId: 'toma', severity: 'major', description: 'No coincide la toma de origen.' }] },
  }]);
  const argon = new ProveedorModeloSimulado('gemini-4-argon', [{ rol: 'editor', salida: { texto: 'Corte resuelto' } }]);
  const costes: number[] = [];
  const router = new ModelRouter({ hydrogen, neon, argon }, { facturacion: true, ahora: () => ahora });
  await router.ejecutar(tarea, contexto, esquema, new PresupuestoDeModelos(1), {
    autorizarArgon: (_tarea, _incidencia, usd) => {
      costes.push(precio(usd));
      ahora = new Date('2026-12-01T00:00:00Z');
      return true;
    },
  });
  assert.deepEqual(costes, [0.02, 0.04]);
  assert.equal(argon.llamadas[0]?.contexto.fechaTarifa?.toISOString(), ahora.toISOString());
});

test('tres reservas paralelas pueden sumar exactamente el tope sin falsos rechazos por redondeo', () => {
  const presupuesto = new PresupuestoDeModelos(0.00225);
  const liquidar = Array.from({ length: 3 }, () => presupuesto.reservar(0.00075, Infinity));
  assert.equal(presupuesto.restanteUsd, 0);
  liquidar.forEach(confirmar => confirmar(0.00015));
  assert.equal(presupuesto.restanteUsd, 0.0018);
});

test('sin tope ni facturación se puede dirigir un expediente anonimizado con Hydrogen', async () => {
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'director', salida: { texto: 'Decisión' } }]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', []);
  const router = new ModelRouter({ hydrogen, neon, argon: neon }, { facturacion: false });
  const resultado = await router.ejecutar(
    { ...tarea, agentRole: 'director' }, { ...contexto, privacidad: 'anonimizado' }, esquema,
    router.crearPresupuesto(0, () => {}),
  );
  assert.equal(resultado.usage.model, 'gemini-4-hydrogen');
  assert.equal(neon.llamadas.length, 0);
});
