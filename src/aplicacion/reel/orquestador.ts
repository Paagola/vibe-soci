import { PERFILES_DE_GENERACION } from './perfilesDeGeneracion.js';
import { ModoDeReel } from '../../dominio/reel/catalogoDeHerramientas.js';
import { DecisionDelDirector, RolDeAgente, type AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { peticionDeGasto, type ExpedienteDeReel, type PeticionAlProductor } from '../../dominio/reel/expediente.js';
import type { AlmacenExpedientesReel, SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { MedioDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { procesarEncargos, type OpcionesDeEncargos } from './procesarEncargos.js';
import { RegistroDeHerramientas } from './registroDeHerramientas.js';
import { SkillResolver, referenciasDeSkills } from './skillResolver.js';
import { ModelRouter, PresupuestoDeModeloInsuficiente } from './modelRouter.js';

export interface OpcionesDeOrquestacion extends OpcionesDeEncargos {
  almacen: AlmacenExpedientesReel;
  router: ModelRouter;
  maxRondas?: number;
  maxTokensDirector?: number;
  maxOutputTokensDirector?: number;
  mediosDelDirector?: (expediente: ExpedienteDeReel) => readonly MedioDeModelo[] | Promise<readonly MedioDeModelo[]>;
}

function tareaDeDirector(expediente: ExpedienteDeReel, maxOutputTokens: number): AgentTask {
  const { reelId, revisionHash, orquestacion } = expediente;
  return {
    taskId: `director:${orquestacion.decisiones.length + 1}`, reelId, revisionHash, agentRole: RolDeAgente.enum.director,
    objective: 'Lee el expediente vigente y decide el siguiente paso. Encarga trabajo solo a los roles habilitados. '
      + 'Especifica la ventana generacion de cada encargo y su tope económico cuando proceda. '
      + 'Usa las peticiones al Productor para gastos y paradas humanas. Identifica dependencias en inputs por taskId.',
    inputs: [], allowedTools: [], allowedEffects: [], outputSchema: 'DecisionDelDirector',
    modelPolicy: { preferred: 'neon', maxEscalation: 'neon' },
    budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
    generacion: { ...PERFILES_DE_GENERACION.decision, maxOutputTokens },
  };
}

function registrarPeticion(sesion: SesionDeExpedienteReel, peticion: PeticionAlProductor): void {
  const evento = { tipo: 'peticion_productor', peticion };
  sesion.registrar(evento);
}

export async function orquestarReel(reelId: string, opciones: OpcionesDeOrquestacion): Promise<ExpedienteDeReel> {
  const { almacen, router, concurrencia = 2, maxRondas = 20, tipoDeMaterial } = opciones;
  const maxOutputTokens = opciones.maxOutputTokensDirector ?? opciones.maxTokensDirector ?? PERFILES_DE_GENERACION.decision.maxOutputTokens;
  const modo = ModoDeReel.parse(opciones.modo ?? 'comercial');
  const registro = new RegistroDeHerramientas();
  const resolver = opciones.skillResolver ?? new SkillResolver();
  const resolverSkills = (rol: AgentTask['agentRole']) =>
    tipoDeMaterial || rol === RolDeAgente.enum.director
      ? resolver.resolver({ rol, tipoDeMaterial: tipoDeMaterial ?? 'producto', modo }) : Promise.resolve([]);
  const herramientasPorRol = Object.fromEntries(
    RolDeAgente.options.map(rol => [rol, registro.paraRol({ rol, modo, tipoDeMaterial })]),
  );
  for (const limite of [concurrencia, maxRondas, maxOutputTokens]) {
    if (!Number.isSafeInteger(limite) || limite < 1) throw new RangeError('Los límites del orquestador deben ser enteros positivos.');
  }

  return almacen.conExpediente(reelId, async sesion => {
    let expediente = await sesion.leer();
    const comprometidoUsd = await sesion.gastoRegistradoUsd() + (await sesion.reservasDeModeloUsd?.() ?? 0);
    const presupuesto = router.crearPresupuesto(comprometidoUsd, evento => sesion.registrar(evento));

    while (expediente.orquestacion.estado === 'continuar') {
      if (!expediente.orquestacion.rondaActiva) {
        if (expediente.orquestacion.decisiones.length >= maxRondas) {
          await cerrar(expediente, sesion, 'bloqueado', 'Se alcanzó el límite de rondas del Director.');
          break;
        }
        const tarea = tareaDeDirector(expediente, maxOutputTokens);
        try {
          const skills = await resolverSkills(RolDeAgente.enum.director);
          const { salida: decision, ...resultado } = await router.ejecutar(tarea, {
            privacidad: expediente.privacidad,
            datos: {
              ...expediente, restanteUsd: presupuesto.restanteUsd,
              herramientasPorRol, esquemasDeSalida: [...opciones.esquemas.keys()],
              ...(skills.length ? { skills } : {}),
            },
            medios: await opciones.mediosDelDirector?.(expediente),
          }, DecisionDelDirector, presupuesto);
          if (resultado.status !== 'completed') {
            const evento = { tipo: 'decision_fallida', taskId: tarea.taskId, resultado, skills: referenciasDeSkills(skills) };
            sesion.registrar(evento);
            await cerrar(expediente, sesion, 'bloqueado', resultado.issues[0]?.description ?? resultado.status);
            break;
          }
          expediente.orquestacion.decisiones.push({
            taskId: tarea.taskId, decision, resultado, skills: referenciasDeSkills(skills),
          });
          expediente.orquestacion.rondaActiva = true;
          await sesion.guardar(expediente);
        } catch (error) {
          if (error instanceof PresupuestoDeModeloInsuficiente) {
            const peticion = peticionDeGasto(tarea, error.estimadoUsd);
            expediente.orquestacion.peticionesAlProductor.push(peticion);
            registrarPeticion(sesion, peticion);
            await cerrar(expediente, sesion, 'parada_humana', error.message);
          } else {
            await cerrar(expediente, sesion, 'bloqueado', error instanceof Error ? error.message : String(error));
          }
          break;
        }
      }

      const ronda = expediente.orquestacion.decisiones.at(-1);
      if (!ronda) throw new Error('El expediente tiene una ronda activa sin decisión del Director.');
      const { decision } = ronda;
      const requiereRevision = decision.peticionesAlProductor.some(peticion => peticion.tipo !== 'gasto');
      const peticiones = requiereRevision ? [] : await procesarEncargos(expediente, ronda.taskId, decision.encargos, { ...opciones, concurrencia, modo, registro, resolverSkills }, sesion, presupuesto);
      peticiones.push(...decision.peticionesAlProductor);
      for (const peticion of peticiones) registrarPeticion(sesion, peticion);
      expediente.orquestacion.peticionesAlProductor.push(...peticiones);
      expediente.orquestacion.rondaActiva = false;

      const paso = peticiones.length ? 'parada_humana' : decision.siguientePaso;
      if (paso !== 'continuar') {
        await cerrar(expediente, sesion, paso, decision.motivo);
        break;
      }
      await sesion.guardar(expediente);
      expediente = await sesion.leer();
    }
    return expediente;
  });
}

async function cerrar(
  expediente: ExpedienteDeReel, sesion: SesionDeExpedienteReel, estado: ExpedienteDeReel['orquestacion']['estado'], motivo: string,
): Promise<void> {
  Object.assign(expediente.orquestacion, { estado, motivo });
  await sesion.guardar(expediente);
  const evento = { tipo: 'estado_reel', reelId: expediente.reelId, estado, motivo };
  sesion.registrar(evento);
}
