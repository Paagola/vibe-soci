import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AgentResult, AgentTask, DecisionDelDirector, VisualReviewReport } from '../src/dominio/reel/contratos/index.js';

const tarea = {
  taskId: 'task_01',
  reelId: 'reel_01',
  revisionHash: 'a'.repeat(64),
  agentRole: 'motion_designer',
  objective: 'Preparar una transición de revelado.',
  inputs: ['timeline:rev_4'],
  allowedTools: ['hyperframes'],
  allowedEffects: ['gl-transition/ripple', 'cut'],
  outputSchema: 'EffectRecipe.v1',
  modelPolicy: { preferred: 'hydrogen', maxEscalation: 'neon' },
  budget: { maxTokens: 12_000, maxToolCalls: 8, maxRenderSeconds: 60, maxUsd: 0.15 },
};

test('AgentTask conserva el alcance y el presupuesto del encargo', () => {
  assert.deepEqual(AgentTask.parse(tarea), tarea);
});

test('AgentTask normaliza la huella prefijada de la propuesta al formato del Productor', () => {
  assert.equal(AgentTask.parse({ ...tarea, revisionHash: `sha256:${tarea.revisionHash}` }).revisionHash, tarea.revisionHash);
});

test('AgentTask rechaza una huella de revisión incompleta y un presupuesto negativo', () => {
  const resultado = AgentTask.safeParse({ ...tarea, revisionHash: 'abc', budget: { ...tarea.budget, maxToolCalls: -1 } });
  assert.equal(resultado.success, false);
  if (!resultado.success) {
    assert.deepEqual(resultado.error.issues.map(issue => issue.path), [['revisionHash'], ['budget', 'maxToolCalls']]);
  }
});

const resultadoAgente = {
  status: 'completed',
  artifactRefs: ['preview:rev_4'],
  evidence: [{ artifactRef: 'preview:rev_4', note: 'El borde libera el rótulo en el fotograma 40.' }],
  issues: [],
  confidence: 0.9,
  usage: { model: 'gemini-4-hydrogen', inputTokens: 180, outputTokens: 92, usd: 0.01 },
  durationMs: 542,
};

test('AgentResult conserva el consumo del modelo servido y la evidencia', () => {
  assert.deepEqual(AgentResult.parse(resultadoAgente), resultadoAgente);
});

test('AgentResult rechaza confianza superior a uno y tokens fraccionarios', () => {
  const resultado = AgentResult.safeParse({
    ...resultadoAgente,
    confidence: 1.1,
    usage: { ...resultadoAgente.usage, outputTokens: 0.5 },
  });
  assert.equal(resultado.success, false);
  if (!resultado.success) {
    assert.deepEqual(resultado.error.issues.map(issue => issue.path), [['confidence'], ['usage', 'outputTokens']]);
  }
});

const decision = {
  encargos: [tarea],
  peticionesAlProductor: [{ tipo: 'gasto', objetivo: 'Control de movimiento de cuatro segundos', estimadoUsd: 0.24 }],
  siguientePaso: 'parada_humana',
  motivo: 'El control de movimiento necesita autorización.',
};

test('DecisionDelDirector conserva los encargos y las peticiones en una parada humana', () => {
  assert.deepEqual(DecisionDelDirector.parse(decision), decision);
});

test('DecisionDelDirector rechaza un siguiente paso que ordena gastar', () => {
  assert.equal(DecisionDelDirector.safeParse({ ...decision, siguientePaso: 'autorizar_gasto' }).success, false);
});

const revision = {
  reviewId: 'review_01',
  assetId: 'master_v5',
  reviewerRole: 'visual_fidelity',
  model: 'gemini-4-hydrogen',
  verdict: 'needs_correction',
  score: 7.8,
  issues: [{
    issueId: 'issue_02',
    severity: 'major',
    timecodeIn: 5.2,
    timecodeOut: 5.8,
    evidenceFrames: [130, 142],
    sourceRefs: ['asset_photo_dish_01'],
    description: 'El rótulo señala una guarnición distinta del plano aprobado.',
    repairOwner: 'motion_designer',
    suggestedRepair: 'Ajustar posición del rótulo.',
    regeneratingRequired: false,
  }],
  parecidoConReferencia: [{
    tramoId: 'tramo-2',
    bandaId: 'superior',
    score: 6,
    motivo: 'El rótulo coincide pero la luz es demasiado frontal.',
    evidenceRefs: ['hoja:comparada-tramo-2-superior'],
  }],
};

test('VisualReviewReport conserva la reparación y la comparación por tramo y banda', () => {
  assert.deepEqual(VisualReviewReport.parse(revision), revision);
});

test('VisualReviewReport rechaza un parecido por banda sin evidencia comparada', () => {
  const resultado = VisualReviewReport.safeParse({
    ...revision,
    parecidoConReferencia: [{ ...revision.parecidoConReferencia[0], evidenceRefs: [] }],
  });
  assert.equal(resultado.success, false);
  if (!resultado.success) {
    assert.deepEqual(resultado.error.issues[0]?.path, ['parecidoConReferencia', 0, 'evidenceRefs']);
  }
});

test('VisualReviewReport rechaza dos puntuaciones para el mismo tramo y banda', () => {
  const comparacion = revision.parecidoConReferencia[0]!;
  assert.equal(VisualReviewReport.safeParse({
    ...revision,
    parecidoConReferencia: [comparacion, { ...comparacion, score: 9 }],
  }).success, false);
});

test('las peticiones humanas discriminan revisión creativa, aclaración y gasto', async () => {
  const { PeticionAlProductor } = await import('../src/dominio/reel/contratos/agentes.js');
  const revision = { tipo: 'revision_creativa', objetivo: 'Validar el gancho', artefactoRef: 'gancho-1' };
  assert.deepEqual(PeticionAlProductor.parse(revision), revision);
  assert.ok(PeticionAlProductor.safeParse({ tipo: 'aclaracion', objetivo: 'Completar el brief', pregunta: '¿Qué bebida?' }).success);
  assert.equal(PeticionAlProductor.safeParse({ ...revision, estimadoUsd: 5 }).success, false);
});
