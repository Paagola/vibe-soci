/**
 * Fase 8 · tarea 8 · criterio de salida: regresión real sobre el piloto de cócteles.
 *
 * Qué es real: FFprobe/FFmpeg/Sharp sobre los MP4 del repositorio (`medirMaster`, `medirEvidenciaComparada`,
 * `generarHojaComparada`, `generarPreviewMovil`, `extraerFotogramas`) y todo el dominio (techos, pase, bucle, árbitro,
 * reparación localizada).
 *
 * Qué está SIMULADO (declarado): los juicios de Hydrogen (críticos de fidelidad y editorial) y de Neon (árbitro) los da
 * `ProveedorModeloSimulado`; ninguna llamada real a Gemini ni a Higgsfield. Los críticos simulados son GENEROSOS (≈ 9,2 en
 * calidad y parecido, sin incidencias): reproducen el fallo real del piloto, en el que los revisores internos dieron 8,8/10
 * frente al 0–7 del usuario. El lector OCR es `LectorSimulado` (solo afecta a `detalleRotulos.coincide`, no a las Medidas).
 *
 * Lo que se demuestra: el v2 suspende por la evidencia medida aunque los críticos aprueben; el v3 real tampoco es conforme
 * (zona segura del rótulo inferior y tramos 2/3 distintos del original); un «corte conforme» con dos cambios declarados
 * (todas las desviaciones medidas anotadas con motivo y el rótulo inferior dentro de la zona segura) pasa en la ronda 1.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { LectorSimulado } from '../src/adaptadores/simulado/LectorSimulado.js';
import { ProveedorModeloSimulado } from '../src/adaptadores/simulado/ProveedorModeloSimulado.js';
import { generarHojaComparada, generarPreviewMovil } from '../src/adaptadores/video/hojaComparada.js';
import { extraerFotogramas } from '../src/adaptadores/video/herramientasReel.js';
import { medirMaster, RotuloAMedir, rotulosDesdePaquete } from '../src/adaptadores/video/medicionesMaster.js';
import {
  type BandaAMedir, medirEvidenciaComparada, medirSimilitudDeCorte, reducirVideo, type RotuloDelMaster, type TramoAMedir,
} from '../src/adaptadores/video/metricasComparadas.js';
import { ejecutarFFmpeg } from '../src/adaptadores/video/procesosVideo.js';
import { ejecutarBucleDeCritica, type DependenciasBucle } from '../src/aplicacion/reel/arbitroDeReparacion.js';
import {
  aCriticaComparada, criticarPorSeparado, emparejamientoDeEvidencia, type EntradaCriticoEditorial, type EntradaCriticoFidelidad,
  type ResultadoCritico,
} from '../src/aplicacion/reel/criticosComparados.js';
import { ModelRouter, PresupuestoDeModelos } from '../src/aplicacion/reel/modelRouter.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import type { AgentTask } from '../src/dominio/reel/contratos/agentes.js';
import { TimelineManifest } from '../src/dominio/reel/contratos/montaje.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import {
  claveIncidencia, criterioDePase, decidirBucle, deduplicarIncidencias, type Incidencia, PlanAnotado, UMBRAL,
} from '../src/dominio/reel/criticaComparada.js';
import { type EvidenciaComparada, techosDeEvidencia } from '../src/dominio/reel/evidenciaComparada.js';
import { elegirRasgos, leerReferencia } from '../src/dominio/reel/lecturaDeReferencia.js';
import { evaluarRevisionCreativa } from '../src/dominio/reel/revisionCreativa.js';
import { validarAlcance } from '../src/dominio/reel/reparacionLocalizada.js';
import { type Contrato, type Medidas, validarMaster } from '../src/dominio/reel/validadorTecnico.js';

const RAIZ = new URL('..', import.meta.url).pathname;
const PILOTO = join(RAIZ, 'diseno/reel/piloto-cocteles');
const RUTAS = {
  analisis: join(PILOTO, 'referencia/analisis.json'),
  referencia: join(PILOTO, 'referencia/pin-511017888998079557.mp4'),
  v2: join(PILOTO, 'cocteles-v2.mp4'),
  v3: join(PILOTO, 'cocteles-v3.mp4'),
  paqueteV3: join(PILOTO, 'montaje-v3/paquete-montaje.json'),
};
const faltan = Object.values(RUTAS).filter(r => !existsSync(r));
const SIN_PILOTO = faltan.length > 0 && `faltan archivos del piloto: ${faltan.join(', ')}`;

const fixture = <T>(nombre: string): T => JSON.parse(readFileSync(new URL(`./fixtures/reel/${nombre}`, import.meta.url), 'utf8')) as T;
interface FixtureRotulosV2 {
  fps: number;
  bandas: BandaAMedir[];
  tramos: { id: string; frameIn: number; frameOut: number }[];
  rotulos: { banda: string; texto: string; color: string; region: { x: number; y: number; ancho: number; alto: number } }[];
}
const rotulosV2 = fixture<FixtureRotulosV2>('cocteles-v2-rotulos.json');
const planes = Object.fromEntries(Object.entries(fixture<{ planes: Record<string, unknown> }>('cocteles-planes.json').planes)
  .map(([k, v]) => [k, PlanAnotado.parse(v)])) as Record<'v2' | 'v3SinAnotar' | 'v3TramosDosYTres' | 'corteConforme', PlanAnotado>;
const manifiestoV2 = TimelineManifest.parse(fixture('cocteles-v2-manifiesto.json'));

const CONTRATO: Contrato = { ancho: 1080, alto: 1920, fps: 25, duracionMinS: 11, duracionMaxS: 13, videoCodec: 'h264', audioCodec: 'aac' };
const fecha = new Date('2026-11-29T12:00:00Z');
/**
 * Un punto por celda de la hoja comparada: `generarHojaComparada` tarda ≈ 1,3 s por franja en esta máquina (77 s con los tres
 * puntos por defecto frente a 23 s con uno). Los críticos simulados no leen la hoja; se genera real para probar la cadena.
 */
const PUNTOS_HOJA = [0.5];
const coma = (n: number) => String(n).replace('.', ',');

// ---------------------------------------------------------------------------------------------------------------------
// Medición real (una por vídeo, compartida por todas las aserciones)

interface Corte {
  nombre: 'v2' | 'v3';
  ruta: string;
  revisionHash: string;
  manifiesto: TimelineManifest;
  medidas: Medidas;
  evidencia: EvidenciaComparada;
  hoja: { png: Buffer; indice: EntradaCriticoFidelidad['hojaComparada']['indice'] };
  previewHoja: Buffer;
  fotogramasMaster: { fotograma: number; png: Buffer }[];
}

async function medirCorte(o: {
  nombre: Corte['nombre']; ruta: string; manifiesto: TimelineManifest; analisis: AnalisisDeReferencia; tramos: TramoAMedir[];
  bandas: BandaAMedir[]; segmento: (tramo: string, banda: string) => string | undefined; rotulosEvidencia: RotuloDelMaster[];
  rotulosMaster: RotuloAMedir[]; dir: string;
}): Promise<Corte> {
  const carpeta = join(o.dir, o.nombre);
  await mkdir(join(carpeta, 'fotogramas'), { recursive: true });
  const tiempos = o.tramos.map(t => (t.tIn + t.tOut) / 2);
  // Bloques independientes (cada uno escribe en rutas propias): en paralelo, sin cambiar lo que se mide.
  const [{ medidas }, evidencia, hoja, preview, { fotogramas }] = await Promise.all([
    medirMaster({ rutaMaster: o.ruta, rotulos: o.rotulosMaster, lector: new LectorSimulado(), carpetaTrabajo: carpeta }),
    medirEvidenciaComparada({
      referencia: { ruta: RUTAS.referencia, analisis: o.analisis },
      master: { ruta: o.ruta, tramos: o.tramos, bandas: o.bandas, segmento: o.segmento },
      rotulos: o.rotulosEvidencia,
    }),
    generarHojaComparada({
      rutaReferencia: RUTAS.referencia, rutaMaster: o.ruta, rutaSalida: join(carpeta, 'hoja-comparada.png'), puntos: PUNTOS_HOJA,
      tramos: o.analisis.tramos.map((t, i) => ({ id: t.id, referencia: { tIn: t.tIn, tOut: t.tOut }, master: { tIn: o.tramos[i]!.tIn, tOut: o.tramos[i]!.tOut } })),
      bandas: o.bandas.map((b, i) => ({ id: b.id, referencia: { y: o.analisis.bandas[i]!.y, alto: o.analisis.bandas[i]!.alto }, master: { y: b.y, alto: b.alto } })),
    }),
    generarPreviewMovil({ rutaMaster: o.ruta, rutaSalida: join(carpeta, 'preview-360.mp4'), rutaHoja: join(carpeta, 'preview-360.png') }),
    extraerFotogramas({ rutaVideo: o.ruta, tiemposSegundos: tiempos, directorioSalida: join(carpeta, 'fotogramas') }),
  ]);
  assert.equal(hoja.celdas.length, o.tramos.length * o.bandas.length * PUNTOS_HOJA.length, 'celdas = tramos × bandas × puntos');
  return {
    nombre: o.nombre, ruta: o.ruta, manifiesto: o.manifiesto, medidas, evidencia,
    revisionHash: createHash('sha256').update(await readFile(o.ruta)).digest('hex'),
    hoja: { png: await readFile(hoja.rutaSalida), indice: hoja.celdas },
    previewHoja: await readFile(preview.rutaHoja!),
    fotogramasMaster: await Promise.all(fotogramas.map(async f => ({ fotograma: Math.round(f.tiempoSegundos * 25), png: await readFile(f.rutaImagen) }))),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Críticos simulados GENEROSOS (Hydrogen) y árbitro simulado (Neon)

const p = (nivel: number, motivo: string) => ({ nivel, motivo });
function respuestaGenerosa(evidencia: EvidenciaComparada, analisis: AnalisisDeReferencia, editorial: boolean) {
  const bandaRef = emparejamientoDeEvidencia(evidencia);
  return {
    porTramo: evidencia.esperados.map(({ tramo, banda }) => ({
      tramo, banda,
      critica: {
        primeraLectura: 'Tres cócteles en franjas con su nombre, como el original.',
        puntuaciones: {
          idea: p(4, 'Misma idea del original: tres copas en franjas.'), composicion: p(4, 'Franjas limpias y ordenadas.'),
          tipografia: p(3, 'Rótulo blanco legible a 360 px.'), relacion: p(4, 'El nombre acompaña a la copa.'),
          identidad: p(4, 'Se reconoce la barra del local.'), acabado: p(3, 'Sin defectos visibles a tamaño móvil.'),
          referencia: p(4, 'Se reconoce hermano del reel de referencia.'),
        },
        defectoPrincipal: 'Nada esencial: ajustar detalles menores.', parches: [],
      },
      temporales: {
        ritmo: p(4, 'Cortes al compás del original.'), aparicionDeCapas: p(3, 'Las capas entran en orden.'),
        continuidadDeLuz: p(4, 'La luz se sostiene en el tramo.'), parecidoPorTramo: p(3, 'Se reconoce el mismo momento.'),
      },
      // El crítico generoso describe el máster con la misma ficha que la referencia.
      fichaMaster: structuredClone(analisis.tramos.find(t => t.id === tramo)!.porBanda.find(b => b.bandaId === bandaRef(tramo, banda))!.ficha),
    })),
    incidencias: [],
    ...(editorial ? { lecturas: { enSilencio: 'Se lee el nombre de cada cóctel sin sonido.', conSonido: 'El sonido de barra acompaña los cortes.', porIncidencia: [] } } : {}),
  };
}

function respuestaR2(corte: Corte, analisis: AnalisisDeReferencia, editorial: boolean, fotogramaEditorial?: number) {
  const { porTramo, ...resto } = respuestaGenerosa(corte.evidencia, analisis, editorial);
  return {
    ...resto,
    porTramo: porTramo.map(({ temporales: { parecidoPorTramo: _parecido, ...temporales }, critica, ...celda }) => ({
      ...celda, temporales, critica: {
        ...critica,
        ...(corte.nombre === 'v2' && celda.banda === 'espresso-martini' ? {
          primeraLectura: 'El nombre de la copa inferior queda fuera de la zona de lectura.',
          defectoPrincipal: 'Subir el nombre de la copa inferior para que se lea en móvil.',
          puntuaciones: {
            ...critica.puntuaciones,
            tipografia: p(1, 'El rótulo inferior cae bajo la interfaz del móvil.'),
            acabado: p(1, 'La pieza no presenta limpio el nombre de la tercera bebida en su zona segura.'),
          },
        } : {}),
      },
    })),
    observaciones: { rasgos: [], cambios: editorial && corte.nombre === 'v3' ? [{
      eje: 'edicion', indiceDeclarado: 0, tramo: 'servicio', banda: 'espresso-martini',
      referencia: 'Rótulo al borde inferior del tercer encuadre.',
      propuesta: 'Rótulo inferior desplazado hacia arriba.',
      valor: 'El nombre se mantiene en zona segura y gana legibilidad en móvil.', evaluacion: 'mejora',
      evidencia: {
        fotograma: fotogramaEditorial ?? corte.hoja.indice.find(c => c.tramoId === 'servicio' && c.bandaId === 'espresso-martini')!.fotogramaMaster!,
        observacion: 'El nombre de la copa inferior queda encima de la interfaz del móvil en esta muestra simulada.',
      },
    }] : [] },
  };
}

function simulacion(corte: Corte, analisis: AnalisisDeReferencia, rondas: number, creativo = false, fotogramaEditorial?: number) {
  const respuesta = (editorial: boolean) => creativo ? respuestaR2(corte, analisis, editorial, fotogramaEditorial) : respuestaGenerosa(corte.evidencia, analisis, editorial);
  const hydrogen = new ProveedorModeloSimulado('gemini-4-hydrogen', [
    { rol: 'visual_fidelity', salida: respuesta(false), veces: rondas },
    { rol: 'editorial_social', salida: respuesta(true), veces: rondas },
  ]);
  const neon = new ProveedorModeloSimulado('gemini-4-neon', [{ rol: 'arbiter', salida: { reparaciones: [] }, veces: rondas }]);
  const argon = new ProveedorModeloSimulado('gemini-4-argon', []);
  const router = new ModelRouter({ hydrogen, neon, argon }, { facturacion: true, ahora: () => fecha });
  return { hydrogen, neon, argon, router, presupuesto: new PresupuestoDeModelos(100) };
}

const elementos = [
  { nombre: 'Copa Clover Club', estado: 'servida', recuento: 1, origen: 'FOTO' as const },
  { nombre: 'Vaso Old Fashioned', estado: 'servido', recuento: 1, origen: 'FOTO' as const },
  { nombre: 'Copa Espresso Martini', estado: 'servida', recuento: 1, origen: 'FOTO' as const },
];
const inventario = { estado: 'CONFIRMADO' as const, elementos, huella: huellaDelInventario(elementos), confirmadoEn: '2026-11-27', confirmadoPor: { via: 'web' as const } };

function entradas(corte: Corte, plan: PlanAnotado, medidas: Medidas, analisis: AnalisisDeReferencia): { fidelidad: EntradaCriticoFidelidad; editorial: EntradaCriticoEditorial } {
  const comun = {
    reelId: 'reel-cocteles', revisionHash: corte.revisionHash, privacidad: 'sintetico' as const, assetId: `cocteles-${corte.nombre}`,
    plan, desviaciones: [], hojaComparada: corte.hoja, evidencia: corte.evidencia, analisisReferencia: analisis,
  };
  return {
    fidelidad: { ...comun, inventario, fotogramasMaster: corte.fotogramasMaster },
    editorial: { ...comun, previewHoja: corte.previewHoja, audio: { lufs: medidas.lufs, dbtp: medidas.dbtp } },
  };
}

async function criticar(corte: Corte, plan: PlanAnotado, medidas: Medidas, analisis: AnalisisDeReferencia) {
  const sim = simulacion(corte, analisis, 1);
  const r = await criticarPorSeparado(sim, entradas(corte, plan, medidas, analisis));
  const validacion = validarMaster(medidas, CONTRATO);
  return { ...r, validacion, criterio: criterioDePase([r.fidelidad.critica, r.editorial.critica], validacion), sim };
}

const peorEje = (r: ResultadoCritico) => Math.min(...r.critica.puntuaciones.flatMap(x => [x.calidad, x.parecido]));
const esTipografica = (i: Incidencia) => i.responsable === 'editor' && i.capa === 'texto' && /^Componer «/.test(i.reparacion);
const esDeCapas = (i: Incidencia) => i.responsable === 'editor' && i.capa === 'texto' && /^Separar capas/.test(i.reparacion);
const esNoEquivalente = (i: Incidencia) => i.responsable === 'image_operator' && i.capa === 'sujeto' && /^Generar clip Magi 2 con la acción/.test(i.reparacion);

/** Medidas del v3 con el rótulo inferior subido dentro de la zona segura: cambio DECLARADO del corte conforme, no medido. */
function conRotuloInferiorEnZona(medidas: Medidas): Medidas {
  const copia = structuredClone(medidas);
  for (const r of copia.rotulos) {
    if (!r.id.startsWith('espresso-martini.') || !r.caja) continue;
    const exceso = r.caja.y + r.caja.h - (r.zonaSegura.y + r.zonaSegura.h);
    if (exceso > 0) r.caja = { ...r.caja, y: r.caja.y - exceso - 10 };
  }
  return copia;
}

// ---------------------------------------------------------------------------------------------------------------------

describe('regresión real del piloto de cócteles (Hydrogen/Neon simulados, mediciones reales)', { skip: SIN_PILOTO, timeout: 900_000 }, () => {
  let dir: string;
  let analisis: AnalisisDeReferencia;
  let v2: Corte;
  let v3: Corte;

  before(async () => {
    const inicio = Date.now();
    dir = await mkdtemp(join(tmpdir(), 'regresion-cocteles-'));
    analisis = AnalisisDeReferencia.parse(JSON.parse(readFileSync(RUTAS.analisis, 'utf8')));

    // v2: sin paquete. Tramos y rótulos del fixture; segmentos <banda>.<tramo> del manifiesto del fixture.
    const fps = rotulosV2.fps;
    const tramosV2 = rotulosV2.tramos.map(t => ({ id: t.id, tIn: t.frameIn / fps, tOut: t.frameOut / fps }));
    const medicionV2 = medirCorte({
      nombre: 'v2', ruta: RUTAS.v2, manifiesto: manifiestoV2, analisis, tramos: tramosV2, bandas: rotulosV2.bandas,
      segmento: (tramo, banda) => `${banda}.${tramo}`,
      rotulosEvidencia: rotulosV2.rotulos.map(r => ({ id: r.banda, texto: r.texto, banda: r.banda, color: r.color, region: r.region, frameIn: 0, frameOut: 300 })),
      rotulosMaster: rotulosV2.rotulos.flatMap(r => rotulosV2.tramos.map(t => RotuloAMedir.parse({
        id: `${r.banda}.${t.id}`, texto: r.texto, frameIn: t.frameIn, frameOut: t.frameOut, region: r.region, color: r.color,
        alPasoDe: t.id === 'apertura',
      }))),
      dir,
    });

    // v3: paquete de montaje real (mismo emparejamiento que src/herramientas/medirEvidenciaCocteles.ts).
    const paquete = PaqueteDeMontaje.parse(JSON.parse(readFileSync(RUTAS.paqueteV3, 'utf8')));
    const fpsV3 = paquete.manifest.format.fps;
    const segmentos = paquete.manifest.segments;
    const nombresTramo = [...new Set(segmentos.map(s => s.segmentId.split('.').at(-1)!))];
    const tramosV3 = nombresTramo.map(id => {
      const delTramo = segmentos.filter(s => s.segmentId.endsWith(`.${id}`));
      return { id, tIn: Math.min(...delTramo.map(s => s.timelineInFrame)) / fpsV3, tOut: Math.max(...delTramo.map(s => s.timelineOutFrame)) / fpsV3 };
    });
    const bandasV3 = paquete.bandas.map(b => ({ id: b.bandaId, y: b.y, alto: b.alto }));
    const rotulosPaquete = rotulosDesdePaquete(paquete);
    const medicionV3 = medirCorte({
      nombre: 'v3', ruta: RUTAS.v3, manifiesto: TimelineManifest.parse(paquete.manifest), analisis, tramos: tramosV3, bandas: bandasV3,
      segmento: (tramo, banda) => segmentos.find(s => s.segmentId === `${banda}.${tramo}`)?.segmentId,
      rotulosEvidencia: rotulosPaquete.flatMap(r => {
        const s = segmentos.find(x => x.segmentId === r.id);
        return s?.bandaId ? [{ id: r.id, texto: r.texto, banda: s.bandaId, segmentId: s.segmentId, color: r.color, region: r.region,
          frameIn: r.frameIn, frameOut: r.frameOut, fundidoSalidaFrames: r.fundidoSalidaFrames }] : [];
      }),
      rotulosMaster: rotulosPaquete,
      dir,
    });
    [v2, v3] = await Promise.all([medicionV2, medicionV3]);
    console.log(`# regresión cócteles: mediciones reales de v2 y v3 en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  });

  after(async () => { if (dir) await rm(dir, { recursive: true, force: true }); });

  test('R2: el v2 suspende por calidad y legibilidad, aunque conserva el montaje elegido', async t => {
    const sim = simulacion(v2, analisis, 1, true);
    const lectura = elegirRasgos(leerReferencia(analisis), { conservarIds: ['montaje-en-bandas'] });
    const r = await ejecutarBucleDeCritica({
      ...sim, medir: async () => v2.medidas,
      prepararCriticos: async () => entradas(v2, planes.v2, v2.medidas, analisis),
      reparar: async () => null,
    }, {
      reelId: 'reel-cocteles', revisionHash: v2.revisionHash, privacidad: 'sintetico',
      rutaMaster: v2.ruta, manifiesto: manifiestoV2, contrato: CONTRATO, contextoCreativo: { lectura },
    });
    assert.equal(r.estado, 'parada_humana');
    const motivos = r.rondas[0]?.criterio.motivos.join(' ') ?? '';
    assert.match(motivos, /calidad .* < 8,5/);
    assert.match(motivos, /validador técnico/);
    assert.doesNotMatch(motivos, /parecido|desviación no anotada/i);
    assert.equal(r.revisionCreativa?.fidelidad.rasgos[0]?.estado, 'conservado');
    assert.equal(r.revisionCreativa?.similitud.estado, 'dentro_del_limite');
    assert.equal(r.validacion?.fallos.filter(f => f.regla === 'rotulo-fuera-de-zona').length, 3);
    assert.equal(r.criticas?.editorial.informe.verdict, 'needs_correction');
    t.diagnostic(`v2: calidad ${r.criticas?.editorial.informe.score}/10, 3 rótulos fuera de la zona segura, ${r.revisionCreativa.similitud.evidencia[0]}`);
  });

  test('R2: detecta un calco plano a plano tras recodificar la referencia', async t => {
    const copia = join(dir, 'calco-recodificado.mp4');
    await ejecutarFFmpeg(RUTAS.referencia, ['-an', '-c:v', 'libx264', '-crf', '22', '-preset', 'ultrafast', copia]);
    const [referencia, master] = await Promise.all([reducirVideo(RUTAS.referencia), reducirVideo(copia)]);
    const similitudVisual = medirSimilitudDeCorte(referencia, master, analisis.tramos);
    const revision = evaluarRevisionCreativa({ ...v2.evidencia, similitudVisual }, {});
    assert.equal(revision.similitud.estado, 'supera_el_limite');
    const firma = async (ruta: string) => createHash('sha256').update(await readFile(ruta)).digest('hex');
    assert.notEqual(await firma(RUTAS.referencia), await firma(copia));
    t.diagnostic(revision.similitud.evidencia.join(' '));
  });

  test('R2: cortes propios, bandas elegidas y mejora de legibilidad declarada pasan en la primera ronda', async t => {
    const sim = simulacion(v3, analisis, 1, true);
    const medidas = conRotuloInferiorEnZona(v3.medidas);
    const lectura = elegirRasgos(leerReferencia(analisis), { conservarIds: ['montaje-en-bandas'] });
    const concepto = { cambia: ['Mover el rótulo inferior a la zona segura.'], porQueCambia: 'Leer el nombre en móvil.' };
    const r = await ejecutarBucleDeCritica({
      ...sim, medir: async () => medidas,
      prepararCriticos: async () => entradas(v3, planes.v3SinAnotar, medidas, analisis),
      reparar: async () => assert.fail('el corte no necesita una reparación'),
    }, {
      reelId: 'reel-cocteles', revisionHash: v3.revisionHash, privacidad: 'sintetico',
      rutaMaster: v3.ruta, manifiesto: v3.manifiesto, contrato: CONTRATO, contextoCreativo: { lectura, concepto },
    });
    assert.equal(r.estado, 'aprobado');
    assert.equal(r.ronda, 1);
    assert.equal(r.revisionCreativa?.fidelidad.rasgos[0]?.estado, 'conservado');
    assert.equal(r.revisionCreativa?.cambios[0]?.evaluacion, 'mejora');
    const verificacion = r.revisionCreativa.cambios[0].verificacion;
    assert.equal(verificacion?.estado, 'verificada');
    assert.ok(v3.hoja.indice.some(c => c.tramoId === 'servicio' && c.bandaId === 'espresso-martini' && c.fotogramaMaster === verificacion.fotograma));
    assert.equal(verificacion.tiempoS, verificacion.fotograma / v3.evidencia.master.fps);
    assert.equal(r.revisionCreativa?.similitud.estado, 'dentro_del_limite');
    assert.deepEqual(r.criticas?.editorial.informe.parecidoConReferencia, []);
    assert.equal(r.criticas?.editorial.informe.verdict, 'passes');
    assert.equal(sim.neon.llamadas.length, 0);
    t.diagnostic(`Bandas conservadas; ${r.revisionCreativa.cambios[0]!.valor} ${r.revisionCreativa.similitud.evidencia[0]}`);
  });

  test('R2: queda pendiente el fotograma 183 medido en servicio que el crítico editorial no recibió', async () => {
    const fotograma = 183;
    const celda = v3.evidencia.tramos.find(c => c.tramo === 'servicio' && c.banda === 'espresso-martini');
    assert.ok(celda?.fotogramas.includes(fotograma));
    assert.ok(!v3.hoja.indice.some(c => c.fotogramaMaster === fotograma));
    const sim = simulacion(v3, analisis, 1, true, fotograma);
    const medidas = conRotuloInferiorEnZona(v3.medidas);
    const r = await ejecutarBucleDeCritica({
      ...sim, medir: async () => medidas,
      prepararCriticos: async () => entradas(v3, planes.v3SinAnotar, medidas, analisis),
      reparar: async () => assert.fail('el corte pendiente debe quedarse en la parada 4'),
    }, {
      reelId: 'reel-cocteles', revisionHash: v3.revisionHash, privacidad: 'sintetico',
      rutaMaster: v3.ruta, manifiesto: v3.manifiesto, contrato: CONTRATO,
      contextoCreativo: { concepto: { cambia: ['Mover el rótulo inferior a la zona segura.'], porQueCambia: 'Leer el nombre en móvil.' } },
    });
    assert.deepEqual(r.revisionCreativa?.cambios[0]?.verificacion, { estado: 'pendiente' });
    assert.equal(r.estado, 'parada_humana');
    assert.equal(r.rondas[0]?.criterio.aprobado, false);
    const editorial = sim.hydrogen.llamadas.find(c => c.tarea.agentRole === 'editorial_social')!.contexto;
    assert.ok(editorial.medios?.some(m => m.data === v3.hoja.png.toString('base64')));
    const mostrados = (editorial.datos as { fotogramasMostrados: readonly { fotograma: number }[] }).fotogramasMostrados;
    assert.deepEqual(mostrados.map(c => c.fotograma), v3.hoja.indice.map(c => c.fotogramaMaster));
    assert.ok(!mostrados.some(c => c.fotograma === fotograma));
  });

  test('los críticos simulados son generosos: sin techos de evidencia aprobarían el v2 (≈ 9,2, como el 8,8 de los revisores internos)', () => {
    for (const editorial of [false, true]) {
      const cruda = aCriticaComparada(respuestaGenerosa(v2.evidencia, analisis, editorial), editorial ? 'editorial' : 'fidelidad', analisis, emparejamientoDeEvidencia(v2.evidencia));
      for (const x of cruda.puntuaciones) {
        assert.ok(x.calidad >= 9 && x.parecido >= 9, JSON.stringify(x));
      }
    }
    const crudas = (['fidelidad', 'editorial'] as const).map(c => aCriticaComparada(respuestaGenerosa(v2.evidencia, analisis, c === 'editorial'), c, analisis, emparejamientoDeEvidencia(v2.evidencia)));
    assert.equal(criterioDePase(crudas, { valido: true, fallos: [] }).aprobado, true, 'sin evidencia, el pase dependería solo del modelo');
  });

  test('v2 SUSPENDE con las cinco incidencias equivalentes a las quejas del usuario', async (t) => {
    const r = await criticar(v2, planes.v2, v2.medidas, analisis);
    assert.equal(r.criterio.aprobado, false);
    for (const c of [r.fidelidad, r.editorial]) assert.ok(peorEje(c) < UMBRAL, `${c.critica.critico}: peor eje ${peorEje(c)}`);
    t.diagnostic(`v2 · peor eje fidelidad ${coma(peorEje(r.fidelidad))}, editorial ${coma(peorEje(r.editorial))}; motivos ${r.criterio.motivos.length}`);

    for (const c of [r.fidelidad, r.editorial]) {
      const inc = c.critica.incidencias;
      // 1) Solo la toma 1 es vídeo equivalente: no equivalentes en todos los tramos/bandas de elaboración y servicio.
      for (const e of v2.evidencia.tramos.filter(x => x.tramo !== 'arrastre')) {
        assert.equal(e.equivalente, false, `${e.tramo}/${e.banda}`);
        assert.ok(inc.some(i => esNoEquivalente(i) && i.tramo === e.tramo && i.banda === e.banda), `incidencia 1 en ${e.tramo}/${e.banda}`);
      }
      // 2) Movimiento insuficiente en las tres bandas de la apertura (usuario: 7 / 3 / 0).
      const apertura = v2.evidencia.tramos.filter(x => x.tramo === 'arrastre');
      assert.equal(apertura.length, 3);
      for (const e of apertura) {
        assert.ok(e.puntuacionMovimiento !== null && e.puntuacionMovimiento < UMBRAL, `${e.banda}: ${e.puntuacionMovimiento}`);
        const celda = c.critica.puntuaciones.find(x => x.tramo === 'arrastre' && x.banda === e.banda)!;
        assert.ok(celda.parecido <= e.puntuacionMovimiento!, `${e.banda}: parecido ${celda.parecido}`);
      }
      // 3) Tipografía distinta de la medida (> 3 % de error de ancho), con incidencia editor/texto.
      for (const rot of v2.evidencia.rotulos) {
        assert.ok(rot.tipografia.errorAnchoPct !== null && rot.tipografia.errorAnchoPct > 3, `${rot.texto}: ${rot.tipografia.errorAnchoPct}`);
        assert.ok(inc.some(i => esTipografica(i) && i.banda === rot.banda), `incidencia 3 en ${rot.banda}`);
      }
      // 4) Rótulos por delante de las copas: rotuloDelante medido y su incidencia editor/texto.
      const delante = v2.evidencia.rotulos.flatMap(rot => rot.capas.filter(x => x.rotuloDelante === true && x.referenciaDelante !== true).map(x => ({ ...x, banda: rot.banda })));
      assert.ok(delante.length > 0);
      for (const d of delante) assert.ok(inc.some(i => esDeCapas(i) && i.tramo === d.tramo && i.banda === d.banda), `incidencia 4 en ${d.tramo}/${d.banda}`);
      // 5) Tramos 2 y 3 distintos del original sin desviación anotada: incidencias mayores en ambos.
      for (const tramo of ['elaboracion', 'servicio']) {
        assert.ok(inc.some(i => i.origen === 'desviacion_no_anotada' && i.gravedad === 'mayor' && i.tramo === tramo), `incidencia 5 en ${tramo}`);
      }
    }

    const ev = v2.evidencia;
    t.diagnostic(`v2 · movimiento apertura ${ev.tramos.filter(x => x.tramo === 'arrastre').map(x => `${x.banda} ${coma(x.puntuacionMovimiento!)}`).join(' / ')} (usuario 7 / 3 / 0)`);
    t.diagnostic(`v2 · equivalente ${ev.tramos.map(x => `${x.tramo}/${x.banda}=${x.equivalente}`).join(', ')}`);
    t.diagnostic(`v2 · error de ancho ${ev.rotulos.map(x => `${x.texto} ${coma(x.tipografia.errorAnchoPct!)} %`).join(' / ')}`);
    t.diagnostic(`v2 · rótulo delante ${ev.rotulos.flatMap(x => x.capas.filter(c => c.rotuloDelante === true).map(c => `${x.banda}/${c.tramo}`)).join(', ')}`);
    const inc = r.fidelidad.critica.incidencias;
    const cuenta = (f: (i: Incidencia) => boolean) => inc.filter(f).length;
    t.diagnostic(`v2 · incidencias fidelidad ${inc.length}: no equivalente ${cuenta(esNoEquivalente)}, image_operator ${cuenta(i => i.responsable === 'image_operator')}, motion_director ${cuenta(i => i.responsable === 'motion_director')}, tipografía ${cuenta(esTipografica)}, capas ${cuenta(esDeCapas)}, desviación no anotada ${cuenta(i => i.origen === 'desviacion_no_anotada')}`);
    t.diagnostic(`v2 · validador ${r.validacion.fallos.map(f => `${f.regla}${f.rotuloId ? `(${f.rotuloId})` : ''}`).join(', ') || 'sin fallos'}; LUFS ${v2.medidas.lufs}, dBTP ${v2.medidas.dbtp}`);
  });

  test('bucle v2: reparar devuelve el mismo v2 ⇒ 3 rondas y parada humana revision_creativa, sin tareas globales', async (t) => {
    const sim = simulacion(v2, analisis, 3);
    const reparaciones: AgentTask[][] = [];
    const medidos: string[] = [];
    const deps: DependenciasBucle = {
      router: sim.router, presupuesto: sim.presupuesto,
      medir: async (ruta) => { medidos.push(ruta); return v2.medidas; },
      prepararCriticos: async () => entradas(v2, planes.v2, v2.medidas, analisis),
      reparar: async (tareas) => { reparaciones.push(tareas); return v2.ruta; },
    };
    const r = await ejecutarBucleDeCritica(deps, {
      reelId: 'reel-cocteles', revisionHash: v2.revisionHash, privacidad: 'sintetico', rutaMaster: v2.ruta, manifiesto: manifiestoV2, contrato: CONTRATO,
    });
    assert.ok(r.estado === 'parada_humana');
    assert.equal(r.ronda, 3);
    assert.equal(r.rondas.length, 3);
    assert.deepEqual(medidos, [v2.ruta, v2.ruta, v2.ruta]);
    assert.equal(reparaciones.length, 2);
    assert.equal(r.corte, v2.ruta);
    assert.equal(r.peticion.tipo, 'revision_creativa');
    assert.equal(r.peticion.tipo === 'revision_creativa' && r.peticion.artefactoRef, `file:${v2.ruta}`);
    // La parada no repite incidencias idénticas de las tres rondas (mismo v2 medido tres veces).
    const acumuladas = r.rondas.flatMap(x => x.incidencias);
    assert.deepEqual(r.incidencias, deduplicarIncidencias(acumuladas));
    assert.equal(new Set(r.incidencias.map(claveIncidencia)).size, r.incidencias.length);
    assert.ok(r.incidencias.length < acumuladas.length, `${r.incidencias.length} de ${acumuladas.length}`);
    // El v2 no anota nada: la parada lo dice.
    assert.deepEqual(r.desviacionesAceptadas, []);
    assert.ok(r.rondas.every(x => x.desviacionesAceptadas.length === 0));
    assert.match(r.peticion.objetivo, /Desviaciones aceptadas en el corte: ninguna\./);
    for (const f of [esNoEquivalente, esTipografica, esDeCapas, (i: Incidencia) => i.origen === 'desviacion_no_anotada']) {
      assert.ok(r.incidencias.some(f));
    }
    const tareas = reparaciones.flat();
    assert.ok(tareas.length > 0);
    const todos = manifiestoV2.segments.map(s => s.segmentId);
    for (const tarea of tareas) {
      validarAlcance(tarea, manifiestoV2);
      assert.ok(todos.includes(tarea.inputs[0]!), `segmento de ${tarea.taskId}: ${tarea.inputs[0]}`);
    }
    assert.equal(sim.hydrogen.llamadas.length, 6);
    assert.equal(sim.neon.llamadas.length, 2);
    assert.equal(sim.argon.llamadas.length, 0);
    t.diagnostic(`bucle v2 · ${r.incidencias.length} incidencias distintas (${acumuladas.length} sumando las 3 rondas), ${tareas.length} AgentTask localizadas (${[...new Set(tareas.map(x => x.agentRole))].join(', ')})`);
  });

  test('v3 real: técnica en verde salvo la zona segura del rótulo inferior; sin incidencias de tipografía ni de capas; tramos 2/3 sin anotar aparecen', async (t) => {
    const m = v3.medidas;
    assert.equal(m.ancho, 1080);
    assert.equal(m.alto, 1920);
    assert.equal(m.fps, 25);
    assert.ok(m.duracionS >= 11 && m.duracionS <= 13, String(m.duracionS));
    assert.equal(m.videoCodec, 'h264');
    assert.equal(m.audioCodec, 'aac');
    assert.ok(m.lufs >= -16 && m.lufs <= -14, String(m.lufs));
    assert.ok(m.dbtp <= -1, String(m.dbtp));
    assert.deepEqual(m.bloquesNegros.filter(b => !b.declarado), []);
    assert.deepEqual(m.saltosDeTexto.filter(s => !s.motivoDeclarado), []);
    const validacion = validarMaster(m, CONTRATO);
    // Enmienda E3: un solo rótulo fuera de zona (el de la banda inferior), reportado en sus tres segmentos.
    assert.deepEqual([...new Set(validacion.fallos.map(f => f.regla))], ['rotulo-fuera-de-zona']);
    assert.deepEqual(validacion.fallos.map(f => f.rotuloId).sort(), ['espresso-martini.apertura', 'espresso-martini.cierre', 'espresso-martini.detalle']);

    const r = await criticar(v3, planes.v3SinAnotar, m, analisis);
    assert.equal(r.criterio.aprobado, false);
    for (const c of [r.fidelidad, r.editorial]) {
      const inc = c.critica.incidencias;
      assert.equal(inc.filter(esTipografica).length, 0, 'incidencia 3');
      assert.equal(inc.filter(esDeCapas).length, 0, 'incidencia 4');
      for (const tramo of ['elaboracion', 'servicio']) {
        assert.ok(inc.some(i => i.origen === 'desviacion_no_anotada' && i.tramo === tramo), `desviación de ${tramo} sin anotar`);
      }
    }
    // Con solo la desviación que reconoce el README (tramos 2 y 3) anotada, el v3 tal cual sigue sin ser conforme.
    const soloReadme = await criticar(v3, planes.v3TramosDosYTres, m, analisis);
    assert.equal(soloReadme.criterio.aprobado, false);
    const restantes = soloReadme.fidelidad.critica.incidencias.filter(i => i.gravedad === 'mayor');
    assert.ok(restantes.every(i => i.tramo === 'arrastre'), JSON.stringify(restantes.map(i => `${i.tramo}/${i.banda}`)));

    const ev = v3.evidencia;
    t.diagnostic(`v3 · LUFS ${m.lufs}, dBTP ${m.dbtp}; validador ${validacion.fallos.map(f => `${f.regla}(${f.rotuloId})`).join(', ')}`);
    t.diagnostic(`v3 · peor eje sin anotar: fidelidad ${coma(peorEje(r.fidelidad))}, editorial ${coma(peorEje(r.editorial))}; incidencias fidelidad ${r.fidelidad.critica.incidencias.length}`);
    t.diagnostic(`v3 · movimiento ${ev.tramos.map(x => `${x.tramo}/${x.banda} ${coma(x.puntuacionMovimiento!)}`).join(', ')}`);
    t.diagnostic(`v3 · equivalente ${ev.tramos.map(x => `${x.tramo}/${x.banda}=${x.equivalente}`).join(', ')}`);
    t.diagnostic(`v3 · error de ancho ${ev.rotulos.map(x => `${x.id} ${coma(x.tipografia.errorAnchoPct!)} %`).join(' / ')}`);
    t.diagnostic(`v3 · solo README anotado: peor eje ${coma(peorEje(soloReadme.fidelidad))}; mayores restantes ${restantes.map(i => `${i.responsable}@${i.tramo}/${i.banda}`).join(', ')}; motivos ${soloReadme.criterio.motivos.join(' | ')}`);
  });

  test('corte conforme: mediciones reales del v3 + desviaciones anotadas con motivo + rótulo inferior en zona ⇒ pasa en la ronda 1', async (t) => {
    // Cambio declarado 1: plan `corteConforme` (cada desviación medida restante anotada con su motivo).
    // Cambio declarado 2: caja del rótulo inferior desplazada dentro de la zona segura (no es una medición).
    const medidas = conRotuloInferiorEnZona(v3.medidas);
    const validacion = validarMaster(medidas, CONTRATO);
    assert.deepEqual(validacion, { valido: true, fallos: [] });

    const anotadas = techosDeEvidencia(v3.evidencia, planes.corteConforme).techos.filter(x => x.motivos.some(m => m.startsWith('Desviación anotada')));
    assert.equal(anotadas.length, planes.corteConforme.desviacionesAnotadas.length);

    const r = await criticar(v3, planes.corteConforme, medidas, analisis);
    assert.deepEqual(r.criterio, { aprobado: true, motivos: [] });
    // Las anotaciones no desaparecen: cada celda anotada lleva su motivo en el informe de los dos críticos.
    for (const c of [r.fidelidad, r.editorial]) {
      for (const a of planes.corteConforme.desviacionesAnotadas) {
        const celda = c.informe.parecidoConReferencia.find(x => x.tramoId === a.tramo && x.bandaId === a.banda);
        assert.ok(celda?.motivo.includes(a.motivo), `${c.critica.critico}: motivo de ${a.tramo}/${a.banda} en el informe`);
      }
    }
    assert.equal(decidirBucle([{ ronda: 1, criterio: r.criterio, incidencias: [...r.fidelidad.critica.incidencias, ...r.editorial.critica.incidencias], corte: v3.ruta }]).accion, 'aprobado');

    const sim = simulacion(v3, analisis, 1);
    let reparaciones = 0;
    const bucle = await ejecutarBucleDeCritica({
      router: sim.router, presupuesto: sim.presupuesto,
      medir: async () => medidas,
      prepararCriticos: async () => entradas(v3, planes.corteConforme, medidas, analisis),
      reparar: async (_t, c) => { reparaciones++; return c.rutaMaster; },
    }, { reelId: 'reel-cocteles', revisionHash: v3.revisionHash, privacidad: 'sintetico', rutaMaster: v3.ruta, manifiesto: v3.manifiesto, contrato: CONTRATO });
    assert.equal(bucle.estado, 'aprobado');
    assert.equal(bucle.ronda, 1);
    // Las desviaciones que el corte supera por anotación vuelven en el resultado: decisiones que el humano tiene que ver.
    const aceptadas = planes.corteConforme.desviacionesAnotadas.map(({ tramo, banda, motivo, anula }) => ({ tramo, banda, motivo, anula }));
    assert.deepEqual(bucle.desviacionesAceptadas, aceptadas);
    assert.deepEqual(bucle.rondas[0]!.desviacionesAceptadas, aceptadas);
    assert.equal(reparaciones, 0);
    assert.equal(sim.neon.llamadas.length, 0);
    t.diagnostic(`corte conforme · peor eje fidelidad ${coma(peorEje(r.fidelidad))}, editorial ${coma(peorEje(r.editorial))}; incidencias menores ${r.fidelidad.critica.incidencias.length}; ${anotadas.length} celdas anotadas`);
  });
});
