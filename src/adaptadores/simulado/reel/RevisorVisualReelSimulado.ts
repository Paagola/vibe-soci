/**
 * Revisor visual simulado para los fotogramas y las muestras de brutos del reel. Reutiliza el revisor simulado del
 * estudio de posts (mismas respuestas y la misma cola para forzar fallos) y añade contadores de llamadas.
 */
import type { ChecklistVisual, ComparacionToma, ConteoAnatomia } from '../../../dominio/comprobacionSalida.js';
import type { ParDeFotos } from '../../../puertos/RevisorVisual.js';
import { RevisorVisualSimulado } from '../FotoSimulada.js';

export class RevisorVisualReelSimulado extends RevisorVisualSimulado {
  readonly llamadas = { comprobarElementos: 0, compararToma: 0, contarAnatomia: 0 };

  override async comprobarElementos(fotos: ParDeFotos, lista: string): Promise<ChecklistVisual> {
    this.llamadas.comprobarElementos++;
    return super.comprobarElementos(fotos, lista);
  }

  override async compararToma(): Promise<ComparacionToma> {
    this.llamadas.compararToma++;
    return super.compararToma();
  }

  override async contarAnatomia(generada: string, piezas: Array<{ nombre: string; esperado: number }>): Promise<ConteoAnatomia> {
    this.llamadas.contarAnatomia++;
    return super.contarAnatomia(generada, piezas);
  }
}
