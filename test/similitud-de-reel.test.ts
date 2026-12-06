import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test, type TestContext } from 'node:test';
import { medirSimilitudDeCorte, reducirVideo, type VideoReducido } from '../src/adaptadores/video/metricasComparadas.js';
import { ejecutarFFmpeg } from '../src/adaptadores/video/procesosVideo.js';
import { RAIZ } from '../src/config.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import { criterioDePase, type CriticaComparada } from '../src/dominio/reel/criticaComparada.js';
import { EvidenciaComparada } from '../src/dominio/reel/evidenciaComparada.js';
import { evaluarRevisionCreativa } from '../src/dominio/reel/revisionCreativa.js';

const piloto = join(RAIZ, 'diseno/reel/piloto-cocteles/referencia');
const pin = join(piloto, 'pin-511017888998079557.mp4');
const variantes = [
  ['espejo horizontal', 'hflip'],
  ['recorte centrado del 4 %', 'crop=trunc(iw*0.96/2)*2:trunc(ih*0.96/2)*2,scale=720:1280'],
  ['cambio de brillo de 0,06', 'eq=brightness=0.06'],
  ['velocidad al 130 %', 'setpts=PTS/1.30'],
  ['ajuste de matiz y saturación', 'hue=h=12:s=0.85'],
  ['recorte de esquina de 690 × 1228', 'crop=690:1228:0:0,scale=720:1280'],
  ['recorte de cabecera de 0,20 s', 'trim=start=0.20,setpts=PTS-STARTPTS'],
] as const;
const anclajes = [
  ['superior izquierda', '0', '0'],
  ['superior derecha', 'iw-ow', '0'],
  ['inferior izquierda', '0', 'ih-oh'],
  ['inferior derecha', 'iw-ow', 'ih-oh'],
  ['centro', '(iw-ow)/2', '(ih-oh)/2'],
] as const;
const recortes = [2, 5, 8].flatMap(porcentaje => anclajes.map(([anclaje, x, y]) => {
  const escala = (1 - porcentaje / 100).toFixed(2);
  return {
    nombre: `${porcentaje} % · ${anclaje}`,
    filtro: `crop=trunc(iw*${escala}/2)*2:trunc(ih*${escala}/2)*2:${x}:${y},scale=360:640`,
  };
}));
const desfases = [0.1, 0.2, 0.3, 0.4, 0.5];
const velocidades = [0.85, 0.95, 1.10, 1.20, 1.30];
const colores = ['eq=brightness=0.06', 'hue=h=12:s=0.85', 'eq=brightness=-0.05:contrast=1.07'];
const velocidad = (v: number) => `setpts=(PTS-STARTPTS)/${v}`;

function rejilla(duracion: number): Array<[string, string]> {
  const recortarTiempo = (cabeza: number, cola: number) =>
    `trim=start=${cabeza}:end=${(duracion - cola).toFixed(3)},setpts=PTS-STARTPTS`;
  return [
    ...recortes.map(({ nombre, filtro }): [string, string] => [`recorte ${nombre}`, filtro]),
    ...desfases.flatMap((s): Array<[string, string]> => [
      [`cabeza ${s} s`, recortarTiempo(s, 0)], [`cola ${s} s`, recortarTiempo(0, s)],
    ]),
    ...velocidades.map((v): [string, string] => [`velocidad ${v}×`, velocidad(v)]),
    ['traslación en el lienzo', 'pad=432:768:36:64:color=black,crop=360:640:52:41'],
    ['recorte con anclaje intermedio', 'crop=336:598:6:30,scale=360:640'],
    ['recorte 8 % + 0,5 s en ambos extremos + 0,85× + brillo + espejo',
      [recortes.at(-2)!.filtro, recortarTiempo(0.5, 0.5), velocidad(0.85), colores[0], 'hflip'].join(',')],
    ...recortes.map(({ nombre, filtro }, i): [string, string] => {
      const cabeza = desfases[i % desfases.length]!;
      const cola = desfases[(i + 2) % desfases.length]!;
      const v = velocidades[(i * 3 + 1) % velocidades.length]!;
      const espejo = i % 2 === 0;
      return [
        `${nombre} + cabeza ${cabeza} s + cola ${cola} s + ${v}× + color${espejo ? ' + espejo' : ''}`,
        [filtro, recortarTiempo(cabeza, cola), velocidad(v), colores[i % colores.length]!, ...(espejo ? ['hflip'] : [])].join(','),
      ];
    }),
  ];
}
const criticas: CriticaComparada[] = (['fidelidad', 'editorial'] as const).map(critico => ({
  critico, incidencias: [], puntuaciones: [{ tramo: 'apertura', banda: 'centro', calidad: 9, parecido: 0 }],
}));

describe('SOCI-5 · tolerancia del límite de similitud', { timeout: 360_000 }, () => {
  let carpeta: string;
  let referencia: VideoReducido;
  let tramos: AnalisisDeReferencia['tramos'];
  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'soci5-calcos-'));
    ({ tramos } = AnalisisDeReferencia.parse(JSON.parse(await readFile(join(piloto, 'analisis.json'), 'utf8'))));
    referencia = await reducirVideo(pin);
  });
  after(async () => { if (carpeta) await rm(carpeta, { recursive: true, force: true }); });

  async function comprobar(t: TestContext, ruta: string, filtro: string, entrada = pin) {
    await ejecutarFFmpeg(entrada, ['-an', '-filter_threads', '1', '-vf', filtro, '-c:v', 'libx264', '-threads', '2',
      '-crf', '22', '-preset', 'ultrafast', ruta], { antesEntrada: ['-threads', '2'] });
    const master = await reducirVideo(ruta);
    const similitudVisual = medirSimilitudDeCorte(referencia, master, tramos);
    const evidencia = EvidenciaComparada.parse({
      referencia: { ruta: pin }, master: { ruta, fps: master.fps }, similitudVisual,
      esperados: [{ tramo: 'apertura', banda: 'centro' }], tramos: [], rotulos: [],
    });
    const revision = evaluarRevisionCreativa(evidencia, {});
    t.diagnostic(revision.similitud.evidencia[0]!);
    assert.equal(revision.similitud.estado, 'supera_el_limite');
    assert.equal(criterioDePase(criticas, { valido: true }, revision).aprobado, false);
  }

  for (const [i, [nombre, filtro]] of variantes.entries()) {
    test(`suspende el calco tras ${nombre}`, t => comprobar(t, join(carpeta, `calco-${i}.mp4`), filtro));
  }

  test('suspende la rejilla de transformaciones individuales y combinadas', async t => {
    // Un original reducido sin pérdida mantiene los filtros reales y evita decodificar el pin a 720p en cada caso.
    const mini = join(carpeta, 'pin-360.mp4');
    await ejecutarFFmpeg(pin, ['-an', '-filter_threads', '1', '-vf', 'scale=360:640:flags=area', '-c:v', 'libx264',
      '-threads', '2', '-crf', '0', '-preset', 'ultrafast', mini], { antesEntrada: ['-threads', '2'] });
    const duracion = referencia.n / referencia.fps;
    const casos = rejilla(duracion);
    for (const [i, [nombre, filtro]] of casos.entries()) {
      await t.test(nombre, caso => comprobar(caso, join(carpeta, `rejilla-${i}.mp4`), filtro, mini));
    }
    t.diagnostic(`${casos.length} variantes, ${recortes.length + 1} combinadas.`);
  });
});
