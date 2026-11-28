export const VERSION_TARIFAS_GEMINI = 'gemini-estandar@2026-11-27';

export const MODELOS_GEMINI_REEL = {
  hydrogen: 'gemini-4-hydrogen',
  neon: 'gemini-4-neon',
  argon: 'gemini-4-argon',
} as const;

export type PerfilGeminiReel = keyof typeof MODELOS_GEMINI_REEL;

interface TarifaGemini {
  desde: string;
  entradaUsdPorMillon: number;
  salidaUsdPorMillon: number;
}

// USD por millón de tokens en la modalidad estándar de Gemini Developer API.
// La primera fila de cada modelo cubre el periodo anterior a cualquier cambio.
export const TARIFAS_GEMINI = {
  hydrogen: [{ desde: '0001-01-01', entradaUsdPorMillon: 1.50, salidaUsdPorMillon: 7.50 }],
  neon: [{ desde: '0001-01-01', entradaUsdPorMillon: 3, salidaUsdPorMillon: 15 }],
  argon: [
    { desde: '0001-01-01', entradaUsdPorMillon: 2, salidaUsdPorMillon: 10 },
    { desde: '2026-12-01', entradaUsdPorMillon: 4, salidaUsdPorMillon: 20 },
  ],
} as const satisfies Record<PerfilGeminiReel, readonly TarifaGemini[]>;

export function perfilGeminiReel(modelo: string): PerfilGeminiReel | undefined {
  return (Object.keys(MODELOS_GEMINI_REEL) as PerfilGeminiReel[]).find(perfil => {
    const id = MODELOS_GEMINI_REEL[perfil];
    return modelo === id || modelo.startsWith(`${id}-`);
  });
}

export function tarifaGemini(modelo: string, fecha: Date): TarifaGemini {
  const perfil = perfilGeminiReel(modelo);
  const dia = fecha.toISOString().slice(0, 10);
  const tarifa = perfil && TARIFAS_GEMINI[perfil].findLast(fila => fila.desde <= dia);
  if (!tarifa) throw new RangeError(`No hay tarifa Gemini para «${modelo}» el ${dia}.`);
  return tarifa;
}

export function calcularCosteGemini(
  modelo: string, fecha: Date, tokens: { entrada: number; salida: number; razonamiento?: number },
): number {
  const tarifa = tarifaGemini(modelo, fecha);
  return (tokens.entrada * tarifa.entradaUsdPorMillon
    + (tokens.salida + (tokens.razonamiento ?? 0)) * tarifa.salidaUsdPorMillon) / 1_000_000;
}
