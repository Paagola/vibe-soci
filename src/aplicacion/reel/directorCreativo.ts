import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ZodType } from 'zod';
import { Inventario, ViaDeConfirmacion } from '../../dominio/brief.js';
import { AgentTask, AnalisisDeReferencia, ConceptosDeReel } from '../../dominio/reel/contratos/index.js';
import { PeticionAlProductor, RolDeAgente } from '../../dominio/reel/contratos/agentes.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import type { DirectorCreativoReel, EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
import type { ModelRouter } from './modelRouter.js';
import { esquemaDeEscaleta, prepararFotografia, unirDireccion, validarEscaleta } from './escaletaDeDireccion.js';
import { precompilarDireccion } from './obligacionesDeDireccion.js';
import { PERFILES_DE_GENERACION } from './perfilesDeGeneracion.js';
import { cotejarDireccion, compilarDireccion } from './planDeDireccion.js';
import { SkillResolver } from './skillResolver.js';
import type { BibliotecaTipograficaReel } from './tipografiaDeReel.js';

interface DependenciasDeDireccion extends BibliotecaTipograficaReel {
  router: ModelRouter;
  skillResolver?: SkillResolver;
}

const objetivoConceptos = [
  'Propón exactamente tres conceptos con mecanismos editoriales distintos y prueba visible.',
  'Cada uno necesita titular, gancho, nombres literales del inventario confirmado y escaleta resumida.',
  'Deja la elección al usuario. Si una revisión del gancho cambia el corte, pide revision_creativa con el ID del concepto o una aclaracion concreta.',
].join(' ');

const objetivoPlan = [
  'Desarrolla exclusivamente el concepto elegido en orden de montaje.',
  'Usa las obligaciones de cada tramo y banda. Declara las omisiones y cambios de medio o de aparición en desviaciones.',
  'Identifica el plano más difícil para el control de 4 segundos. El código asigna los rótulos medidos a las celdas.',
].join(' ');

const objetivoPlanos = [
  'Completa los contratos de plano de la escaleta. Usa los activos exactos permitidos.',
  'Describe estados, contacto, trayectoria, salida y continuidad. Para los rótulos al paso incluye fondo, sujeto y máscara.',
  'Para cada plano de vídeo completa magiEnIngles en inglés con el mismo sujeto, estados, gesto único, agarre, cámara, continuidad y exclusiones. Si no hay agarre, indícalo. Conserva los nombres de producto confirmados.',
  'Cuando haya contacto, indica contactoFrame dentro del plano. Si el sujeto sale por completo, indica el borde del cuadro y antesDelFrame. Da una trayectoria medible con fondo y cámara estables.',
  'Propón TypographySpec solo para rótulos nuevos o adaptaciones. Justifica los cambios en desviacionesTipograficas. El código compila luz, tipografía medida y prompts.',
].join(' ');

const RespuestaDeConceptos = ConceptosDeReel.extend({
  peticionesAlProductor: z.array(PeticionAlProductor).max(5).optional(),
});

const rolPorEtapa = {
  conceptos: RolDeAgente.enum.strategist,
  escaleta: RolDeAgente.enum.strategist,
  planos: RolDeAgente.enum.photo_art_director,
} as const;

function validarEntrada(entrada: EntradaDireccionReel): EntradaDireccionReel {
  const inventario = Inventario.parse(entrada.inventario);
  if (inventario.estado !== 'CONFIRMADO') throw new Error('El Director requiere un inventario confirmado por el usuario.');
  return { ...entrada, inventario, brief: structuredClone(entrada.brief), referencia: AnalisisDeReferencia.parse(entrada.referencia) };
}

/** Huella del lote para una entrada concreta (la comprueba `planificar`). */
export function huellaDelLote(entrada: EntradaDireccionReel, conceptos: ConceptosDeReel['conceptos'],
  peticionesAlProductor: PeticionAlProductor[] = []): string {
  const { reelId, revisionHash, brief, inventario, referencia } = entrada;
  const serializado = JSON.stringify({ reelId, revisionHash, brief, inventario, referencia, conceptos,
    ...(peticionesAlProductor.length ? { peticionesAlProductor } : {}) }, (_, valor) =>
    valor && typeof valor === 'object' && !Array.isArray(valor)
      ? Object.fromEntries(Object.entries(valor).sort(([a], [b]) => a.localeCompare(b)))
      : valor);
  return createHash('sha256').update(serializado).digest('hex');
}

export function crearDirectorCreativoReel(dependencias: DependenciasDeDireccion): DirectorCreativoReel {
  const { router, skillResolver = new SkillResolver() } = dependencias;

  async function ejecutar<T>(entrada: EntradaDireccionReel, etapa: keyof typeof rolPorEtapa,
    objetivo: string, esquema: ZodType<T>, contextoAdicional: object = {}, validarSalida?: (salida: T) => void): Promise<T> {
    const { reelId, revisionHash, brief, inventario, referencia, presupuesto, privacidad } = entrada;
    const agentRole = rolPorEtapa[etapa];
    const tarea = AgentTask.parse({
      reelId, revisionHash, taskId: `director:${etapa}`, agentRole, objective: objetivo,
      inputs: ['brief', 'inventario', 'referencia', ...(etapa === 'conceptos' ? [] : ['concepto-elegido']),
        ...(etapa === 'planos' ? ['escaleta-validada'] : [])],
      allowedTools: [], allowedEffects: [], outputSchema: `reel/direccion-${etapa}`,
      modelPolicy: { preferred: 'hydrogen', maxEscalation: entrada.economico ? 'hydrogen' : 'neon' },
      budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
      generacion: PERFILES_DE_GENERACION[etapa],
    });
    const skills = await skillResolver.resolver({
      rol: agentRole, encargo: etapa, modo: entrada.modo ?? 'comercial', tipoDeMaterial: entrada.tipoDeMaterial ?? 'producto',
    });
    const resultado = await router.ejecutar(tarea, {
      privacidad,
      datos: { brief, inventario, referencia, skills, restanteUsd: presupuesto.restanteUsd, ...contextoAdicional },
    }, esquema, presupuesto, { tipoTarea: 'direccion_creativa', validarSalida });
    if (resultado.status !== 'completed') {
      throw new Error(resultado.issues[0]?.description ?? `Dirección: ${resultado.status}.`);
    }
    return esquema.parse(resultado.salida);
  }

  return {
    async proponerConceptos(datos) {
      const entrada = validarEntrada(datos);
      const { conceptos, peticionesAlProductor = [] } = await ejecutar(entrada, 'conceptos', objetivoConceptos, RespuestaDeConceptos, {},
        salida => {
          for (const c of salida.conceptos) {
            cotejarDireccion(entrada, [c.titular, c.gancho, c.prueba, ...c.escaletaResumida], c.fuenteInventario);
          }
          for (const peticion of salida.peticionesAlProductor ?? []) {
            if (peticion.tipo === 'revision_creativa' && !salida.conceptos.some(c => c.id === peticion.artefactoRef)) {
              throw new Error(`peticionesAlProductor.artefactoRef «${peticion.artefactoRef}» no identifica un concepto del lote.`);
            }
          }
        });
      return { reelId: entrada.reelId, revisionHash: entrada.revisionHash,
        huellaDelLote: huellaDelLote(entrada, conceptos, peticionesAlProductor),
        siguientePaso: 'parada_humana', conceptos, peticionesAlProductor };

    },

    async planificar(datos, lote, eleccion) {
      const entrada = validarEntrada(datos);
      if (lote?.siguientePaso !== 'parada_humana' || !ViaDeConfirmacion.safeParse(eleccion?.via).success) {
        throw new Error('La escaleta requiere una elección humana del concepto.');
      }
      if (lote.reelId !== entrada.reelId || lote.revisionHash !== entrada.revisionHash
        || eleccion.revisionHash !== entrada.revisionHash) {
        throw new Error('La elección debe corresponder a los conceptos de la revisión vigente.');
      }
      const { conceptos } = ConceptosDeReel.parse({ conceptos: lote.conceptos });
      const peticiones = z.array(PeticionAlProductor).parse(lote.peticionesAlProductor ?? []);
      if (eleccion.huellaDelLote !== lote.huellaDelLote || lote.huellaDelLote !== huellaDelLote(entrada, conceptos, peticiones)) {
        throw new Error('La elección debe corresponder al lote exacto de la revisión vigente.');
      }
      const concepto = conceptos.find(c => c.id === eleccion.conceptoId);
      if (!concepto) throw new Error('Elige un concepto del lote propuesto.');
      cotejarDireccion(entrada, [concepto.titular, concepto.gancho, concepto.prueba, ...concepto.escaletaResumida], concepto.fuenteInventario);
      const respuestas = z.array(z.strictObject({
        peticion: z.int().nonnegative(), respuesta: z.string().trim().min(1),
      })).parse(eleccion.respuestasAlProductor ?? []);
      if (respuestas.length !== peticiones.length || new Set(respuestas.map(r => r.peticion)).size !== peticiones.length
        || respuestas.some(r => r.peticion >= peticiones.length)) {
        throw new Error('La escaleta requiere una respuesta humana para cada petición del lote.');
      }
      const obligaciones = precompilarDireccion(entrada);
      const contexto = { concepto, respuestasAlProductor: respuestas.map(r => ({ ...peticiones[r.peticion], respuesta: r.respuesta })) };
      const escaleta = await ejecutar(entrada, 'escaleta', objetivoPlan, esquemaDeEscaleta(obligaciones),
        { ...contexto, obligaciones }, salida => {
          validarEscaleta(salida, obligaciones);
          for (const plano of salida.planos) {
            try {
              cotejarDireccion(entrada, [plano.storyFunction], plano.elementos);
            } catch (error) {
              throw new Error(`${plano.tramoId}/${plano.bandaId} · ${plano.shotId}.storyFunction/elementos: ${(error as Error).message}`, { cause: error });
            }
          }
          for (const r of salida.rotulos) {
            try {
              cotejarDireccion(entrada, [r.texto], []);
            } catch (error) {
              throw new Error(`rotulos.${r.id}.texto: ${(error as Error).message}`, { cause: error });
            }
          }
        });
      const { asignaciones, esquema } = prepararFotografia(escaleta, obligaciones);
      let plan!: PlanDeDireccionReel;
      await ejecutar(entrada, 'planos', objetivoPlanos, esquema,
        { ...contexto, escaleta, asignaciones, activosPermitidos: obligaciones.activos }, salida => {
          plan = compilarDireccion(entrada, concepto.id, unirDireccion(escaleta, salida, asignaciones), dependencias, obligaciones);
        });
      return plan;

    },
  };
}
