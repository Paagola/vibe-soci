import type { VentanaDeGeneracion } from '../../dominio/reel/contratos/agentes.js';

// La medición del analista necesitó 40.000 tokens totales. Dirección rondó 9.400 de
// entrada y llegó a 30.438 caracteres de respuesta. Reservamos la salida por encargo.
export const PERFILES_DE_GENERACION = {
  // La ventana de salida se multiplica por las celdas del lote. Comparten el margen de razonamiento.
  analisis: { maxOutputTokens: 3_000, margenThinkingTokens: 4_096, nivelThinking: 'LOW', timeoutMs: 360_000 },
  cotejo: { maxOutputTokens: 8_192, margenThinkingTokens: 12_288, nivelThinking: 'MEDIUM', timeoutMs: 300_000 },
  conceptos: { maxOutputTokens: 4_096, margenThinkingTokens: 12_288, nivelThinking: 'MEDIUM', timeoutMs: 180_000 },
  escaleta: { maxOutputTokens: 8_192, margenThinkingTokens: 16_384, nivelThinking: 'MEDIUM', timeoutMs: 240_000 },
  planos: { maxOutputTokens: 20_480, margenThinkingTokens: 20_480, nivelThinking: 'MEDIUM', timeoutMs: 360_000 },
  decision: { maxOutputTokens: 8_192, margenThinkingTokens: 12_288, nivelThinking: 'MEDIUM', timeoutMs: 240_000 },
} as const satisfies Record<string, VentanaDeGeneracion>;

export function limiteDeSalida(ventana: VentanaDeGeneracion): number {
  return ventana.maxOutputTokens + ventana.margenThinkingTokens;
}
