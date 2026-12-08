import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ZodType } from 'zod';
import { huella } from '../../dominio/reel/huella.js';
import { continuarDireccion } from './continuacionDeDireccion.js';
import { Inventario, ViaDeConfirmacion } from '../../dominio/brief.js';
import { AgentTask, AnalisisDeReferencia, ConceptosDeReel } from '../../dominio/reel/contratos/index.js';
import { validarConceptoParaLectura } from '../../dominio/reel/lecturaDeReferencia.js';
import { PeticionAlProductor, RolDeAgente } from '../../dominio/reel/contratos/agentes.js';
import type { PlanDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import { pautaDeTomas } from '../../dominio/reel/pautaDeTomas.js';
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
  'Construye un gancho, una progresión y un cierre. Declara por plano en adaptacionDeReferencia la técnica reutilizada, el recurso propio, la mejora concreta y el segundo que sustenta la técnica.',
  'Usa las obligaciones de cada tramo y banda. Declara las omisiones y cambios de medio o de aparición en desviaciones.',
  'Para un inserto breve con sujeto quieto o solo movimiento de cámara, usa foto. Reserva vídeo para acciones reales como elevar, verter o cortar, aunque sean cortas. Evita encargar vídeo para cada corte.',
  'Para entre dos y cuatro encuadres breves y consecutivos de un único gesto, asigna el mismo grupoMagi. Ejemplo: agarre de un roll, continuación en detalle y remate frontal. Cada encuadre conserva su shotId y su propio fotograma de referencia. Omite grupoMagi en los demás planos.',
  'Con produccionCompacta, respeta los máximos de planos, brutos y segundos por bruto. Un grupoMagi cuenta como un solo bruto. Monta en un único carril vertical. Omite con motivo los tramos o bandas redundantes.',
  'Identifica el plano más difícil para el control de 4 segundos. El código asigna los rótulos medidos a las celdas.',
].join(' ');

const objetivoEncargo = [
  'ENCARGO POR PLANOS: la persona pidió planos concretos (datos.encargo). Produce exactamente esos planos y ninguno más, en ese orden, con shotId igual al planoId y el medio pedido.',
  'La duración, la cámara, las fuentes y las transiciones las fija el código desde el encargo: tú aportas la acción, los estados inicial y final, la continuidad y el rótulo.',
  'Varios planos pueden compartir el mismo plato y sus fotos: mantén idéntica su identidad y su luz. No hace falta cubrir cada tramo de la referencia; úsala como estilo y ritmo.',
].join(' ');

const objetivoPlanos = [
  'Completa los contratos de plano de la escaleta. Usa los activos exactos permitidos.',
  'Describe estados, contacto, trayectoria, salida y continuidad. Para los rótulos al paso incluye fondo, sujeto y máscara.',
  'Para cada plano de vídeo completa magiEnIngles en inglés con el mismo sujeto, estados, gesto único, agarre, cámara, continuidad y exclusiones. Si no hay agarre, indícalo. Conserva los nombres de producto confirmados.',
  'En grupoMagi usa exactamente el mismo subjectIdentity y primer sourceAsset en todos los contratos. Describe solo la fase del gesto de esa toma y empieza donde acabó la anterior. Planifica unas 25 imágenes útiles por toma a 25 fps, o unas 20 si agrupas cuatro. Usa encuadres claramente distintos. Reserva al menos cuatro fotogramas de margen por toma dentro de los cuatro segundos del bruto.',
  'Cuando haya contacto, indica contactoFrame dentro del plano. Si el sujeto sale por completo, indica el borde del cuadro y antesDelFrame. Da una trayectoria medible con fondo y cámara estables.',
  'Propón TypographySpec solo para rótulos nuevos o adaptaciones. Justifica los cambios en desviacionesTipograficas. El código compila luz, tipografía medida y prompts.',
  'En producción compacta usa targetFrames a 25 fps para la duración útil de los planos de vídeo. El montaje encadena en orden de escaleta y ajusta solo las fotos al tiempo disponible. Compón rótulos en coordenadas del lienzo vertical 1080 × 1920.',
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
  const { reelId, revisionHash, brief, inventario, referencia, lecturaReferencia, encargo } = entrada;
  const serializado = JSON.stringify({ reelId, revisionHash, brief, inventario, referencia, conceptos,
    ...(lecturaReferencia ? { lecturaReferencia } : {}),
    ...(encargo ? { encargo } : {}),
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
    const { reelId, revisionHash, brief, inventario, referencia, presupuesto, privacidad, lecturaReferencia, encargo } = entrada;
    if (encargo) objetivo = `${objetivo} ${objetivoEncargo}`;
    const { fichas: _fichas, ...lectura } = lecturaReferencia ?? {};
    const agentRole = rolPorEtapa[etapa];
    const compacta = pautaDeTomas(referencia);
    const lecturaNativa = referencia.lecturaTemporal;
    const material = lecturaNativa ? etapa === 'planos' ? undefined : {
      duracion: referencia.fuente.duracion,
      bandas: referencia.bandas,
      ...lecturaNativa,
    } : compacta ? {
      fuente: referencia.fuente, bandas: referencia.bandas, tipografia: referencia.tipografia,
      tramos: referencia.tramos.map(tramo => ({
        id: tramo.id, tIn: tramo.tIn, tOut: tramo.tOut, fotogramas: tramo.fotogramas,
        porBanda: tramo.porBanda.map(({ ficha, aptitud: _aptitud, ...banda }) => ({ ...banda, lecturaFotografica: ficha.lecturaFotografica })),
      })),
    } : referencia;
    const perfil = PERFILES_DE_GENERACION[etapa];
    const numeroDePlanos = contextoAdicional && 'escaleta' in contextoAdicional
      ? (contextoAdicional.escaleta as { planos: unknown[] }).planos.length : undefined;
    const ventanaNativa = lecturaNativa ? {
      ...perfil, nivelThinking: 'LOW' as const, margenThinkingTokens: etapa === 'planos' ? 4096 : 2048,
      maxOutputTokens: numeroDePlanos === undefined ? perfil.maxOutputTokens
        : Math.min(perfil.maxOutputTokens, Math.max(4096, numeroDePlanos * 1800)),
    } : undefined;
    const tarea = AgentTask.parse({
      reelId, revisionHash, taskId: `director:${etapa}`, agentRole, objective: objetivo,
      inputs: ['brief', 'inventario', 'referencia', ...(etapa === 'conceptos' ? [] : ['concepto-elegido']),
        ...(etapa === 'planos' ? ['escaleta-validada'] : [])],
      allowedTools: [], allowedEffects: [], outputSchema: `reel/direccion-${etapa}`,
      modelPolicy: { preferred: 'hydrogen', maxEscalation: entrada.economico || compacta ? 'hydrogen' : 'neon' },
      budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
      generacion: compacta ? {
        ...perfil, margenThinkingTokens: 4096,
        maxOutputTokens: etapa === 'planos' ? Math.min(perfil.maxOutputTokens, compacta.planos * 2000) : perfil.maxOutputTokens,
      } : ventanaNativa ?? perfil,
    });
    const skills = await skillResolver.resolver({
      rol: agentRole, encargo: etapa, modo: entrada.modo ?? 'comercial', tipoDeMaterial: entrada.tipoDeMaterial ?? 'producto',
    });
    const resultado = await router.ejecutar(tarea, {
      privacidad,
      datos: { brief, inventario, ...(encargo ? { encargo } : {}), ...(material ? { referencia: material } : {}), ...(lecturaReferencia ? { lecturaReferencia: lectura } : {}),
        skills, restanteUsd: presupuesto.restanteUsd, ...contextoAdicional },
    }, esquema, presupuesto, {
      tipoTarea: 'direccion_creativa', validarSalida,
      ...(lecturaNativa ? { datosDeReparacion: { brief, inventario, ...contextoAdicional, instrucciones: 'Corrige solo el error indicado sin rehacer lo válido.' } } : {}),
    });
    if (resultado.status !== 'completed') {
      throw new Error(resultado.issues[0]?.description ?? `Dirección: ${resultado.status}.`);
    }
    return esquema.parse(resultado.salida);
  }

  return {
    async proponerConceptos(datos) {
      const entrada = validarEntrada(datos);
      const objetivo = entrada.lecturaReferencia ? `${objetivoConceptos} Parte de los mecanismos elegidos, sin repetir el plano a plano de la referencia. `
        + 'Cada concepto debe citar en conserva exactamente los IDs de conservarIds, declarar en cambia qué hará de otra manera y explicar en porQueCambia cómo mejora la pieza. Usa los descartes como exclusiones.' : objetivoConceptos;
      const { conceptos, peticionesAlProductor = [] } = await ejecutar(entrada, 'conceptos', objetivo, RespuestaDeConceptos, {},
        salida => {
          for (const c of salida.conceptos) {
            validarConceptoParaLectura(c, entrada.lecturaReferencia);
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
      const esquemaEscaleta = esquemaDeEscaleta(obligaciones);
      const validarGuion = (salida: z.infer<typeof esquemaEscaleta>) => {
        validarEscaleta(salida, obligaciones, entrada.encargo);
        for (const plano of salida.planos) {
          if (entrada.referencia.lecturaTemporal) {
            const adaptacion = plano.adaptacionDeReferencia;
            const tramo = entrada.referencia.tramos.find(t => t.id === plano.tramoId)!;
            if (!adaptacion || adaptacion.segundoReferencia < tramo.tIn || adaptacion.segundoReferencia >= tramo.tOut) {
              throw new Error(`${plano.shotId}.adaptacionDeReferencia requiere técnica, mejora, recurso y un segundo dentro del tramo.`);
            }
            cotejarDireccion(entrada, [adaptacion.mejora, adaptacion.recurso], []);
          }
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
      };
      const clave = huella(['escaleta/2', lote.huellaDelLote, eleccion.conceptoId, respuestas]);
      const escaleta = await continuarDireccion(entrada.carpetaPlanificacion, clave, esquemaEscaleta, validarGuion,
        () => ejecutar(entrada, 'escaleta', objetivoPlan, esquemaEscaleta, { ...contexto, obligaciones }, validarGuion));
      const { asignaciones, esquema } = prepararFotografia(escaleta, obligaciones);
      let plan!: PlanDeDireccionReel;
      await ejecutar(entrada, 'planos', objetivoPlanos, esquema,
        { ...contexto, escaleta, asignaciones, activosPermitidos: obligaciones.activos, produccionCompacta: obligaciones.produccionCompacta,
          fuentesDelCatalogo: obligaciones.produccionCompacta ? dependencias.catalogo.listar().map(({ familia, archivo }) => ({ familia, archivo })) : undefined,
        }, salida => {
          plan = compilarDireccion(entrada, concepto.id, unirDireccion(escaleta, salida, asignaciones), dependencias, obligaciones);
        });
      return plan;

    },
  };
}
