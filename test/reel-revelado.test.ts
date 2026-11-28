import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  alfaDeColumna, bordesAcumulados, extremosDelSujeto, aplicarRevelado, mascaraPorDiferencia, primerFotogramaRevelado, tramoSinOclusion,
} from '../src/dominio/reel/reveladoPorMascara.js';

const deteccion = { filas: { desde: 0, hasta: 4 }, minPixelesPorColumna: 2 };

function mascara(ancho: number, alto: number, columnas: [number, number] | null): Uint8Array {
  const datos = new Uint8Array(ancho * alto);
  if (!columnas) return datos;
  for (let y = 0; y < alto; y++) for (let x = columnas[0]; x <= columnas[1]; x++) datos[y * ancho + x] = 255;
  return datos;
}

test('la máscara por diferencia marca lo que se aparta del fondo vacío más que el umbral', () => {
  const fondo = new Uint8Array([10, 10, 10, 10]);
  const plano = new Uint8Array([10, 37, 36, 200]);
  assert.deepEqual([...mascaraPorDiferencia(plano, fondo, 26)], [0, 255, 0, 255]);
});

test('el sujeto ocupa una columna solo con el mínimo de píxeles dentro de las filas medidas', () => {
  const datos = mascara(8, 6, [2, 4]);
  datos[5 * 8 + 7] = 255; // fuera de las filas 0–3
  assert.deepEqual(extremosDelSujeto(datos, 8, 6, deteccion), { lo: 2, hi: 4 });
  assert.equal(extremosDelSujeto(mascara(8, 6, null), 8, 6, deteccion), null);
});

test('hacia la izquierda el borde es el mínimo acumulado del lado derecho del sujeto', () => {
  const bordes = bordesAcumulados([{ lo: 5, hi: 7 }, { lo: 3, hi: 6 }, { lo: 4, hi: 7 }, null], 'izquierda', 8);
  assert.deepEqual(bordes, [7, 6, 6, 0]);
});

test('hacia la derecha el borde es el máximo acumulado del lado izquierdo del sujeto', () => {
  const bordes = bordesAcumulados([{ lo: 1, hi: 2 }, { lo: 3, hi: 5 }, { lo: 2, hi: 5 }, null], 'derecha', 8);
  assert.deepEqual(bordes, [1, 3, 3, 8]);
});

test('antes de que el sujeto entre en cuadro no se revela nada; cuando sale, se revela todo', () => {
  assert.deepEqual(bordesAcumulados([null, null, { lo: 5, hi: 7 }, { lo: 2, hi: 4 }, null], 'izquierda', 8), [8, 8, 7, 4, 0]);
  assert.deepEqual(bordesAcumulados([null, { lo: 0, hi: 2 }, null], 'derecha', 8), [-1, 0, 8]);
});

test('el alfa sube en una rampa de suavizado detrás del borde, en el sentido de la salida', () => {
  assert.equal(alfaDeColumna(10, 10, 'izquierda', 4), 0);
  assert.equal(alfaDeColumna(12, 10, 'izquierda', 4), 0.5);
  assert.equal(alfaDeColumna(20, 10, 'izquierda', 4), 1);
  assert.equal(alfaDeColumna(8, 10, 'derecha', 4), 0.5);
  assert.equal(alfaDeColumna(11, 10, 'derecha', 4), 0);
});

test('aplicarRevelado multiplica solo el canal alfa de la capa de texto', () => {
  const capa = Buffer.from([255, 255, 255, 200, 255, 255, 255, 200, 255, 255, 255, 0]);
  const fotograma = aplicarRevelado(capa, 3, 1, 0, 'izquierda', 2);
  assert.deepEqual([...fotograma], [255, 255, 255, 0, 255, 255, 255, 100, 255, 255, 255, 0]);
  assert.equal(capa[7], 200, 'no modifica la capa original');
});

test('el rótulo queda revelado cuando el borde deja atrás su caja de tinta y la rampa', () => {
  const caja = { x0: 10, x1: 20 };
  assert.equal(primerFotogramaRevelado([30, 15, 7, 6, 0], caja, 'izquierda', 4), 3);
  assert.equal(primerFotogramaRevelado([5, 15, 25, 40], caja, 'derecha', 4), 2);
  assert.equal(primerFotogramaRevelado([30, 30], caja, 'izquierda', 4), null);
});

test('el tramo legible es el más largo en que el sujeto no pisa las columnas de la tinta', () => {
  const tinta = { x0: 10, x1: 20 };
  const extremos = [null, { lo: 0, hi: 5 }, { lo: 8, hi: 12 }, { lo: 15, hi: 30 }, { lo: 25, hi: 30 }, null, { lo: 22, hi: 28 }, { lo: 12, hi: 14 }];
  assert.deepEqual(tramoSinOclusion(extremos, tinta, 0, 8), { desde: 4, hasta: 7 });
  assert.deepEqual(tramoSinOclusion(extremos, tinta, 0, 2), { desde: 0, hasta: 2 });
  assert.equal(tramoSinOclusion([{ lo: 9, hi: 21 }], tinta, 0, 1), null);
});
