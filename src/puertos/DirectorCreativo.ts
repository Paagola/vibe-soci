import type { Concepto, DiapositivaPlan, Marca, Pieza, Plan } from '../dominio/modelos.js';
import type { GuiaCreativa } from './BibliotecaCreativa.js';
import type { PresupuestoDeModelos } from '../aplicacion/reel/presupuestoDeModelos.js';
import type { Inventario, ViaDeConfirmacion } from '../dominio/brief.js';
import type { EncargoDeReel } from '../dominio/reel/encargo.js';
import type { Tokens } from '../dominio/diseno/intencion.js';
import type { PerfilDeMarca } from '../dominio/marca/perfil.js';
import type { AnalisisDeReferencia, ConceptosDeReel } from '../dominio/reel/contratos/index.js';
import type { LecturaDeReferencia } from '../dominio/reel/lecturaDeReferencia.js';
import type { PeticionAlProductor } from '../dominio/reel/contratos/agentes.js';
import type { PlanDeDireccionReel } from '../dominio/reel/contratos/direccion.js';
import type { ModoDeReel, TipoDeMaterial } from '../dominio/reel/catalogoDeHerramientas.js';
import type { PrivacidadDeModelo } from './ProveedorDeModelos.js';

/** Una imagen que el director puede mirar. */
export interface ImagenDeContexto {
  /** Ruta absoluta en disco. */
  ruta: string;
  /** Ruta relativa a la pieza, la que se usa en el plan (p. ej. fotos/01-plato.jpg). */
  archivo: string;
  descripcion: string;
}

/** Todo lo que el director necesita para trabajar en una pieza. */
export interface ContextoCreativo {
  marca: Marca;
  pieza: Pieza;
  fotos: ImagenDeContexto[];
  referenciaEstilo?: ImagenDeContexto;
  guia: GuiaCreativa;
}

export interface PeticionCorreccion {
  diapositiva: DiapositivaPlan;
  promptAnterior: string;
  comentario: string;
  /** La versión generada que hay que corregir: será Image 1. */
  imagenAnterior: ImagenDeContexto;
}

/** Lo que propone el director para un cambio. Los textos se comprueban igual que los del plan. */
export interface PropuestaCorreccion {
  prompt: string;
  /** Cada texto literal que saldrá en la imagen después del cambio. */
  textos: string[];
}

export interface DirectorCreativo {
  /** Dirección temporal disponible en el contenedor de producción. */
  readonly reel?: DirectorCreativoReel;

  /** Propone 3 conceptos distintos entre sí y de los ya descartados. */
  proponerConceptos(contexto: ContextoCreativo, descartados: Concepto[]): Promise<Concepto[]>;

  /** Escribe el plan del concepto elegido. Si hay problemas de un intento anterior, los corrige. */
  planificar(contexto: ContextoCreativo, concepto: Concepto, problemasPrevios: string[]): Promise<Plan>;

  /** Reescribe el prompt de una diapositiva a partir del comentario del dueño. Si hay problemas de un intento anterior, los corrige. */
  corregir(contexto: ContextoCreativo, peticion: PeticionCorreccion, problemasPrevios: string[]): Promise<PropuestaCorreccion>;
}

export interface EntradaDireccionReel {
  reelId: string;
  revisionHash: string;
  privacidad: PrivacidadDeModelo;
  brief: {
    nota: string;
    marca: Marca;
    perfil?: PerfilDeMarca;
    tokens?: Tokens;
    activos?: string[];
  };
  inventario: Inventario;
  referencia: AnalisisDeReferencia;
  lecturaReferencia?: LecturaDeReferencia;
  presupuesto: PresupuestoDeModelos;
  economico?: boolean;
  /** Encargo por planos de la comanda (SOCI-58): el plan debe traer exactamente esos planos. */
  encargo?: EncargoDeReel;
  /** Piloto Happy Wan, fase A: el plan lleva un único plano de vídeo de 75 fotogramas a 25 fps y sin multitoma. */
  faseA?: boolean;
  carpetaPlanificacion?: string;
  modo?: ModoDeReel;
  tipoDeMaterial?: TipoDeMaterial;
}

export interface LoteDeConceptosReel extends ConceptosDeReel {
  reelId: string;
  revisionHash: string;
  huellaDelLote: string;
  siguientePaso: 'parada_humana';
  peticionesAlProductor?: PeticionAlProductor[];
}

/** Confirmación que el Productor recibe de la web o de una terminal interactiva. */
export interface EleccionHumanaDeReel {
  conceptoId: string;
  revisionHash: string;
  huellaDelLote: string;
  via: ViaDeConfirmacion;
  respuestasAlProductor?: Array<{ peticion: number; respuesta: string }>;
}

export interface DirectorCreativoReel {
  proponerConceptos(entrada: EntradaDireccionReel): Promise<LoteDeConceptosReel>;
  planificar(entrada: EntradaDireccionReel, lote: LoteDeConceptosReel, eleccion: EleccionHumanaDeReel): Promise<PlanDeDireccionReel>;
}
