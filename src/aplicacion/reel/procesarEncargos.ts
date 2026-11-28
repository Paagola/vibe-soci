import { z, type ZodType } from 'zod';
import type { ModoDeReel, TipoDeMaterial, UsoComercial } from '../../dominio/reel/catalogoDeHerramientas.js';
import type { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { peticionDeGasto, type ExpedienteDeReel, type PeticionAlProductor, type RegistroEncargo } from '../../dominio/reel/expediente.js';
import { herramientasFueraDeRol, rolAdmiteMaterial } from '../../dominio/reel/herramientasPorRol.js';
import type { SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { MedioDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { RegistroDeHerramientas, validarUsoComercial } from './registroDeHerramientas.js';
import { referenciasDeSkills, type SkillResuelta, type SkillResolver } from './skillResolver.js';
import { ModelRouter, PresupuestoDeModeloInsuficiente, type OpcionesDeEnrutamiento, type PresupuestoDeModelos } from './modelRouter.js';

export interface OpcionesDeEncargos {
  esquemas: ReadonlyMap<string, ZodType>;
  concurrencia?: number;
  modo?: ModoDeReel;
  tipoDeMaterial?: TipoDeMaterial;
  skillResolver?: SkillResolver;
  catalogoEfectos?: ReadonlyMap<string, { usoComercial: UsoComercial }>;
  autorizarArgon?: OpcionesDeEnrutamiento['autorizarArgon'];
  mediosDelEncargo?: (tarea: AgentTask, expediente: ExpedienteDeReel) => readonly MedioDeModelo[] | Promise<readonly MedioDeModelo[]>;
  criteriosDelEncargo?: (tarea: AgentTask, expediente: ExpedienteDeReel) => Omit<OpcionesDeEnrutamiento, 'autorizarArgon' | 'alPedirEscaladoArgon'>;
}

type Opciones = OpcionesDeEncargos & {
  router: ModelRouter;
  concurrencia: number;
  modo: ModoDeReel;
  registro: RegistroDeHerramientas;
  resolverSkills: (rol: AgentTask['agentRole']) => Promise<SkillResuelta[]>;
};

function validarEncargo(tarea: AgentTask, expediente: ExpedienteDeReel, opciones: Opciones, repetido: boolean): string | undefined {
  if (tarea.reelId !== expediente.reelId || tarea.revisionHash !== expediente.revisionHash) {
    return 'El encargo apunta a otra revisión o reel.';
  }
  if (tarea.agentRole === 'director' || tarea.taskId.startsWith('director:')) return 'El Director solo se invoca desde el bucle.';
  if (!rolAdmiteMaterial(tarea.agentRole, opciones.tipoDeMaterial)) {
    return `El rol ${tarea.agentRole} no se activa para el tipo de material del encargo.`;
  }
  if (repetido) return 'El taskId ya se utilizó en el expediente.';
  const prohibidas = herramientasFueraDeRol(tarea.agentRole, tarea.allowedTools);
  if (prohibidas.length) return `Herramientas fuera de la lista blanca de ${tarea.agentRole}: ${prohibidas.join(', ')}`;
  try {
    const contexto = { rol: tarea.agentRole, modo: opciones.modo, tipoDeMaterial: opciones.tipoDeMaterial };
    for (const id of tarea.allowedTools) opciones.registro.autorizar(id, contexto);
    for (const id of tarea.allowedEffects) {
      const efecto = opciones.catalogoEfectos?.get(id);
      if (!efecto) return `Efecto fuera del catálogo: ${id}.`;
      validarUsoComercial(opciones.modo, { ...efecto, id });
    }
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  if (!opciones.esquemas.has(tarea.outputSchema)) return `Esquema de salida desconocido: ${tarea.outputSchema}`;
  if (!tarea.generacion && !tarea.budget.maxTokens) return 'El encargo requiere un presupuesto de tokens positivo.';
  return undefined;
}

async function ejecutarEncargo(
  tarea: AgentTask, ronda: string, expediente: ExpedienteDeReel, opciones: Opciones, presupuesto: PresupuestoDeModelos,
): Promise<RegistroEncargo> {
  const entradas = expediente.orquestacion.encargos.flatMap(({ tarea: realizada, resultado }) =>
    resultado && (tarea.inputs.includes(realizada.taskId) || resultado.artifactRefs.some(ref => tarea.inputs.includes(ref)))
      ? [{ taskId: realizada.taskId, resultado }]
      : []);
  const esquema = opciones.esquemas.get(tarea.outputSchema)!;
  let peticion: PeticionAlProductor | undefined;
  const incidencias = entradas.flatMap(entrada => entrada.resultado.issues);
  let usadas: RegistroEncargo['skills'];
  try {
    const skills = await opciones.resolverSkills(tarea.agentRole);
    usadas = referenciasDeSkills(skills);
    const resultado = await opciones.router.ejecutar(tarea, {
      privacidad: expediente.privacidad,
      datos: {
        contenido: expediente.contenido, entradas, restanteUsd: presupuesto.restanteUsd,
        ...(skills.length ? { skills } : {}),
      },
      medios: await opciones.mediosDelEncargo?.(tarea, expediente),
    }, esquema.pipe(z.json()), presupuesto, {
      criticidad: incidencias.some(incidencia => incidencia.severity === 'critical') ? 'critical' : undefined,
      confianzaAnterior: Math.min(1, ...entradas.map(entrada => entrada.resultado.confidence)),
      ...opciones.criteriosDelEncargo?.(tarea, expediente),
      autorizarArgon: opciones.autorizarArgon,
      alPedirEscaladoArgon: (problema, estimadoUsd) => {
        peticion = { ...peticionDeGasto(tarea, estimadoUsd), objetivo: `Autorizar escalado a Argon: ${problema.description}` };
      },
    });
    return { tarea, ronda, estado: 'ejecutado', resultado, peticion, skills: usadas };
  } catch (error) {
    const motivo = error instanceof Error ? error.message : String(error);
    if (error instanceof PresupuestoDeModeloInsuficiente) {
      return { tarea, ronda, estado: 'peticion_productor', motivo, peticion: peticionDeGasto(tarea, error.estimadoUsd) };
    }
    return { tarea, ronda, estado: 'fallido', motivo, skills: usadas };
  }
}

export async function procesarEncargos(
  expediente: ExpedienteDeReel, ronda: string, tareas: readonly AgentTask[],
  opciones: Opciones, sesion: SesionDeExpedienteReel, presupuesto: PresupuestoDeModelos,
): Promise<PeticionAlProductor[]> {
  const historial = expediente.orquestacion.encargos;
  const registrados = new Map(historial.filter(encargo => encargo.ronda === ronda).map(encargo => [encargo.tarea.taskId, encargo]));
  const anteriores = new Map<string, RegistroEncargo>();
  for (const encargo of historial) {
    if (encargo.ronda !== ronda && !anteriores.has(encargo.tarea.taskId)) anteriores.set(encargo.tarea.taskId, encargo);
  }
  const pendientes = new Map<string, AgentTask>();
  const duplicados = new Set<string>();

  for (const tarea of tareas) {
    if (registrados.has(tarea.taskId)) continue;
    if (pendientes.has(tarea.taskId)) duplicados.add(tarea.taskId);
    pendientes.set(tarea.taskId, tarea);
  }

  const guardar = async (registros: readonly RegistroEncargo[]) => {
    for (const encargo of registros) {
      const { estado, tarea, motivo, resultado } = encargo;
      historial.push(encargo);
      registrados.set(tarea.taskId, encargo);
      pendientes.delete(tarea.taskId);
      const evento = {
        tipo: `encargo_${estado}`, taskId: tarea.taskId, agente: tarea.agentRole,
        motivo, estadoResultado: resultado?.status, evidencias: resultado?.evidence,
      };
      sesion.registrar(evento);
    }
    await sesion.guardar(expediente);
  };

  const rechazar = (tarea: AgentTask, motivo: string): RegistroEncargo => ({ tarea, ronda, estado: 'rechazado', motivo });
  const rechazados = Array.from(pendientes.values()).flatMap(tarea => {
    const motivo = validarEncargo(tarea, expediente, opciones, duplicados.has(tarea.taskId) || anteriores.has(tarea.taskId));
    return motivo ? [rechazar(tarea, motivo)] : [];
  });
  if (rechazados.length) await guardar(rechazados);

  while (pendientes.size) {
    const hayDependenciaFallida = (entrada: string) => {
      const dependencia = anteriores.get(entrada) ?? registrados.get(entrada);
      return dependencia && dependencia.resultado?.status !== 'completed';
    };
    const fallidos = Array.from(pendientes.values()).flatMap(tarea => {
      const dependencia = tarea.inputs.find(hayDependenciaFallida);
      return dependencia ? [rechazar(tarea, `La dependencia ${dependencia} no produjo un resultado utilizable.`)] : [];
    });
    if (fallidos.length) {
      await guardar(fallidos);
      continue;
    }
    const disponibles = Array.from(pendientes.values())
      .filter(tarea => !tarea.inputs.some(entrada => pendientes.has(entrada)))
      .slice(0, opciones.concurrencia);
    if (!disponibles.length) {
      await guardar(Array.from(pendientes.values(), tarea => rechazar(tarea, 'Dependencias cíclicas entre encargos.')));
      break;
    }
    const resultados = await Promise.all(disponibles.map(tarea => ejecutarEncargo(tarea, ronda, expediente, opciones, presupuesto)));
    await guardar(resultados);
  }
  return Array.from(registrados.values()).flatMap(encargo => encargo.peticion ? [encargo.peticion] : []);
}
