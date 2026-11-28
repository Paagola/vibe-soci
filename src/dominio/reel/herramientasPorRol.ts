import { HERRAMIENTAS_REGISTRADAS, type RolDeHerramienta, type TipoDeMaterial } from './catalogoDeHerramientas.js';
import type { AgentTask } from './contratos/agentes.js';
import { RolDeAgente } from './roles.js';

/** Permisos de los agentes con modelo. El Productor de código se valida en el registro. */
function porRol(rol: AgentTask['agentRole']): readonly string[] {
  return Object.freeze(HERRAMIENTAS_REGISTRADAS
    .filter(herramienta => herramienta.disponibilidad !== 'solo_referencia' && herramienta.rolesPermitidos.includes(rol))
    .map(herramienta => herramienta.id));
}

export const HERRAMIENTAS_POR_ROL = Object.freeze(Object.fromEntries(
  RolDeAgente.options.map(rol => [rol, porRol(rol)]),
)) as Readonly<Record<AgentTask['agentRole'], readonly string[]>>;

export function herramientasFueraDeRol(rol: AgentTask['agentRole'], herramientas: readonly string[]): string[] {
  return herramientas.filter(herramienta => !HERRAMIENTAS_POR_ROL[rol]?.includes(herramienta));
}

export function rolAdmiteMaterial(rol: RolDeHerramienta, tipoDeMaterial?: TipoDeMaterial): boolean {
  return rol !== 'talking_head_editor' || tipoDeMaterial === 'talking-head';
}
