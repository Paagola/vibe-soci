/** SOCI-58 · Parte pura del encargo por planos en la web: del formulario a la comanda, suma de planos y textos de conformidad. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  ETIQUETA_DE_CONFORMIDAD, encargoDelFormulario, etiquetaDeFamilia, idsDePistas, nuevoEncargo, nuevoPlanoDelEncargo, pideCoincidenciaDeForma, repartirPorIgual,
  resumenDeSuma, textoDeSonido, textoDeTransicion, type ConformidadWeb, type EncargoDelFormulario, type PlanoDelFormulario,
} from '../web/src/lib/encargoReel.js';
import { comandaDelFormulario, type FormularioDeReel } from '../web/src/lib/formularioReel.js';
import { notaDelEstimado } from '../web/src/lib/lienzoReel.js';

const plano = (c: Partial<PlanoDelFormulario> = {}): PlanoDelFormulario => ({
  ...nuevoPlanoDelEncargo(0), duracionS: '3', tamano: 'primer plano', angulo: 'cenital', movimiento: 'fijo', ...c,
});
const encargo = (c: Partial<EncargoDelFormulario> = {}): EncargoDelFormulario => ({
  ...nuevoEncargo(), duracionFinalS: '14',
  planos: [plano(), plano({ duracionS: '4', transicion: 'coincidencia_de_forma', forma: 'el círculo del plato' }), plano(), plano({ duracionS: '4' })], ...c,
});
const formulario = (e?: EncargoDelFormulario): FormularioDeReel => ({
  local: 'umbral', privacidad: 'sintetico', nota: 'Cuatro planos de coliflor', referencia: { ruta: '/datos/r.mp4', duracionS: '10.4' },
  platos: [{ nombre: 'Coliflor asada', elementos: [{ nombre: 'coliflor', estado: 'asada', recuento: '' }] }], rotulos: [], ...(e ? { encargo: e } : {}),
});

describe('SOCI-58 · del formulario al encargo', () => {
  it('construye el encargo con ids de plano y de plato, cámara en español y transición de salida salvo en el último', () => {
    const r = encargoDelFormulario(encargo(), ['coliflor-asada']);
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.encargo.duracionFinalS, 14);
    assert.deepEqual(r.encargo.planos.map((p) => p.planoId), ['p1', 'p2', 'p3', 'p4']);
    assert.deepEqual(r.encargo.planos[0]!.camara, { tamano: 'primer plano', angulo: 'cenital', movimiento: 'fijo' });
    assert.deepEqual(r.encargo.planos[0]!.transicionSalida, { tipo: 'corte' });
    assert.deepEqual(r.encargo.planos[1]!.transicionSalida, { tipo: 'coincidencia_de_forma', forma: 'el círculo del plato' });
    assert.equal(r.encargo.planos[3]!.transicionSalida, undefined);
    assert.deepEqual(r.encargo.sonido, []);
  });

  it('rechaza lo que el servidor rechazaría: suma distinta, duración fuera de 12–15, forma vacía, fundido y último plano', () => {
    const mal = encargoDelFormulario(encargo({ duracionFinalS: '20', planos: [plano({ duracionS: '5', transicion: 'fundido' }), plano({ duracionS: '5', transicion: 'coincidencia_de_forma', forma: ' ' }), plano({ duracionS: '' })] }), ['a']);
    assert.equal(mal.ok, false);
    if (mal.ok) return;
    const t = mal.errores.join('\n');
    assert.match(t, /entre 12 y 15 s/);
    assert.match(t, /Plano 1: el fundido aún no se monta/);
    assert.match(t, /Plano 2: indica qué forma se conserva/);
    assert.match(t, /Plano 3: la duración va de 0,5 a 45 s/);
    assert.match(t, /deben coincidir/);
  });

  it('la suma admite un fotograma de tolerancia y avisa de lo que falta o sobra', () => {
    assert.equal(resumenDeSuma(encargo()).cuadra, true);
    const corto = resumenDeSuma(encargo({ planos: [plano({ duracionS: '10' })] }));
    assert.equal(corto.cuadra, false);
    assert.equal(corto.diferenciaS, 4);
    assert.equal(resumenDeSuma({ duracionFinalS: '14', planos: [plano({ duracionS: '14.03' })] }).cuadra, true);
  });

  it('reparte por igual en fotogramas y el último absorbe el redondeo', () => {
    assert.deepEqual(repartirPorIgual(14, 4), ['3.48', '3.48', '3.48', '3.56']);
    const partes = repartirPorIgual(14, 3).map(Number);
    assert.equal(Math.round(partes.reduce((a, b) => a + b, 0) * 25), 350);
  });

  it('sonido: la pista exige licencia y uso comercial sí; los tramos no se solapan ni pasan de la duración', () => {
    const base = { pistas: [{ ruta: '/datos/subidas/Foley 15s.wav', licencia: 'propia', usoComercial: 'si' as const }] };
    const ok = encargoDelFormulario(encargo({ ...base, sonido: [{ pista: 0, desdeS: '0', hastaS: '7', descripcion: 'brasa', gananciaDb: '-6' }, { pista: 0, desdeS: '7', hastaS: '14', descripcion: '', gananciaDb: '' }] }), ['a']);
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.deepEqual(ok.pistas, [{ pistaId: 'foley-15s', ruta: '/datos/subidas/Foley 15s.wav', licencia: 'propia', usoComercial: 'si' }]);
    assert.deepEqual(ok.encargo.sonido[0], { desdeS: 0, hastaS: 7, pistaId: 'foley-15s', descripcion: 'brasa', gananciaDb: -6 });
    const solapa = encargoDelFormulario(encargo({ ...base, sonido: [{ pista: 0, desdeS: '0', hastaS: '8', descripcion: '', gananciaDb: '' }, { pista: 0, desdeS: '7', hastaS: '16', descripcion: '', gananciaDb: '' }] }), ['a']);
    assert.equal(solapa.ok, false);
    if (!solapa.ok) { assert.match(solapa.errores.join('\n'), /se solapa/); assert.match(solapa.errores.join('\n'), /después de la duración final/); }
    const sinUso = encargoDelFormulario(encargo({ pistas: [{ ruta: '/x/p.wav', licencia: '', usoComercial: '' }] }), ['a']);
    assert.equal(sinUso.ok, false);
    assert.deepEqual(idsDePistas([{ ruta: 'a/Pista.wav' }, { ruta: 'b/pista.mp3' }]), ['pista', 'pista-2']);
  });

  it('tipografía: familia y archivo del catálogo, peso y color #RRGGBB', () => {
    const ok = encargoDelFormulario(encargo({ tipografia: { familia: 'Bodoni Moda', archivo: 'BodoniModa.ttf', peso: '600', color: '#F5E8D2' } }), ['a']);
    assert.equal(ok.ok && ok.encargo.tipografia?.peso, 600);
    assert.deepEqual(ok.ok && ok.encargo.tipografia, { familia: 'Bodoni Moda', archivo: 'BodoniModa.ttf', peso: 600, color: '#F5E8D2' });
    const mal = encargoDelFormulario(encargo({ tipografia: { familia: 'X', archivo: 'x.ttf', peso: '', color: 'marfil' } }), ['a']);
    assert.equal(mal.ok, false);
  });
});

describe('SOCI-58 · la comanda del formulario', () => {
  it('sin encargo la comanda es la de siempre: ni `encargo` ni `pistas`', () => {
    const r = comandaDelFormulario(formulario());
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal('encargo' in r.comanda, false);
    assert.equal('pistas' in r.comanda.mezcla, false);
  });

  it('con encargo viaja `encargo` con el platoId de la comanda y `mezcla.pistas` con las pistas de los tramos', () => {
    const e = encargo({ pistas: [{ ruta: '/d/p.wav', licencia: 'propia', usoComercial: 'si' }], sonido: [{ pista: 0, desdeS: '0', hastaS: '14', descripcion: '', gananciaDb: '' }] });
    const r = comandaDelFormulario(formulario(e));
    assert.equal(r.ok, true);
    if (!r.ok) return;
    assert.equal(r.comanda.encargo?.planos[0]?.platoId, r.comanda.platos[0]?.platoId);
    assert.deepEqual(r.comanda.mezcla.pistas?.map((p) => p.pistaId), ['p']);
    assert.equal(r.comanda.encargo?.sonido[0]?.pistaId, 'p');
  });

  it('los errores del encargo se suman a los del formulario', () => {
    const r = comandaDelFormulario({ ...formulario(encargo({ duracionFinalS: '3' })), nota: '' });
    assert.equal(r.ok, false);
    if (!r.ok) { assert.ok(r.errores.some((x) => /nota/i.test(x))); assert.ok(r.errores.some((x) => /entre 12 y 15/.test(x))); }
  });
});

describe('SOCI-58 · conformidad y estimación', () => {
  const conf = (estado: ConformidadWeb['estado'], forma = true): ConformidadWeb => ({
    estado, sonido: { cubiertoS: 9, huecos: [{ desdeS: 9, hastaS: 14 }] }, tipografia: { pedida: null, aplicada: null },
    planos: [{ planoId: 'p1', estado: 'cumple', pedido: { duracionS: 3.5, medio: 'video', camara: { tamano: 'a', angulo: 'b', movimiento: 'c' }, transicion: forma ? { tipo: 'coincidencia_de_forma', duracionFrames: 0, forma: 'círculo' } : null }, plan: null }],
  });

  it('la coincidencia de forma nunca se rotula como «cumple»', () => {
    assert.equal(ETIQUETA_DE_CONFORMIDAD.declarada_sin_medir, 'Declarada, sin medir');
    assert.notEqual(ETIQUETA_DE_CONFORMIDAD.declarada_sin_medir, ETIQUETA_DE_CONFORMIDAD.cumple);
    assert.equal(pideCoincidenciaDeForma(conf('declarada_sin_medir')), true);
    assert.equal(pideCoincidenciaDeForma(conf('cumple', false)), false);
  });

  it('textos de transición y de sonido', () => {
    assert.equal(textoDeTransicion({ tipo: 'coincidencia_de_forma', duracionFrames: 0, forma: 'círculo' }), 'Coincidencia de forma · «círculo»');
    assert.equal(textoDeTransicion({ tipo: 'fundido', duracionFrames: 8 }), 'Fundido (8 f)');
    assert.equal(textoDeTransicion(null), 'Sin transición');
    assert.equal(textoDeSonido({ cubiertoS: 9, huecos: [{ desdeS: 9, hastaS: 14 }] }, 14), 'Cubierto 9 de 14 s. Sin sonido: 9–14 s.');
    assert.equal(textoDeSonido({ cubiertoS: 14, huecos: [] }, 14), 'Cubierto 14 de 14 s.');
  });

  it('la nota del estimado entiende `planos` como número (SOCI-56) y como lista por planos (SOCI-58)', () => {
    assert.equal(notaDelEstimado({ totalUsd: 1, planos: 3 }), 'Para 3 planos.');
    assert.equal(notaDelEstimado({ totalUsd: 1, planos: [{ planoId: 'p1', segundos: 4, usd: 0.4 }], nota: 'Tarifa de prueba.' }), 'Para 1 plano. Tarifa de prueba.');
  });

  it('las familias con el mismo nombre se distinguen en el selector (cursiva o archivo)', () => {
    const todas = [
      { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa[opsz,wght].ttf', clasificacion: ['didona'] },
      { familia: 'Bodoni Moda', archivo: 'bodoni-moda/BodoniModa-Italic[opsz,wght].ttf', clasificacion: ['italica'] },
      { familia: 'Lato', archivo: 'lato/Lato-Regular.ttf', clasificacion: [] },
      { familia: 'Lato', archivo: 'lato/Lato-Bold.ttf', clasificacion: [] },
      { familia: 'Archivo', archivo: 'archivo/Archivo.ttf', clasificacion: [] },
    ];
    assert.deepEqual(todas.map((x) => etiquetaDeFamilia(x, todas)), ['Bodoni Moda', 'Bodoni Moda (cursiva)', 'Lato (Lato-Regular)', 'Lato (Lato-Bold)', 'Archivo']);
  });
});
