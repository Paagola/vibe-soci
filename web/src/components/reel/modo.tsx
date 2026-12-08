/**
 * SOCI-56 · Marca «simulado» para las cifras de gasto. El servidor declara su modo en `GET /api/estudio`
 * (`simulado`); se lee una sola vez por página. Sin respuesta se asume modo real: nunca se etiqueta de más.
 */
import { useEffect, useState } from 'react';

let lectura: Promise<boolean> | undefined;

export function modoSimulado(): Promise<boolean> {
  lectura ??= fetch('/api/estudio')
    .then((r) => (r.ok ? r.json() : {}))
    .then((j: { simulado?: boolean }) => j.simulado === true)
    .catch(() => false);
  return lectura;
}

export function useModoSimulado(): boolean {
  const [simulado, setSimulado] = useState(false);
  useEffect(() => {
    let vivo = true;
    void modoSimulado().then((s) => { if (vivo) setSimulado(s); });
    return () => { vivo = false; };
  }, []);
  return simulado;
}

export function EtiquetaSimulado({ activa, className = '' }: { activa: boolean; className?: string }) {
  if (!activa) return null;
  return (
    <span title="Cifra del modo simulado: no es gasto real" className={`ml-1 rounded-full border border-current px-1.5 py-px align-middle text-[10px] font-semibold uppercase tracking-wide opacity-80 ${className}`}>
      simulado
    </span>
  );
}
