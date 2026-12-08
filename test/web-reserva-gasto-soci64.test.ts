import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { avisoEnSeccion, decisionDeReserva, formatoUsdFino, importeDeCobro, reservasAbiertasDe, type VistaDeReelWeb } from '../web/src/lib/lienzoReel.js';

const reserva = (id: string, estado: 'abierta' | 'liquidada') => ({ reservaId: id, taskId: 'referencia:detalle', estimadoUsd: 0.03, fecha: '2026-12-08T10:00:00Z', estado });
const vista = (detalle: ReturnType<typeof reserva>[] = [], bloqueo?: object) => ({
  bloqueo, gasto: { gemini: { imagenesUsd: 0, modelosUsd: 0, totalUsd: 0, ...(detalle.length ? { comprometidoUsd: 0.03, reservas: { abiertasUsd: 0.03, liquidadasUsd: 0, detalle } } : {}) } },
}) as unknown as VistaDeReelWeb;

describe('SOCI-64 · resolver una reserva de gasto abierta', () => {
  it('reservas abiertas: solo las abiertas, con o sin bloqueo', () => {
    assert.deepEqual(reservasAbiertasDe(vista()), []);
    assert.deepEqual(reservasAbiertasDe(vista([reserva('a', 'abierta'), reserva('b', 'liquidada')])).map((r) => r.reservaId), ['a']);
  });
  it('importe de «Cobrada»: vacío = lo reservado; >0 y ≤ lo reservado; coma o punto', () => {
    assert.deepEqual(importeDeCobro('', 0.03), {});
    assert.deepEqual(importeDeCobro(' 0,02 ', 0.03), { importeUsd: 0.02 });
    assert.deepEqual(importeDeCobro('0.03', 0.03), { importeUsd: 0.03 });
    assert.match(importeDeCobro('0', 0.03).error ?? '', /mayor que 0/);
    assert.match(importeDeCobro('0,031', 0.03).error ?? '', /no puede superar/);
    assert.match(importeDeCobro('-1', 0.03).error ?? '', /importe en USD/);
    assert.match(importeDeCobro('abc', 0.03).error ?? '', /importe en USD/);
  });
  it('el cuerpo de la decisión: «no cobrada» nunca lleva importe; «cobrada» solo si se escribió', () => {
    assert.deepEqual(decisionDeReserva('cobrada', 'r1', 0.02), { tipo: 'resolver_reserva', resultado: 'cobrada', reservaId: 'r1', importeUsd: 0.02 });
    assert.deepEqual(decisionDeReserva('cobrada', 'r1'), { tipo: 'resolver_reserva', resultado: 'cobrada', reservaId: 'r1' });
    assert.deepEqual(decisionDeReserva('no_cobrada', 'r1', 0.02), { tipo: 'resolver_reserva', resultado: 'no_cobrada', reservaId: 'r1' });
  });
  it('importes de reservas sin perder decimales', () => {
    assert.equal(formatoUsdFino(0.022), '0,022 USD');
    assert.equal(formatoUsdFino(0.03), '0,03 USD');
  });
  it('un solo aviso para el lector: la sección lo anuncia si hay reserva abierta', () => {
    assert.equal(avisoEnSeccion(vista()), false);
    assert.equal(avisoEnSeccion(vista([reserva('a', 'abierta')])), true);
    assert.equal(avisoEnSeccion(vista([reserva('a', 'liquidada')])), false);
    assert.equal(avisoEnSeccion(undefined), false);
  });
  it('el componente exige la confirmación antes de «No cobrada» y la lleva al importe en juego', () => {
    const f = readFileSync(new URL('../web/src/components/reel/reservaDeGasto.tsx', import.meta.url), 'utf8');
    assert.match(f, /onClick=\{\(\) => \{ setConfirmando\(true\)/, '«No cobrada» solo abre la confirmación');
    assert.match(f, /resolver\('no_cobrada'\)\}\s*>Confirmar/, 'la decisión sale del botón de confirmar');
    assert.match(f, /disabled=\{ocupado \|\| !comprobado\}/, 'confirmar exige la casilla');
    assert.match(f, /en juego/);
    assert.match(f, /contado de menos/);
    assert.doesNotMatch(f, /setTimeout/);
  });
});
