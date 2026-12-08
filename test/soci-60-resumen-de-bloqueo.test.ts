/** SOCI-60 · el bloqueo en el resumen de `/api/reels` (lista): motivo corto, paso y el motivo estructurado del control. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BloqueoDeComanda } from '../src/dominio/reel/produccionDeComanda.js';
import { resumenDeBloqueo } from '../src/web/rutas/reels.js';

const fecha = '2026-01-01T00:00:00.000Z';

test('el resumen lleva motivo, paso y parada; el motivo largo se acorta con «…»', () => {
  const largo = 'x'.repeat(400);
  const r = resumenDeBloqueo(BloqueoDeComanda.parse({ motivo: largo, parada: 'master', fecha }), 'parada_master');
  assert.equal(r.paso, 'parada_master');
  assert.equal(r.parada, 'master');
  assert.ok(r.motivo.length <= 160 && r.motivo.endsWith('…'));
  assert.deepEqual(resumenDeBloqueo(BloqueoDeComanda.parse({ motivo: 'corto', fecha }), 'analisis'), { motivo: 'corto', paso: 'analisis' });
});

test('el control viaja estructurado y el texto del motivo se mantiene; la huella del bloqueo no existe: es un campo opcional más', () => {
  const control = { motivo: 'duracion', detalle: 'QC de entrega · duracion: FAIL', criterios: [{ criterio: 'duracion', estado: 'FAIL', medido: 6, esperado: '12–15 s', detalle: 'QC de entrega · duracion: FAIL' }] };
  const b = BloqueoDeComanda.parse({ motivo: 'El máster no pasa el control de entrega antes de aprobarlo: QC de entrega · duracion: FAIL', parada: 'master', control, fecha });
  assert.deepEqual(resumenDeBloqueo(b, 'parada_master').control, { motivo: 'duracion', detalle: 'QC de entrega · duracion: FAIL' });
  // Un bloqueo anterior, sin `control`, sigue siendo válido.
  assert.equal(BloqueoDeComanda.safeParse({ motivo: 'x', fecha }).success, true);
  assert.equal(BloqueoDeComanda.safeParse({ motivo: 'x', fecha, control: { ...control, motivo: 'inventado' } }).success, false);
});
