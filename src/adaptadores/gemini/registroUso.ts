import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { UsoGemini } from './ClienteGemini.js';

/**
 * Registro de las llamadas de texto y visión a Gemini (director, revisor): datos/gasto/gemini-texto.jsonl.
 * Guarda los tokens que devuelve la API, si había facturación y los metadatos aportados por quien hace la llamada.
 */
export function registradorDeUso(
  carpetaDatos: string, motivo: string, facturacion: boolean, proyecto?: string, ahora = () => new Date(),
): (uso: UsoGemini) => void {
  const ruta = join(carpetaDatos, 'gasto', 'gemini-texto.jsonl');
  return (uso) => {
    mkdirSync(dirname(ruta), { recursive: true });
    appendFileSync(ruta, `${JSON.stringify({ fecha: ahora().toISOString(), motivo, ...(proyecto ? { proyecto } : {}), tier: facturacion ? 'PAGO' : 'GRATUITO', ...uso })}\n`);
  };
}
