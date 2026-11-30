/**
 * Fase 9 · tarea 7 · Integración con FFmpeg real: `montarReel` monta un bruto sintético pequeño (540×960, 12,4 s) con un rótulo y
 * una pista de audio, `entregarReel` lo empaqueta con la etapa de entrega FFmpeg (portada y capas RGBA) y ffprobe
 * comprueba el máster entregado. Un máster con pista AAC en silencio bloquea la entrega por sonoridad (§12.1).
 * Sin red: `fetch` queda bloqueado.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { after, before, test } from 'node:test';
import sharp from 'sharp';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../src/adaptadores/compositor/MotorTexto.js';
import { LectorSimulado } from '../src/adaptadores/simulado/LectorSimulado.js';
import { crearEntregaFFmpeg } from '../src/adaptadores/video/entregaFFmpeg.js';
import { MezcladorFFmpeg } from '../src/adaptadores/video/MezcladorFFmpeg.js';
import { MontadorFFmpeg, sondearMaster } from '../src/adaptadores/video/MontadorFFmpeg.js';
import { ProyectoTesseract } from '../src/adaptadores/video/ProyectoTesseract.js';
import { RenderizadorDeRotulos } from '../src/adaptadores/video/rotulosRGBA.js';
import { verificadorFFmpeg } from '../src/adaptadores/video/verificacionMaster.js';
import { entradaDeRotulo } from '../src/aplicacion/productor/piezasDeComandaReel.js';
import { entregarReel, verificarPaqueteDeEntrega } from '../src/aplicacion/reel/entregarReel.js';
import { montarReel } from '../src/aplicacion/reel/montarReel.js';
import { identidadDeArchivo } from '../src/aplicacion/reel/prepararGeneracion.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { crearComanda, huellasDeParadas, PARADAS_DE_COMANDA, type ComandaDeReel } from '../src/dominio/reel/comanda.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { VisualReviewReport } from '../src/dominio/reel/contratos/revision.js';
import { ExpedienteDeReel } from '../src/dominio/reel/expediente.js';
import type { RegistroDeMontaje } from '../src/dominio/reel/registroMontaje.js';
import { aprobarActivo, registrarActivo, type TableroDeActivos } from '../src/dominio/reel/tableroDeActivos.js';

const ejecutar = promisify(execFile);
const REEL = 'reel-entrega-ffmpeg';
const FECHA = '2026-11-30T10:00:00.000Z';
const BRUTO = 'bruto:tanda:plano-1:sintetico';
/** 12,4 s a 25 fps: dentro del perfil de entrega (12–15 s). */
const DURACION = 310;
const carpetaTipografias = new URL('../recursos/tipografias', import.meta.url).pathname;
const catalogo = new CatalogoTipografico(carpetaTipografias);
const rotulos = new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo);
const entrega = crearEntregaFFmpeg();

let carpeta = '';
let carpetaReel = '';
let registro: RegistroDeMontaje;
let paqueteArchivo: { ruta: string; sha256: string };
let llamadasDeRed = 0;
const fetchOriginal = globalThis.fetch;

const lavfi = (destino: string, entradas: string[], salida: string[]) => ejecutar('ffmpeg', [
  '-hide_banner', '-loglevel', 'error', ...entradas.flatMap(e => ['-f', 'lavfi', '-i', e]), ...salida, destino,
]);

before(async () => {
  globalThis.fetch = (async () => { llamadasDeRed++; throw new Error('Red bloqueada en la entrega'); }) as typeof fetch;
  carpeta = await mkdtemp(join(tmpdir(), 'fase9-entrega-ffmpeg-'));
  carpetaReel = join(carpeta, 'reels', REEL);
  await mkdir(join(carpetaReel, 'montaje'), { recursive: true });
  await lavfi(join(carpetaReel, 'bruto.mp4'), ['color=c=0x203040:s=540x960:r=25:d=12.6'], ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p']);
  await lavfi(join(carpetaReel, 'musica.wav'), ['sine=frequency=440:sample_rate=48000:duration=12.6,volume=-20dB'], ['-c:a', 'pcm_s16le']);
  const paquete = PaqueteDeMontaje.parse({
    manifest: {
      timelineId: `${REEL}-v1`, format: { width: 1080, height: 1920, fps: 25, durationFrames: DURACION },
      segments: [{
        segmentId: 'lienzo.unico', shotId: 'plano-1', sourceAssetId: BRUTO, sourceInFrame: 0, sourceOutFrame: DURACION, timelineInFrame: 0, timelineOutFrame: DURACION,
        speed: 1, transitionIn: { id: 'cut', durationFrames: 0 }, layers: { fondo: BRUTO, texto: ['rotulo-r1'], sujeto: null },
        textoAnclado: [{ layerId: 'rotulo-r1', texto: 'Old Fashioned', typographyRef: 'r1', bandaId: 'lienzo', frameIn: 0, frameOut: DURACION }],
        approvalRef: 'parada:control_tanda',
      }],
      audioTracks: ['musica'], graphics: [], renderProfile: 'reel-1080x1920-h264',
    },
    activos: { [BRUTO]: { ruta: 'bruto.mp4', origen: 'magi' } },
    bandas: [],
    tipografias: {
      r1: {
        familia: 'Montserrat', archivo: 'montserrat/Montserrat[wght].ttf', ejes: { wght: 700 }, cuerpoPx: 110, color: '#FFFFFF',
        posicionPorBanda: [{ bandaId: 'lienzo', x: 120, lineaDeBase: 900 }], aparicion: { tipo: 'directa' }, salida: { tipo: 'corte' },
      },
    },
    mascaras: {}, efectos: {},
    audio: {
      musica: {
        trackId: 'musica', ruta: 'musica.wav', tipo: 'musica', procedencia: 'Tono lavfi de la prueba', autor: 'Pruebas',
        licencia: 'Propia', usoComercial: 'si', inicioFrame: 0, gananciaDb: 0,
      },
    },
    sonoridad: { integradoLufs: -15, picoMaxDbtp: -1.5 },
  });
  const rutaPaquete = join(carpetaReel, 'montaje', 'paquete-v1.json');
  await writeFile(rutaPaquete, `${JSON.stringify(paquete, null, 2)}\n`);
  paqueteArchivo = await identidadDeArchivo(rutaPaquete);
  registro = await montarReel(paquete, { raiz: carpetaReel, salida: join(carpetaReel, 'montaje', 'v1'), version: 1 }, {
    montador: new MontadorFFmpeg({ rotulos, carpetaTipografias }), mezclador: new MezcladorFFmpeg(),
    editor: new ProyectoTesseract({ carpetas: [] }), lector: new LectorSimulado(), verificador: verificadorFFmpeg, carpetaTipografias,
  });
  assert.equal(registro.cumple, true, registro.incidencias.join(' · '));
});

after(async () => {
  globalThis.fetch = fetchOriginal;
  await rm(carpeta, { recursive: true, force: true });
});

/** Expediente con la parada 4 aprobada y vigente para `master` (montado o no), con el bruto y la capa del rótulo aprobados. */
async function expedienteCon(master: { ruta: string; sha256: string }, montaje: RegistroDeMontaje): Promise<ExpedienteDeReel> {
  const elementos = [{ nombre: 'Old Fashioned', estado: 'servido en copa', recuento: 1, origen: 'NOTA' as const }];
  let comanda: ComandaDeReel = crearComanda({
    reelId: REEL, privacidad: 'sintetico', local: 'hara', nota: 'Un Old Fashioned de la carta.', referencia: { ruta: 'referencia.mp4', duracionS: 12.4 },
    platos: [{
      platoId: 'old-fashioned', nombre: 'Old Fashioned',
      inventario: { estado: 'CONFIRMADO', elementos, huella: huellaDelInventario(elementos), confirmadoEn: FECHA, confirmadoPor: { via: 'terminal' } },
    }],
    mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Old Fashioned' }], audio: { pistaId: 'musica', ruta: 'musica.wav', licencia: 'Propia', usoComercial: 'si' }, efectos: [] },
  });
  const informe = (reviewerRole: 'visual_fidelity' | 'editorial_social') => VisualReviewReport.parse({
    reviewId: `${reviewerRole}:v${montaje.version}`, assetId: `master-v${montaje.version}`, reviewerRole, model: 'simulado', verdict: 'passes', score: 9,
    issues: [], parecidoConReferencia: [{ tramoId: 't1', bandaId: 'lienzo', score: 9, motivo: 'Crítica de prueba.', evidenceRefs: ['t1/lienzo'] }],
  });
  const rutaInforme = join(carpetaReel, 'critica', `informe-v${montaje.version}.json`);
  await mkdir(join(carpetaReel, 'critica'), { recursive: true });
  await writeFile(rutaInforme, `${JSON.stringify({
    version: montaje.version, master, estado: 'aprobado', rondas: 1, desviacionesAceptadas: [],
    informes: { fidelidad: informe('visual_fidelity'), editorial: informe('editorial_social') }, validador: { valido: true, fallos: [] },
  }, null, 2)}\n`);
  const informeCriticos = await identidadDeArchivo(rutaInforme);
  const insumos = { shaMaster: master.sha256, huellaInforme: informeCriticos.sha256 };
  comanda = { ...comanda, master, versionMaster: montaje.version, informeCriticos };
  for (const p of PARADAS_DE_COMANDA) {
    const h = huellasDeParadas(comanda, insumos)[p];
    comanda = {
      ...comanda,
      paradas: { ...comanda.paradas, [p]: { ...comanda.paradas[p], huellaMostrada: h, aprobacion: { huella: h, persona: 'Ana', via: 'terminal', fecha: FECHA, ...(p === 'concepto' ? { conceptoId: 'demostracion' } : {}) } } },
    };
  }
  const bruto = await identidadDeArchivo(join(carpetaReel, 'bruto.mp4'));
  let tablero: TableroDeActivos = { activos: [] };
  const aprobar = (entrada: Parameters<typeof registrarActivo>[1]) => {
    tablero = registrarActivo(tablero, entrada, FECHA).tablero;
    tablero = aprobarActivo(tablero, entrada.activoId, { persona: 'Ana', via: 'terminal', huella: 'f'.repeat(64), huellaVigente: 'f'.repeat(64), fecha: FECHA }).tablero;
  };
  aprobar({
    activoId: BRUTO, ruta: bruto.ruta, sha256: bruto.sha256, medidas: { duracionS: 12.6 }, licencia: 'generado para el local (Magi 2)',
    procedencia: { tipo: 'bruto_magi', fuente: 'magi:magi-2', platoId: 'old-fashioned', planoId: 'plano-1' },
  });
  aprobar(entradaDeRotulo(comanda.mezcla.rotulos[0]!, montaje.version));
  return ExpedienteDeReel.parse({
    reelId: REEL, revisionHash: 'e'.repeat(64), privacidad: 'sintetico', contenido: {},
    generacion: {
      revisionHash: 'e'.repeat(64), huellaPlan: 'a'.repeat(64), estado: 'completo', fotogramas: [], aprobaciones: [],
      videos: [{
        clave: 'c'.repeat(64), planoId: 'plano-1', clase: 'tanda', cuentaId: 'cuenta-prueba', modelo: 'magi-2',
        parametros: {
          modo: 'image-to-video', aspecto: '9:16', resolucion: '1080p', duracion: 4, audio: false, prompt: 'Cámara fija sobre la copa.',
          fotogramas: [{ ruta: 'fotograma.png', sha256: 'd'.repeat(64), etiqueta: 'inicio' }],
        },
        estado: 'verificado', gasto: { estimadoUsd: 0.32, debitadoUsd: 0.32 }, bruto,
      }],
    },
    montajes: [montaje],
    comanda: { ...comanda, tablero },
    produccion: { montaje: { version: montaje.version, paquete: paqueteArchivo }, insumos },
  });
}

test('entrega de un montaje real: máster 1080×1920 a 25 fps H.264/AAC en rango, portada y cada archivo con su SHA-256', async () => {
  const expediente = await expedienteCon({ ruta: registro.master.ruta, sha256: registro.master.sha256 }, registro);
  const r = await entregarReel({ expediente, llamadasDeModelo: [], carpetaReel }, entrega);
  assert.equal(r.estado, 'entregado', r.estado === 'bloqueado' ? r.motivos.join(' · ') : '');
  if (r.estado !== 'entregado') return;
  assert.equal(llamadasDeRed, 0, 'ni Nano Banana Pro ni Magi 2');

  const master = await sondearMaster(join(r.carpeta, 'master.mp4'));
  assert.deepEqual([master.ancho, master.alto, master.fps, master.codecVideo, master.codecAudio], [1080, 1920, 25, 'h264', 'aac']);
  const { integradoLufs, picoDbtp } = await verificadorFFmpeg.medirSonoridad(join(r.carpeta, 'master.mp4'));
  assert.ok(integradoLufs! >= -16 && integradoLufs! <= -14, `${integradoLufs} LUFS`);
  assert.ok(picoDbtp! <= -1, `${picoDbtp} dBTP`);
  const portada = await sharp(join(r.carpeta, 'portada.jpg')).metadata();
  assert.deepEqual([portada.format, portada.width, portada.height], ['jpeg', 1080, 1920]);
  const capa = r.paquete.archivos.find(a => a.tipo === 'rotulo')!;
  const meta = await sharp(join(r.carpeta, capa.ruta)).metadata();
  assert.deepEqual([meta.format, meta.channels, meta.hasAlpha], ['png', 4, true], 'capa RGBA del rótulo');
  // La capa es la que compuso el montaje (copia verificada), no un render nuevo.
  assert.equal(registro.capas?.length, 1);
  assert.deepEqual([capa.procedencia.modo, capa.sha256], ['copia', registro.capas![0]!.sha256]);
  // QC de entrega medido sobre el archivo real: cada criterio pasa, con faststart, yuv420p y AAC a 48 kHz.
  const medido = Object.fromEntries(r.paquete.validacion.criterios.map(c => [c.criterio, [c.estado, c.medido]]));
  assert.deepEqual(Object.values(medido).map(([estado]) => estado), Array(12).fill('pasa'), JSON.stringify(medido));
  assert.deepEqual([medido.pix_fmt![1], medido.frecuencia_audio![1], medido.faststart![1]], ['yuv420p', 48000, true]);
  assert.ok(Math.abs((medido.duracion![1] as number) - 12.4) < 0.05);

  assert.equal(r.paquete.validacion.valido, true);
  assert.deepEqual(r.paquete.editable.estado, 'sin_editable');
  assert.match(r.paquete.editable.estado === 'sin_editable' ? r.paquete.editable.motivo : '', /tsrct|Tesseract|FFmpeg/);
  for (const a of r.paquete.archivos) assert.equal((await identidadDeArchivo(join(r.carpeta, a.ruta))).sha256, a.sha256, a.ruta);
  assert.deepEqual((await verificarPaqueteDeEntrega(r.referencia.ruta)).incidencias, []);
  assert.deepEqual(r.paquete.archivos.filter(a => a.tipo === 'bruto').map(a => a.procedencia.modo === 'copia' && a.procedencia.activoId), [BRUTO]);
});

test('un máster con pista AAC en silencio bloquea la entrega por sonoridad (§12.1)', async () => {
  const destino = join(carpetaReel, 'montaje', 'v2');
  await mkdir(destino, { recursive: true });
  const ruta = join(destino, 'master-v2.mp4');
  await lavfi(ruta, ['color=c=gray:s=1080x1920:r=25:d=12.4', 'anullsrc=r=48000:cl=stereo'], [
    '-t', '12.4', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', '-movflags', '+faststart',
  ]);
  const mudo = await identidadDeArchivo(ruta);
  const antes = await readdir(join(carpetaReel, 'entrega')).catch(() => [] as string[]);
  const expediente = await expedienteCon(mudo, { ...registro, version: 2, master: { ...registro.master, ...mudo } });
  const r = await entregarReel({ expediente, llamadasDeModelo: [], carpetaReel }, entrega);
  assert.equal(r.estado, 'bloqueado');
  if (r.estado === 'bloqueado') {
    assert.ok(r.motivos.some(m => /lufs.*audio mudo/.test(m)), r.motivos.join(' · '));
    assert.equal(r.motivos.filter(m => /FAIL|UNVERIFIED/.test(m)).every(m => /lufs|dbtp/.test(m)), true, 'solo falla la sonoridad');
    assert.equal(r.reintentable, false, 'el silencio es un FAIL, no una medición pendiente');
  }
  assert.deepEqual(await readdir(join(carpetaReel, 'entrega')).catch(() => [] as string[]), antes, 'no se crea ningún paquete');
});
