/**
 * SOCI-56 · Parte pura de la interfaz de «Nuevo reel» y del lienzo: borrador que sobrevive al desmontaje del
 * formulario, nombre de archivo en lugar de la ruta del servidor, recuento del paquete y nota del estimado.
 */
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { descartarBorrador, guardarBorrador, leerBorrador, nombreDeArchivo } from '../web/src/lib/borradorDeReel.js';
import { controlDeEntregaDe, etiquetaDeEstado, motivosDelControl, notaDelEstimado, puedeCambiarLaMezcla, textoDelPaquete, type VistaDeReelWeb } from '../web/src/lib/lienzoReel.js';
import type { FormularioDeReel } from '../web/src/lib/formularioReel.js';

const formulario = (extra: Partial<FormularioDeReel> = {}): FormularioDeReel => ({
  local: 'umbral', privacidad: 'sintetico', nota: 'Cuatro planos', referencia: { ruta: '/datos/subidas-reel/a3ec.mp4', duracionS: '10.4' },
  platos: [{ nombre: 'Coliflor', foto: '/datos/subidas-reel/f1.jpg', elementos: [{ nombre: 'Coliflor', estado: 'asada', recuento: '' }] }],
  rotulos: ['Umbral de Sal'], ...extra,
});

describe('SOCI-56 · borrador del formulario', () => {
  beforeEach(() => descartarBorrador());

  it('conserva lo escrito y las rutas subidas al desmontar el formulario y vuelve a entregarlo', () => {
    assert.equal(leerBorrador(), undefined);
    const f = formulario({ audio: { ruta: '/datos/subidas-reel/p.wav', licencia: 'propia', usoComercial: 'si' } });
    guardarBorrador({ f, nombres: { '/datos/subidas-reel/a3ec.mp4': 'referencia.mp4' } });
    const vuelta = leerBorrador();
    assert.deepEqual(vuelta?.f, f);
    assert.equal(vuelta?.nombres['/datos/subidas-reel/a3ec.mp4'], 'referencia.mp4');
  });

  it('se descarta al crear el reel o al cerrar a propósito', () => {
    guardarBorrador({ f: formulario(), nombres: {} });
    descartarBorrador();
    assert.equal(leerBorrador(), undefined);
  });
});

describe('SOCI-56 · nombre de archivo', () => {
  it('muestra el nombre original y, sin él, el último tramo de la ruta, nunca el camino completo', () => {
    const ruta = '/private/tmp/soci-52/copia/datos-simulado/subidas-reel/a3ecc845.mp4';
    assert.equal(nombreDeArchivo(ruta, { [ruta]: 'referencia-pexels.mp4' }), 'referencia-pexels.mp4');
    assert.equal(nombreDeArchivo(ruta), 'a3ecc845.mp4');
    assert.equal(nombreDeArchivo('C:\\datos\\subidas\\foto.jpg'), 'foto.jpg');
  });
});

describe('SOCI-56 · paquete y estimado', () => {
  it('el recuento coincide con el manifiesto cuando el servidor lo informa y, si no, cuenta solo medios', () => {
    const medios = Array.from({ length: 9 }, () => ({}));
    assert.equal(textoDelPaquete({ version: 1, archivos: medios, totalEntradas: 14 }), 'Paquete v1 · 14 entradas');
    assert.equal(textoDelPaquete({ version: 1, archivos: medios }), 'Paquete v1 · 9 medios');
    assert.equal(textoDelPaquete({ version: 2, archivos: medios, totalEntradas: 9 }), 'Paquete v2 · 9 entradas');
    assert.equal(textoDelPaquete({ version: 2, archivos: medios, totalEntradas: 1 }), 'Paquete v2 · 1 entrada');
    assert.equal(textoDelPaquete({ version: 1, archivos: [{}] }), 'Paquete v1 · 1 medio');
  });

  it('el estimado dice sobre cuántos planos se calcula o por qué no varía', () => {
    assert.equal(notaDelEstimado(undefined), undefined);
    assert.equal(notaDelEstimado({ totalUsd: 5.8 }), undefined);
    assert.equal(notaDelEstimado({ totalUsd: 1.9, planos: 1 }), 'Para 1 plano.');
    assert.equal(notaDelEstimado({ totalUsd: 5.8, planos: 3, nota: 'Tarifa fija de la tanda.' }), 'Para 3 planos. Tarifa fija de la tanda.');
  });
});

const MOTIVO = 'El máster no pasa el control de entrega antes de aprobarlo: QC de entrega · duracion: FAIL (medido 6; esperado 12–15 s) — corto · QC de entrega · sonoridad: FAIL (medido -9; esperado -14 ± 1 LUFS)';

describe('SOCI-55 · control de entrega en la web', () => {
  it('la barra y el aviso dicen lo mismo con un bloqueo, sea cual sea el paso que llegue', () => {
    const bloqueo = { motivo: MOTIVO, parada: 'master' as const, fecha: '2026-12-08T00:00:00Z' };
    for (const paso of ['entrega', 'parada_master', 'bloqueado'] as const) assert.equal(etiquetaDeEstado({ paso, bloqueo }), 'Bloqueado');
    assert.equal(etiquetaDeEstado({ paso: 'entrega' }), 'Preparando la entrega');
    assert.equal(etiquetaDeEstado({ paso: 'bloqueado' }), 'Bloqueado');
  });

  it('separa los motivos por criterio y ofrece cambiar_mezcla solo tras un FAIL', () => {
    const bloqueo = { motivo: MOTIVO, parada: 'master' as const, fecha: 'x' };
    const m = motivosDelControl(bloqueo);
    assert.equal(m?.length, 2);
    assert.match(m![0]!, /^QC de entrega · duracion: FAIL .* — corto$/);
    assert.match(m![1]!, /^QC de entrega · sonoridad: FAIL/);
    assert.equal(puedeCambiarLaMezcla({ bloqueo }), true);
    const pendiente = { motivo: MOTIVO, reintentable: true as const, fecha: 'x' };
    assert.equal(puedeCambiarLaMezcla({ bloqueo: pendiente }), false);
    assert.equal(motivosDelControl({ motivo: 'Otro bloqueo', fecha: 'x' }), undefined);
    assert.equal(motivosDelControl(undefined), undefined);
  });

  it('lee controlDeEntrega de la parada master pendiente y no de otra', () => {
    const criterios = [{ criterio: 'duracion', estado: 'pasa', medido: 12.4, esperado: '12–15 s' }];
    const v = { paradaPendiente: { parada: 'master', huella: 'h', contenido: { controlDeEntrega: criterios } } } as unknown as VistaDeReelWeb;
    assert.deepEqual(controlDeEntregaDe(v), criterios);
    const otra = { paradaPendiente: { parada: 'concepto', huella: 'h', contenido: { controlDeEntrega: criterios } } } as unknown as VistaDeReelWeb;
    assert.equal(controlDeEntregaDe(otra), undefined);
    assert.equal(controlDeEntregaDe({} as VistaDeReelWeb), undefined);
  });
});
