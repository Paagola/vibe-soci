import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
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
] as const;
const criticas: CriticaComparada[] = (['fidelidad', 'editorial'] as const).map(critico => ({
  critico, incidencias: [], puntuaciones: [{ tramo: 'apertura', banda: 'centro', calidad: 9, parecido: 0 }],
}));

describe('SOCI-5 · tolerancia del límite de similitud', { timeout: 90_000 }, () => {
  let carpeta: string;
  let referencia: VideoReducido;
  let tramos: AnalisisDeReferencia['tramos'];
  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'soci5-calcos-'));
    ({ tramos } = AnalisisDeReferencia.parse(JSON.parse(await readFile(join(piloto, 'analisis.json'), 'utf8'))));
    referencia = await reducirVideo(pin);
  });
  after(async () => { if (carpeta) await rm(carpeta, { recursive: true, force: true }); });

  for (const [i, [nombre, filtro]] of variantes.entries()) {
    test(`suspende el calco tras ${nombre}`, async t => {
      const ruta = join(carpeta, `calco-${i}.mp4`);
      await ejecutarFFmpeg(pin, ['-an', '-vf', filtro, '-c:v', 'libx264', '-crf', '22', '-preset', 'ultrafast', ruta]);
      const master = await reducirVideo(ruta);
      const similitudVisual = medirSimilitudDeCorte(referencia, master, tramos);
      const evidencia = EvidenciaComparada.parse({
        referencia: { ruta: pin }, master: { ruta, fps: master.fps }, similitudVisual,
        esperados: [{ tramo: 'apertura', banda: 'centro' }], tramos: [], rotulos: [],
      });
      const revision = evaluarRevisionCreativa(evidencia, {});
      t.diagnostic(revision.similitud.evidencia.join(' '));
      assert.equal(revision.similitud.estado, 'supera_el_limite');
      assert.equal(criterioDePase(criticas, { valido: true }, revision).aprobado, false);
    });
  }
});
