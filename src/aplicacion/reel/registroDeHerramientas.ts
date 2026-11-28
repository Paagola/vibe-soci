import type { ZodType } from 'zod';
import {
  HERRAMIENTAS_REGISTRADAS, ModoDeReel, type RolDeHerramienta, type TipoDeMaterial, type UsoComercial,
} from '../../dominio/reel/catalogoDeHerramientas.js';
import { rolAdmiteMaterial } from '../../dominio/reel/herramientasPorRol.js';

export interface ContextoDeHerramienta {
  rol: RolDeHerramienta;
  modo: ModoDeReel;
  tipoDeMaterial?: TipoDeMaterial;
  allowedTools?: readonly string[];
}
type ContextoDeEjecucion = ContextoDeHerramienta & { allowedTools: readonly string[] };
type Ejecutor = (entrada: unknown) => Promise<unknown>;

type RecursoConLicencia = { id: string; usoComercial: UsoComercial };

function restriccionComercial(modo: ModoDeReel, recurso: RecursoConLicencia): string | undefined {
  if (ModoDeReel.parse(modo) === 'comercial' && recurso.usoComercial !== 'si') {
    return `${recurso.id}: uso comercial ${recurso.usoComercial}.`;
  }
}

export function validarUsoComercial(modo: ModoDeReel, recurso: RecursoConLicencia): void {
  const motivo = restriccionComercial(modo, recurso);
  if (motivo) throw new Error(motivo);
}

export function validarFirma<Entrada, Salida>(
  entrada: ZodType<Entrada>, salida: ZodType<Salida>, ejecutar: (datos: Entrada) => Promise<Salida>,
): Ejecutor {
  return async datos => salida.parse(await ejecutar(entrada.parse(datos)));
}

export class RegistroDeHerramientas {
  readonly #catalogo = new Map(HERRAMIENTAS_REGISTRADAS.map(entrada => [entrada.id, entrada]));
  readonly #ejecutores: ReadonlyMap<string, Ejecutor>;

  constructor(ejecutores: ReadonlyMap<string, Ejecutor> = new Map()) {
    this.#ejecutores = new Map(ejecutores);
    for (const id of this.#ejecutores.keys()) {
      if (this.obtener(id).disponibilidad !== 'implementada') throw new Error(`Herramienta sin ejecución en esta fase: ${id}.`);
    }
  }

  listar() {
    return [...this.#catalogo.values()];
  }

  obtener(id: string) {
    const herramienta = this.#catalogo.get(id);
    if (!herramienta) throw new Error(`Herramienta desconocida: ${id}.`);
    return herramienta;
  }

  paraRol(contexto: ContextoDeHerramienta): string[] {
    return this.listar().filter(herramienta => !this.#restriccion(herramienta, contexto)).map(({ id }) => id);
  }

  autorizar(id: string, contexto: ContextoDeHerramienta) {
    const herramienta = this.obtener(id);
    const motivo = this.#restriccion(herramienta, contexto);
    if (motivo) throw new Error(motivo);
    return herramienta;
  }

  #restriccion(herramienta: (typeof HERRAMIENTAS_REGISTRADAS)[number], contexto: ContextoDeHerramienta): string | undefined {
    const { id, rolesPermitidos, condicionActivacion, disponibilidad } = herramienta;
    if (!rolesPermitidos.includes(contexto.rol)) return `Herramienta fuera de la lista blanca de ${contexto.rol}: ${id}.`;
    const licencia = restriccionComercial(contexto.modo, herramienta);
    if (licencia) return licencia;
    const tipos = condicionActivacion?.tiposDeMaterial;
    if (!rolAdmiteMaterial(contexto.rol, contexto.tipoDeMaterial)
        || (tipos && (!contexto.tipoDeMaterial || !tipos.includes(contexto.tipoDeMaterial)))) {
      return `${id} no se activa para el tipo de material del encargo.`;
    }
    if (disponibilidad === 'solo_referencia') return `${id} solo está catalogada como referencia.`;
    if (contexto.allowedTools && !contexto.allowedTools.includes(id)) return `Herramienta no autorizada en el encargo: ${id}.`;
  }

  async ejecutar(id: string, entrada: unknown, contexto: ContextoDeEjecucion): Promise<unknown> {
    if (!contexto.allowedTools) throw new Error(`Herramienta no autorizada en el encargo: ${id}.`);
    this.autorizar(id, contexto);
    const ejecutar = this.#ejecutores.get(id);
    if (!ejecutar) throw new Error(`Herramienta sin adaptador en esta fase: ${id}.`);
    return ejecutar(entrada);
  }
}
