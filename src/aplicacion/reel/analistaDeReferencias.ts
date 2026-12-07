import { PERFILES_DE_GENERACION } from './perfilesDeGeneracion.js';
import { z, type ZodType } from 'zod';
import { AnalisisDeReferencia } from '../../dominio/reel/contratos/referencia.js';
import { AgentTask } from '../../dominio/reel/contratos/agentes.js';
import { EntradaAnalizadorTemporal, type AnalizadorTemporal, type BandaTemporal, type PreparacionTemporal } from '../../puertos/AnalizadorTemporal.js';
import { RotuloDeReferencia, type MetrologiaDeReferencia, type RotuloMedido } from '../../puertos/MetrologiaDeReferencia.js';
import type { MedioDeModelo, PrivacidadDeModelo } from '../../puertos/ProveedorDeModelos.js';
import { ContradiccionesDeReferencia, LecturaDeCelda, MomentosDeCelda } from './contratosAnalistaTemporal.js';
import { leerVideoNativo, type VisionNativa } from './visionNativaReferencia.js';
import type { ModelRouter, PresupuestoDeModelos } from './modelRouter.js';

const Entrada = EntradaAnalizadorTemporal.extend({
  rotulos: RotuloDeReferencia.array().max(24).default([]).refine(rotulos => rotulos.length !== 1,
    'Indica al menos dos rótulos para emparejar una fuente.'),
});

type Celda = AnalisisDeReferencia['tramos'][number]['porBanda'][number];
type Contradiccion = z.output<typeof ContradiccionesDeReferencia>['contradicciones'][number];
type FotogramaLeido = { t: number; rutaLocal: string; cambioRespectoAlAnterior: string; ficha: Celda['ficha']; aptitud: Celda['aptitud'] };
type MedioPreparado = { medio: MedioDeModelo; colores: string[] };
type Tramo = PreparacionTemporal['tramos'][number];
type Muestra = Tramo['fotogramas'][number];
type EvidenciaDeCelda = {
  tramo: Tramo;
  banda: BandaTemporal;
  fotogramas: Tramo['fotogramas'];
  anterior?: Muestra;
  encuadre?: Muestra;
  rotulos: RotuloMedido[];
};

const CELDAS_POR_LOTE = 6;

function recogerCeldas(preparada: PreparacionTemporal, medidas: RotuloMedido[]): EvidenciaDeCelda[] {
  const ultimas = new Map<string, Muestra>();
  const { ancho, alto } = preparada.fuente;
  return preparada.tramos.flatMap(tramo => preparada.bandas.map(banda => {
    const fotogramas = tramo.evidencias.find(e => e.bandaId === banda.id)?.fotogramas;
    if (fotogramas?.length !== 3 || fotogramas.some(f => !f.rutaLocal)) {
      throw new Error(`Sin tres fotogramas de evidencia para ${tramo.id}/${banda.id}.`);
    }
    const anterior = ultimas.get(banda.id);
    ultimas.set(banda.id, fotogramas[2]);
    const rotulos = medidas.filter(({ medida, t }) => medida.bandaId === banda.id && t >= tramo.tIn && t < tramo.tOut);
    const encuadre = banda.ancho !== ancho || banda.alto !== alto ? tramo.fotogramas[1] : undefined;
    return { tramo, banda, fotogramas, anterior, encuadre, rotulos };
  }));
}

export interface ResultadoDelAnalista {
  analisis: AnalisisDeReferencia;
  hojas: Pick<PreparacionTemporal, 'hoja' | 'hojaDesplazada'>;
  fichasPorCelda: { tramoId: string; bandaId: string; fotogramas: FotogramaLeido[] }[];
  cotejo: { estado: 'coincide' | 'contradicciones' | 'sin_evidencia'; contradicciones: Contradiccion[]; tramosSinMuestra: string[] };
  detalleOmitido?: boolean;
}

export class RespuestaDeReferenciaPendiente extends Error {
  constructor(causa?: unknown) {
    super('Ya se envió esta parte del análisis y su respuesta no quedó disponible. Se conserva el registro del intento para evitar otro envío.', { cause: causa });
  }
}

export type MarcarEnvioDeReferencia = (reservaId?: string) => Promise<void>;

export interface ContextoAnalista {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  presupuesto: PresupuestoDeModelos;
  continuacion?: <T>(id: string, esquema: ZodType<T>, generar: (alEnviar: MarcarEnvioDeReferencia) => Promise<T>) => Promise<T>;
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
  visionNativa?: VisionNativa;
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
    const tramos = preparada.tramos.map(({ id, tIn, tOut, fotogramas }) => ({ id, tIn, tOut, fotogramas, porBanda: [] as Celda[] }));
    const tramoPorId = new Map(tramos.map(tramo => [tramo.id, tramo]));
    const fecha = (this.deps.ahora?.() ?? new Date()).toISOString();
    const celdas = recogerCeldas(preparada, medidas);

    if (this.deps.visionNativa) {
      const nativa = await leerVideoNativo({
        vision: this.deps.visionNativa, router: this.deps.router, preparada, rotulos, contexto, instrucciones: this.deps.instrucciones,
      });
      const lecturas = new Map(nativa.celdas.map(celda => [JSON.stringify([celda.tramoId, celda.bandaId]), celda]));
      for (const { tramo, banda, rotulos, fotogramas } of celdas) {
        const muestra = fotogramas[1];
        const { ficha: visual, cambioRespectoAlAnterior, aptitud, decisiones: decisionesDeCelda, tramoId, ...lectura }
          = lecturas.get(JSON.stringify([tramo.id, banda.id]))!;
        const { colores } = await this.deps.prepararMedio(muestra.rutaLocal, 'fotograma');
        const ficha = completarFicha({ id: 'mitad', ficha: visual, cambioRespectoAlAnterior, aptitud }, colores,
          banda, rotulos, fecha, lectura.queHaceElTexto.estado !== 'ausente');
        fichasPorCelda.push({ tramoId, bandaId: banda.id, fotogramas: [{ ...muestra, ficha, aptitud, cambioRespectoAlAnterior }] });
        decisiones.push(...decisionesDeCelda.map(decision => ({ ...decision, tramoId, bandaId: banda.id })));
        tramoPorId.get(tramo.id)!.porBanda.push({ ...lectura, ficha, aptitud });
      }
      const { fuente, cortes, bandas, hoja, hojaDesplazada } = preparada;
      const analisis = AnalisisDeReferencia.parse({
        fuente, cortes, bandas, tramos, decisiones, lecturaTemporal: nativa.lecturaTemporal,
        tipografia: medidas.map(({ medida, t }) => ({ ...medida, tMedicion: t })),
      });
      return { analisis, fichasPorCelda, hojas: { hoja, hojaDesplazada }, detalleOmitido: nativa.detalleOmitido,
        cotejo: { estado: nativa.contradicciones.length ? 'contradicciones' : 'coincide',
          contradicciones: nativa.contradicciones, tramosSinMuestra: [] } };
    }

    for (let inicio = 0; inicio < celdas.length; inicio += CELDAS_POR_LOTE) {
      const lote = celdas.slice(inicio, inicio + CELDAS_POR_LOTE);
      const { lecturas, mediosPorRuta } = await this.leerLote(contexto, lote, 1 + inicio / CELDAS_POR_LOTE);
      for (const [i, { tramo, banda, rotulos, fotogramas: evidencia }] of lote.entries()) {
        const { fotogramas: observaciones, decisiones: decisionesDeCelda, tramoId, ...lectura } = lecturas[i]!;
        const fotogramas = evidencia.map((muestra, j) => {
          const observacion = observaciones[j]!;
          const { colores } = mediosPorRuta.get(muestra.rutaLocal)!;
          return {
            ...muestra, aptitud: observacion.aptitud, cambioRespectoAlAnterior: observacion.cambioRespectoAlAnterior,
            ficha: completarFicha(observacion, colores, banda, rotulos, fecha, lectura.queHaceElTexto.estado !== 'ausente'),
          };
        });
        fichasPorCelda.push({ tramoId, bandaId: banda.id, fotogramas });
        decisiones.push(...decisionesDeCelda.map(decision => ({ ...decision, tramoId, bandaId: banda.id })));
        tramoPorId.get(tramo.id)!.porBanda.push({ ...lectura, ficha: fotogramas[1]!.ficha, aptitud: fotogramas[1]!.aptitud });
      }
    }

    const { fuente, cortes, bandas, hoja, hojaDesplazada } = preparada;
    const analisis = AnalisisDeReferencia.parse({ fuente, cortes, bandas, tramos, decisiones, tipografia: medidas.map(({ medida, t }) => ({ ...medida, tMedicion: t })) });
    const cotejo = await this.cotejar(contexto, analisis, hojaDesplazada);
    return { analisis, fichasPorCelda, hojas: { hoja, hojaDesplazada }, cotejo };
  }

  private async leerLote(contexto: ContextoAnalista, lote: EvidenciaDeCelda[], numero: number) {
    // Los recortes compartidos y el encuadre completo de un mismo tramo se adjuntan una sola vez.
    const rutas = new Set(lote.flatMap(({ fotogramas, anterior }) =>
      (anterior ? [...fotogramas, anterior] : fotogramas).map(f => f.rutaLocal)));
    for (const { encuadre } of lote) if (encuadre) rutas.add(encuadre.rutaLocal);
    const archivos = [...rutas];
    const preparados = await Promise.all(archivos.map(ruta => this.deps.prepararMedio(ruta, 'fotograma')));
    const mediosPorRuta = new Map(archivos.map((ruta, i) => [ruta, preparados[i]!]));
    const adjuntos = new Map(archivos.map((ruta, i) => [ruta, i + 1]));
    if (preparados.some(({ medio, colores }) => !medio.data || !colores.length)) {
      throw new Error(`Evidencia de imagen incompleta para el lote ${numero}.`);
    }
    const referenciar = ({ t, rutaLocal }: Muestra) => ({ t, adjunto: adjuntos.get(rutaLocal)! });
    const celdas = lote.map(({ tramo, banda, fotogramas, anterior, encuadre, rotulos }) => ({
      tramo: { id: tramo.id, tIn: tramo.tIn, tOut: tramo.tOut },
      banda,
      muestras: fotogramas.map(({ t, rutaLocal }, i) => ({
        id: MomentosDeCelda[i], t, adjunto: adjuntos.get(rutaLocal), coloresMedidos: mediosPorRuta.get(rutaLocal)!.colores,
      })),
      muestraAnteriorAlTramo: anterior && referenciar(anterior),
      contextoDeEncuadre: encuadre && referenciar(encuadre),
      rotulos,
    }));
    const esquema = z.strictObject({ celdas: z.array(LecturaDeCelda).length(lote.length) }).superRefine(({ celdas: lecturas }, ctx) => {
      for (const [i, { tramo, banda }] of lote.entries()) {
        const lectura = lecturas[i];
        if (lectura?.tramoId !== tramo.id || lectura.bandaId !== banda.id
          || lectura.fotogramas.some((fotograma, j) => fotograma.id !== MomentosDeCelda[j])) {
          ctx.addIssue({
            code: 'custom', path: ['celdas', i],
            message: `Se esperaba la celda ${tramo.id}/${banda.id} con los fotogramas de evidencia inicio, mitad y final en ese orden.`,
          });
        }
      }
    });
    const { celdas: lecturas } = await this.ejecutar(contexto, `referencia:lote-${numero}`,
      'Lee todas las celdas en el orden de entrada. Usa solo los adjuntos indicados para cada celda por su índice (desde 1). '
      + 'Compara inicio, mitad, final y, si existe, la muestra anterior como contexto. Distingue movimiento del sujeto, movimiento de cámara y corte. '
      + 'Si hay contextoDeEncuadre, ubica el recorte con las coordenadas de la banda en el fotograma completo de mitad. '
      + 'Identifica con él lo que queda cortado o borroso y describe únicamente lo visible en la banda. '
      + 'Entrega una ficha por muestra con frases concretas y breves. Evita repetir descripciones entre campos. '
      + 'No estimes colores ni escalas que ya midió el código. Si algo no se distingue, indícalo.',
      { instrucciones: this.deps.instrucciones, celdas }, preparados.map(({ medio }) => medio), esquema, {
        ...PERFILES_DE_GENERACION.analisis, maxOutputTokens: PERFILES_DE_GENERACION.analisis.maxOutputTokens * lote.length,
      });
    return { lecturas, mediosPorRuta };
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
      medios.map(({ medio }) => medio), esquema, PERFILES_DE_GENERACION.cotejo);
    const estado = contradicciones.length ? 'contradicciones' : tramosSinMuestra.length ? 'sin_evidencia' : 'coincide';
    return { estado, contradicciones, tramosSinMuestra };
  }

  private async ejecutar<T>(
    contexto: ContextoAnalista, taskId: string, objective: string, datos: unknown, medios: MedioDeModelo[], esquema: ZodType<T>,
    generacion: NonNullable<AgentTask['generacion']>,
  ): Promise<T> {
    const tarea = AgentTask.parse({
      reelId: contexto.reelId, revisionHash: contexto.revisionHash, taskId,
      agentRole: 'reference_analyst', objective, inputs: [], allowedTools: [], allowedEffects: [],
      outputSchema: taskId === 'referencia:cotejo' ? 'ContradiccionesDeReferencia' : 'LecturaDeCeldas',
      modelPolicy: { preferred: 'hydrogen', maxEscalation: 'hydrogen' },
      budget: { maxToolCalls: 0, maxRenderSeconds: 0 },
      generacion: {
        ...generacion,
        ...(contexto.maxOutputTokensPorEncargo === undefined ? {} : { maxOutputTokens: contexto.maxOutputTokensPorEncargo }),
      },
    });
    const resultado = await this.deps.router.ejecutar(tarea, { privacidad: contexto.privacidad, datos, medios }, esquema, contexto.presupuesto);
    if (resultado.status !== 'completed') throw new Error(`El analista no completó ${taskId}: ${resultado.issues[0]?.description ?? resultado.status}`);
    return esquema.parse(resultado.salida);
  }
}
