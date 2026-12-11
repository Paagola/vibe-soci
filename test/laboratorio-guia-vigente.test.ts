import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { guiaDelLaboratorio, videoDelLaboratorio } from '../src/adaptadores/guia3d/laboratorio.js';
import { exigirGuia3D } from '../src/aplicacion/productor/guia3DDeReelChat.js';
import type { PilotoHappyWanDeReelChat } from '../src/aplicacion/productor/presupuestoReelChat.js';
import type { ExpedienteDeReelChat } from '../src/dominio/reel/reelDeChat.js';

const sha = (bytes: string) => createHash('sha256').update(bytes).digest('hex');

test('una escena sustituida bloquea la guía y la copia del render aunque su PNG siga intacto', async t => {
  const raiz = await mkdtemp(join(tmpdir(), 'soci34-vigencia-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const aprobada = 'bytes de la escena aprobada';
  const carpeta = join(raiz, 'guia-' + sha(aprobada));
  await mkdir(carpeta);
  const escena = join(carpeta, 'escena.blend');
  const png = join(carpeta, 'guia-1.png');
  const revision = sha('propuesta');
  const revisionVideo = sha('vídeo');
  await writeFile(escena, aprobada);
  await writeFile(png, 'fotograma aprobado');
  const piloto = guiaDelLaboratorio(raiz, { sculta: '', blender: '' }) as PilotoHappyWanDeReelChat;
  const expediente = {
    estado: 'por_autorizar',
    propuesta: { idea: 'Acércate al vaso', duracionS: 6, revision },
    presupuesto: { video: { revision: revisionVideo } },
    guia3D: {
      estado: 'vigente', escena: '', revision, revisionPropuesta: revision, revisionVideo,
      restricciones: { camara: 'fija', posicion: 'centro', continuidad: 'persistente', objetos: 'vaso' },
      fotogramas: [{ ruta: png, etiqueta: 'inicio', sha256: sha('fotograma aprobado') }],
    },
  } satisfies Pick<ExpedienteDeReelChat, 'estado' | 'propuesta'> & { guia3D: unknown; presupuesto: unknown };
  const completo = expediente as unknown as ExpedienteDeReelChat;
  expediente.guia3D.escena = piloto.revisionEscena(completo)!;
  assert.equal((await exigirGuia3D(completo, piloto, true)).estado, 'vigente');

  await writeFile(escena, 'otra escena');
  assert.equal(await readFile(png, 'utf8'), 'fotograma aprobado');
  await assert.rejects(() => exigirGuia3D(completo, piloto, true), { codigo: 'GUIA_3D_OBSOLETA' });
  await assert.rejects(() => videoDelLaboratorio(png, join(raiz, 'blender-que-no-debe-ejecutarse')), /no coincide con la guía aprobada/);

  await writeFile(escena, aprobada);
  const doble = join(raiz, 'blender.cjs');
  const informe = join(raiz, 'copia.json');
  await writeFile(doble, [
    '#!/usr/bin/env node',
    'const {readFileSync,writeFileSync}=require("node:fs");',
    'const {basename}=require("node:path");',
    'const copia=process.argv.find(arg=>arg.endsWith(".blend"));',
    `writeFileSync(${JSON.stringify(escena)},'cambio posterior a la copia');`,
    `writeFileSync(${JSON.stringify(informe)}, JSON.stringify([basename(copia),readFileSync(copia,'utf8')]));`,
    'process.exit(42);',
  ].join('\n'), { mode: 0o700 });
  await assert.rejects(() => videoDelLaboratorio(png, doble), { code: 42 });
  const [nombre, bytes] = JSON.parse(await readFile(informe, 'utf8'));
  assert.equal(nombre, 'aprobada.blend');
  assert.notEqual(nombre, basename(escena));
  assert.equal(bytes, aprobada);
});
