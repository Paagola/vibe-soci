import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import {
  aCriticaComparada, compararFichas, criticarEditorial, criticarFidelidad, criticarPorSeparado, desglosarPuntuaciones,
  type EntradaCriticoEditorial, type EntradaCriticoFidelidad, RespuestaCriticoReel,
} from '../src/aplicacion/reel/criticosComparados.js';
import { ModelRouter, PresupuestoDeModelos } from '../src/aplicacion/reel/modelRouter.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import { VisualReviewReport } from '../src/dominio/reel/contratos/revision.js';
import {
  compararLuz, esEquivalente, EvidenciaComparada, type EvidenciaDeRotulo, type EvidenciaDeTramo, type MedidaDeBanda,
  puntuarMovimiento, puntuarTrayectoria,
} from '../src/dominio/reel/evidenciaComparada.js';
import type { PlanAnotado } from '../src/dominio/reel/criticaComparada.js';
import type { FichaReferencia } from '../src/dominio/referencia.js';
import { type ContextoDeModelo, FalloDeModelo, type ProveedorDeModelos } from '../src/puertos/ProveedorDeModelos.js';

const analisis = AnalisisDeReferencia.parse(JSON.parse(readFileSync(
  new URL('../diseno/reel/piloto-cocteles/referencia/analisis.json', import.meta.url), 'utf8')));
const fichaRef = analisis.tramos[0]!.porBanda[0]!.ficha as FichaReferencia;

const MARCADOR = 'MARCADOR-FIDELIDAD-7f3a';
const fecha = new Date('2026-11-27T12:00:00Z');

// ---- Evidencia sintética (misma forma que test/evidencia-comparada.test.ts) ----
const luz = (media: number): MedidaDeBanda['luz'] => ({
  muestras: [0.1, 0.5, 0.9].map(t => ({ t, media, p10: media - 30, p90: media + 30 })),
  paleta: [{ hex: '#806040', peso: 1 }], fraccionNegra: 0,
});
const medida = (): MedidaDeBanda => ({
  movimiento: { direccion: 'izquierda', desplazamientoRel: -0.4, saleDeCuadro: true, energiaMedia: 0.04, rigidez: 0.85, duplicado: null, duplicadoDe: null },
  videoReal: { residuoLocal: 5, esVideoReal: true },
  luz: luz(80),
});
function tramo(banda: string, bandaReferencia: string): EvidenciaDeTramo {
  const [r, m] = [medida(), medida()];
  return {
    tramo: 'arrastre', banda, tramoMaster: 'apertura', bandaReferencia, segmentId: `${banda}.apertura`,
    tiempo: { referencia: { tIn: 0, tOut: 5.03 }, master: { tIn: 0, tOut: 4.6 } },
    fotogramas: [11, 57, 103], referencia: r, master: m,
    puntuacionMovimiento: puntuarMovimiento(r.movimiento, m.movimiento),
    puntuacionTrayectoria: puntuarTrayectoria(r.movimiento, m.movimiento),
    equivalente: esEquivalente(r, m), accionReferencia: 'Arrastra la copa', luz: compararLuz(r.luz, m.luz),
  };
}
function rotuloDelante(): EvidenciaDeRotulo {
  return {
    id: 'old-fashioned.apertura', texto: 'Old Fashioned', banda: 'old-fashioned', tramos: ['arrastre'], segmentId: 'old-fashioned.apertura',
    tipografia: {
      caja: { x: 141, y: 400, ancho: 272, alto: 33 }, alturaVersalPx: 32, anchoEsperadoPx: 271.5, alturaVersalEsperadaPx: 31.5,
      errorAnchoPct: 0.2, conforme: true, origenEsperado: 'modelo_fuente',
      fuenteEsperada: { familia: 'Montserrat', peso: 400, cuerpoPx: 45 }, fotogramas: [80, 90],
    },
    capas: [{ tramo: 'arrastre', banda: 'old-fashioned', tiempo: '1.20-2.40', fotogramas: [30, 60], fraccionVisibleMin: 1, rotuloDelante: true, referenciaDelante: false }],
  };
}
const evidencia = (rotulos: EvidenciaDeRotulo[] = []) => EvidenciaComparada.parse({
  referencia: { ruta: 'ref.mp4' }, master: { ruta: 'master.mp4', fps: 25 },
  esperados: [{ tramo: 'arrastre', banda: 'clover-club' }, { tramo: 'arrastre', banda: 'old-fashioned' }],
  tramos: [tramo('clover-club', 'superior'), tramo('old-fashioned', 'central')],
  rotulos,
});

// ---- Respuestas del modelo ----
const p = (nivel: number) => ({ nivel, motivo: `Nivel ${nivel} por lo que se ve en la hoja.` });
function critica(oficio: number, referencia: number) {
  return {
    primeraLectura: 'La copa entra por la izquierda',
    puntuaciones: {
      idea: p(oficio), composicion: p(oficio), tipografia: p(oficio), relacion: p(oficio), identidad: p(oficio), acabado: p(oficio),
      referencia: p(referencia),
    },
    defectoPrincipal: 'Nada que cambiar en lo esencial.',
    parches: [],
  };
}
const celda = (banda: string, oficio = 4, referencia = 4, parecidoPorTramo = 4, fichaMaster?: FichaReferencia) => ({
  tramo: 'arrastre', banda, critica: critica(oficio, referencia),
  temporales: { ritmo: p(oficio), aparicionDeCapas: p(oficio), continuidadDeLuz: p(oficio), parecidoPorTramo: p(parecidoPorTramo) },
  ...(fichaMaster ? { fichaMaster } : {}),
});
const incidencia = (reparacion: string) => ({
  tiempo: '0.40-1.20', fotogramas: [10, 30], responsable: 'editor', reparacion, gravedad: 'menor',
  tramo: 'arrastre', banda: 'clover-club', origen: 'critico',
});
const respuesta = (incidencias: unknown[] = [], celdas = [celda('clover-club'), celda('old-fashioned')]) => ({ porTramo: celdas, incidencias });
const respuestaEd = (incidencias: unknown[] = []) => ({
  ...respuesta(incidencias),
  lecturas: { enSilencio: 'Se entiende sin sonido: copa, nombre y precio.', conSonido: 'El golpe del hielo marca el corte.', porIncidencia: incidencias.map(() => 'ambas') },
});

// ---- Entradas ----
const elementos = [{ nombre: 'Copa Clover Club', estado: 'servida', recuento: 1, origen: 'FOTO' as const }];
const inventario = {
  estado: 'CONFIRMADO' as const, elementos, huella: huellaDelInventario(elementos),
  confirmadoEn: '2026-11-20', confirmadoPor: { via: 'web' as const },
};
const png = (texto: string) => Buffer.from(texto);
const indice = [{ tramoId: 'arrastre', bandaId: 'clover-club', punto: 0.5, tReferencia: 2.5, tMaster: 2.3,
  referencia: { x: 0, y: 0, ancho: 240, alto: 120 }, master: { x: 240, y: 0, ancho: 240, alto: 120 } }];
const comun = (ev = evidencia()) => ({
  reelId: 'reel-cocteles', revisionHash: 'a'.repeat(64), privacidad: 'sintetico' as const, assetId: 'master-v3',
  plan: { desviacionesAnotadas: [] }, desviaciones: [],
  hojaComparada: { png: png('HOJA-COMPARADA'), indice }, evidencia: ev,
});
const entradaFidelidad = (over: Partial<EntradaCriticoFidelidad> = {}): EntradaCriticoFidelidad => ({
  ...comun(), inventario, fotogramasMaster: [{ fotograma: 57, png: png('FOTOGRAMA-57') }], ...over,
});
const entradaEditorial = (over: Partial<EntradaCriticoEditorial> = {}): EntradaCriticoEditorial => ({
  ...comun(), previewHoja: png('HOJA-PREVIEW-360'), audio: { lufs: -14.6, dbtp: -1.4, silencios: [] }, ...over,
});

function montar(guion: ConstructorParameters<typeof ProveedorModeloSimulado>[1]) {
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', guion);
  const vacio = new ProveedorModeloSimulado('gemini-4-neon', []);
  const router = new ModelRouter({ hydrogen, neon: vacio, argon: vacio }, { facturacion: false, ahora: () => fecha });
  return { hydrogen, vacio, deps: { router, presupuesto: new PresupuestoDeModelos(1) } };
}
const b64 = (b: Buffer) => b.toString('base64');

/** Ni en `datos`/`revision` ni en ningún medio: el marcador en claro, su base64, el medio de fidelidad en base64, ni en los bytes decodificados. */
function assertSinMarcador(contexto: ContextoDeModelo, medioDeFidelidad: Buffer) {
  const prohibidos = [MARCADOR, b64(Buffer.from(MARCADOR)), b64(medioDeFidelidad)];
  const datos = JSON.stringify({ datos: contexto.datos, revision: contexto.revision });
  for (const x of prohibidos) assert.ok(!datos.includes(x), `datos contiene ${x}`);
  for (const [i, m] of (contexto.medios ?? []).entries()) {
    for (const x of prohibidos) assert.ok(!m.data.includes(x), `medios[${i}].data contiene ${x}`);
    assert.ok(!Buffer.from(m.data, 'base64').includes(MARCADOR), `medios[${i}] decodificado contiene el marcador`);
  }
}

describe('críticos comparados (Hydrogen, contextos aislados)', () => {
  test('aislamiento: el marcador de fidelidad (en un medio y en su informe) no llega al editorial ni en claro ni en base64', async () => {
    const { hydrogen, vacio, deps } = montar([
      { rol: 'visual_fidelity', salida: respuesta([incidencia(`Revisar el borde (${MARCADOR}).`)]) },
      { rol: 'editorial_social', salida: respuestaEd() },
    ]);
    const fotogramaConMarcador = png(`PNG-FALSO-${MARCADOR}-FIN`);
    const fidelidad = await criticarFidelidad(deps, entradaFidelidad({ fotogramasMaster: [{ fotograma: 57, png: fotogramaConMarcador }] }));
    assert.ok(fidelidad.critica.incidencias.some(i => i.reparacion.includes(MARCADOR)));
    assert.ok(fidelidad.informe.issues.some(i => i.suggestedRepair.includes(MARCADOR)));
    await criticarEditorial(deps, entradaEditorial());

    assert.equal(hydrogen.llamadas.length, 2);
    assert.equal(vacio.llamadas.length, 0);
    const [primera, segunda] = hydrogen.llamadas;
    assert.equal(primera!.tarea.agentRole, 'visual_fidelity');
    assert.equal(segunda!.tarea.agentRole, 'editorial_social');
    assert.equal(segunda!.tarea.modelPolicy.preferred, 'hydrogen');
    // Control: en la primera pasada el marcador sí viaja (en base64, dentro del medio).
    assert.ok(primera!.contexto.medios!.some(m => Buffer.from(m.data, 'base64').includes(MARCADOR)));
    assertSinMarcador(segunda!.contexto, fotogramaConMarcador);

    const editorial = JSON.stringify(segunda!.contexto.datos);
    assert.ok(!editorial.includes('Copa Clover Club'));
    assert.ok(!('inventario' in (segunda!.contexto.datos as object)));
    const medios = segunda!.contexto.medios!.map(m => m.data);
    assert.deepEqual(medios, [b64(png('HOJA-PREVIEW-360')), b64(png('HOJA-COMPARADA'))]);
    const datosEd = segunda!.contexto.datos as { audio: unknown };
    assert.deepEqual(datosEd.audio, { lufs: -14.6, dbtp: -1.4, silencios: [] });

    const datosFid = primera!.contexto.datos as Record<string, unknown>;
    assert.ok('inventario' in datosFid && 'evidencia' in datosFid && 'indiceHoja' in datosFid && 'plan' in datosFid);
    assert.deepEqual(primera!.contexto.medios!.map(m => m.data), [b64(png('HOJA-COMPARADA')), b64(fotogramaConMarcador)]);
  });

  test('copias profundas: mutar las entradas compartidas durante y después de las pasadas no cambia los contextos capturados', { timeout: 5000 }, async () => {
    let liberar!: () => void;
    const editorialCapturado = new Promise<void>(r => { liberar = r; });
    const instantanea = (c: { datos: unknown; medios?: unknown; revision?: unknown }) => JSON.stringify({ d: c.datos, m: c.medios, r: c.revision });
    const capturas: Record<string, string> = {};
    const compartido = {
      indice: structuredClone(indice), evidencia: evidencia(), plan: { desviacionesAnotadas: [] as PlanAnotado['desviacionesAnotadas'] },
      desviaciones: [] as EntradaCriticoFidelidad['desviaciones'], hoja: png('HOJA-COMPARADA'),
    };
    const base = { ...comun(compartido.evidencia), plan: compartido.plan, desviaciones: compartido.desviaciones,
      hojaComparada: { png: compartido.hoja, indice: compartido.indice } };
    const fid: EntradaCriticoFidelidad = { ...base, inventario: structuredClone(inventario), fotogramasMaster: [{ fotograma: 57, png: png('FOTOGRAMA-57') }] };
    const ed: EntradaCriticoEditorial = { ...base, previewHoja: png('HOJA-PREVIEW-360'), audio: { lufs: -14.6, dbtp: -1.4, silencios: [{ inicioS: 1, finS: 2 }] } };
    const mutar = (etiqueta: string) => {
      compartido.indice[0]!.tramoId = `MUTADO-${etiqueta}`;
      compartido.evidencia.esperados[0]!.banda = `MUTADO-${etiqueta}`;
      compartido.evidencia.tramos[0]!.fotogramas.push(999);
      compartido.plan.desviacionesAnotadas.push({ tramo: 'arrastre', banda: 'clover-club', descripcion: `MUTADO-${etiqueta}`, motivo: `MUTADO-${etiqueta}`, anula: ['luz'] });
      compartido.hoja.fill(0x4d);
      fid.inventario.elementos[0]!.nombre = `MUTADO-${etiqueta}`;
      fid.fotogramasMaster[0]!.png.fill(0x4d);
      ed.audio.silencios!.push({ inicioS: 9, finS: 9.5 });
      ed.previewHoja.fill(0x4d);
    };
    const { hydrogen, deps } = montar([
      { rol: 'visual_fidelity', salida: respuesta(), esperar: async () => {
        capturas.fidelidad = instantanea(hydrogen.llamadas.find(l => l.tarea.agentRole === 'visual_fidelity')!.contexto);
        await editorialCapturado;
        mutar('durante');
      } },
      { rol: 'editorial_social', salida: respuestaEd(), esperar: async () => {
        capturas.editorial = instantanea(hydrogen.llamadas.find(l => l.tarea.agentRole === 'editorial_social')!.contexto);
        liberar();
      } },
    ]);
    await criticarPorSeparado(deps, { fidelidad: fid, editorial: ed });
    mutar('despues');
    for (const rol of ['visual_fidelity', 'editorial_social'] as const) {
      const ahora = instantanea(hydrogen.llamadas.find(l => l.tarea.agentRole === rol)!.contexto);
      assert.equal(ahora, capturas[rol === 'visual_fidelity' ? 'fidelidad' : 'editorial']);
      assert.ok(!ahora.includes('MUTADO') && !ahora.includes('999'));
    }
  });

  test('proveedores separados por crítico: cada uno recibe solo su pasada y el editorial nunca ve el marcador', async () => {
    const fotograma = png(`PNG-FALSO-${MARCADOR}`);
    const provFid = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'visual_fidelity', salida: respuesta([incidencia(`Borde (${MARCADOR}).`)]) }]);
    const provEd = new ProveedorModeloSimulado('gemini-4-hydrogen', [{ rol: 'editorial_social', salida: respuestaEd() }]);
    const porRol: ProveedorDeModelos = {
      ejecutar: (tarea, contexto, esquema) => (tarea.agentRole === 'visual_fidelity' ? provFid : provEd).ejecutar(tarea, contexto, esquema),
    };
    const vacio = new ProveedorModeloSimulado('gemini-4-neon', []);
    const deps = { router: new ModelRouter({ hydrogen: porRol, neon: vacio, argon: vacio }, { facturacion: false, ahora: () => fecha }),
      presupuesto: new PresupuestoDeModelos(1) };
    const { fidelidad } = await criticarPorSeparado(deps, {
      fidelidad: entradaFidelidad({ fotogramasMaster: [{ fotograma: 57, png: fotograma }] }), editorial: entradaEditorial(),
    });
    assert.ok(fidelidad.informe.issues.some(i => i.suggestedRepair.includes(MARCADOR)));
    assert.deepEqual(provFid.llamadas.map(l => l.tarea.agentRole), ['visual_fidelity']);
    assert.deepEqual(provEd.llamadas.map(l => l.tarea.agentRole), ['editorial_social']);
    assert.ok('inventario' in (provFid.llamadas[0]!.contexto.datos as object));
    assert.ok(!('inventario' in (provEd.llamadas[0]!.contexto.datos as object)));
    assertSinMarcador(provEd.llamadas[0]!.contexto, fotograma);
    assert.equal(vacio.llamadas.length, 0);
  });

  test('editorial: exige las dos lecturas y una lectura por incidencia', async () => {
    const { lecturas: _, ...sinLecturas } = respuestaEd();
    const { deps } = montar([{ rol: 'editorial_social', salida: sinLecturas, veces: 2 }]);
    await assert.rejects(criticarEditorial(deps, entradaEditorial()), (e: unknown) => e instanceof FalloDeModelo && /lecturas/.test(e.message));
    const mal = { ...respuestaEd([incidencia('Subir el rótulo de la zona segura.')]), lecturas: { ...respuestaEd().lecturas, porIncidencia: [] } };
    assert.equal(RespuestaCriticoReel.safeParse(mal).success, false);

    const bien = respuestaEd([incidencia('Subir el rótulo de la zona segura.')]);
    bien.lecturas.porIncidencia = ['en_silencio'];
    const { deps: deps2 } = montar([{ rol: 'editorial_social', salida: bien }]);
    const { lecturas } = await criticarEditorial(deps2, entradaEditorial());
    assert.deepEqual(lecturas?.porIncidencia, ['en_silencio']);
  });

  test('una incidencia del modelo fuera de esperados se rechaza', async () => {
    const ajena = { ...incidencia('Algo en otra banda.'), banda: 'espresso-martini' };
    const { deps } = montar([{ rol: 'visual_fidelity', salida: respuesta([ajena]), veces: 2 }]);
    await assert.rejects(criticarFidelidad(deps, entradaFidelidad()), (e: unknown) => e instanceof FalloDeModelo && /esperados/.test(e.message));
  });

  test('criticarPorSeparado corre las dos pasadas sin compartir estado', async () => {
    const { hydrogen, deps } = montar([
      { rol: 'visual_fidelity', salida: respuesta([incidencia(`Borde (${MARCADOR}).`)]) },
      { rol: 'editorial_social', salida: respuestaEd() },
    ]);
    const { fidelidad, editorial } = await criticarPorSeparado(deps, { fidelidad: entradaFidelidad(), editorial: entradaEditorial() });
    assert.equal(fidelidad.critica.critico, 'fidelidad');
    assert.equal(editorial.critica.critico, 'editorial');
    const llamadaEd = hydrogen.llamadas.find(l => l.tarea.agentRole === 'editorial_social')!;
    assert.ok(!JSON.stringify({ d: llamadaEd.contexto.datos, m: llamadaEd.contexto.medios }).includes(MARCADOR));
    assert.ok(!editorial.critica.incidencias.some(i => i.reparacion.includes(MARCADOR)));
  });

  test('ejes separados: rúbrica alta y parecido bajo ⇒ calidad ≥ 8,5 y parecido < 8,5', () => {
    const r = RespuestaCriticoReel.parse(respuesta([], [celda('clover-club', 4, 1, 1)]));
    const c = aCriticaComparada(r, 'fidelidad');
    const [punt] = c.puntuaciones;
    assert.ok(punt!.calidad >= 8.5, `calidad ${punt!.calidad}`);
    assert.ok(punt!.parecido < 8.5, `parecido ${punt!.parecido}`);
  });

  test('parecido: la comparación de fichas cuenta si hay ficha del máster y de la referencia; si falta, se anota', () => {
    assert.equal(compararFichas(fichaRef, fichaRef), 1);
    const distinta: FichaReferencia = { ...fichaRef, familia: fichaRef.familia === 'F1' ? 'F2' : 'F1', capas: ['cielo azul', 'montaña nevada'],
      tipografia: [{ rol: 'DATO', clasificacion: 'mono' }], paleta: [{ hex: '#00FF00', rol: 'fondo' }] };
    assert.ok(compararFichas(fichaRef, distinta) < 0.3);

    const r = RespuestaCriticoReel.parse(respuesta([], [celda('clover-club', 4, 4, 4, distinta), celda('old-fashioned', 4, 4, 4)]));
    const bandaReferencia = (_t: string, b: string) => (b === 'clover-club' ? 'superior' : 'central');
    const desglose = desglosarPuntuaciones(r, analisis, bandaReferencia);
    const [conFicha, sinFicha] = desglose;
    assert.ok(conFicha!.parecido < 10 && conFicha!.fichas !== null);
    assert.equal(sinFicha!.fichas, null);
    assert.equal(sinFicha!.parecido, 10);
    assert.ok(sinFicha!.anotaciones.some(a => a.includes('fichaMaster')));
    const sinAnalisis = desglosarPuntuaciones(r);
    assert.ok(sinAnalisis[0]!.anotaciones.some(a => a.includes('referencia')));
    assert.equal(sinAnalisis[0]!.fichas, null);
  });

  test('techo de evidencia: rótulo delante en una banda ⇒ esa banda ≤ 5 e incidencia mayor; la otra conserva la nota alta', async () => {
    const { deps } = montar([{ rol: 'visual_fidelity', salida: respuesta() }]);
    const { critica } = await criticarFidelidad(deps, entradaFidelidad({ evidencia: evidencia([rotuloDelante()]) }));
    const of = critica.puntuaciones.find(x => x.banda === 'old-fashioned')!;
    const cc = critica.puntuaciones.find(x => x.banda === 'clover-club')!;
    assert.ok(of.calidad <= 5 && of.parecido <= 5);
    assert.ok(cc.calidad > 9 && cc.parecido > 9);
    assert.ok(critica.incidencias.some(i => i.gravedad === 'mayor' && i.banda === 'old-fashioned' && i.capa === 'texto' && i.origen === 'validador'));
  });

  test('desviación no anotada ⇒ incidencia mayor en la crítica final', async () => {
    const { deps } = montar([{ rol: 'editorial_social', salida: respuestaEd() }]);
    const { critica } = await criticarEditorial(deps, entradaEditorial({
      desviaciones: [{ tramo: 'arrastre', banda: 'clover-club', descripcion: 'Fondo cambiado a mármol', tiempo: '0.00-4.60', fotogramas: [11], anotada: false }],
    }));
    assert.ok(critica.incidencias.some(i => i.origen === 'desviacion_no_anotada' && i.gravedad === 'mayor' && i.reparacion.includes('mármol')));
  });

  test('una incidencia sin responsable se rechaza: FalloDeModelo', async () => {
    const { responsable: _, ...sinResponsable } = incidencia('Sin dueño');
    const { deps } = montar([{ rol: 'visual_fidelity', salida: respuesta([sinResponsable]), veces: 2 }]);
    await assert.rejects(criticarFidelidad(deps, entradaFidelidad()), (e: unknown) => e instanceof FalloDeModelo && /responsable/.test(e.message));
    assert.equal(RespuestaCriticoReel.safeParse(respuesta([sinResponsable])).success, false);
  });

  test('la respuesta debe cubrir exactamente la rejilla esperada; si no, se rechaza', async () => {
    const { deps } = montar([{ rol: 'visual_fidelity', salida: respuesta([], [celda('clover-club')]), veces: 2 }]);
    await assert.rejects(criticarFidelidad(deps, entradaFidelidad()), FalloDeModelo);
  });

  test('una celda faltante del máster (rejilla de la referencia) se exige puntuar y queda en 0 UNVERIFIED', async () => {
    const faltante = { tramo: 'servicio', banda: 'clover-club' };
    const ev = EvidenciaComparada.parse({ ...evidencia(), esperados: [...evidencia().esperados, faltante], faltantes: [faltante] });
    const sinLaFaltante = montar([{ rol: 'visual_fidelity', salida: respuesta(), veces: 2 }]);
    await assert.rejects(criticarFidelidad(sinLaFaltante.deps, entradaFidelidad(comun(ev))),
      (e: unknown) => e instanceof FalloDeModelo && /faltan \[servicio\/clover-club\]/.test(e.message));
    const celdas = [celda('clover-club'), celda('old-fashioned'), { ...celda('clover-club'), tramo: 'servicio' }];
    const completa = montar([{ rol: 'visual_fidelity', salida: respuesta([], celdas) }]);
    const r = await criticarFidelidad(completa.deps, entradaFidelidad(comun(ev)));
    const puntuacion = (tramo: string) => r.critica.puntuaciones.find(x => x.tramo === tramo && x.banda === 'clover-club')!;
    assert.deepEqual([puntuacion('servicio').calidad, puntuacion('servicio').parecido], [0, 0]);
    assert.ok(puntuacion('arrastre').calidad > 0, 'la celda medida conserva su nota');
  });

  test('el inventario debe estar confirmado para el crítico de fidelidad', async () => {
    const { deps } = montar([{ rol: 'visual_fidelity', salida: respuesta() }]);
    const { confirmadoEn: _a, confirmadoPor: _b, ...resto } = inventario;
    await assert.rejects(criticarFidelidad(deps, entradaFidelidad({ inventario: { ...resto, estado: 'PROPUESTO' } })), /confirmado/);
  });

  test('los informes producidos parsean con VisualReviewReport (una entrada por tramo/banda)', async () => {
    const { deps } = montar([
      { rol: 'visual_fidelity', salida: respuesta([incidencia('Limpiar el borde del recorte.')]) },
      { rol: 'editorial_social', salida: respuestaEd() },
    ]);
    const { fidelidad, editorial } = await criticarPorSeparado(deps, {
      fidelidad: entradaFidelidad({ evidencia: evidencia([rotuloDelante()]) }), editorial: entradaEditorial(),
    });
    for (const [r, rol] of [[fidelidad.informe, 'visual_fidelity'], [editorial.informe, 'editorial_social']] as const) {
      const informe = VisualReviewReport.parse(r);
      assert.equal(informe.reviewerRole, rol);
      assert.equal(informe.parecidoConReferencia.length, 2);
      assert.equal(informe.model, 'gemini-4-hydrogen');
    }
    assert.equal(fidelidad.informe.verdict, 'needs_correction');
    assert.ok(fidelidad.informe.issues.some(i => i.severity === 'major' && i.repairOwner === 'editor'));
    assert.equal(editorial.informe.verdict, 'passes');
  });
});
