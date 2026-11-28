/**
 * Hook opcional para contar dedos en una imagen (fotograma Nano o muestra de un bruto Magi).
 * No hay adaptador instalado: la anatomía de manos la revisa hoy RevisorVisual. Un detector local
 * (p. ej. MediaPipe Hands) puede implementarlo más adelante sin tocar el Productor.
 */
export interface ManosDetectadas {
  manos: Array<{ dedos: number }>;
  /** false si el detector no está seguro: la revisión pasa a REVISAR. */
  seguro: boolean;
}

export interface DetectorManos {
  readonly nombre: string;
  detectar(ruta: string): Promise<ManosDetectadas>;
}
