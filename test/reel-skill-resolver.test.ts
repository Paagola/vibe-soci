import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { SkillResolver } from '../src/aplicacion/reel/skillResolver.js';

const texto = 'Mide el contacto del producto antes de cerrar el plano.\n';
const sha256 = createHash('sha256').update(texto).digest('hex');
const aprobada = {
  id: 'contacto-de-producto', rol: 'motion_director', tiposDeMaterial: ['producto'],
  estado: 'aprobada', version: '1.0.0', sha256, licencia: 'Interna SOCIETY', usoComercial: 'si',
  revisadaEl: '2026-11-27',
  origen: { repositorio: 'SOCIETY', version: '1.0.0', archivos: ['piloto.md'], licencia: 'Interna SOCIETY' },
};
const solicitud = { rol: 'motion_director', tipoDeMaterial: 'producto', modo: 'comercial' } as const;

async function fixture(t: TestContext) {
  const raiz = await mkdtemp(join(tmpdir(), 'skill-reel-'));
  t.after(() => rm(raiz, { recursive: true, force: true }));
  const dir = join(raiz, aprobada.rol, aprobada.id);
  await mkdir(dir, { recursive: true });
  const ruta = join(dir, 'SKILL.md');
  await writeFile(ruta, texto);
  return { raiz, ruta };
}

test('solo entrega skills aprobadas que coinciden con el rol, material y licencia', async t => {
  const { raiz } = await fixture(t);
  const resolver = new SkillResolver({ raiz, indice: [
    aprobada, { ...aprobada, id: 'sin-auditar', estado: 'pendiente' },
    { ...aprobada, id: 'licencia-restringida', usoComercial: 'no' },
    { ...aprobada, id: 'licencia-desconocida', usoComercial: 'pendiente' },
  ] });
  assert.deepEqual(await resolver.resolver(solicitud), [
    { id: aprobada.id, version: '1.0.0', sha256, contenido: texto },
  ]);
  assert.deepEqual(await resolver.resolver({ ...solicitud, rol: 'editor' }), []);
  assert.deepEqual(await resolver.resolver({ ...solicitud, tipoDeMaterial: '3d' }), []);
  assert.deepEqual(await resolver.resolver({ ...solicitud, maxBytes: 10 }), []);
  const restringida = new SkillResolver({ raiz, indice: [{ ...aprobada, usoComercial: 'no' }] });
  assert.deepEqual(await restringida.resolver(solicitud), []);
  assert.equal((await restringida.resolver({ ...solicitud, modo: 'investigacion' }))[0]?.id, aprobada.id);
});

test('rechaza contenido alterado y archivos externos aunque tengan el hash esperado', async t => {
  const { raiz, ruta } = await fixture(t);
  const resolver = new SkillResolver({ raiz, indice: [aprobada] });
  await writeFile(ruta, 'Contenido distinto');
  await assert.rejects(resolver.resolver(solicitud), /SHA-256/);

  const exterior = await mkdtemp(join(tmpdir(), 'skill-externa-'));
  t.after(() => rm(exterior, { recursive: true, force: true }));
  const fuera = join(exterior, 'SKILL.md');
  await writeFile(fuera, texto);
  await rm(ruta);
  await symlink(fuera, ruta);
  await assert.rejects(resolver.resolver(solicitud), /ruta interna/);
  assert.throws(() => new SkillResolver({ raiz, indice: [{ ...aprobada, id: '../externa' }] }), /id/);
});

test('el índice de producción empieza vacío antes de la auditoría de skills', async () => {
  assert.deepEqual(await new SkillResolver().resolver(solicitud), []);
});
