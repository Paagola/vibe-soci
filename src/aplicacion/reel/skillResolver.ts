import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import {
  ModoDeReel, RolDeHerramienta, TextoDeCatalogo, TipoDeMaterial, UsoComercial,
} from '../../dominio/reel/catalogoDeHerramientas.js';
import { rolAdmiteMaterial } from '../../dominio/reel/herramientasPorRol.js';
import { ReferenciaDeSkill } from '../../dominio/reel/contratos/agentes.js';

const EncargoDeSkill = z.enum(['conceptos', 'escaleta', 'planos']);

const IndiceDeSkills = z.array(ReferenciaDeSkill.extend({
  rol: RolDeHerramienta,
  tiposDeMaterial: z.array(TipoDeMaterial).nonempty(),
  /** `pendiente_medicion`: reescrita pero sin agente con el que medirla con y sin ella; nunca se entrega. */
  encargos: z.array(EncargoDeSkill).nonempty().optional(),
  estado: z.enum(['aprobada', 'pendiente', 'pendiente_medicion', 'rechazada']),
  /** Resultado de la medición con y sin la skill; obligatorio para aprobarla (fase 3b, paso 4). */
  medicion: z.strictObject({
    fixture: TextoDeCatalogo,
    metrica: TextoDeCatalogo,
    sin: z.number(),
    con: z.number(),
    fecha: z.iso.date(),
  }).optional(),
  licencia: TextoDeCatalogo,
  usoComercial: UsoComercial,
  revisadaEl: z.iso.date().optional(),
  origen: z.strictObject({
    repositorio: TextoDeCatalogo,
    version: TextoDeCatalogo,
    archivos: z.array(TextoDeCatalogo).nonempty(),
    licencia: TextoDeCatalogo,
  }),
}).refine(skill => skill.estado !== 'aprobada' || skill.revisadaEl, {
  path: ['revisadaEl'], message: 'Una skill aprobada requiere fecha de revisión.',
}).refine(skill => !skill.medicion || skill.estado !== 'aprobada' || skill.medicion.con > skill.medicion.sin, {
  path: ['medicion'], message: 'Una skill cuya medición no mejora la métrica no puede aprobarse.',
})).refine(skills => new Set(skills.map(({ rol, id }) => `${rol}/${id}`)).size === skills.length, {
  message: 'El índice contiene una skill duplicada para el mismo rol.',
});

const SolicitudDeSkills = z.strictObject({
  rol: RolDeHerramienta,
  tipoDeMaterial: TipoDeMaterial,
  modo: ModoDeReel,
  encargo: EncargoDeSkill.optional(),
  maxBytes: z.int().nonnegative().max(16_384).default(16_384),
});

const directorio = new URL('../../../recursos/reel/skills/', import.meta.url);
export type SkillResuelta = ReferenciaDeSkill & { contenido: string };

export function referenciasDeSkills(skills: readonly SkillResuelta[]): ReferenciaDeSkill[] | undefined {
  return skills.length ? skills.map(({ id, version, sha256 }) => ({ id, version, sha256 })) : undefined;
}

export class SkillResolver {
  readonly #raiz: string;
  readonly #indice: z.infer<typeof IndiceDeSkills>;

  constructor(origen?: { raiz: string; indice: unknown }) {
    this.#raiz = origen?.raiz ?? fileURLToPath(directorio);
    this.#indice = IndiceDeSkills.parse(origen ? origen.indice
      : JSON.parse(readFileSync(new URL('indice.json', directorio), 'utf8')));
  }

  async resolver(solicitud: z.input<typeof SolicitudDeSkills>): Promise<SkillResuelta[]> {
    const { rol, tipoDeMaterial, modo, encargo, maxBytes } = SolicitudDeSkills.parse(solicitud);
    if (!rolAdmiteMaterial(rol, tipoDeMaterial) || maxBytes === 0) return [];
    const pertinentes = this.#indice.filter(skill => skill.estado === 'aprobada' && skill.rol === rol
      && (!encargo || !skill.encargos || skill.encargos.includes(encargo))
      && skill.tiposDeMaterial.includes(tipoDeMaterial) && (modo === 'investigacion' || skill.usoComercial === 'si'));
    if (!pertinentes.length) return [];

    const raiz = await realpath(this.#raiz);
    const elegidas: SkillResuelta[] = [];
    let restante = maxBytes;
    for (const { id, version, sha256 } of pertinentes) {
      const fichero = join(raiz, rol, id, 'SKILL.md');
      if (await realpath(fichero) !== fichero) throw new Error(`Skill fuera de su ruta interna: ${id}.`);
      const datos = await stat(fichero);
      if (!datos.isFile()) throw new Error(`Skill interna inválida: ${id}.`);
      if (datos.size > restante) continue;
      const bytes = await readFile(fichero);
      if (bytes.length > restante) continue;
      if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
        throw new Error(`SHA-256 incorrecto para la skill ${id}.`);
      }
      restante -= bytes.length;
      elegidas.push({ id, version, sha256, contenido: bytes.toString('utf8') });
    }
    return elegidas;
  }
}
