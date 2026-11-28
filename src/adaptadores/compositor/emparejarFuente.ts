import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { z } from 'zod';
import { SalidaMedirTexto } from '../imagen/medirTexto.js';
import { MotorTexto, type EstiloDeLinea } from './MotorTexto.js';
import { CatalogoTipografico, type EntradaCatalogo } from './tipografias.js';

const Rotulo = z.strictObject({ texto: z.string().trim().min(1).max(120), medida: SalidaMedirTexto });
export const EntradaEmparejarFuente = z.strictObject({
  rotulos: z.array(Rotulo).min(2, 'Se necesita un mínimo de dos rótulos.').max(24),
});
export const SalidaEmparejarFuente = z.strictObject({
  familia: z.string(), archivo: z.string(), peso: z.number().min(1).max(1000), cuerpoPx: z.number().positive(),
  errorDeAnchoPct: z.number().nonnegative(),
  rotulos: z.array(z.strictObject({ texto: z.string(), anchoMedidoPx: z.number().positive(), errorDeAnchoPct: z.number().nonnegative() })),
});

type Candidato = {
  entrada: Readonly<EntradaCatalogo>; estilo: EstiloDeLinea; peso: number; cuerpo: number; error: number;
  errores: number[]; desvioVersal: number;
};
type Medido = z.output<typeof Rotulo>;
const carpeta = fileURLToPath(new URL('../../../recursos/tipografias/', import.meta.url));

function redondear(numero: number): number {
  return Math.round(numero * 100) / 100;
}

function pesos(catalogo: CatalogoTipografico, entrada: Readonly<EntradaCatalogo>): number[] {
  const eje = catalogo.fuente(entrada.id).fuente.variationAxes.wght;
  if (eje) {
    const valores = new Set([eje.min, eje.default, eje.max]);
    for (let peso = Math.ceil(eje.min / 50) * 50; peso <= eje.max; peso += 50) valores.add(peso);
    return [...valores];
  }
  if (/black/i.test(entrada.archivo)) return [900];
  if (/bold/i.test(entrada.archivo)) return [700];
  if (/medium/i.test(entrada.archivo)) return [500];
  return [400];
}

function ajustar(
  motor: MotorTexto, catalogo: CatalogoTipografico, entrada: Readonly<EntradaCatalogo>, peso: number, rotulos: readonly Medido[],
): Candidato | undefined {
  const ejes: EstiloDeLinea['ejes'] = catalogo.rango(entrada.id, 'wght') ? { wght: peso } : {};
  const estilo: EstiloDeLinea = { fuente: entrada.id, ejes, tracking: 0 };
  const proporciones = rotulos.map(({ texto, medida }) => motor.medir(estilo, texto, 1).ancho / medida.cajaDeTinta.ancho);
  if (proporciones.some(n => n <= 0)) return;
  // Mínimos cuadrados sobre el error relativo, con un cuerpo común a todos los rótulos.
  const cuerpo = proporciones.reduce((suma, p) => suma + p, 0) / proporciones.reduce((suma, p) => suma + p * p, 0);
  const errores = proporciones.map(p => Math.abs(p * cuerpo - 1) * 100);
  const versal = motor.alturaMayusculas(estilo, cuerpo);
  const desvioVersal = rotulos.reduce((suma, r) => suma + Math.abs(r.medida.alturaVersalPx - versal), 0) / rotulos.length;
  return { entrada, estilo, peso, cuerpo, errores, error: Math.max(...errores), desvioVersal };
}

async function solapamiento(motor: MotorTexto, candidato: Candidato, rotulo: Medido): Promise<number> {
  const { texto, medida } = rotulo;
  const { ancho, alto } = medida.cajaDeTinta;
  const { estilo, cuerpo } = candidato;
  const geometria = motor.medir(estilo, texto, cuerpo);
  const margen = 3;
  const anchoPredicho = ancho + 2 * margen;
  const altoPredicho = alto + 2 * margen;
  const x = margen - geometria.minX + (ancho - geometria.ancho) / 2;
  const y = margen + (alto + geometria.arriba - geometria.abajo) / 2;
  const d = motor.trazar(estilo, texto, cuerpo, x, y);
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${anchoPredicho}" height="${altoPredicho}"><path fill="#fff" d="${d}"/></svg>`);
  const alfa = await sharp(svg).extractChannel('alpha').raw().toBuffer();
  const tinta = Buffer.from(medida.mascaraTinta, 'base64');
  const { umbralAlfa } = medida;
  const pixelesPredichos = alfa.reduce((suma, valor) => suma + Number(valor >= umbralAlfa), 0);
  const pixelesMedidos = tinta.reduce((suma, valor) => suma + Number(valor !== 0), 0);
  let maximo = 0;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      let interseccion = 0;
      for (let j = 0; j < alto; j++) {
        for (let i = 0; i < ancho; i++) {
          const predicho = (j + margen + dy) * anchoPredicho + i + margen + dx;
          if (tinta[j * ancho + i] && alfa[predicho]! >= umbralAlfa) interseccion++;
        }
      }
      maximo = Math.max(maximo, interseccion / (pixelesPredichos + pixelesMedidos - interseccion || 1));
    }
  }
  return maximo;
}

export async function emparejarFuente(
  entrada: z.input<typeof EntradaEmparejarFuente>, catalogo = new CatalogoTipografico(carpeta),
): Promise<z.output<typeof SalidaEmparejarFuente>> {
  const { rotulos } = EntradaEmparejarFuente.parse(entrada);
  const motor = new MotorTexto(catalogo);
  const candidatas = catalogo.listar().flatMap(fuente => pesos(catalogo, fuente).flatMap(peso => {
    const ajuste = ajustar(motor, catalogo, fuente, peso, rotulos);
    return ajuste ? [ajuste] : [];
  })).sort((a, b) => a.error - b.error || a.desvioVersal - b.desvioVersal);
  const menorError = candidatas[0]?.error;
  if (menorError === undefined) throw new Error('El catálogo no contiene una fuente que se pueda medir para esos rótulos.');

  // Dentro del margen de error admisible, la silueta diferencia familias y pesos con anchos equivalentes.
  let mejor = candidatas[0]!;
  let puntuacion = -Infinity;
  for (const candidata of candidatas) {
    if (candidata.error > Math.max(3, menorError + 0.5)) break;
    const similitudes = await Promise.all(rotulos.map(rotulo => solapamiento(motor, candidata, rotulo)));
    const similitud = similitudes.reduce((suma, n) => suma + n, 0) / similitudes.length;
    const valor = similitud - candidata.error * 0.003 - candidata.desvioVersal * 0.006;
    if (valor > puntuacion) {
      mejor = candidata;
      puntuacion = valor;
    }
  }

  return SalidaEmparejarFuente.parse({
    familia: mejor.entrada.familia, archivo: mejor.entrada.archivo, peso: mejor.peso,
    cuerpoPx: redondear(mejor.cuerpo), errorDeAnchoPct: redondear(mejor.error),
    rotulos: rotulos.map(({ texto, medida }, i) => ({
      texto, anchoMedidoPx: medida.cajaDeTinta.ancho, errorDeAnchoPct: redondear(mejor.errores[i]!),
    })),
  });
}
