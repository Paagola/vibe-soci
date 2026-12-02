import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as motor from './efectos.js';

test('el motor rechaza identificadores, fotogramas y parámetros peligrosos para el rasterizador', () => {
  assert.equal(typeof motor.capaDeEfecto, 'function');
  for (const [id, frame, parametros] of [
    ['V00', 60, {}], ['V20', -1, {}], ['V20', 185, {}], ['V20', 70.5, {}],
    ['V11', 60, { escala: NaN }], ['V11', 60, { escala: 0 }],
    ['V15', 160, { opacidad: 1.1 }], ['V15', 160, { escala: 1, desconocido: 4 }]
  ] as const) {
    assert.throws(() => motor.capaDeEfecto(id, frame, parametros));
  }
});
test('la flecha tiene una ventana semiabierta, se mueve y se puede reproducir tras otro render', () => {
  assert.equal(typeof motor.capaDeEfecto, 'function');
  assert.equal(motor.capaDeEfecto('V20', 62), null);
  const a = motor.capaDeEfecto('V20', 70);
  const b = motor.capaDeEfecto('V20', 88);
  assert.ok(a && b);
  assert.notEqual(a.svg, b.svg);
  assert.deepEqual(motor.capaDeEfecto('V20', 70), a);
  assert.notEqual(motor.capaDeEfecto('V20', 70, { escala: 1.2 })?.svg, a.svg);
  assert.equal(motor.capaDeEfecto('V20', 103), null);
});
test('el trazo reducido conserva su tinta y devuelve una región que cubre la geometría escalada', async () => {
  const {default:sharp}=await import('sharp');
  const c=motor.capaDeEfecto('V20',80,{escala:.5},'v2')!;
  const p=motor.capaDeEfecto('V20',80,{},'v2')!;
  const puntos=p.huellas![0]!.segmentos[0]!;
  const esperado={x:180+.5*(puntos[2]-180),y:320+.5*(puntos[3]-320)};
  assert.ok(c.huellas!.some(h=>h.segmentos.some(s=>Math.hypot(s[2]-esperado.x,s[3]-esperado.y)<.01)));
  const rgba=await sharp(Buffer.from(c.svg)).ensureAlpha().raw().toBuffer();
  assert.ok(rgba[(Math.round(esperado.y)*360+Math.round(esperado.x))*4+3]!>100);
});
