import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ReelChatError, autorizacionDeVideo, envioIncierto, maximoAutorizable, permiteAprobarIdea, permiteReanudar,
  reelEnChat, type PresupuestoEtapa, type ReelChat,
} from '../web/src/lib/reelEnChat.js';

const reel: ReelChat = {
  reelId: 'bruma',
  simulado: true,
  estado: 'propuesta',
  referencia: { tipo: 'enlace', nombre: 'bruma.mp4' },
  propuesta: { idea: 'Abrir con el plato', duracionS: 6, revision: 'idea-1' },
};

const preparacion: PresupuestoEtapa = {
  revision: 'preparacion-1', estado: 'por_autorizar', estimadoUsd: 0,
  maximoUsd: 0, reservadoUsd: 0, partidas: [],
};
const video: PresupuestoEtapa = {
  ...preparacion, revision: 'video-2', maximoUsd: 0.6001, estimadoUsd: 0.6,
};

test('preparación solo permite la cotización vigente, incluido el máximo explícito de cero', () => {
  assert.deepEqual(maximoAutorizable(preparacion), { revision: 'preparacion-1', maximoUsd: 0 });
  assert.equal(maximoAutorizable({ ...preparacion, maximoUsd: undefined }), undefined);
  assert.equal(maximoAutorizable({ ...preparacion, estado: 'cotizando' }), undefined);
  assert.equal(maximoAutorizable({ ...preparacion, estado: 'incierto' }), undefined);
});

test('la apertura por enlace y por MP4 solicita presupuesto por etapas', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }));
  await reelEnChat.referencia('chat', 'https://referencias.society.test/bruma.mp4');
  const mp4 = new File(['mp4 de prueba'], 'bruma.mp4', { type: 'video/mp4' });
  await reelEnChat.referencia('chat', mp4);
  for (const llamada of request.mock.calls) assert.equal(llamada.arguments[0], '/api/chat/chat/reel/referencia?presupuesto=etapas');
  assert.equal(request.mock.calls[1]?.arguments[1]?.body, mp4);
});

test('la aprobación envía la revisión de idea y la autorización exacta de preparación, incluso a cero', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }));
  await reelEnChat.propuesta('chat', 'idea-1', 'Editar Bruma', maximoAutorizable(preparacion));
  assert.deepEqual(JSON.parse(String(request.mock.calls[0]?.arguments[1]?.body)), {
    revision: 'idea-1', idea: 'Editar Bruma', autorizacionPreparacion: { revision: 'preparacion-1', maximoUsd: 0 },
  });
});

test('vídeo autoriza su revisión y máximo, sin usar la autorización antigua ante un presupuesto incompleto', () => {
  const vigente: ReelChat = { ...reel, estado: 'por_autorizar', autorizacion: { revision: 'antigua', importeUsd: 0.9 } };
  assert.deepEqual(autorizacionDeVideo(vigente), vigente.autorizacion);
  assert.deepEqual(autorizacionDeVideo({ ...vigente, presupuesto: { video } }), { revision: 'video-2', importeUsd: 0.6001 });
  assert.equal(autorizacionDeVideo({ ...vigente, presupuesto: {} }), undefined);
  assert.equal(autorizacionDeVideo({ ...vigente, reanudacion: { permitida: false } }), undefined);
  assert.equal(autorizacionDeVideo({ ...vigente, presupuesto: { video: { ...video, maximoUsd: undefined } } }), undefined);
  assert.equal(autorizacionDeVideo({
    ...vigente, presupuesto: { video }, bloqueo: {
      codigo: 'TOPE_INSUFICIENTE', mensaje: 'Tope de ensayo', reintentable: false, presupuesto: { etapa: 'video', motivo: 'tope' },
    },
  }), undefined);
});

test('las respuestas de conflicto y saldo exponen la vista canónica junto al error', async (t) => {
  const recotizado: ReelChat = { ...reel, propuesta: { ...reel.propuesta, idea: 'Idea conservada', revision: 'idea-2' } };
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) =>
    Response.json({ error: { code: 'REVISION_OBSOLETA', message: 'Presupuesto actualizado' }, reel: recotizado }, { status: 409 }));
  await assert.rejects(reelEnChat.propuesta('chat', 'idea-1'),
    (e) => e instanceof ReelChatError && e.code === 'REVISION_OBSOLETA' && e.reel?.propuesta.idea === 'Idea conservada');
  const bloqueado: ReelChat = { ...reel, bloqueo: {
    codigo: 'SALDO_INSUFICIENTE', mensaje: 'Saldo insuficiente', reintentable: false,
    presupuesto: { etapa: 'preparacion', motivo: 'saldo', solicitadoUsd: 0.5 },
  } };
  request.mock.mockImplementation(async () =>
    Response.json({ error: { code: 'SALDO_INSUFICIENTE' }, reel: bloqueado }, { status: 409 }));
  await assert.rejects(reelEnChat.propuesta('chat', 'idea-1'),
    (e) => e instanceof ReelChatError && e.reel?.bloqueo?.presupuesto?.motivo === 'saldo');
});

test('una petición incierta impide autorizar y reanudar, incluso con indicaciones contradictorias', () => {
  const incierto: ReelChat = {
    ...reel, estado: 'por_autorizar', presupuesto: { video: { ...video, estado: 'incierto', reservadoUsd: 0.6001 } },
    reanudacion: { permitida: true, motivo: 'ya_enviado' },
  };
  assert.equal(envioIncierto(incierto), true);
  assert.equal(permiteReanudar(incierto), false);
  assert.equal(autorizacionDeVideo(incierto), undefined);
  assert.equal(permiteReanudar({ ...reel, estado: 'generando', presupuesto: {} }, true), false);
  assert.equal(permiteReanudar({ ...reel, reanudacion: { permitida: true, motivo: 'sin_intento' } }), true);
  assert.equal(autorizacionDeVideo({
    ...reel, estado: 'por_autorizar', presupuesto: { video }, reanudacion: { permitida: true, motivo: 'sin_intento' },
  }), undefined);
  assert.equal(permiteReanudar({ ...reel, estado: 'entregado', reanudacion: { permitida: true } }), false);
  assert.equal(permiteReanudar({ ...reel, estado: 'generando', reanudacion: { permitida: true, motivo: 'ya_enviado' } }), true);
  assert.equal(permiteReanudar({ ...reel, estado: 'bloqueado', reanudacion: { permitida: true, motivo: 'requiere_conciliacion' } }), false);
});

test('la recuperación antigua solo se ofrece al recuperar la vista o tras un bloqueo reintentable autorizado', async (t) => {
  const generando: ReelChat = { ...reel, estado: 'generando' };
  const bloqueado: ReelChat = { ...generando, estado: 'bloqueado',
    autorizacion: { revision: 'video-antiguo', importeUsd: 0.48 },
    bloqueo: { codigo: 'GENERACION_INTERRUMPIDA', mensaje: 'Se perdió la consulta.', reintentable: true },
  };
  assert.equal(permiteReanudar(generando), false);
  assert.equal(permiteReanudar(generando, true), true);
  assert.equal(permiteReanudar(bloqueado), true);
  assert.equal(permiteReanudar({ ...bloqueado, autorizacion: undefined }), false);
  assert.equal(permiteReanudar({ ...bloqueado, presupuesto: {} }, true), false);
  assert.equal(permiteReanudar({ ...generando, reanudacion: { permitida: false } }, true), false);
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel: generando }));
  await reelEnChat.reanudar('chat');
  assert.deepEqual(request.mock.calls[0]?.arguments, ['/api/chat/chat/reel/reanudar', { method: 'POST' }]);
});

test('la aprobación antigua mantiene revisión e idea y omite la autorización de preparación', async (t) => {
  assert.equal(permiteAprobarIdea(reel), true);
  assert.equal(permiteAprobarIdea({ ...reel, presupuesto: {} }), false);
  assert.equal(permiteAprobarIdea({ ...reel, reanudacion: { permitida: false } }), false);
  assert.equal(permiteAprobarIdea({ ...reel, presupuesto: { preparacion } }), true);
  assert.equal(permiteAprobarIdea({ ...reel, bloqueo: {
    codigo: 'SALDO_INSUFICIENTE', mensaje: 'Saldo insuficiente', reintentable: false,
    presupuesto: { etapa: 'preparacion', motivo: 'saldo' },
  } }), false);
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel }));
  await reelEnChat.propuesta('chat', 'idea-1', 'Editar Bruma');
  assert.deepEqual(JSON.parse(String(request.mock.calls[0]?.arguments[1]?.body)), { revision: 'idea-1', idea: 'Editar Bruma' });
});
