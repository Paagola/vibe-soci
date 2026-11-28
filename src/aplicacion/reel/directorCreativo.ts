import { createHash } from 'node:crypto';
import type { ZodType } from 'zod';
import { Inventario, ViaDeConfirmacion } from '../../dominio/brief.js';
import { AgentTask, AnalisisDeReferencia, ConceptosDeReel } from '../../dominio/reel/contratos/index.js';
import { BorradorDeDireccionReel } from '../../dominio/reel/contratos/direccion.js';
import type { DirectorCreativoReel, EntradaDireccionReel } from '../../puertos/DirectorCreativo.js';
import type { ModelRouter } from './modelRouter.js';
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
  'Devuelve solo conceptos y deja la elección al usuario.',
].join(' ');

const objetivoPlan = [
  'Desarrolla exclusivamente el concepto elegido por el usuario en orden de montaje.',
  'Asocia cada plano a tramo, banda e inicio en frames. Usa identificadores exactos de activos del brief o la referencia.',
  'Conserva en vídeo los tramos de vídeo o inscribe una desviación de medio para cada plano afectado.',
  'Usa los índices de los rótulos medidos y vincula sus IDs a las capas. La medida se resuelve por código si omites spec.',
  'Para toda aparición al paso, indica capa de sujeto y máscara. Anota cambios de tipografía, omisiones y adaptaciones de puesta en escena.',
  'Señala el plano más difícil para el control de 4 segundos y explica el riesgo.',
  'Describe estados, contacto, trayectoria, salida y continuidad. El sistema compila iluminación y prompts a partir del inventario confirmado.',
].join(' ');

function validarEntrada(entrada: EntradaDireccionReel): EntradaDireccionReel {
  const inventario = Inventario.parse(entrada.inventario);
  if (inventario.estado !== 'CONFIRMADO') throw new Error('El Director requiere un inventario confirmado por el usuario.');
  return { ...entrada, inventario, brief: structuredClone(entrada.brief), referencia: AnalisisDeReferencia.parse(entrada.referencia) };
}

function huellaDelLote(entrada: EntradaDireccionReel, conceptos: ConceptosDeReel['conceptos']): string {
  const { reelId, revisionHash, brief, inventario, referencia } = entrada;
  const serializado = JSON.stringify({ reelId, revisionHash, brief, inventario, referencia, conceptos }, (_, valor) =>
    valor && typeof valor === 'object' && !Array.isArray(valor)
      ? Object.fromEntries(Object.entries(valor).sort(([a], [b]) => a.localeCompare(b)))
      : valor);
  return createHash('sha256').update(serializado).digest('hex');
}

export function crearDirectorCreativoReel(dependencias: DependenciasDeDireccion): DirectorCreativoReel {
  const { router, skillResolver = new SkillResolver() } = dependencias;

  async function ejecutar<T>(entrada: EntradaDireccionReel, etapa: 'conceptos' | 'escaleta',
    objetivo: string, esquema: ZodType<T>, contextoAdicional: object = {}): Promise<T> {
    const { reelId, revisionHash, brief, inventario, referencia, presupuesto, privacidad } = entrada;
    const tarea = AgentTask.parse({
      reelId, revisionHash, taskId: `director:${etapa}`, agentRole: 'director', objective: objetivo,
      inputs: ['brief', 'inventario', 'referencia', ...(etapa === 'escaleta' ? ['concepto-elegido'] : [])],
      allowedTools: [], allowedEffects: [], outputSchema: `reel/direccion-${etapa}`,
      modelPolicy: { preferred: 'neon', ...(entrada.economico ? { maxEscalation: 'hydrogen' } : {}) },
      budget: { maxTokens: etapa === 'conceptos' ? 3000 : 8000, maxToolCalls: 0, maxRenderSeconds: 0 },
    });
    const skills = await skillResolver.resolver({
      rol: 'director', modo: entrada.modo ?? 'comercial', tipoDeMaterial: entrada.tipoDeMaterial ?? 'producto',
    });
    const resultado = await router.ejecutar(tarea, {
      privacidad,
      datos: { brief, inventario, referencia, skills, restanteUsd: presupuesto.restanteUsd, ...contextoAdicional },
    }, esquema, presupuesto);
    if (resultado.status !== 'completed') {
      throw new Error(resultado.issues[0]?.description ?? `Dirección: ${resultado.status}.`);
    }
    return esquema.parse(resultado.salida);
  }

  return {
    async proponerConceptos(datos) {
      const entrada = validarEntrada(datos);
      const { conceptos } = await ejecutar(entrada, 'conceptos', objetivoConceptos, ConceptosDeReel);
      for (const c of conceptos) {
        cotejarDireccion(entrada, [c.titular, c.gancho, c.prueba, ...c.escaletaResumida], c.fuenteInventario);
      }
      return { reelId: entrada.reelId, revisionHash: entrada.revisionHash, huellaDelLote: huellaDelLote(entrada, conceptos),
        siguientePaso: 'parada_humana', conceptos };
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
      if (eleccion.huellaDelLote !== lote.huellaDelLote || lote.huellaDelLote !== huellaDelLote(entrada, conceptos)) {
        throw new Error('La elección debe corresponder al lote exacto de la revisión vigente.');
      }
      const concepto = conceptos.find(c => c.id === eleccion.conceptoId);
      if (!concepto) throw new Error('Elige un concepto del lote propuesto.');
      cotejarDireccion(entrada, [concepto.titular, concepto.gancho, concepto.prueba, ...concepto.escaletaResumida], concepto.fuenteInventario);
      const borrador = await ejecutar(entrada, 'escaleta', objetivoPlan, BorradorDeDireccionReel, { concepto });
      return compilarDireccion(entrada, concepto.id, borrador, dependencias);
    },
  };
}
