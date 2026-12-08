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
  })),
});

export interface FamiliaTipografica {
  familia: string;
  archivo: string;
  /** Pesos que admite (múltiplos de 100 dentro del eje `wght`); vacío si la fuente tiene un único peso, el del archivo. */
  pesos: number[];
  clasificacion: string[];
  licencia: string;
}

export async function familiasDelCatalogo(carpetaTipografias: string): Promise<FamiliaTipografica[]> {
  const { fuentes } = Catalogo.parse(JSON.parse(await readFile(join(carpetaTipografias, 'catalogo.json'), 'utf8')));
  return fuentes.map(f => {
    const peso = f.ejes?.wght;
    const pesos = peso ? Array.from({ length: 9 }, (_, i) => (i + 1) * 100).filter(p => p >= peso[0] && p <= peso[1]) : [];
    return { familia: f.familia, archivo: f.archivo, pesos, clasificacion: f.clasificacion ?? [], licencia: f.licencia };
  });
}
