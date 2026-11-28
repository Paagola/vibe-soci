import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import { crearDirectorCreativoReel } from '../src/aplicacion/reel/directorCreativo.js';
import { ModelRouter, PresupuestoDeModelos, type EventoDeModelo } from '../src/aplicacion/reel/modelRouter.js';
import { leerConfig } from '../src/config.js';
import { crearContenedor } from '../src/contenedor.js';
import { Marca } from '../src/dominio/modelos.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { perfilDesdeMarca } from '../src/dominio/marca/perfil.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/index.js';
import { MODELOS_GEMINI_REEL } from '../src/dominio/reel/tarifasGemini.js';
import type { EntradaDireccionReel } from '../src/puertos/DirectorCreativo.js';

const referencia = AnalisisDeReferencia.parse(JSON.parse(readFileSync(
  new URL('../diseno/reel/piloto-cocteles/referencia/analisis.json', import.meta.url), 'utf8',
)));
const elementos = [{ nombre: 'rodaja de naranja', estado: 'cortada', recuento: 1, origen: 'NOTA' as const }];
const conceptos = { conceptos: [
  { id: 'gesto', titular: 'Guarnición', gancho: 'Mira el gesto', mecanismo: 'demostracion',
    prueba: 'La mano deposita la rodaja', escaletaResumida: ['Preparación', 'Contacto'], fuenteInventario: ['rodaja de naranja'] },
  { id: 'cambio', titular: 'Dos encuadres', gancho: 'El antes y el después', mecanismo: 'contraste',
    prueba: 'El vaso se ve en dos estados', escaletaResumida: ['Vaso', 'Vaso con rodaja'], fuenteInventario: ['rodaja de naranja'] },
  { id: 'capa', titular: 'Tras la mano', gancho: 'El texto aparece al pasar', mecanismo: 'revelacion',
    prueba: 'La mano destapa el nombre', escaletaResumida: ['Texto oculto', 'Texto visible'], fuenteInventario: ['rodaja de naranja'] },
] };
const catalogo = new CatalogoTipografico('recursos/tipografias');

function preparar(opciones: { economico?: boolean; salida?: unknown; borrador?: unknown; tope?: number } = {}) {
  const respuestas = [{ salida: opciones.salida ?? conceptos }, { salida: opciones.borrador ?? crearBorrador() }];
  const neon = new ProveedorModeloSimulado(MODELOS_GEMINI_REEL.neon, respuestas);
  const hydrogen = new ProveedorModeloSimulado(MODELOS_GEMINI_REEL.hydrogen, respuestas);
  const argon = new ProveedorModeloSimulado(MODELOS_GEMINI_REEL.argon, []);
  const eventos: EventoDeModelo[] = [];
  const entrada: EntradaDireccionReel = {
    reelId: 'cocteles', revisionHash: 'a'.repeat(64), privacidad: 'sintetico',
    brief: { nota: 'Rodaja de naranja para los cócteles', marca: Marca.parse({
      slug: 'piloto', nombre: 'Piloto', ciudad: 'Madrid', tonos: ['editorial'],
    }) },
    referencia, inventario: { estado: 'CONFIRMADO', elementos, huella: huellaDelInventario(elementos),
      confirmadoEn: '2026-11-28', confirmadoPor: { via: 'terminal' } },
    presupuesto: new PresupuestoDeModelos(opciones.tope ?? 1, 0, evento => eventos.push(evento)), economico: opciones.economico,
  };
  const director = crearDirectorCreativoReel({
    router: new ModelRouter({ neon, hydrogen, argon }, { facturacion: true, ahora: () => new Date('2026-11-28') }),
    catalogo, recetas: [],
  });
  return { entrada, director, neon, hydrogen, eventos };
}

function crearBorrador() {
  const planos = referencia.tramos.flatMap((tramo, i) => (i === 0 ? tramo.porBanda : tramo.porBanda.slice(0, 1))
    .map((banda, j) => ({
      tramoId: tramo.id, bandaId: banda.bandaId, inicioFrame: Math.round(tramo.tIn * referencia.fuente.fps),
      elementos: ['rodaja de naranja'],
      contrato: {
        shotId: `plano-${i + 1}-${j + 1}`, storyFunction: 'Mostrar el gesto',
        duration: { fps: referencia.fuente.fps, targetFrames: Math.round((tramo.tOut - tramo.tIn) * referencia.fuente.fps) },
        sourceAssets: [tramo.fotogramas[0].rutaLocal], subjectIdentity: 'coctel', initialState: 'Vaso preparado',
        action: banda.queHaceElSujeto.verbo, finalState: 'Encuadre despejado',
        camera: { size: 'primer plano', angle: 'lateral', movement: 'fija' },
        continuity: [], textSafeArea: 'Zona central de su banda', exclusions: [],
        acceptanceCriteria: ['La trayectoria se lee completa'], medio: 'video',
        movimientoSujeto: { direccion: banda.queHaceElSujeto.direccion, contacto: 'Gesto de la mano',
          salidaCompleta: banda.queHaceElSujeto.saleDeCuadro, prohibiciones: ['Evitar saltos'] },
        capas: { fondo: 'fondo', texto: i === 0 ? [`rotulo-${j}`] : [],
          sujeto: i === 0 ? { assetRef: 'mano', mascaraRef: 'mascara-mano' } : null },
      },
    })));
  return {
    planos,
    rotulos: referencia.tipografia.map((m, i) => ({
      id: `rotulo-${i}`, texto: m.texto, medida: i,
    })),
    desviaciones: [] as Array<{ tipo: string; tramoId?: string; shotId?: string; rotuloId?: string; motivo: string }>,
    riesgo: { shotId: 'plano-2-1', motivo: 'Contacto entre pinzas, guarnición y copa' },
  };
}

async function planificar(s: ReturnType<typeof preparar>) {
  const lote = await s.director.proponerConceptos(s.entrada);
  return s.director.planificar(s.entrada, lote, {
    conceptoId: 'gesto', revisionHash: s.entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'terminal',
  });
}

test('rechaza cambiar titulares y ganchos sin cambiar el mecanismo', async () => {
  const s = preparar({ salida: { conceptos: conceptos.conceptos.map(c => ({ ...c, mecanismo: 'demostracion' })) } });
  await assert.rejects(() => s.director.proponerConceptos(s.entrada), /mecanismo/i);
});

test('rechaza una fuente de inventario ajena al encargo', async () => {
  const s = preparar({ salida: { conceptos: conceptos.conceptos.map(c => ({ ...c, fuenteInventario: ['aceituna'] })) } });
  await assert.rejects(() => s.director.proponerConceptos(s.entrada), /inventario/i);
});

test('el paso B exige una elección humana de la revisión vigente', async () => {
  const s = preparar();
  const lote = await s.director.proponerConceptos(s.entrada);
  assert.equal(lote.siguientePaso, 'parada_humana');
  await assert.rejects(() => s.director.planificar(s.entrada, lote, { conceptoId: 'ajeno',
    revisionHash: s.entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'terminal' }), /concepto/i);
  await assert.rejects(() => s.director.planificar(s.entrada, lote, { conceptoId: 'gesto',
    revisionHash: 'b'.repeat(64), huellaDelLote: lote.huellaDelLote, via: 'terminal' }), /revisi[oó]n/i);
  assert.equal(s.neon.llamadas.length, 1);
});

test('cócteles rechaza zoom sobre foto en el tramo 2 sin desviación y lo admite si figura en el plano', async () => {
  const borrador = crearBorrador();
  const plano = borrador.planos.find(p => p.tramoId === 'elaboracion')!;
  plano.contrato.medio = 'foto';
  plano.contrato.camera.movement = 'zoom sobre foto';
  borrador.riesgo.shotId = 'plano-3-1';
  await assert.rejects(() => planificar(preparar({ borrador })), /elaboracion.*v[ií]deo/i);
  plano.contrato.medio = 'video';
  await assert.rejects(() => planificar(preparar({ borrador })), /elaboracion.*v[ií]deo/i);
  plano.contrato.camera.movement = 'fija';
  plano.contrato.initialState = 'Zoom sobre imagen fija';
  await assert.rejects(() => planificar(preparar({ borrador })), /elaboracion.*v[ií]deo/i);
  plano.contrato.initialState = 'Foto fija con zoom digital';
  await assert.rejects(() => planificar(preparar({ borrador })), /elaboracion.*v[ií]deo/i);
  plano.contrato.initialState = 'Vaso preparado';
  plano.contrato.camera.movement = 'Gesto real, sin zoom sobre foto';
  await assert.doesNotReject(() => planificar(preparar({ borrador })));
  plano.contrato.medio = 'foto';
  borrador.desviaciones.push({ tipo: 'medio', shotId: plano.contrato.shotId, motivo: 'El cliente aprobó una fotografía' });
  const plan = await planificar(preparar({ borrador }));
  assert.equal(plan.planos.find(p => p.tramoId === 'elaboracion')!.prompts.movimiento, undefined);
});

test('rechaza una desviación tipográfica sin anotarla para su rótulo', async () => {
  const borrador = crearBorrador();
  const [rotulo, ...otros] = borrador.rotulos;
  const spec = { familia: 'Montserrat', archivo: 'montserrat/Montserrat[wght].ttf', peso: 700, cuerpoPx: 45,
    posicionPorBanda: [{ bandaId: 'superior', x: 94, lineaDeBase: 289 }], color: '#FFFFFF',
    aparicion: { tipo: 'al_paso_de', sujeto: referencia.tipografia[0]!.apareceAlPasoDe }, salida: { tipo: 'corte' } };
  const salida = { ...borrador, rotulos: [{ ...rotulo, spec }, ...otros] };
  await assert.rejects(() => planificar(preparar({ borrador: salida })), /tipograf[ií]a/i);
  await assert.doesNotReject(() => planificar(preparar({ borrador: { ...salida, desviaciones: [
    { tipo: 'tipografia', rotuloId: rotulo!.id, motivo: 'Se pidió más cuerpo y peso' },
  ] } })));
});

test('rechaza una tipografía contraria a la fuente de rótulos del perfil de marca', async () => {
  const s = preparar();
  const perfil = perfilDesdeMarca(s.entrada.brief.marca, 'marca.json');
  perfil.constantes.tipografias = { valor: [{ rol: 'ROTULO', descripcion: 'Roboto', fuente: 'roboto' }],
    fuente: 'DOCUMENTO', referencia: 'perfil.json', confirmado: true };
  s.entrada.brief.perfil = perfil;
  await assert.rejects(() => planificar(s), /tipograf[ií]a.*marca/i);
});

test('rechaza rótulos al paso de un sujeto si falta la máscara', async () => {
  const borrador = crearBorrador();
  borrador.planos[0]!.contrato.capas.sujeto = null;
  await assert.rejects(() => planificar(preparar({ borrador })), /capas.*m[aá]scara/i);
});

test('rechaza tramos sin plano y sin desviación', async () => {
  const borrador = crearBorrador();
  borrador.planos = borrador.planos.filter(p => p.tramoId !== 'servicio');
  await assert.rejects(() => planificar(preparar({ borrador })), /servicio.*desviaci[oó]n/i);
});

test('rechaza un rótulo con una afirmación que no consta en el brief', async () => {
  const borrador = crearBorrador();
  borrador.rotulos[0]!.texto = 'Guarnición 45 €';
  await assert.rejects(() => planificar(preparar({ borrador })), /precio/i);
});

test('cócteles aprueba el gesto de guarnición en vídeo y señala el plano de control de 4 segundos', async () => {
  const s = preparar();
  const plan = await planificar(s);
  const toma = plan.planos.find(p => p.tramoId === 'elaboracion')!;
  assert.equal(toma.contrato.medio, 'video');
  assert.match(toma.contrato.action, /rodaja/);
  assert.equal(plan.riesgo.shotId, toma.contrato.shotId);
  assert.equal(plan.riesgo.duracionSegundos, 4);
  assert.deepEqual(plan.rotulos.map(r => [r.spec.familia, r.spec.peso, r.spec.cuerpoPx]),
    Array(3).fill(['Montserrat', 400, 30]));
  assert.match(toma.prompts.fotograma, /rodaja de naranja/);
  assert.match(toma.prompts.movimiento ?? '', /Deposita la rodaja/);
  assert.match(toma.pautaDeLuz.pauta, /Balance de blancos neutro/);
  assert.equal(s.neon.llamadas.length, 2);
  assert.ok(s.neon.llamadas.every(llamada => llamada.tarea.modelPolicy.preferred === 'neon'));
  assert.match(JSON.stringify(s.neon.llamadas[0]!.contexto.datos), /direccion-reel/);
});

test('el modo económico usa Hydrogen mediante el router para ambos pasos', async () => {
  const s = preparar({ economico: true });
  await planificar(s);
  assert.equal(s.hydrogen.llamadas.length, 2);
  assert.equal(s.neon.llamadas.length, 0);
  assert.equal(s.eventos.filter(e => e.tipo === 'modo_economico').length, 2);
});

test('el presupuesto disponible activa Hydrogen aunque la política solicite Neon', async () => {
  const s = preparar({ tope: 0.035 });
  await s.director.proponerConceptos(s.entrada);
  assert.equal(s.neon.llamadas.length, 0);
  assert.equal(s.hydrogen.llamadas[0]?.tarea.modelPolicy.preferred, 'neon');
  assert.equal(s.eventos.at(0)?.tipo, 'modo_economico');
});

test('rechaza cambiar el contexto entre el lote y la elección aun con la misma revisión', async () => {
  const s = preparar();
  const lote = await s.director.proponerConceptos(s.entrada);
  s.entrada.brief.nota += ' y otra indicación';
  await assert.rejects(() => s.director.planificar(s.entrada, lote, { conceptoId: 'gesto',
    revisionHash: s.entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'web' }), /revisi[oó]n/i);
  assert.equal(s.neon.llamadas.length, 1);
});

test('el contenedor ofrece la dirección temporal a través del DirectorCreativo existente', () => {
  const dependencias = crearContenedor(leerConfig({ GEMINI_API_KEY: 'clave-de-prueba' }), { simular: false, avisar() {} });
  const director = dependencias.director();
  assert.ok(director.reel);
  assert.equal(director.reel, director.reel);
});

test('el plan conserva la revisión de la elección, la evidencia y la luz de ventana', async () => {
  const s = preparar();
  s.entrada.referencia = structuredClone(referencia);
  s.entrada.referencia.tramos[1]!.porBanda[0]!.ficha.lecturaFotografica.luz =
    'Ventana lateral, con penumbra hacia la derecha y un reflejo amplio a la izquierda.';
  const plan = await planificar(s);
  assert.equal(plan.revisionHash, s.entrada.revisionHash);
  const toma = plan.planos.find(p => p.tramoId === 'elaboracion')!;
  assert.equal(toma.contrato.lighting.modo, 'NATURAL');
  assert.match(toma.pautaDeLuz.lectura, /Ventana lateral/);
});

test('el Director rechaza un concepto modificado después de la parada humana', async () => {
  const s = preparar();
  const lote = await s.director.proponerConceptos(s.entrada);
  lote.conceptos[0].titular = 'Otra propuesta';
  await assert.rejects(() => s.director.planificar(s.entrada, lote, {
    conceptoId: 'gesto', revisionHash: s.entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'web',
  }), /lote/i);
  assert.equal(s.neon.llamadas.length, 1);
});

test('un eje wght incompatible con peso jamás altera la tipografía medida', async () => {
  const borrador = crearBorrador();
  const [rotulo, ...otros] = borrador.rotulos;
  const m = referencia.tipografia[0]!;
  const spec = { ...m.fuenteCandidata, ejes: { wght: 900 }, errorDeAnchoPct: undefined,
    posicionPorBanda: [{ bandaId: m.bandaId, x: m.xInicio, lineaDeBase: m.lineaDeBase }], color: m.color,
    aparicion: { tipo: 'al_paso_de', sujeto: m.apareceAlPasoDe }, salida: { tipo: 'corte' } };
  const { errorDeAnchoPct: _, ...incompatible } = spec;
  await assert.rejects(() => planificar(preparar({ borrador: {
    ...borrador, rotulos: [{ ...rotulo, spec: incompatible }, ...otros],
  } })), /peso.*wght/i);
});

test('un archivo tipográfico histórico requiere una desviación antes de resolver su sustituto', async () => {
  const borrador = crearBorrador();
  const s = preparar({ borrador });
  s.entrada.referencia = structuredClone(referencia);
  s.entrada.referencia.tipografia[0]!.fuenteCandidata.archivo = 'anterior/Montserrat.ttf';
  await assert.rejects(() => planificar(s), /tipograf[ií]a.*desviaci[oó]n/i);
  borrador.desviaciones.push({ tipo: 'tipografia', rotuloId: 'rotulo-0', motivo: 'La ruta de la fuente cambió' });
  const conDesviacion = preparar({ borrador });
  conDesviacion.entrada.referencia = s.entrada.referencia;
  const resultado = await planificar(conDesviacion);
  assert.equal(resultado.rotulos[0]?.spec.archivo, referencia.tipografia[0]?.fuenteCandidata.archivo);
});
