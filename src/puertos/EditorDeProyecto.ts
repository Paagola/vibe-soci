import type { Disponibilidad } from './CompositorMotionGraphics.js';

interface Intervalo { readonly desdeFrame: number; readonly hastaFrame: number }
interface Colocacion { readonly x: number; readonly y: number; readonly ancho: number; readonly alto: number }

export type CapaEditable =
  | Intervalo & { readonly tipo: 'video'; readonly nombre: string; readonly ruta: string; readonly region: Colocacion; readonly mate?: string }
  | Intervalo & {
    readonly tipo: 'texto'; readonly nombre: string; readonly texto: string; readonly familia: string; readonly rutaFuente: string;
    readonly ejes: Readonly<Record<string, number>>; readonly cuerpoPx: number; readonly color: string;
    /** Origen de la pluma y línea de base en el lienzo. */
    readonly x: number; readonly lineaDeBase: number;
    readonly sombra?: { readonly color: string; readonly opacidad: number; readonly difusionPx: number; readonly x: number; readonly y: number };
  }
  | Intervalo & { readonly tipo: 'imagen'; readonly nombre: string; readonly ruta: string }
  | Intervalo & { readonly tipo: 'audio'; readonly nombre: string; readonly ruta: string };

/**
 * Representación editable derivada del TimelineManifest y del montaje FFmpeg. Las capas van del fondo al frente.
 * El editor la empaqueta; nunca la devuelve como fuente de verdad.
 */
export interface RepresentacionEditable {
  readonly timelineId: string;
  readonly formato: { readonly width: number; readonly height: number; readonly fps: number; readonly durationFrames: number };
  readonly capas: readonly CapaEditable[];
}

export interface ProyectoEmpaquetado { readonly ruta: string; readonly sha256: string; readonly reaperturaVerificada: boolean }

/** Editor con proyecto reabrible (Tesseract). Sin él, el máster sale de FFmpeg y el expediente anota «sin editable». */
export interface EditorDeProyecto {
  readonly nombre: string;
  disponible(): Promise<Disponibilidad>;
  empaquetar(representacion: RepresentacionEditable, destino: string): Promise<ProyectoEmpaquetado>;
}
