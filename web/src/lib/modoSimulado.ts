/**
 * SOCI-60 · Modo simulado en caliente. `GET /api/estudio` declara el modo (`simulado`) y `PUT /api/estudio` puede
 * cambiarlo con la página abierta, así que la marca «simulado» no se lee una sola vez: este almacén lo vuelve a leer
 * mientras haya alguien mirándolo (cada `cadaMs`) y avisa solo si cambia. Sin respuesta conserva el último valor
 * conocido y, si no hay ninguno, asume modo real: nunca se etiqueta de más. Puro: lo prueba `test/web-soci60.test.ts`.
 */
export interface AlmacenDeModo {
  obtener: () => boolean;
  /** Empieza a leer (y a repetir la lectura) mientras haya algún oyente; devuelve cómo dejar de escuchar. */
  suscribir: (oyente: () => void) => () => void;
  refrescar: () => Promise<void>;
}

export function crearAlmacenDeModo(
  leer: () => Promise<boolean>,
  programar: (tarea: () => void, ms: number) => () => void = (t, ms) => { const id = setInterval(t, ms); return () => clearInterval(id); },
  cadaMs = 10_000,
  /** El sondeo periódico se salta los turnos en que no hay nadie mirando (pestaña oculta); al volver se relee ya. */
  visible: () => boolean = () => typeof document === 'undefined' || document.visibilityState !== 'hidden',
): AlmacenDeModo {
  let valor = false;
  const oyentes = new Set<() => void>();
  let parar: (() => void) | undefined;
  let enVuelo: Promise<void> | undefined;

  const refrescar = () => (enVuelo ??= leer().then(
    (s) => { if (s !== valor) { valor = s; oyentes.forEach((o) => o()); } },
    () => {},
  ).finally(() => { enVuelo = undefined; }));

  return {
    obtener: () => valor,
    refrescar,
    suscribir(oyente) {
      oyentes.add(oyente);
      if (oyentes.size === 1) {
        void refrescar();
        parar = programar(() => { if (visible()) void refrescar(); }, cadaMs);
      }
      return () => {
        oyentes.delete(oyente);
        if (!oyentes.size) { parar?.(); parar = undefined; }
      };
    },
  };
}

export const leerModoDelServidor = (): Promise<boolean> =>
  fetch('/api/estudio').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((j: { simulado?: boolean }) => j.simulado === true);
