/**
 * SOCI-56 · Marca «simulado» para las cifras de gasto. El servidor declara su modo en `GET /api/estudio`
 * (`simulado`) y puede cambiarlo en caliente (SOCI-60): el almacén lo relee mientras se muestra y la marca sigue al modo.
 * Sin respuesta se asume modo real: nunca se etiqueta de más.
 */
import { useEffect, useSyncExternalStore } from 'react';
import { crearAlmacenDeModo, leerModoDelServidor } from '@/lib/modoSimulado';

const almacen = crearAlmacenDeModo(leerModoDelServidor);

export const modoSimulado = (): Promise<boolean> => almacen.refrescar().then(() => almacen.obtener());

export function useModoSimulado(): boolean {
  const simulado = useSyncExternalStore(almacen.suscribir, almacen.obtener, () => false);
  // Al volver a la pestaña se relee ya, sin esperar al siguiente turno.
  useEffect(() => {
    const alVolver = () => { if (document.visibilityState === 'visible') void almacen.refrescar(); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('focus', alVolver);
    return () => { document.removeEventListener('visibilitychange', alVolver); window.removeEventListener('focus', alVolver); };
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
