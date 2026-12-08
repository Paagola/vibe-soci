import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { conciliarLocal, localDeLaLista } from '../web/src/lib/borradorDeReel.js';
import { criteriosEnFallo, estadoDeResumen as estadoDe, motivosDelControl, puedeCambiarLaMezcla, salidaDelControl, type VistaDeReelWeb } from '../web/src/lib/lienzoReel.js';
import { crearAlmacenDeModo } from '../web/src/lib/modoSimulado.js';

type Bloqueo = NonNullable<VistaDeReelWeb['bloqueo']>;
const criterio = (criterio: string, estado: 'FAIL' | 'UNVERIFIED' = 'FAIL', medido: number | null = 6) => ({ criterio, estado, medido, esperado: '12…60 s', detalle: '' });
const bloqueo = (criterios: ReturnType<typeof criterio>[], extra: Partial<Bloqueo> = {}): Bloqueo => ({
  motivo: 'El máster no pasa el control de entrega antes de aprobarlo: texto', fecha: 'x', parada: 'master',
  control: { motivo: criterios[0]!.criterio, detalle: 'd', criterios }, ...extra,
}) as Bloqueo;

describe('SOCI-60 · control de entrega: salida útil', () => {
  it('un FAIL solo de duración no ofrece la mezcla y se explica', () => {
    const b = bloqueo([criterio('duracion'), criterio('duracion_plan')]);
    assert.deepEqual(salidaDelControl(b), { mezcla: false, porDuracion: true });
    assert.equal(puedeCambiarLaMezcla({ bloqueo: b }), false);
  });
  it('duración más sonoridad: se explica la duración y la mezcla sigue para el resto', () => {
    assert.deepEqual(salidaDelControl(bloqueo([criterio('duracion'), criterio('lufs', 'FAIL', -9)])), { mezcla: true, porDuracion: true });
  });
  it('solo sonoridad: la mezcla; sin parada del máster, nunca', () => {
    assert.deepEqual(salidaDelControl(bloqueo([criterio('lufs', 'FAIL', -9)])), { mezcla: true, porDuracion: false });
    assert.equal(salidaDelControl(bloqueo([criterio('lufs')], { parada: undefined })).mezcla, false);
  });
  it('los motivos salen del campo estructurado y el texto solo es respaldo', () => {
    const m = motivosDelControl(bloqueo([criterio('duracion', 'FAIL', 6), criterio('lufs', 'UNVERIFIED', null)]));
    assert.match(m![0]!, /^duracion: falla \(medido 6; esperado 12…60 s\)/);
    assert.match(m![1]!, /^lufs: sin medir \(medido —/);
    // Servidor antiguo: sin `control`, se leen del prefijo y se reconoce el FAIL de duración.
    const antiguo = { motivo: 'El máster no pasa el control de entrega antes de aprobarlo: QC de entrega · duracion: FAIL (medido 6; esperado 12…60 s) · QC de entrega · lufs: FAIL (medido -9)', parada: 'master', fecha: 'x' } as Bloqueo;
    assert.deepEqual(criteriosEnFallo(antiguo), ['duracion', 'lufs']);
    assert.deepEqual(salidaDelControl(antiguo), { mezcla: true, porDuracion: true });
    // Un cambio de texto que rompe el prefijo ya no desactiva el aviso si el servidor manda `control`.
    assert.ok(motivosDelControl({ ...bloqueo([criterio('duracion')]), motivo: 'otro texto' }));
    assert.equal(motivosDelControl({ motivo: 'otro texto', fecha: 'x' } as Bloqueo), undefined);
  });
});

describe('SOCI-60 · etiqueta «simulado» en caliente', () => {
  it('relee mientras alguien mira y avisa solo si el modo cambia', async () => {
    let modo = false;
    let leidas = 0;
    let tic: (() => void) | undefined;
    let parado = 0;
    const almacen = crearAlmacenDeModo(async () => { leidas++; return modo; }, (t) => { tic = t; return () => { parado++; }; });
    let avisos = 0;
    const baja = almacen.suscribir(() => avisos++);
    await almacen.refrescar();
    assert.equal(almacen.obtener(), false);
    modo = true; tic!(); await almacen.refrescar();
    assert.equal(almacen.obtener(), true);
    assert.equal(avisos, 1);
    tic!(); await almacen.refrescar(); // sin cambio: no avisa
    assert.equal(avisos, 1);
    modo = false; tic!(); await almacen.refrescar();
    assert.equal(almacen.obtener(), false);
    assert.equal(avisos, 2);
    baja();
    assert.equal(parado, 1, 'sin oyentes deja de leer');
    assert.ok(leidas >= 4);
  });
  it('si la lectura falla conserva el último modo y asume real al principio', async () => {
    const almacen = crearAlmacenDeModo(async () => { throw new Error('caído'); }, () => () => {});
    await almacen.refrescar();
    assert.equal(almacen.obtener(), false);
  });
});

describe('SOCI-60 · local del borrador', () => {
  const locales = [{ slug: 'umbral', nombre: 'Umbral de Sal' }, { slug: 'albor', nombre: 'Café Albor' }];
  it('un local válido se deja; uno vacío se rellena sin aviso', () => {
    assert.equal(conciliarLocal('albor', locales), undefined);
    assert.deepEqual(conciliarLocal('', locales), { local: 'umbral', marca: 'Umbral de Sal' });
  });
  it('un local que ya no existe se cambia por el primero y se avisa', () => {
    const c = conciliarLocal('borrado', locales)!;
    assert.deepEqual([c.local, c.marca], ['umbral', 'Umbral de Sal']);
    assert.match(c.aviso!, /«borrado».*ya no existe.*«Umbral de Sal»/);
  });
  it('sin locales cargados no se toca el borrador, pero no se envía un local fuera de la lista', () => {
    assert.equal(conciliarLocal('borrado', []), undefined);
    assert.equal(localDeLaLista('borrado', locales), false);
    assert.equal(localDeLaLista('albor', locales), true);
    assert.equal(localDeLaLista('albor', []), false);
  });
  it('el formulario valida el local contra la lista antes de enviar', () => {
    const f = readFileSync(new URL('../web/src/components/chat/nuevo-reel.tsx', import.meta.url), 'utf8');
    assert.match(f, /localDeLaLista\(f\.local, locales\)/);
  });
});

describe('SOCI-60 · bloqueo en la lista de reels', () => {
  const r = { reelId: 'a', paso: 'parada_master', local: 'x', fecha: 'f', avanzando: false, paradaPendiente: null };
  it('«Volver al reel» dice que está bloqueado', () => {
    assert.equal(estadoDe(r), 'Parada 4 · máster');
    assert.equal(estadoDe({ ...r, bloqueo: { motivo: 'm', paso: 'parada_master' } }), 'Bloqueado');
    assert.equal(estadoDe({ ...r, avanzando: true, bloqueo: { motivo: 'm', paso: 'parada_master' } }), 'Bloqueado');
    assert.notEqual(estadoDe({ ...r, avanzando: true }), 'Bloqueado');
  });
});
