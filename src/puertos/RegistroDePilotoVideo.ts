/**
 * Registro duradero del gasto comprometido de un piloto de vídeo (SOCI-53, Happy Wan). El tope se aplica a la suma de
 * todos los reels del piloto, no por reel, y se comprueba antes de cada envío. Una reserva solo se libera cuando hay
 * prueba de que no se cobró (rechazo definitivo o trabajo fallido/nsfw/cancelado): ante la duda sigue contando.
 */
export interface EntradaDePiloto {
  /** Clave de idempotencia del Productor (una por plano e intento). */
  clave: string;
  estimadoUsd: number;
  estado: 'reservado' | 'enviado' | 'completado' | 'liberado';
  /** `public_url` de las referencias, guardadas antes del POST para repetir el envío con el mismo cuerpo. */
  urls: string[];
  referencias: { etiqueta: string; sha256: string }[];
  prompt: string;
  requestId?: string;
  fecha: string;
  motivo?: string;
}

export type ResultadoDeReserva =
  | { ok: true; entrada: EntradaDePiloto; repetida: boolean }
  | { ok: false; comprometidoUsd: number; topeUsd: number };

export class HistorialDePilotoNoConciliado extends Error {
  constructor() {
    super('Falta el historial conciliado de este piloto. No se puede comprobar el margen de gasto.');
  }
}

export interface RegistroDePilotoVideo {
  /** Reserva `estimadoUsd` si la suma comprometida más esta no supera `topeUsd`. Ejecuta validarNueva bajo el cerrojo, solo si hace falta una nueva reserva. */
  reservar(entrada: Pick<EntradaDePiloto, 'clave' | 'estimadoUsd' | 'referencias' | 'prompt'>, topeUsd: number, validarNueva?: (comprometidoUsd: number) => void): Promise<ResultadoDeReserva>;
  guardarUrls(clave: string, urls: string[]): Promise<void>;
  marcarEnviado(clave: string, requestId: string): Promise<void>;
  /** Libera la reserva: solo con prueba de que no hay cargo. */
  liberar(clave: string, motivo: string): Promise<void>;
  /** Por el trabajo remoto: `liberado` si no se cobró, `completado` si se cobra. */
  resolverTrabajo(requestId: string, resultado: 'completado' | 'liberado', motivo?: string): Promise<void>;
  comprometidoUsd(): Promise<number>;
}
