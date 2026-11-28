import { PERFILES_DE_GENERACION } from './perfilesDeGeneracion.js';
import { z, type ZodType } from 'zod';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { EntradaAnalizadorTemporal, type AnalizadorTemporal, type BandaTemporal, type PreparacionTemporal } from '../../puertos/AnalizadorTemporal.js';
import { RotuloDeReferencia, type MetrologiaDeReferencia, type RotuloMedido } from '../../puertos/MetrologiaDeReferencia.js';
import type { MedioDeModelo, PrivacidadDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { ContradiccionesDeReferencia, LecturaDeCelda, MomentosDeCelda } from './contratosAnalistaTemporal.js';
import type { ModelRouter, PresupuestoDeModelos } from './modelRouter.js';

const Entrada = EntradaAnalizadorTemporal.extend({
  rotulos: RotuloDeReferencia.array().max(24).default([]).refine(rotulos => rotulos.length !== 1,
    'Indica al menos dos rótulos para emparejar una fuente.'),
});

type Celda = AnalisisDeReferencia['tramos'][number]['porBanda'][number];
type Contradiccion = z.output<typeof ContradiccionesDeReferencia>['contradicciones'][number];
type FotogramaLeido = { t: number; rutaLocal: string; cambioRespectoAlAnterior: string; ficha: Celda['ficha']; aptitud: Celda['aptitud'] };
type MedioPreparado = { medio: MedioDeModelo; colores: string[] };

export interface ResultadoDelAnalista {
  analisis: AnalisisDeReferencia;
  hojas: Pick<PreparacionTemporal, 'hoja' | 'hojaDesplazada'>;
  fichasPorCelda: { tramoId: string; bandaId: string; fotogramas: FotogramaLeido[] }[];
  cotejo: { estado: 'coincide' | 'contradicciones' | 'sin_evidencia'; contradicciones: Contradiccion[]; tramosSinMuestra: string[] };
}

interface ContextoAnalista {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  presupuesto: PresupuestoDeModelos;
  /** Sobrescritura de la ventana JSON para una ejecución controlada. */
  maxOutputTokensPorEncargo?: number;
}

interface Dependencias {
  temporal: AnalizadorTemporal;
  metrologia: MetrologiaDeReferencia;
  router: ModelRouter;
  instrucciones: string;
  prepararMedio: (ruta: string, tipo: 'fotograma' | 'hoja') => Promise<MedioPreparado>;
  ahora?: () => Date;
}

function completarFicha(
  fotograma: LecturaDeCelda['fotogramas'][number], colores: string[], banda: BandaTemporal,
  rotulos: readonly RotuloMedido[], fecha: string, hayRotulo: boolean,
): Celda['ficha'] {
  const { rolesPaleta, tipografia, ...ficha } = fotograma.ficha;
  const niveles = tipografia.length ? tipografia : [{ rol: 'TITULAR' as const, clasificacion: 'Sin rótulo visible' }];
  return {
    ...ficha, esquema: 'referencia/ficha@1', analizadaPor: 'GEMINI', analizadaEn: fecha,
    paleta: colores.map((hex, i) => ({ hex, rol: rolesPaleta[i] ?? 'Color medido' })),
    tipografia: niveles.map(nivel => {
      const rotulo = hayRotulo && rotulos.find(({ rol }) => rol === nivel.rol);
      return { ...nivel, escala: rotulo ? rotulo.medida.alturaVersalPx / banda.alto * 100 : undefined };
    }),
  };
}

export class AnalistaDeReferencias {
  constructor(private readonly deps: Dependencias) {}

  async analizar(entrada: z.input<typeof Entrada>, contexto: ContextoAnalista): Promise<ResultadoDelAnalista> {
    const { rotulos, ...peticion } = Entrada.parse(entrada);
    const preparada = await this.deps.temporal.analizar(peticion);
    const medidas = await this.deps.metrologia.medir(preparada, rotulos);
    const fichasPorCelda: ResultadoDelAnalista['fichasPorCelda'] = [];
    const decisiones: AnalisisDeReferencia['decisiones'] = [];
    const tramos: AnalisisDeReferencia['tramos'] = [];
    const previos = new Map<string, { t: number; medio: MedioDeModelo }>();
    const fecha = (this.deps.ahora?.() ?? new Date()).toISOString();

    for (const tramo of preparada.tramos) {
      const porBanda: Celda[] = [];
      for (const banda of preparada.bandas) {
        const evidencia = tramo.evidencias.find(e => e.bandaId === banda.id);
        if (evidencia?.fotogramas.length !== 3 || evidencia.fotogramas.some(f => !f.rutaLocal)) {
          throw new Error(`Sin tres fotogramas de evidencia para ${tramo.id}/${banda.id}.`);
        }
        const muestras = await Promise.all(evidencia.fotogramas.map(f => this.deps.prepararMedio(f.rutaLocal, 'fotograma')));
        if (muestras.some(({ medio, colores }) => !medio.data || !colores.length)) {
          throw new Error(`Evidencia de imagen incompleta para ${tramo.id}/${banda.id}.`);
        }
        const anterior = previos.get(banda.id);
        const rotulosDeBanda = medidas.filter(({ medida, t }) => medida.bandaId === banda.id && t >= tramo.tIn && t < tramo.tOut);
        const medios = muestras.map(({ medio }) => medio);
        if (anterior) medios.push(anterior.medio);
        const tarea = `referencia:${tramo.id}:${banda.id}`;
        const esquema = LecturaDeCelda.superRefine((lectura, ctx) => {
          if (lectura.tramoId !== tramo.id || lectura.bandaId !== banda.id
            || lectura.fotogramas.some((f, i) => f.id !== MomentosDeCelda[i])) {
            ctx.addIssue({ code: 'custom', message: 'La celda debe referirse exactamente a los tres fotogramas de evidencia adjuntos en su orden.' });
          }
        });
        const lectura = await this.ejecutar(contexto, tarea,
          'Describe solo la celda de tramo y banda adjunta e identifica lo que cambia entre fotogramas. Escribe una ficha por cada imagen, sin estimar colores ni escalas.',
          {
            instrucciones: this.deps.instrucciones, tramo: { id: tramo.id, tIn: tramo.tIn, tOut: tramo.tOut }, banda,
            muestras: evidencia.fotogramas.map(({ t }, i) => ({ id: MomentosDeCelda[i], t, adjunto: i + 1, coloresMedidos: muestras[i]!.colores })),
            muestraAnteriorAlTramo: anterior && { t: anterior.t, adjunto: medios.length },
            rotulos: rotulosDeBanda,
          }, medios, esquema);
        previos.set(banda.id, { t: evidencia.fotogramas[2].t, medio: medios[2]! });
        const fotogramas = lectura.fotogramas.map((observacion, i) => ({
          ...evidencia.fotogramas[i]!, aptitud: observacion.aptitud, cambioRespectoAlAnterior: observacion.cambioRespectoAlAnterior,
          ficha: completarFicha(observacion, muestras[i]!.colores, banda, rotulosDeBanda, fecha, lectura.queHaceElTexto.estado !== 'ausente'),
        }));
        fichasPorCelda.push({ tramoId: tramo.id, bandaId: banda.id, fotogramas });
        decisiones.push(...lectura.decisiones.map(decision => ({ ...decision, tramoId: tramo.id, bandaId: banda.id })));
        porBanda.push({
          bandaId: banda.id, queSeVe: lectura.queSeVe, queHaceElSujeto: lectura.queHaceElSujeto,
          queHaceElTexto: lectura.queHaceElTexto, fondo: lectura.fondo, ficha: fotogramas[1]!.ficha, aptitud: fotogramas[1]!.aptitud,
        });
      }
      tramos.push({ id: tramo.id, tIn: tramo.tIn, tOut: tramo.tOut, fotogramas: tramo.fotogramas, porBanda });
    }

    const { fuente, cortes, bandas, hoja, hojaDesplazada } = preparada;
    const analisis = AnalisisDeReferencia.parse({ fuente, cortes, bandas, tramos, decisiones, tipografia: medidas.map(({ medida, t }) => ({ ...medida, tMedicion: t })) });
    const cotejo = await this.cotejar(contexto, analisis, hojaDesplazada);
    return { analisis, fichasPorCelda, hojas: { hoja, hojaDesplazada }, cotejo };
  }

  private async cotejar(
    contexto: ContextoAnalista, analisis: AnalisisDeReferencia, hoja: PreparacionTemporal['hojaDesplazada'],
  ): Promise<ResultadoDelAnalista['cotejo']> {
    const tiempos = hoja.fotogramas.map(f => f.t);
    const tramosSinMuestra = analisis.tramos.filter(t => !tiempos.some(m => t.tIn <= m && m < t.tOut)).map(t => t.id);
    const esquema = ContradiccionesDeReferencia.superRefine(({ contradicciones }, ctx) => {
      for (const [i, contradiccion] of contradicciones.entries()) {
        const { tramoId, bandaId, t } = contradiccion;
        const tramo = analisis.tramos.find(candidato => candidato.id === tramoId);
        if (!tramo?.porBanda.some(banda => banda.bandaId === bandaId) || t < tramo.tIn || t >= tramo.tOut || !tiempos.includes(t)) {
          ctx.addIssue({ code: 'custom', path: ['contradicciones', i], message: 'Cita una muestra real de la segunda hoja en esa celda.' });
        }
      }
    });
    const paginas = hoja.paginas.map(({ fotogramas }, i) => ({ adjunto: i + 1, tiempos: fotogramas.map(f => f.t) }));
    const medios = await Promise.all(hoja.paginas.map(pagina => this.deps.prepararMedio(pagina.rutaLocal, 'hoja')));
    const tramos = analisis.tramos.map(({ id, tIn, tOut, porBanda }) => ({
      id, tIn, tOut, porBanda: porBanda.map(({ ficha, aptitud, ...descripcion }) => descripcion),
    }));
    const { contradicciones } = await this.ejecutar(contexto, 'referencia:cotejo',
      'Contrasta cada descripción del primer paso con la hoja adjunta, desplazada 0,2 s. Marca contradicciones de escena, acción o texto con tramo, banda y marca temporal real. Identifica las bandas por coordenadas.',
      { bandas: analisis.bandas, ancho: analisis.fuente.ancho, alto: analisis.fuente.alto, paginas, tramos, tramosSinMuestra },
      medios.map(({ medio }) => medio), esquema);
    const estado = contradicciones.length ? 'contradicciones' : tramosSinMuestra.length ? 'sin_evidencia' : 'coincide';
    return { estado, contradicciones, tramosSinMuestra };
  }

  private async ejecutar<T>(
    contexto: ContextoAnalista, taskId: string, objective: string, datos: unknown, medios: MedioDeModelo[], esquema: ZodType<T>,
  ): Promise<T> {
    const tarea = AgentTask.parse({
      reelId: contexto.reelId, revisionHash: contexto.revisionHash, taskId,
      agentRole: 'reference_analyst', objective, inputs: [], allowedTools: [], allowedEffects: [],
      outputSchema: taskId === 'referencia:cotejo' ? 'ContradiccionesDeReferencia' : 'LecturaDeCelda',
      modelPolicy: { preferred: 'hydrogen', maxEscalation: 'hydrogen' },
      budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
      generacion: {
        ...(taskId === 'referencia:cotejo' ? PERFILES_DE_GENERACION.cotejo : PERFILES_DE_GENERACION.analisis),
        ...(contexto.maxOutputTokensPorEncargo === undefined ? {} : { maxOutputTokens: contexto.maxOutputTokensPorEncargo }),
      },
    });
    const resultado = await this.deps.router.ejecutar(tarea, { privacidad: contexto.privacidad, datos, medios }, esquema, contexto.presupuesto);
    if (resultado.status !== 'completed') throw new Error(`El analista no completó ${taskId}: ${resultado.issues[0]?.description ?? resultado.status}`);
    return esquema.parse(resultado.salida);
  }
}
