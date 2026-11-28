import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RolDeHerramienta } from '../src/dominio/reel/catalogoDeHerramientas.js';
import {
  BYTES_MAXIMOS_SKILL, cabeceraDeSkill, herramientasCitadas, incidenciasDeSkill,
} from '../src/dominio/reel/lintSkillInterna.js';
import { SkillResolver } from '../src/aplicacion/reel/skillResolver.js';

const raiz = fileURLToPath(new URL('../recursos/reel/skills/', import.meta.url));
const herramientas = JSON.parse(readFileSync(new URL('../recursos/reel/herramientas.json', import.meta.url), 'utf8')) as
  Array<{ id: string; rolesPermitidos: string[] }>;
const indice = JSON.parse(readFileSync(join(raiz, 'indice.json'), 'utf8')) as
  Array<{ id: string; rol: string; version: string; sha256: string; estado: string }>;

function skillsEnDisco(directorio = raiz): string[] {
  return readdirSync(directorio).flatMap(nombre => {
    const ruta = join(directorio, nombre);
    if (statSync(ruta).isDirectory()) return skillsEnDisco(ruta);
    return nombre === 'SKILL.md' ? [ruta] : [];
  });
}

describe('linter de skills internas', () => {
  it('detecta MCP, motores ajenos y shell libre', () => {
    const malo = [
      'Usa el MCP de Higgsfield para cotizar.',
      'Si falla, prueba con Kling 3.0 o Seedance.',
      '```bash\nffmpeg -i in.mp4 out.mp4\n```',
      '$ npx hyperframes render',
    ].join('\n');
    const motivos = incidenciasDeSkill(malo).map(({ motivo }) => motivo);
    for (const esperado of ['MCP', 'motor ajeno: Kling', 'motor ajeno: Seedance', 'bloque de shell', 'línea de comando']) {
      assert.ok(motivos.includes(esperado), `falta ${esperado}`);
    }
  });

  it('no confunde el español corriente con nombres prohibidos', () => {
    const bueno = 'Veo el tramo 2 con su fotograma. Se pide al Productor un control de 4 s de Magi 2 por la API de Higgsfield.\n> Cita de la referencia.';
    assert.deepEqual(incidenciasDeSkill(bueno), []);
  });
});

describe('skills internas en recursos/reel/skills', () => {
  const ficheros = skillsEnDisco();

  for (const fichero of ficheros) {
    const ruta = relative(raiz, fichero);
    const [rol, id] = ruta.split('/');
    const texto = readFileSync(fichero, 'utf8');

    it(`${ruta}: no menciona MCP, motores fuera de Nano/Magi ni comandos shell libres`, () => {
      assert.deepEqual(incidenciasDeSkill(texto), []);
    });

    it(`${ruta}: ruta válida; si lleva cabecera de reescritura, cabecera y tamaño válidos`, (t) => {
      assert.ok(RolDeHerramienta.safeParse(rol).success, `rol desconocido: ${rol}`);
      const cabecera = cabeceraDeSkill(texto);
      if (!cabecera?.fuentes) return t.skip('skill sin procedencia de la auditoría 3b');
      assert.equal(cabecera.id, id);
      assert.equal(cabecera.rol, rol);
      assert.ok(cabecera.fuentes, 'falta la procedencia (fuentes)');
      assert.ok(Buffer.byteLength(texto) <= BYTES_MAXIMOS_SKILL, `${Buffer.byteLength(texto)} bytes > ${BYTES_MAXIMOS_SKILL}`);
    });

    it(`${ruta}: solo cita herramientas registradas y permitidas a su rol`, () => {
      const familias = new Set(herramientas.map(({ id: h }) => h.split('.')[0]));
      for (const citada of herramientasCitadas(texto).filter(h => familias.has(h.split('.')[0]))) {
        const registrada = herramientas.find(({ id: h }) => h === citada);
        assert.ok(registrada, `herramienta no registrada: ${citada}`);
        assert.ok(registrada.rolesPermitidos.includes(rol!), `${citada} no está permitida a ${rol}`);
      }
    });
  }

  it('el índice apunta a skills existentes con su SHA-256 y el resolver lo acepta', () => {
    new SkillResolver();
    for (const { id, rol, sha256 } of indice) {
      const bytes = readFileSync(join(raiz, rol, id, 'SKILL.md'));
      assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, `${rol}/${id}`);
    }
  });

  it('solo las skills aprobadas pueden entregarse; las pendientes de medición quedan inactivas', async () => {
    const resolver = new SkillResolver();
    for (const { rol, id, estado } of indice.filter(({ estado: e }) => e !== 'aprobada')) {
      for (const tipoDeMaterial of ['producto', 'talking-head', 'referencia', 'demo-web', '3d'] as const) {
        const entregadas = await resolver.resolver({ rol: rol as never, tipoDeMaterial, modo: 'investigacion' });
        assert.ok(!entregadas.some(skill => skill.id === id), `${rol}/${id} (${estado}) no debe entregarse`);
      }
    }
  });
});
