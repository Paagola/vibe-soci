import assert from 'node:assert/strict';
import test from 'node:test';
import { autorizacionDeVideo, permiteAprobarIdea, permiteReanudar, reelEnChat, type ReelChat } from '../web/src/lib/reelEnChat.js';

const piloto = {
  reelId: 'bruma-piloto',
  simulado: false,
  piloto: 'happy-wan',
  estado: 'propuesta',
  referencia: { tipo: 'enlace', nombre: 'bruma.mp4' },
  propuesta: { idea: 'Servir el plato', duracionS: 6, revision: 'idea-1' },
} as const;

test('lee capacidad explícita por chat y la considera ausente en la API anterior', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({
    capacidades: { happyWanHttp: true }, reel: piloto,
  }));
  assert.deepEqual(await reelEnChat.leerVista('chat'), { happyWanHttp: true, reel: piloto });
  request.mock.mockImplementation(async () => Response.json({ reel: null }));
  assert.deepEqual(await reelEnChat.leerVista('chat'), { happyWanHttp: false, reel: null });
});

test('solo añade el piloto al enviar una referencia si la persona optó por él', async (t) => {
  const request = t.mock.method(globalThis, 'fetch', async (..._args: Parameters<typeof fetch>) => Response.json({ reel: piloto }));
  const bruma = 'https://referencias.society.test/bruma.mp4';
  const archivo = new File(['mp4 ficticio'], 'bruma.mp4', { type: 'video/mp4' });
  assert.deepEqual(await reelEnChat.referencia('chat', bruma, false, true), piloto);
  await reelEnChat.referencia('chat', archivo, false, true);
  await reelEnChat.referencia('chat', bruma);
  const [conEnlace, conAdjunto, habitual] = request.mock.calls;
  assert.ok(conEnlace && conAdjunto && habitual);
  const [url, enlace] = conEnlace.arguments;
  const [urlArchivo, adjunto] = conAdjunto.arguments;
  const [urlHabitual] = habitual.arguments;
  assert.equal(url, '/api/chat/chat/reel/referencia?presupuesto=etapas&piloto=happy-wan');
  assert.equal(urlArchivo, url);
  assert.deepEqual(JSON.parse(String(enlace?.body)), { url: bruma });
  assert.equal(adjunto?.body, archivo);
  assert.equal(urlHabitual, '/api/chat/chat/reel/referencia?presupuesto=etapas');
});

test('un expediente piloto nunca recurre al contrato antiguo para aprobar, autorizar ni reenviar', () => {
  const base: ReelChat = piloto;
  assert.equal(permiteAprobarIdea(base), false);
  assert.equal(autorizacionDeVideo({ ...base, estado: 'por_autorizar', autorizacion: { revision: 'antigua', importeUsd: 2 } }), undefined);
  assert.equal(permiteReanudar({ ...base, estado: 'generando' }, true), false);
  assert.equal(permiteReanudar({ ...base, estado: 'generando', reanudacion: { permitida: true, motivo: 'ya_enviado' } }, true), true);
  assert.equal(permiteReanudar({ ...base, estado: 'generando', reanudacion: { permitida: false, motivo: 'requiere_conciliacion' } }, true), false);
});

test('rechaza expedientes reales de un piloto que esta tarjeta no reconoce', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ reel: { ...piloto, piloto: 'otro' } }));
  await assert.rejects(reelEnChat.leer('chat'), /no pudo leer el estado/);
});

const preparacion = { revision: 'prep-1', maximoUsd: 0, reservadoUsd: 0, estado: 'por_autorizar', partidas: [] } as const;
const video = { revision: 'video-1', maximoUsd: 0.6, reservadoUsd: 0, estado: 'por_autorizar', partidas: [] } as const;
const guia3D = {
  estado: 'vigente',
  revisionPropuesta: 'idea-1',
  revisionVideo: 'video-1',
  referencias: [{ etiqueta: 'Fotograma de ensayo', sha256: 'a'.repeat(64) }],
  restricciones: { camara: 'posición fija', posicion: 'plato centrado', continuidad: 'un plano', objetos: 'un cuenco' },
} as const;

test('el piloto requiere una guía disponible para aprobar la revisión actual de la propuesta', () => {
  const propuesta: ReelChat = { ...piloto, presupuesto: { preparacion: { ...preparacion, partidas: [] } } };
  const guia = { ...guia3D, referencias: [...guia3D.referencias] };
  assert.equal(permiteAprobarIdea(propuesta), false);
  assert.equal(permiteAprobarIdea({ ...propuesta, guia3D: { ...guia, estado: 'fallida' } }), false);
  assert.equal(permiteAprobarIdea({ ...propuesta, guia3D: { ...guia, revisionPropuesta: 'anterior' } }), false);
  assert.equal(permiteAprobarIdea({ ...propuesta, guia3D: guia }), true);
});

test('un cambio de escena o de presupuesto invalida autorizar o reanudar antes del envío', () => {
  const propuesta: ReelChat = {
    ...piloto, estado: 'por_autorizar', presupuesto: { video: { ...video, partidas: [] } },
    guia3D: { ...guia3D, referencias: [...guia3D.referencias] },
  };
  assert.deepEqual(autorizacionDeVideo(propuesta), { revision: 'video-1', importeUsd: 0.6 });
  const caducada: ReelChat = { ...propuesta, propuesta: { ...propuesta.propuesta, revision: 'otra-escena' } };
  assert.equal(autorizacionDeVideo(caducada), undefined);
  const recotizada: ReelChat = { ...propuesta, presupuesto: { video: { ...video, revision: 'video-2', partidas: [] } } };
  assert.equal(autorizacionDeVideo(recotizada), undefined);
  assert.equal(permiteReanudar({ ...caducada, reanudacion: { permitida: true, motivo: 'sin_intento' } }), false);
  assert.equal(permiteReanudar({ ...caducada, estado: 'generando', reanudacion: { permitida: true, motivo: 'ya_enviado' } }), true);
});
