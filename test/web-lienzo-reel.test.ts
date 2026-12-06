/**
 * Fase 9 · interfaz · tarea 2 · El lienzo del reel sin DOM: estado de cada nodo según la vista del Productor, nodo
 * activo, curvas entre nodos y cursores de agentes que llegan por el SSE.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  NODOS, PERMANENCIA_MS, accionDeAvance, accionDeLectura, agentesVisibles, conceptosDe, decisionDeConciliacion, decisionDeLectura, gastoEstimadoDe, informesDe,
  inventariosDe, resolucionesDeConciliacion, restriccionesDeAprobacionDelMaster, revisionCreativaDe, revisionDelMaster, type PeticionWeb, aplicarEventoDeAgente, curva, disposicion, estadoDeConexion, estadosDeNodos,
  nodoActivo, nodoDelAgente, tramosDelAnalisis, type ParadaDeReel, type PasoDeReel, type VistaDeReelWeb,
} from '../web/src/lib/lienzoReel.js';

type Estados = Partial<Record<ParadaDeReel, VistaDeReelWeb['paradas'][ParadaDeReel]['estado']>>;

function vista(paso: PasoDeReel, paradas: Estados = {}, extra: Partial<VistaDeReelWeb> = {}): VistaDeReelWeb {
  const p = (parada: ParadaDeReel) => ({ estado: paradas[parada] ?? 'sin_mostrar', huellaVigente: `h-${parada}`, rechazos: [] });
  return {
    reelId: 'r', paso, paradas: { concepto: p('concepto'), fotogramas: p('fotogramas'), control_tanda: p('control_tanda'), master: p('master') },
    peticiones: [], cambiosPendientes: [], tablero: [], agentes: [], mezcla: { rotulos: [] },
    gasto: { gemini: { imagenesUsd: 0, modelosUsd: 0, totalUsd: 0 }, higgsfield: { magiUsd: 0, totalUsd: 0 }, totalUsd: 0 },
    trabajo: { avanzando: false },
    medios: { platos: [], analisis: [], fotogramas: [], videos: [], capas: [], porRuta: {} },
    ...extra,
  } as VistaDeReelWeb;
}
const pendiente = (parada: ParadaDeReel) => ({ paradaPendiente: { parada, huella: `h-${parada}`, contenido: {} } });

describe('lienzo del reel · estados de los nodos', () => {
  it('al crear, analizando: referencia y análisis en curso; el resto en cola', () => {
    const e = estadosDeNodos(vista('analisis', {}, { trabajo: { avanzando: true } }));
    assert.equal(e.referencia, 'en_curso');
    assert.equal(e.analisis, 'en_curso');
    for (const id of ['concepto', 'fotogramas', 'control', 'montaje', 'critica', 'master', 'entrega'] as const) assert.equal(e[id], 'pendiente', id);
  });

  it('parada 1 pendiente: concepto espera la decisión y lo anterior está hecho', () => {
    const v = vista('parada_concepto', { concepto: 'pendiente' }, pendiente('concepto'));
    const e = estadosDeNodos(v);
    assert.equal(nodoActivo(v), 'concepto');
    assert.deepEqual([e.referencia, e.analisis, e.concepto, e.fotogramas], ['aprobado', 'aprobado', 'esperando', 'pendiente']);
  });

  it('la generación es de los fotogramas hasta aprobarlos; después, del control y la tanda (aunque la parada 3 esté aprobada)', () => {
    const antes = vista('generacion', { concepto: 'aprobada' }, { trabajo: { avanzando: true } });
    assert.equal(nodoActivo(antes), 'fotogramas');
    assert.equal(estadosDeNodos(antes).fotogramas, 'en_curso');
    const tanda = vista('generacion', { concepto: 'aprobada', fotogramas: 'aprobada', control_tanda: 'aprobada' }, { trabajo: { avanzando: true } });
    assert.equal(nodoActivo(tanda), 'control');
    const e = estadosDeNodos(tanda);
    assert.equal(e.fotogramas, 'aprobado');
    assert.equal(e.control, 'en_curso');
  });

  it('una parada caducada se ve caducada y el entregado deja todo hecho', () => {
    const e = estadosDeNodos(vista('montaje', { concepto: 'aprobada', fotogramas: 'aprobada', control_tanda: 'aprobada', master: 'caducada' }));
    assert.equal(e.master, 'caducado');
    assert.equal(e.montaje, 'pendiente');
    const fin = estadosDeNodos(vista('entregado', { concepto: 'aprobada', fotogramas: 'aprobada', control_tanda: 'aprobada', master: 'aprobada' }));
    assert.ok(Object.values(fin).every((x) => x === 'aprobado'));
  });

  it('bloqueado: el nodo de la parada rechazada, o el de reanudar, o un error del trabajo', () => {
    const rechazo = vista('bloqueado', { concepto: 'aprobada' }, { bloqueo: { motivo: 'x', parada: 'fotogramas', fecha: '' } });
    assert.equal(nodoActivo(rechazo), 'fotogramas');
    assert.equal(estadosDeNodos(rechazo).fotogramas, 'bloqueado');
    const medicion = vista('bloqueado', { concepto: 'aprobada', fotogramas: 'aprobada', control_tanda: 'aprobada' }, { bloqueo: { motivo: 'x', reanudarEn: 'critica', fecha: '' } });
    assert.equal(estadosDeNodos(medicion).critica, 'bloqueado');
    // Tras rechazar los fotogramas el paso sigue en generación, pero con bloqueo: el nodo se ve bloqueado y no se ofrece seguir.
    const rechazada = vista('generacion', { concepto: 'aprobada' }, { bloqueo: { motivo: 'x', parada: 'fotogramas', fecha: '' } });
    assert.equal(estadosDeNodos(rechazada).fotogramas, 'bloqueado');
    assert.equal(accionDeAvance(rechazada), undefined);
    const error = vista('analisis', {}, { trabajo: { avanzando: false, error: { code: 'X', message: 'sin claves', fecha: '' } } });
    assert.equal(estadosDeNodos(error).analisis, 'bloqueado');
  });
});

describe('lienzo del reel · lectura de la referencia', () => {
  const lecturaReferencia = {
    huella: 'h-lectura',
    confirmada: false,
    editable: true,
    lectura: { fichas: [], mecanismos: [], recursos: [], descartes: [], conservarIds: ['ritmo'], gustoManager: 'El ritmo' },
  };
  const lecturaPendiente = { parada: 'concepto' as const, huella: 'h-concepto', contenido: { fase: 'lectura' } };
  const concepto = {
    id: 'a', titular: 'A', gancho: 'g', mecanismo: 'm', conserva: ['revelado'], cambia: ['Encuadre'], porQueCambia: 'Para ver el plato.',
  };
  const decidido = { inventarios: [], concepto: { conceptoId: 'a', conceptos: [concepto], persona: 'Ana', fecha: '' } };

  it('solo confirma en la lectura pendiente y reserva la edición para una lectura confirmada', () => {
    assert.equal(accionDeLectura(vista('parada_concepto', { concepto: 'pendiente' }, { paradaPendiente: lecturaPendiente })), undefined);
    const pendiente = vista('parada_concepto', { concepto: 'pendiente' }, { lecturaReferencia, paradaPendiente: lecturaPendiente });
    assert.equal(accionDeLectura(pendiente), 'confirmar_lectura');
    assert.equal(accionDeLectura({ ...pendiente, paradaPendiente: { ...lecturaPendiente, contenido: { fase: 'inventario' } } }), undefined);
    assert.equal(accionDeLectura({ ...pendiente, trabajo: { avanzando: true } }), undefined);
    assert.equal(accionDeLectura({ ...pendiente, lecturaReferencia: { ...lecturaReferencia, editable: false } }), undefined);
    const aprobada = { ...lecturaReferencia, confirmada: true };
    assert.equal(accionDeLectura(vista('entregado', { concepto: 'aprobada' }, { lecturaReferencia: aprobada })), 'editar_lectura');
    assert.equal(accionDeLectura(vista('generacion', {}, { lecturaReferencia: { ...aprobada, editable: false } })), undefined);
  });

  it('envía la revisión de la lectura y admite desmarcar todos los rasgos y limpiar la nota', () => {
    assert.deepEqual(decisionDeLectura('editar_lectura', lecturaReferencia.huella, [], '  '), {
      tipo: 'editar_lectura', revision: 'h-lectura', conservarIds: [],
    });
    assert.deepEqual(decisionDeLectura('confirmar_lectura', lecturaReferencia.huella, ['revelado'], '  Sale por capas  '), {
      tipo: 'confirmar_lectura', revision: 'h-lectura', conservarIds: ['revelado'], gustoManager: 'Sale por capas',
    });
  });

  it('tras editar, no ofrece un lote histórico ni lo confunde con el nuevo lote confirmado', () => {
    const editada = vista('parada_concepto', { concepto: 'pendiente' }, {
      lecturaReferencia, decidido, paradaPendiente: lecturaPendiente,
    });
    assert.deepEqual(conceptosDe(editada), []);
    assert.equal(accionDeAvance(editada), undefined);
    const reconfirmada = { ...lecturaReferencia, confirmada: true };
    assert.deepEqual(conceptosDe(vista('direccion', { concepto: 'caducada' }, { lecturaReferencia: reconfirmada, decidido })), []);
    const nuevo = vista('parada_concepto', { concepto: 'pendiente' }, {
      lecturaReferencia: reconfirmada,
      decidido,
      paradaPendiente: { ...lecturaPendiente, contenido: { fase: 'conceptos', lote: { conceptos: [concepto] } } },
    });
    assert.deepEqual(conceptosDe(nuevo), [concepto]);
    assert.deepEqual(conceptosDe(vista('montaje', { concepto: 'aprobada' }, { lecturaReferencia: reconfirmada, decidido })), [concepto]);
  });
});

describe('lienzo del reel · disposición y conexiones', () => {
  it('los nueve nodos van de izquierda a derecha sin solaparse y cada curva une borde con borde', () => {
    const p = disposicion();
    assert.equal(NODOS.length, 9);
    for (let i = 1; i < NODOS.length; i++) {
      const a = p[NODOS[i - 1]!.id];
      const b = p[NODOS[i]!.id];
      assert.ok(b.x > a.x + a.ancho, NODOS[i]!.id);
      const c = curva(a, b);
      assert.ok(c.desde.x > a.x + a.ancho && c.hasta.x < b.x);
      assert.match(c.d, /^M [\d.-]+ [\d.-]+ C /);
    }
  });

  it('una conexión se dibuja al llegar al destino y queda firme cuando está hecho', () => {
    assert.equal(estadoDeConexion('pendiente'), 'pendiente');
    assert.equal(estadoDeConexion('en_curso'), 'activa');
    assert.equal(estadoDeConexion('esperando'), 'activa');
    assert.equal(estadoDeConexion('aprobado'), 'hecha');
  });
});

describe('lienzo del reel · agentes y análisis', () => {
  it('cada zona del Productor cae en su nodo; la generación sigue a los fotogramas o al control', () => {
    const v = vista('generacion', { concepto: 'aprobada' });
    assert.equal(nodoDelAgente({ rol: 'reference_analyst', zona: 'analisis' }, v), 'analisis');
    assert.equal(nodoDelAgente({ rol: 'strategist', zona: 'direccion' }, v), 'concepto');
    assert.equal(nodoDelAgente({ rol: 'image_operator', zona: 'generacion' }, v), 'fotogramas');
    assert.equal(nodoDelAgente({ rol: 'image_operator', zona: 'generacion' }, vista('generacion', { concepto: 'aprobada', fotogramas: 'aprobada' })), 'control');
    assert.equal(nodoDelAgente({ rol: 'visual_fidelity', zona: 'critica' }, v), 'critica');
    assert.equal(nodoDelAgente({ rol: 'editor', zona: 'entrega' }, v), 'entrega');
  });

  it('un agente entra con en_curso, se queda un rato al terminar y luego se va', () => {
    const ev = { rol: 'editor', accion: 'Monta la versión 1', desde: 'd1', zona: 'montaje' };
    let l = aplicarEventoDeAgente([], { ...ev, estado: 'en_curso' }, 0);
    assert.deepEqual(l.map((a) => [a.id, a.hasta]), [['editor', undefined]]);
    l = aplicarEventoDeAgente(l, { ...ev, estado: 'terminado' }, 1000);
    assert.equal(agentesVisibles(l, [], 1000 + PERMANENCIA_MS - 1).length, 1);
    assert.equal(agentesVisibles(l, [], 1000 + PERMANENCIA_MS + 1).length, 0);
    // Un «terminado» de otra tarea anterior no echa al agente de la nueva.
    l = aplicarEventoDeAgente(l, { ...ev, desde: 'd2', estado: 'en_curso' }, 2000);
    l = aplicarEventoDeAgente(l, { ...ev, desde: 'd1', estado: 'terminado' }, 2100);
    assert.equal(l.find((a) => a.id === 'editor')?.hasta, undefined);
  });

  it('la instantánea completa los oficios que no han llegado por evento', () => {
    const l = aplicarEventoDeAgente([], { rol: 'editor', accion: 'a', desde: 'd', estado: 'en_curso' }, 0);
    const vistos = agentesVisibles(l, [{ rol: 'editor', accion: 'viejo', desde: 'x' }, { rol: 'strategist', accion: 'b', desde: 'y' }], 0);
    assert.deepEqual(vistos.map((a) => [a.id, a.accion]), [['editor', 'a'], ['strategist', 'b']]);
  });

  it('el botón de avance: empezar, continuar, reintentar; nada en una parada, avanzando, bloqueado por rechazo o entregado', () => {
    assert.equal(accionDeAvance(vista('analisis')), 'Empezar');
    assert.equal(accionDeAvance(vista('montaje')), 'Continuar');
    assert.equal(accionDeAvance(vista('montaje', {}, { trabajo: { avanzando: false, error: { code: 'X', message: 'm', fecha: '' } } })), 'Reintentar');
    assert.equal(accionDeAvance(vista('bloqueado', {}, { bloqueo: { motivo: 'm', reintentable: true, fecha: '' } })), 'Reintentar');
    assert.equal(accionDeAvance(vista('bloqueado', {}, { bloqueo: { motivo: 'm', parada: 'fotogramas', fecha: '' } })), undefined);
    assert.equal(accionDeAvance(vista('parada_concepto', { concepto: 'pendiente' }, pendiente('concepto'))), undefined);
    assert.equal(accionDeAvance(vista('montaje', {}, { trabajo: { avanzando: true } })), undefined);
    assert.equal(accionDeAvance(vista('entregado')), undefined);
  });

  it('los fotogramas del análisis se agrupan por tramo en su orden', () => {
    const v = vista('parada_concepto');
    v.medios.analisis = [
      { tramoId: 'a', t: 0, url: '1' }, { tramoId: 'a', t: 2, url: '2' }, { tramoId: 'b', t: 5, url: '3' }, { tramoId: 'b', t: 6, url: '4' },
    ];
    assert.deepEqual(tramosDelAnalisis(v).map((t) => [t.tramoId, t.desde, t.cuadros.map((c) => c.url)]), [['a', 0, ['1', '2']], ['b', 5, ['3', '4']]]);
  });
});

describe('lienzo del reel · lo decidido y la conciliación', () => {
  const conceptos = [{ id: 'a', titular: 'A', gancho: 'g', mecanismo: 'm' }, { id: 'b', titular: 'B', gancho: 'g', mecanismo: 'm' }];
  const inventarios = [{ platoId: 'p', nombre: 'P', estado: 'CONFIRMADO', elementos: [] }];
  const fidelidad = { reviewerRole: 'visual_fidelity' as const, verdict: 'passes' as const, score: 9, issues: [] };

  it('tras aprobar, el lienzo lee el lote, el inventario, el gasto y los críticos de lo decidido por el servidor', () => {
    const v = vista('entregado', { concepto: 'aprobada', master: 'aprobada' }, {
      decidido: {
        concepto: { conceptoId: 'b', conceptos, persona: 'Ana', fecha: '' }, inventarios, gastoAprobado: { totalUsd: 5 },
        master: { version: 1, informes: { fidelidad }, desviacionesAceptadas: ['d'], validador: { valido: true, fallos: [] } },
      },
    });
    assert.deepEqual(conceptosDe(v).map((c) => c.id), ['a', 'b']);
    assert.deepEqual(inventariosDe(v), inventarios);
    assert.equal(gastoEstimadoDe(v)?.totalUsd, 5);
    assert.equal(informesDe(v).fidelidad?.score, 9);
    assert.deepEqual(revisionDelMaster(v)?.desviacionesAceptadas, ['d']);
  });

  it('en la parada pendiente manda su contenido; sin nada decidido (servidor antiguo), vacío', () => {
    const v = vista('parada_concepto', { concepto: 'pendiente' }, {
      paradaPendiente: { parada: 'concepto', huella: 'h', contenido: { fase: 'conceptos', lote: { conceptos: [conceptos[0]] }, inventarios: [], gastoEstimado: { totalUsd: 2 } } },
      decidido: { inventarios },
    });
    assert.deepEqual(conceptosDe(v).map((c) => c.id), ['a']);
    assert.deepEqual(inventariosDe(v), []);
    assert.equal(gastoEstimadoDe(v)?.totalUsd, 2);
    const antiguo = vista('montaje');
    assert.deepEqual([conceptosDe(antiguo), inventariosDe(antiguo), informesDe(antiguo)], [[], [], {}]);
  });

  it('muestra la crítica vigente en la parada 4 y conserva la del corte aprobado al entregar', () => {
    const valida = { fidelidad: { rasgos: [] }, cambios: [], similitud: { estado: 'dentro_del_limite', evidencia: ['Cambian los encuadres.'] } } as const;
    const calco = { fidelidad: { rasgos: [] }, cambios: [], similitud: { estado: 'supera_el_limite', evidencia: ['Repite el plano a plano.'] } } as const;
    const decidido = { inventarios, master: { informes: {}, desviacionesAceptadas: [], revisionCreativa: valida } };
    const pendiente = vista('parada_master', { master: 'pendiente' }, {
      decidido, paradaPendiente: { parada: 'master', huella: 'nueva', contenido: { revisionCreativa: calco } },
    });
    assert.deepEqual(revisionCreativaDe(pendiente), calco);
    assert.deepEqual(revisionCreativaDe(vista('entregado', { master: 'aprobada' }, { decidido })), valida);
    assert.equal(revisionCreativaDe(vista('montaje', { master: 'caducada' }, { decidido })), undefined);
    assert.equal(revisionCreativaDe({ ...pendiente, paradaPendiente: { parada: 'master', huella: 'nueva', contenido: {} } }), undefined);
    assert.equal(revisionCreativaDe(vista('parada_master')), undefined);
  });

  it('solo veta la aprobación del máster pendiente por similitud excesiva o cambios explícitamente pendientes de verificar', () => {
    const cambio = { eje: 'idea', referencia: 'Plano fijo', propuesta: 'Corte cenital', valor: 'Falta localizar el corte', evaluacion: 'neutro' } as const;
    const sinVerificar = { ...cambio, verificacion: { estado: 'pendiente' } } as const;
    const verificado = { ...cambio, evaluacion: 'mejora', verificacion: { estado: 'verificada', fotograma: 0, tiempoS: 0, observacion: 'Se ve el corte cenital' } } as const;
    const revision = { fidelidad: { rasgos: [] }, cambios: [cambio], similitud: { estado: 'dentro_del_limite', evidencia: ['Planos propios'] } } as const;
    const pendiente = (cambios: readonly unknown[], similitud = 'dentro_del_limite') => vista('parada_master', { master: 'pendiente' }, {
      paradaPendiente: { parada: 'master', huella: 'h', contenido: { revisionCreativa: { ...revision, cambios, similitud: { ...revision.similitud, estado: similitud } } } },
    });
    const permitido = { porSimilitud: false, porCambiosSinVerificar: false };
    assert.deepEqual(restriccionesDeAprobacionDelMaster(pendiente([verificado, sinVerificar])), { ...permitido, porCambiosSinVerificar: true });
    assert.deepEqual(restriccionesDeAprobacionDelMaster(pendiente([verificado], 'supera_el_limite')), { ...permitido, porSimilitud: true });
    assert.deepEqual(restriccionesDeAprobacionDelMaster(pendiente([sinVerificar], 'supera_el_limite')), { porSimilitud: true, porCambiosSinVerificar: true });
    assert.deepEqual(restriccionesDeAprobacionDelMaster(pendiente([verificado, cambio])), permitido);
    const aprobado = vista('entregado', { master: 'aprobada' }, { decidido: { inventarios, master: { informes: {}, desviacionesAceptadas: [], revisionCreativa: { ...revision, cambios: [sinVerificar] } } } });
    assert.deepEqual(restriccionesDeAprobacionDelMaster(aprobado), permitido);
  });

  const peticion = (objeto?: 'video' | 'foto'): PeticionWeb => ({
    id: 'generacion:conciliacion:x', origen: 'generacion', huella: 'hp', estado: 'pendiente',
    peticion: { tipo: 'aclaracion', objetivo: 'o', pregunta: 'p' }, ...(objeto ? { conciliacion: { objeto } } : {}),
  });

  it('un vídeo se concilia con su trabajo remoto o su ausencia; un fotograma, regenerándolo; otra petición, sin conciliación', () => {
    assert.deepEqual(resolucionesDeConciliacion(peticion('video')), ['trabajo', 'sinTrabajo']);
    assert.deepEqual(resolucionesDeConciliacion(peticion('foto')), ['regenerarFotograma']);
    assert.deepEqual(resolucionesDeConciliacion(peticion()), []);
  });

  it('la decisión de conciliación cita la huella de la petición, responde la aclaración y lleva la resolución', () => {
    const trabajo = decisionDeConciliacion(peticion('video'), { tipo: 'trabajo', requestId: ' req-1 ', urlEstado: 'https://cola.example/estado/req-1' });
    assert.equal(trabajo.tipo, 'resolver_peticion');
    assert.equal(trabajo.peticionId, 'generacion:conciliacion:x');
    assert.equal(trabajo.revision, 'hp');
    assert.ok(trabajo.respuesta.length > 0);
    assert.deepEqual(trabajo.conciliacion, { trabajo: { requestId: 'req-1', urlEstado: 'https://cola.example/estado/req-1' } });
    assert.deepEqual(decisionDeConciliacion(peticion('video'), { tipo: 'sinTrabajo' }).conciliacion, { sinTrabajo: true });
    assert.deepEqual(decisionDeConciliacion(peticion('foto'), { tipo: 'regenerarFotograma' }).conciliacion, { regenerarFotograma: true });
    // Una URL de estado que no es http(s) o un request-id vacío no se mandan.
    assert.throws(() => decisionDeConciliacion(peticion('video'), { tipo: 'trabajo', requestId: 'r', urlEstado: 'no es url' }));
    assert.throws(() => decisionDeConciliacion(peticion('video'), { tipo: 'trabajo', requestId: '  ', urlEstado: 'https://x.example' }));
    // Lo que la petición no admite tampoco.
    assert.throws(() => decisionDeConciliacion(peticion('foto'), { tipo: 'sinTrabajo' }));
  });
});
