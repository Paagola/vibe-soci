/**
 * Familias del catálogo tipográfico para el selector de tipografía de marca del encargo por planos (SOCI-58).
 * Solo lee `recursos/tipografias/catalogo.json`: la lista que la web ofrece es la misma que el planificador acepta.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';

const Catalogo = z.object({
  fuentes: z.array(z.object({
    id: z.string(), familia: z.string(), archivo: z.string(), licencia: z.string(),
    clasificacion: z.array(z.string()).optional(),
    ejes: z.record(z.string(), z.tuple([z.number(), z.number()])).optional(),
    /** Pesos que declara el catálogo para una fuente sin eje `wght` (los del archivo estático). */
    pesos: z.array(z.number()).optional(),
  })),
});

export interface FamiliaTipografica {
  familia: string;
  archivo: string;
  /** Pesos que admite: múltiplos de 100 dentro del eje `wght` o, sin eje, los que declara el catálogo (`pesos`); vacío = ninguno declarado. */
  pesos: number[];
  clasificacion: string[];
  licencia: string;
}

export async function familiasDelCatalogo(carpetaTipografias: string): Promise<FamiliaTipografica[]> {
  const { fuentes } = Catalogo.parse(JSON.parse(await readFile(join(carpetaTipografias, 'catalogo.json'), 'utf8')));
  return fuentes.map(f => {
    const peso = f.ejes?.wght;
    const pesos = peso ? Array.from({ length: 9 }, (_, i) => (i + 1) * 100).filter(p => p >= peso[0] && p <= peso[1]) : [...(f.pesos ?? [])];
    return { familia: f.familia, archivo: f.archivo, pesos, clasificacion: f.clasificacion ?? [], licencia: f.licencia };
  });
}

/**
 * Comprueba la tipografía de marca del encargo contra el catálogo y devuelve los detalles de los problemas (vacío = válida):
 * la pareja familia + archivo debe estar en el catálogo y el peso, si se pide, entre los que esa fuente admite
 * (eje `wght` o `pesos` declarados; una fuente sin ninguno de los dos no admite peso).
 */
export function detallesDeTipografiaDeMarca(
  marca: { familia: string; archivo: string; peso?: number | undefined }, familias: readonly FamiliaTipografica[],
): string[] {
  const f = familias.find(x => x.familia === marca.familia && x.archivo === marca.archivo);
  if (!f) return [`encargo.tipografia: ${marca.familia} (${marca.archivo}) no está en el catálogo tipográfico.`];
  if (marca.peso !== undefined && !f.pesos.includes(marca.peso)) {
    return [`encargo.tipografia.peso: ${marca.peso} no es un peso de ${marca.familia} (${marca.archivo})${f.pesos.length ? `; admite ${f.pesos.join(', ')}` : '; el catálogo no declara pesos para esta fuente'}.`];
  }
  return [];
}
