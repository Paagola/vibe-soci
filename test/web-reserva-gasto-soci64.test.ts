import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { repetirUsdDe, reservasPorResolverDe, accionDeAvance, accionRetenidaPorReserva, avisoEnSeccion, decisionDeReserva, formatoUsdFino, importeDeCobro, reservasAbiertasDe, type VistaDeReelWeb } from '../web/src/lib/lienzoReel.js';

const reserva = (id: string, estado: 'abierta' | 'liquidada') => ({ reservaId: id, taskId: 'referencia:detalle', estimadoUsd: 0.03, fecha: '2026-12-08T10:00:00Z', estado });
const vista = (detalle: ReturnType<typeof reserva>[] = [], bloqueo?: object) => ({ trabajo: { avanzando: false },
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
    assert.match(f, /onClick=\{\(\) => \{ if \(reserva\) setConfirmadaId\(reserva\.reservaId\)/, '«No cobrada» solo abre la confirmación de esa reserva');
    assert.match(f, /resolver\('no_cobrada'\)\}\s*>Confirmar/, 'la decisión sale del botón de confirmar');
    assert.match(f, /disabled=\{ocupado \|\| !comprobado\}/, 'confirmar exige la casilla');
    assert.match(f, /en juego/);
    assert.match(f, /contado de menos/);
    assert.doesNotMatch(f, /setTimeout/);
  });
  it('importes sin recortar: lo que se ve se puede escribir y vale', () => {
    assert.equal(formatoUsdFino(0.0220605), '0,0220605 USD');
    assert.equal(formatoUsdFino(0.0399999), '0,0399999 USD');
    assert.equal(formatoUsdFino(0.03), '0,03 USD');
    assert.deepEqual(importeDeCobro('0,0220605', 0.0220605), { importeUsd: 0.0220605 });
    assert.match(importeDeCobro('0,0220606', 0.0220605).error ?? '', /no puede superar lo reservado \(0,0220605 USD\)/);
  });
  it('rechaza un importe que el servidor redondearía a 0', () => {
    assert.match(importeDeCobro('0.0000000001', 0.03).error ?? '', /demasiado pequeño/);
    assert.match(importeDeCobro('0.0000000004', 0.03).error ?? '', /demasiado pequeño/);
    assert.deepEqual(importeDeCobro('0.000000001', 0.03), { importeUsd: 1e-9 });
  });
  it('con una reserva abierta no se ofrece Continuar ni Reintentar: queda retenida con su motivo', () => {
    const base = { paso: 'analisis', trabajo: { avanzando: false }, medios: { analisis: [1] } };
    const abierta = { ...base, gasto: vista([reserva('a', 'abierta')]).gasto } as unknown as VistaDeReelWeb;
    assert.equal(accionDeAvance(abierta), undefined);
    assert.equal(accionRetenidaPorReserva(abierta), 'Continuar');
    const bloqueada = { ...abierta, paso: 'bloqueado', bloqueo: { motivo: 'm', reintentable: true, reservaIds: ['a'] } } as unknown as VistaDeReelWeb;
    assert.equal(accionDeAvance(bloqueada), undefined);
    assert.equal(accionRetenidaPorReserva(bloqueada), 'Reintentar');
    const liquidada = { ...base, gasto: vista([reserva('a', 'liquidada')]).gasto } as unknown as VistaDeReelWeb;
    assert.equal(accionDeAvance(liquidada), 'Continuar');
    assert.equal(accionRetenidaPorReserva(liquidada), undefined);
  });
  it('la confirmación pertenece a una reserva, los radios se apagan y toda salida desmarca la casilla', () => {
    const f = readFileSync(new URL('../web/src/components/reel/reservaDeGasto.tsx', import.meta.url), 'utf8');
    assert.match(f, /confirmadaId === reserva\.reservaId/, 'la confirmación guarda la reserva');
    assert.match(f, /confirmadaId !== reserva\?\.reservaId\) \{ setConfirmadaId\(undefined\); setComprobado\(false\)/, 'si cambia o desaparece, se cierra y se desmarca');
    assert.match(f, /disabled=\{ocupado \|\| confirmando\}/, 'radios deshabilitados mientras se confirma');
    assert.match(f, /confirmadaId !== reserva\.reservaId\) return;/, 'no se declara «No cobrada» sin confirmación de esa reserva');
    const resolver = f.slice(f.indexOf('const resolver ='), f.indexOf('// Sin reservas abiertas'));
    assert.ok(resolver.indexOf('setComprobado(false)') > resolver.indexOf('await decidir'), 'tras la respuesta, ok o error, la casilla se desmarca');
    assert.match(f, /volverá a pedir a Gemini la parte que se perdió \(hasta \{formatoUsdFino\(repetir\)\}\)/, 'dice cuánto se repite, con repetirUsd del servidor');
  });
  it('el aviso de lo que se repite usa la suma de todo lo pendiente, no el del bloqueo (que se vacía)', () => {
    const v = (reservas?: number, bloqueo?: number) => ({ bloqueo: bloqueo === undefined ? undefined : { repetirUsd: bloqueo }, gasto: { gemini: { reservas: reservas === undefined ? undefined : { repetirUsd: reservas } } } }) as unknown as VistaDeReelWeb;
    assert.equal(repetirUsdDe(v(0.0521, 0.0220605)), 0.0521, 'con dos reservas: la suma, no la de una');
    assert.equal(repetirUsdDe(v(undefined, 0.03)), 0.03, 'sin la suma, el del bloqueo');
    assert.equal(repetirUsdDe(v()), undefined);
  });
  it('con trabajo en marcha una reserva abierta es una llamada en vuelo: no hay nada que resolver', () => {
    const base = vista([reserva('a', 'abierta')]);
    const enCurso = { ...base, trabajo: { avanzando: true } } as unknown as VistaDeReelWeb;
    const quieto = { ...base, trabajo: { avanzando: false } } as unknown as VistaDeReelWeb;
    assert.deepEqual(reservasPorResolverDe(enCurso), []);
    assert.equal(reservasPorResolverDe(quieto).length, 1);
    assert.equal(avisoEnSeccion(enCurso), false, 'sin panel, el aviso lo anuncia el lienzo');
    assert.equal(avisoEnSeccion(quieto), true);
    const f = readFileSync(new URL('../web/src/components/reel/reservaDeGasto.tsx', import.meta.url), 'utf8');
    assert.match(f, /abiertas\.length && v\.trabajo\.avanzando/, 'el componente no muestra acciones con trabajo en marcha');
  });
});
