import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SkillResolver } from '../src/aplicacion/reel/skillResolver.js';
import { test } from 'node:test';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import { crearDirectorCreativoReel } from '../src/aplicacion/reel/directorCreativo.js';
import { encadenarTomasCompactas } from '../src/aplicacion/reel/planDeDireccion.js';
import { motivosDeFaseA } from '../src/dominio/reel/modelosDeVideo.js';
import { estimarGastoDeComanda } from '../src/aplicacion/productor/piezasDeComandaReel.js';
import { ModelRouter, PresupuestoDeModelos, type EventoDeModelo } from '../src/aplicacion/reel/modelRouter.js';
import { leerConfig } from '../src/config.js';
import { crearContenedor } from '../src/contenedor.js';
import { Marca } from '../src/dominio/modelos.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { perfilDesdeMarca } from '../src/dominio/marca/perfil.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/index.js';
import { admiteFoto } from '../src/dominio/reel/pautaDeTomas.js';
import { MODELOS_GEMINI_REEL } from '../src/dominio/reel/tarifasGemini.js';
import type { EntradaDireccionReel } from '../src/puertos/DirectorCreativo.js';

const referencia = AnalisisDeReferencia.parse(JSON.parse(readFileSync(
  new URL('../diseno/reel/piloto-cocteles/referencia/analisis.json', import.meta.url), 'utf8',
)));

test('los cortes rápidos limitan los brutos y una acción en el sitio sigue requiriendo vídeo', () => {
  const tramo = referencia.tramos[0]!;
  const banda = {
    ...tramo.porBanda[0]!,
    queHaceElSujeto: { verbo: 'reposar', direccion: 'sin_desplazamiento' as const, saleDeCuadro: false },
    queHaceElTexto: { estado: 'ausente' as const, como: 'Sin rótulo' },
  };
  assert.ok(admiteFoto(banda));
  assert.ok(!admiteFoto({ ...banda, queHaceElSujeto: { ...banda.queHaceElSujeto, verbo: 'verter' } }));
  assert.ok(!admiteFoto({ ...banda, queHaceElSujeto: { ...banda.queHaceElSujeto, direccion: 'arriba' } }));
  const rapida = {
    ...referencia, fuente: { ...referencia.fuente, duracion: 14 },
    tramos: Array.from({ length: 28 }, (_, i) => ({ ...tramo, tIn: i / 2, tOut: (i + 1) / 2 })),
  };
  const gasto = estimarGastoDeComanda(rapida, 4);
  assert.equal(gasto.fotogramas, 4);
  assert.equal(gasto.segundosTanda, 6);
  assert.equal(gasto.totalUsd, 5.5284);
  // SOCI-60: sin encargo la estimación sale de la referencia y no de los platos; la nota lo dice y no hay `planos`.
  assert.equal(gasto.planos, undefined);
  assert.equal(gasto.tipo, 'maximo');
  assert.match(gasto.nota ?? '', /Máximo previsto, no una estimación/);
  assert.match(gasto.nota ?? '', /no de los platos ni del plan, y no se afina/);
});

test('el carril compacto ajusta las fotos a la duración total y conserva los fotogramas del gesto', () => {
  const [base] = crearBorrador().planos;
  assert.ok(base);
  const foto = { ...base, contrato: { ...base.contrato, medio: 'foto' as const, duration: { fps: 25, targetFrames: 12 } } };
  const video = { ...base, contrato: { ...base.contrato, medio: 'video' as const, duration: { fps: 25, targetFrames: 75 } } };
  const plan = encadenarTomasCompactas([foto, video, foto], 6);
  assert.deepEqual(plan.map(p => [p.inicioFrame, p.contrato.duration.targetFrames]), [[0, 38], [38, 75], [113, 37]]);
});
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

function preparar(opciones: { economico?: boolean; salida?: unknown; borrador?: ReturnType<typeof crearBorrador>; tope?: number; intentosPlanos?: ReturnType<typeof crearBorrador>[]; intentosEscaleta?: ReturnType<typeof crearBorrador>[]; skillResolver?: SkillResolver; modo?: EntradaDireccionReel['modo'] } = {}) {
  const borrador = opciones.borrador ?? crearBorrador();
  const respuestas = [
    { tarea: 'director:conceptos', salida: opciones.salida ?? conceptos, veces: 2 },
    ...(opciones.intentosEscaleta ?? [borrador, borrador]).map(intento => ({
      tarea: 'director:escaleta', salida: comoEscaleta(intento),
    })),
    ...(opciones.intentosPlanos ?? [borrador, borrador]).map(intento => ({
      tarea: 'director:planos', salida: comoFotografia(intento),
    })),
  ];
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
    presupuesto: new PresupuestoDeModelos(opciones.tope ?? 1, 0, evento => eventos.push(evento)), economico: opciones.economico, modo: opciones.modo,
  };
  const director = crearDirectorCreativoReel({
    router: new ModelRouter({ neon, hydrogen, argon }, { facturacion: true, ahora: () => new Date('2026-11-28') }),
    catalogo, recetas: [], skillResolver: opciones.skillResolver,
  });
  return { entrada, director, neon, hydrogen, eventos };
}

function crearBorrador() {
  const planos = referencia.tramos.flatMap((tramo, i) => tramo.porBanda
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
    })) as Array<{ id: string; texto: string; medida: number; spec?: unknown }>,
    desviaciones: [] as Array<{ tipo: string; tramoId?: string; bandaId?: string; medida?: number; shotId?: string; rotuloId?: string; motivo: string }>,
    riesgo: { shotId: 'plano-2-1', motivo: 'Contacto entre pinzas, guarnición y copa' },
  };
}

function comoEscaleta(borrador: ReturnType<typeof crearBorrador>) {
  return {
    ...borrador,
    planos: borrador.planos.map(({ contrato, ...plano }) => ({
      ...plano, shotId: contrato.shotId, medio: contrato.medio,
      storyFunction: contrato.storyFunction, rotulosNuevos: [],
    })),
    rotulos: borrador.rotulos.map(({ spec: _, ...rotulo }) => rotulo),
  };
}

function comoFotografia(borrador: ReturnType<typeof crearBorrador>) {
  return {
    contratos: borrador.planos.map(({ contrato: { medio: _, storyFunction: __, capas: { texto: ___, ...capas }, ...resto } }) => ({
      ...resto, capas,
    })),
    tipografias: borrador.rotulos.flatMap(r => r.spec ? [{ id: r.id, spec: r.spec }] : []),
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
  assert.equal(s.hydrogen.llamadas.length, 1);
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
  const salida = { ...borrador, rotulos: [{ ...rotulo!, spec }, ...otros] };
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
  assert.equal(s.hydrogen.llamadas.length, 3);
  assert.ok(s.hydrogen.llamadas.every(llamada => llamada.tarea.modelPolicy.preferred === 'hydrogen'));
  assert.deepEqual(s.hydrogen.llamadas.map(l => l.tarea.agentRole), ['strategist', 'strategist', 'photo_art_director']);
});

test('el modo económico usa Hydrogen mediante el router para los tres encargos', async () => {
  const s = preparar({ economico: true });
  await planificar(s);
  assert.equal(s.hydrogen.llamadas.length, 3);
  assert.equal(s.neon.llamadas.length, 0);
  assert.equal(s.eventos.filter(e => e.tipo === 'modo_economico').length, 3);
});

test('la estrategia usa Hydrogen con el presupuesto de su perfil de generación', async () => {
  const s = preparar({ tope: 0.20 });
  await s.director.proponerConceptos(s.entrada);
  assert.equal(s.neon.llamadas.length, 0);
  assert.equal(s.hydrogen.llamadas[0]?.tarea.modelPolicy.preferred, 'hydrogen');
  assert.equal(s.eventos.at(0)?.tipo, 'llamada_modelo');
});

test('rechaza cambiar el contexto entre el lote y la elección aun con la misma revisión', async () => {
  const s = preparar();
  const lote = await s.director.proponerConceptos(s.entrada);
  s.entrada.brief.nota += ' y otra indicación';
  await assert.rejects(() => s.director.planificar(s.entrada, lote, { conceptoId: 'gesto',
    revisionHash: s.entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'web' }), /revisi[oó]n/i);
  assert.equal(s.hydrogen.llamadas.length, 1);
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
  assert.equal(s.hydrogen.llamadas.length, 1);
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
    ...borrador, rotulos: [{ ...rotulo!, spec: incompatible }, ...otros],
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

test('precompila vídeo y máscara del arrastre por banda a partir de la medición real', async () => {
  const { precompilarDireccion } = await import('../src/aplicacion/reel/obligacionesDeDireccion.js');
  const celdas = precompilarDireccion(preparar().entrada).celdas;
  assert.deepEqual(celdas.filter(c => c.tramoId === 'arrastre').map(c => [c.bandaId, c.medio, c.rotulosAlPaso]), [
    ['superior', 'video', [0]], ['central', 'video', [1]], ['inferior', 'video', [2]],
  ]);
  assert.ok(celdas.filter(c => c.tramoId !== 'arrastre').every(c => !c.rotulosAlPaso.length));
});

test('reconstruye el fallo de cócteles y repara máscara y activo en Hydrogen 2', async () => {
  const malo = crearBorrador();
  malo.planos[0]!.contrato.capas.sujeto = null;
  malo.planos[0]!.contrato.sourceAssets = ['b-roll-inventado.mp4'];
  const s = preparar({ economico: true, intentosPlanos: [malo, crearBorrador()] });
  const plan = await planificar(s);
  const reparacion = s.hydrogen.llamadas.at(-1)?.contexto.revision;
  assert.equal(reparacion?.codigo, 'validacion');
  assert.match(reparacion?.error ?? '', /arrastre\/superior · plano-1-1\.capas\.sujeto\.mascaraRef.*capas y máscara/);
  assert.match(reparacion?.error ?? '', /arrastre\/superior · plano-1-1\.sourceAssets\[0\].*b-roll-inventado/);
  assert.equal(plan.planos.length, 9);
  assert.deepEqual(plan.planos[0]?.contrato.capas.texto, ['rotulo-0']);
  assert.ok(plan.planos[0]?.contrato.capas.sujeto?.mascaraRef);
  const elaboracion = plan.planos.find(p => p.tramoId === 'elaboracion' && p.bandaId === 'superior');
  assert.deepEqual(elaboracion?.contrato.capas.texto, ['rotulo-0']);
  assert.equal(elaboracion?.contrato.capas.sujeto, null);
});

test('una desviación de aparición se aplica solo al rótulo y celda declarados', async () => {
  const borrador = crearBorrador();
  borrador.planos[0]!.contrato.capas.sujeto = null;
  borrador.desviaciones.push({
    tipo: 'aparicion_rotulo', medida: 0, tramoId: 'arrastre', bandaId: 'superior', motivo: 'Rótulo directo en la primera banda',
  });
  const plan = await planificar(preparar({ borrador }));
  assert.deepEqual(plan.planos[0]?.rotulosAlPaso, []);
  assert.deepEqual(plan.planos[1]?.rotulosAlPaso, ['rotulo-1']);
  borrador.planos[1]!.contrato.capas.sujeto = null;
  await assert.rejects(() => planificar(preparar({ borrador })), /arrastre\/central.*mascaraRef/);
});

test('una petición de revisión de gancho exige respuesta humana en la elección', async () => {
  const peticion = { tipo: 'revision_creativa', objetivo: 'Confirmar el gesto inicial', artefactoRef: 'gesto' };
  const s = preparar({ salida: { ...conceptos, peticionesAlProductor: [peticion] } });
  const lote = await s.director.proponerConceptos(s.entrada);
  assert.deepEqual(lote.peticionesAlProductor, [peticion]);
  const eleccion = { conceptoId: 'gesto', revisionHash: s.entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'terminal' as const };
  await assert.rejects(s.director.planificar(s.entrada, lote, eleccion), /respuesta humana/);
  assert.equal(s.hydrogen.llamadas.length, 1);
  await s.director.planificar(s.entrada, lote, {
    ...eleccion, respuestasAlProductor: [{ peticion: 0, respuesta: 'Mantener el gesto inicial' }],
  });
  assert.match(JSON.stringify(s.hydrogen.llamadas[1]?.contexto.datos), /Mantener el gesto inicial/);
});

test('las skills aprobadas se cargan por rol, encargo y licencia comercial', async () => {
  const raiz = fileURLToPath(new URL('../recursos/reel/skills/', import.meta.url));
  const indice = JSON.parse(readFileSync(new URL('../recursos/reel/skills/indice.json', import.meta.url), 'utf8')) as
    Array<{ rol: string; id: string; medicion?: { sin: number; con: number }; estado: string }>;
  const conAprobacion = indice.map(skill => ['strategist', 'photo_art_director'].includes(skill.rol) ? {
    ...skill, estado: 'aprobada', medicion: { ...skill.medicion, sin: 2, con: 10 },
  } : skill);
  const resolver = new SkillResolver({ raiz, indice: conAprobacion });
  const casos = [
    { skillResolver: resolver, modo: 'comercial' as const, foto: ['contrato-de-plano'] },
    { skillResolver: resolver, modo: 'investigacion' as const, foto: ['contrato-de-plano', 'continuidad-y-realismo'] },
    { skillResolver: new SkillResolver(), modo: 'comercial' as const, foto: [], pendientes: true },
  ];
  for (const caso of casos) {
    const s = preparar(caso);
    await planificar(s);
    const idsPorEncargo = s.hydrogen.llamadas.map(llamada =>
      (llamada.contexto.datos as { skills: { id: string }[] }).skills.map(skill => skill.id));
    assert.deepEqual(idsPorEncargo, caso.pendientes ? [[], [], []] : [
      ['conceptos-y-escaleta', 'interrogatorio-de-gancho'], ['conceptos-y-escaleta'], caso.foto,
    ]);
    assert.ok(s.hydrogen.llamadas.every(llamada => !llamada.tarea.allowedTools.length));
  }
});

test('Hydrogen corrige el plano de riesgo antes de encargar la fotografía', async () => {
  const malo = crearBorrador();
  malo.riesgo.shotId = 'plano-inventado';
  const s = preparar({ economico: true, intentosEscaleta: [malo, crearBorrador()] });
  const plan = await planificar(s);
  assert.equal(plan.riesgo.shotId, 'plano-2-1');
  assert.deepEqual(s.hydrogen.llamadas.map(l => l.tarea.taskId), [
    'director:conceptos', 'director:escaleta', 'director:escaleta', 'director:planos',
  ]);
  assert.match(s.hydrogen.llamadas[2]?.contexto.revision?.error ?? '', /riesgo\.shotId.*plano-inventado/);
});

test('el ancla temporal distingue dos rótulos sucesivos en la misma banda', async () => {
  const { precompilarDireccion } = await import('../src/aplicacion/reel/obligacionesDeDireccion.js');
  const entrada = preparar().entrada;
  entrada.referencia = structuredClone(referencia);
  const [arrastre, elaboracion] = entrada.referencia.tramos;
  const primero = entrada.referencia.tipografia[0]!;
  primero.tMedicion = arrastre!.tIn + 0.1;
  elaboracion!.porBanda[0]!.queHaceElTexto = { estado: 'aparece', como: 'Entra el segundo rótulo.' };
  entrada.referencia.tipografia.push({ ...primero, texto: 'El segundo rótulo', tMedicion: elaboracion!.tIn + 0.1 });
  const superior = precompilarDireccion(entrada).celdas.filter(c => c.bandaId === 'superior');
  assert.deepEqual(superior.map(c => c.rotulosMedidos), [[0], [3], [3]]);
  assert.deepEqual(superior.map(c => c.rotulosAlPaso), [[0], [3], []]);
});

test('Fase 6: un contrato de vídeo con magiEnIngles sale de la dirección con el prompt Magi en inglés', async () => {
  const borrador = crearBorrador();
  for (const plano of borrador.planos.filter(p => p.tramoId === 'elaboracion')) {
    Object.assign(plano.contrato, { magiEnIngles: {
      sujeto: 'the same orange slice garnish', estadoInicial: 'The glass is ready on the bar',
      gestoUnico: 'Lower the orange slice onto the rim', agarreMano: 'Tongs hold the orange slice by its edge',
      estadoFinal: 'The garnish rests on the rim', camara: 'Locked side close-up',
      continuidad: ['Keep the same bar lighting'], prohibiciones: ['No extra glasses'],
    } });
  }
  const plan = await planificar(preparar({ borrador }));
  const movimiento = plan.planos.find(p => p.tramoId === 'elaboracion')!.prompts.movimiento ?? '';
  assert.match(movimiento, /^Preserve the identity, shape, and appearance of the same orange slice garnish/);
  for (const regla of ['One continuous gesture only', 'Tongs hold the orange slice by its edge', 'never rotated', 'The garnish rests on the rim', 'no text']) {
    assert.ok(movimiento.includes(regla), regla);
  }
  assert.doesNotMatch(movimiento, /Deposita/);
});

test('reanuda con la escaleta validada y fotografía recibe el encargo sin adjuntar la referencia', async t => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const carpeta = await mkdtemp(join(tmpdir(), 'soci49-escaleta-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const borrador = crearBorrador();
  const conEvidencia = { ...borrador, planos: borrador.planos.map(p => ({ ...p, adaptacionDeReferencia: {
    tecnica: 'Contraste de tamaños', mejora: 'El gesto se lee entero.', recurso: 'Rodaja de naranja',
    segundoReferencia: referencia.tramos.find(t => t.id === p.tramoId)!.tIn,
  } })) };
  const primero = preparar({ borrador: conEvidencia, intentosPlanos: [] });
  const entrada = { ...primero.entrada, carpetaPlanificacion: carpeta, referencia: AnalisisDeReferencia.parse({
    ...primero.entrada.referencia,
    lecturaTemporal: { version: 'video-nativo/1', dudas: [], tramos: referencia.tramos.map(tramo => ({
      tramoId: tramo.id, encuadre: 'Plano general', angulo: 'Frontal', elementos: ['Rodaja de naranja'],
      capas: [], efectoOTransicion: 'Corte', funcionNarrativa: 'Mostrar el gesto',
      evidencia: [{ segundo: tramo.tIn, observacion: 'Se ve el producto en cuadro.' }],
      inferencias: [], incognitas: [], camara: 'incierto', metodoCamara: 'Sin muestra de fondo global.',
    })) },
  }) };
  const lote = await primero.director.proponerConceptos(entrada);
  const eleccion = { conceptoId: 'gesto', revisionHash: entrada.revisionHash, huellaDelLote: lote.huellaDelLote, via: 'terminal' as const };
  await assert.rejects(primero.director.planificar(entrada, lote, eleccion), /No hay respuesta simulada/);
  const segundo = preparar({ intentosEscaleta: [] });
  const plan = await segundo.director.planificar({ ...entrada, presupuesto: segundo.entrada.presupuesto }, lote, eleccion);
  assert.ok(plan.planos.length > 1);
  const llamadas = [...segundo.hydrogen.llamadas, ...segundo.neon.llamadas];
  assert.deepEqual(llamadas.map(l => l.tarea.taskId), ['director:planos']);
  assert.ok(!JSON.stringify(llamadas[0]?.contexto.datos).includes('"referencia":'));
  assert.equal(llamadas[0]?.contexto.medios, undefined);
});

test('SOCI-53 fase A: el plan de 1 clip de 75 fotogramas rellena con fotos hasta 12–15 s, sin más Happy Wan', () => {
  const [base] = crearBorrador().planos;
  assert.ok(base);
  const foto = { ...base, contrato: { ...base.contrato, medio: 'foto' as const, duration: { fps: 25, targetFrames: 12 } } };
  const video = { ...base, contrato: { ...base.contrato, medio: 'video' as const, duration: { fps: 25, targetFrames: 75 } } };
  for (const [referenciaS, esperadoFrames] of [[12, 300], [13.5, 338], [15, 375]] as const) {
    const plan = encadenarTomasCompactas([foto, video, foto, foto], referenciaS);
    const total = plan.reduce((s, p) => s + p.contrato.duration.targetFrames, 0);
    assert.equal(total, esperadoFrames, `referencia de ${referenciaS} s`);
    assert.equal(plan.filter(p => p.contrato.medio === 'video').reduce((s, p) => s + p.contrato.duration.targetFrames, 0), 75, 'el vídeo sigue en 75 fotogramas (3 s)');
    assert.deepEqual(motivosDeFaseA(plan, 1), [], `${referenciaS} s cumple la fase A y el control de entrega 12–15 s`);
  }
  // Una referencia fuera de 12–15 s deja el reel fuera del control de entrega: se rechaza antes de gastar.
  for (const referenciaS of [8, 11, 16]) {
    const plan = encadenarTomasCompactas([foto, video, foto, foto], referenciaS);
    assert.match(motivosDeFaseA(plan, 1).join(' '), /debe durar 12–15 s/, `referencia de ${referenciaS} s`);
  }
});
