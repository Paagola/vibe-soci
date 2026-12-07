import { z } from 'zod';
import { Aptitud, FichaReferencia, LecturaFotografica } from '../../referencia.js';
import { CajaPx, Direccion, EnteroPositivo, Id, Sha256, Texto } from './comun.js';
import { ApunteDeReferencia, DudaDeReferencia, MovimientoDeCamara } from './planificacion.js';
import { TextoMedido } from './tipografia.js';

const Tiempo = z.number().nonnegative();
const RutaLocal = Texto.refine(ruta => !/^[a-z][a-z\d+.-]*:\/\//i.test(ruta), 'Se requiere una ruta local.');

const Fuente = z.strictObject({
  url: z.url({ protocol: /^https?$/ }),
  rutaLocal: RutaLocal,
  sha256: Sha256,
  ancho: EnteroPositivo,
  alto: EnteroPositivo,
  fps: z.number().positive(),
  duracion: z.number().positive(),
});

const Banda = CajaPx.extend({ id: Id });
const FichaDeBanda = FichaReferencia.extend({ lecturaFotografica: LecturaFotografica }).strict();
const AptitudDeBanda = Aptitud.extend({
  plantilla: z.boolean().optional(),
  tarjetaFinal: z.boolean().optional(),
}).strict();

const AnalisisDeBanda = z.strictObject({
  bandaId: Id,
  queSeVe: Texto.min(40),
  queHaceElSujeto: z.strictObject({
    verbo: Texto,
    direccion: Direccion,
    saleDeCuadro: z.boolean(),
  }),
  queHaceElTexto: z.strictObject({
    estado: z.enum(['aparece', 'se_mantiene', 'sale', 'ausente']),
    como: Texto,
  }),
  fondo: Texto,
  ficha: FichaDeBanda,
  aptitud: AptitudDeBanda,
});

const Fotograma = z.strictObject({ t: Tiempo, rutaLocal: RutaLocal });

const Tramo = z.strictObject({
  id: Id,
  // Los análisis históricos se extrajeron de vídeo y no distinguen los insertos de foto.
  medio: z.enum(['video', 'foto']).optional(),
  tIn: Tiempo,
  tOut: Tiempo,
  porBanda: z.array(AnalisisDeBanda).min(1),
  // Las tres muestras son inicio, mitad y final, en ese orden. Las comparte cada banda.
  fotogramas: z.tuple([Fotograma, Fotograma, Fotograma]),
}).superRefine(({ tIn, tOut, fotogramas }, ctx) => {
  if (tIn >= tOut) {
    ctx.addIssue({ code: 'custom', path: ['tOut'], message: 'El tramo debe tener duración positiva.' });
  }
  const rutas = new Set<string>();
  let anterior = -1;
  for (const [i, fotograma] of fotogramas.entries()) {
    if (fotograma.t < tIn || fotograma.t >= tOut || fotograma.t <= anterior) {
      ctx.addIssue({ code: 'custom', path: ['fotogramas', i, 't'], message: 'Las muestras deben avanzar dentro del intervalo del tramo.' });
    }
    if (rutas.has(fotograma.rutaLocal)) {
      ctx.addIssue({ code: 'custom', path: ['fotogramas', i, 'rutaLocal'], message: 'Cada muestra necesita un archivo distinto.' });
    }
    rutas.add(fotograma.rutaLocal);
    anterior = fotograma.t;
  }
});

export const AnalisisDeReferencia = z.strictObject({
  fuente: Fuente,
  cortes: z.array(z.strictObject({ t: z.number().positive(), metodo: Texto, bandaId: Id.optional() })),
  bandas: z.array(Banda).min(1),
  tramos: z.array(Tramo).min(1),
  tipografia: z.array(TextoMedido),
  lecturaTemporal: z.strictObject({
    version: z.literal('video-nativo/1'),
    tramos: z.array(ApunteDeReferencia.extend({
      camara: MovimientoDeCamara, metodoCamara: Texto,
    })).min(1),
    dudas: z.array(DudaDeReferencia),
  }).optional(),
  decisiones: z.array(z.strictObject({
    accion: z.enum(['conservar', 'adaptar', 'descartar']),
    elemento: Texto,
    motivo: Texto,
    tramoId: Id.optional(),
    bandaId: Id.optional(),
  })),
}).superRefine(({ fuente, cortes, bandas, tramos, tipografia, decisiones, lecturaTemporal }, ctx) => {
  const informar = (path: (number | string)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  const idsBanda = new Set<string>();
  for (const [i, banda] of bandas.entries()) {
    if (idsBanda.has(banda.id)) informar(['bandas', i, 'id'], 'El identificador de banda debe ser único.');
    if (banda.x + banda.ancho > fuente.ancho || banda.y + banda.alto > fuente.alto) {
      informar(['bandas', i], 'La región debe estar dentro de las dimensiones de la referencia.');
    }
    idsBanda.add(banda.id);
  }

  for (const [i, corte] of cortes.entries()) {
    if (corte.t >= fuente.duracion) informar(['cortes', i, 't'], 'El corte debe estar dentro de la referencia.');
    if (corte.bandaId !== undefined && !idsBanda.has(corte.bandaId)) {
      informar(['cortes', i, 'bandaId'], 'La banda del corte debe existir en la referencia.');
    }
  }

  const idsTramo = new Set<string>();
  let finalAnterior = 0;
  for (const [i, tramo] of tramos.entries()) {
    if (idsTramo.has(tramo.id)) informar(['tramos', i, 'id'], 'El identificador de tramo debe ser único.');
    if (tramo.tIn < finalAnterior || tramo.tOut > fuente.duracion) {
      informar(['tramos', i], 'Los tramos deben avanzar sin solaparse dentro de la referencia.');
    }
    idsTramo.add(tramo.id);
    finalAnterior = tramo.tOut;

    const bandasPendientes = new Set(idsBanda);
    for (const [j, banda] of tramo.porBanda.entries()) {
      if (!bandasPendientes.delete(banda.bandaId)) {
        informar(['tramos', i, 'porBanda', j, 'bandaId'], 'La banda debe existir en la referencia y aparecer una sola vez en el tramo.');
      }
    }
    if (bandasPendientes.size > 0) {
      informar(['tramos', i, 'porBanda'], 'El tramo necesita un análisis de cada banda.');
    }
  }

  if (lecturaTemporal) {
    const porId = new Map(tramos.map(tramo => [tramo.id, tramo]));
    if (new Set(lecturaTemporal.tramos.map(tramo => tramo.tramoId)).size !== tramos.length || lecturaTemporal.tramos.length !== tramos.length) {
      informar(['lecturaTemporal', 'tramos'], 'Cada tramo requiere una sola lectura temporal.');
    }
    for (const [i, apunte] of lecturaTemporal.tramos.entries()) {
      const t = porId.get(apunte.tramoId);
      if (!t || apunte.evidencia.some(({ segundo }) => segundo < t.tIn || segundo >= t.tOut)) {
        informar(['lecturaTemporal', 'tramos', i], 'La evidencia debe estar dentro de su tramo.');
      }
    }
    for (const [i, duda] of lecturaTemporal.dudas.entries()) {
      const t = porId.get(duda.tramoId);
      if (!t || duda.tIn >= t.tOut || duda.tOut <= t.tIn || duda.tOut > fuente.duracion) {
        informar(['lecturaTemporal', 'dudas', i], 'La duda debe localizarse en la referencia y tocar su tramo.');
      }
    }
  }

  for (const [i, texto] of tipografia.entries()) {
    if (texto.tMedicion !== undefined && texto.tMedicion > fuente.duracion) {
      informar(['tipografia', i, 'tMedicion'], 'La medición debe estar dentro de la referencia.');
    }
    if (texto.bandaId !== undefined && !idsBanda.has(texto.bandaId)) {
      informar(['tipografia', i, 'bandaId'], 'La banda del rótulo debe existir en la referencia.');
    }
  }
  for (const [i, decision] of decisiones.entries()) {
    if (decision.tramoId !== undefined && !idsTramo.has(decision.tramoId)) {
      informar(['decisiones', i, 'tramoId'], 'El tramo de la decisión debe existir en la referencia.');
    }
    if (decision.bandaId !== undefined && !idsBanda.has(decision.bandaId)) {
      informar(['decisiones', i, 'bandaId'], 'La banda de la decisión debe existir en la referencia.');
    }
  }
});
export type AnalisisDeReferencia = z.infer<typeof AnalisisDeReferencia>;
