import { createHash } from 'node:crypto';

/** SHA-256 hex del JSON canónico de un dato. El orden de arrays es significativo, el orden de propiedades de objetos no. */
export function huella(dato: unknown): string {
  const canonico = JSON.stringify(dato, (_clave, valor: unknown) => {
    if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return valor;
    return Object.fromEntries(Object.entries(valor).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
  });
  return createHash('sha256').update(canonico).digest('hex');
}
