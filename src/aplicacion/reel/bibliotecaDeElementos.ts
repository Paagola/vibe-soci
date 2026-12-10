import { z } from 'zod';
import { type Activo, HuellaDeActivo, IdDeActivo } from '../../dominio/activos.js';
import type { ActivoDisponible } from '../../puertos/Compositor.js';
import { identidadDeArchivo } from './prepararGeneracion.js';

export const MAXIMO_REFERENCIAS_DE_ELEMENTOS = 3;
export const SeleccionDeElementos = z.strictObject({
  referencias: z.array(z.strictObject({ id: IdDeActivo, sha256: HuellaDeActivo }))
    .min(1).max(MAXIMO_REFERENCIAS_DE_ELEMENTOS)
    .refine(lista => new Set(lista.map(({ id }) => id)).size === lista.length, 'Cada referencia debe ser distinta.'),
});

export class ElementoDeReelNoDisponible extends Error {
  constructor(readonly codigo: 'ELEMENTO_NO_ENCONTRADO' | 'ELEMENTO_NO_VIGENTE' | 'ELEMENTO_OBSOLETO', message: string) {
    super(message);
  }
}

interface AlmacenDeElementos {
  listarIds(local: string): Promise<string[]>;
  obtenerElemento(local: string, id: string): Promise<ActivoDisponible | undefined>;
  rutaDeElemento(local: string, activo: Activo): Promise<string | undefined>;
}

function ficha(activo: Activo) {
  const { nombre, funcion, vigencia, sha256 } = activo.elementoDeReel!;
  const { sha256: original, copiadoEn } = activo.procedencia;
  return { id: activo.id, nombre, funcion, vigencia, sha256, procedencia: { tipo: activo.tipo, sha256: original, copiadoEn } };
}

export class BibliotecaDeElementos {
  constructor(private readonly almacen: AlmacenDeElementos) {}

  async listar(local: string) {
    const elementos = [];
    for (const id of await this.almacen.listarIds(local)) {
      const disponible = await this.almacen.obtenerElemento(local, id);
      if (!disponible) continue;
      const elemento = ficha(disponible.activo);
      if (disponible.activo.uso !== 'PUBLICABLE' || elemento.sha256 !== disponible.activo.sha256) elemento.vigencia = 'RETIRADO';
      elementos.push(elemento);
    }
    return elementos;
  }

  /** Resuelve las mismas imágenes verificadas en cada tramo; la API expone solo la ficha. */
  async resolver(local: string, seleccion: z.input<typeof SeleccionDeElementos>) {
    const { referencias } = SeleccionDeElementos.parse(seleccion);
    const elementos = [];
    for (const referencia of referencias) {
      const disponible = await this.almacen.obtenerElemento(local, referencia.id);
      if (!disponible) throw new ElementoDeReelNoDisponible('ELEMENTO_NO_ENCONTRADO', 'Ese elemento no está en la biblioteca del local.');
      const { activo } = disponible;
      const elemento = ficha(activo);
      if (activo.uso !== 'PUBLICABLE' || elemento.vigencia !== 'VIGENTE') {
        throw new ElementoDeReelNoDisponible('ELEMENTO_NO_VIGENTE', 'Ese elemento no tiene una aprobación vigente.');
      }
      const obsoleto = () => new ElementoDeReelNoDisponible('ELEMENTO_OBSOLETO', 'El elemento ha cambiado. Consulta la biblioteca de nuevo.');
      if (referencia.sha256 !== elemento.sha256 || activo.sha256 !== elemento.sha256) throw obsoleto();
      const ruta = await this.almacen.rutaDeElemento(local, activo);
      if (!ruta || (await identidadDeArchivo(ruta)).sha256 !== elemento.sha256) throw obsoleto();
      elementos.push({ elemento, ruta });
    }
    return elementos;
  }
}
