import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referenciasDeSkills, SkillResolver } from '../src/aplicacion/reel/skillResolver.js';

test('el Director recibe la skill interna de dirección desde el índice comercial', async () => {
  const resolver = new SkillResolver();
  const solicitud = { rol: 'director', tipoDeMaterial: 'producto', modo: 'comercial' } as const;
  const skills = await resolver.resolver(solicitud);
  const skill = skills.find(({ id }) => id === 'direccion-reel');

  assert.ok(skill);
  assert.equal(skill.version, '1.0.0');
  assert.match(skill.contenido, /parada_humana/);
  assert.match(skill.contenido, /control de 4 s/);
  assert.deepEqual(referenciasDeSkills([skill]), [{ id: skill.id, version: skill.version, sha256: skill.sha256 }]);
  const skillsDelEstratega = await resolver.resolver({ ...solicitud, rol: 'strategist' });
  assert.ok(!skillsDelEstratega.some(({ id }) => id === skill.id));
});
