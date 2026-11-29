import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validarMaster, type Contrato, type Medidas } from '../src/dominio/reel/validadorTecnico.js';

const contrato: Contrato = {
  ancho: 1080, alto: 1920, fps: 30, duracionMinS: 20, duracionMaxS: 40,
  videoCodec: 'h264', audioCodec: 'aac',
};
const caja = { x: 100, y: 100, w: 200, h: 100 };
const zona = { x: 50, y: 50, w: 500, h: 500 };
const base = (): Medidas => ({
  ancho: 1080, alto: 1920, fps: 30, duracionS: 30, videoCodec: 'h264', audioCodec: 'aac',
  lufs: -15, dbtp: -2, bloquesNegros: [], rotulos: [{ id: 'r1', caja, zonaSegura: zona }], saltosDeTexto: [],
});
const reglas = (m: Medidas) => validarMaster(m, contrato).fallos.map(f => f.regla);

test('master válido sin fallos', () => {
  assert.deepEqual(validarMaster(base(), contrato), { valido: true, fallos: [] });
});
test('falla por dimensiones distintas de 1080x1920', () => {
  assert.deepEqual(reglas({ ...base(), ancho: 720 }), ['dimensiones']);
});
test('falla por fps distinto del esperado', () => {
  assert.deepEqual(reglas({ ...base(), fps: 24 }), ['fps']);
});
test('fps con tolerancia de ±0,01: 29,97 equivale a 30000/1001; 29,95 no', () => {
  const ntsc: Contrato = { ...contrato, fps: 30000 / 1001 };
  assert.deepEqual(validarMaster({ ...base(), fps: 29.97 }, ntsc).fallos, []);
  assert.deepEqual(validarMaster({ ...base(), fps: 30000 / 1001 }, { ...contrato, fps: 29.97 }).fallos, []);
  assert.deepEqual(validarMaster({ ...base(), fps: 29.95 }, ntsc).fallos.map(f => f.regla), ['fps']);
});
test('falla por duración fuera de rango', () => {
  assert.deepEqual(reglas({ ...base(), duracionS: 50 }), ['duracion']);
  assert.deepEqual(reglas({ ...base(), duracionS: 10 }), ['duracion']);
});
test('falla por códecs distintos de H.264 y AAC', () => {
  assert.deepEqual(reglas({ ...base(), videoCodec: 'hevc', audioCodec: 'mp3' }), ['codec', 'codec']);
});
test('falla por LUFS fuera de [-16, -14]', () => {
  assert.deepEqual(reglas({ ...base(), lufs: -20 }), ['lufs']);
  assert.deepEqual(reglas({ ...base(), lufs: -12 }), ['lufs']);
});
test('falla por dBTP superior a -1', () => {
  assert.deepEqual(reglas({ ...base(), dbtp: -0.5 }), ['dbtp']);
});
test('falla por bloque negro no declarado y admite el declarado', () => {
  const f = validarMaster({ ...base(), bloquesNegros: [{ inicioS: 3, finS: 3.2, declarado: false }, { inicioS: 9, finS: 10, declarado: true }] }, contrato).fallos;
  assert.equal(f.length, 1);
  assert.equal(f[0]!.regla, 'bloque-negro');
  assert.equal(f[0]!.tiempoS, 3);
});
test('falla por rótulo fuera de su zona segura', () => {
  const f = validarMaster({ ...base(), rotulos: [{ id: 'r9', caja: { x: 500, y: 100, w: 200, h: 100 }, zonaSegura: zona }] }, contrato).fallos;
  assert.equal(f.length, 1);
  assert.equal(f[0]!.regla, 'rotulo-fuera-de-zona');
  assert.equal(f[0]!.rotuloId, 'r9');
});
test('falla por rótulo ausente (caja null)', () => {
  const f = validarMaster({ ...base(), rotulos: [{ id: 'r8', caja: null, zonaSegura: zona }] }, contrato).fallos;
  assert.equal(f.length, 1);
  assert.equal(f[0]!.regla, 'rotulo-ausente');
  assert.equal(f[0]!.rotuloId, 'r8');
});
test('falla por salto de texto sin motivo declarado', () => {
  const f = validarMaster({ ...base(), saltosDeTexto: [{ rotuloId: 'r1', tiempoS: 4, desplazamientoPx: 12, motivoDeclarado: false }, { rotuloId: 'r1', tiempoS: 6, desplazamientoPx: 12, motivoDeclarado: true }] }, contrato).fallos;
  assert.equal(f.length, 1);
  assert.equal(f[0]!.regla, 'salto-de-texto');
  assert.equal(f[0]!.tiempoS, 4);
});
