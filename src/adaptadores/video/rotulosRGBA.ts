import sharp from 'sharp';
import type { TypographySpec } from '../../dominio/reel/contratos/tipografia.js';
import type { CatalogoTipografico } from '../compositor/tipografias.js';
import type { MotorTexto } from '../compositor/MotorTexto.js';

/**
 * Rótulos de vídeo sin drawtext: el mismo MotorTexto del compositor de posts traza la letra con la fuente real del
 * catálogo y Sharp la rasteriza en una capa RGBA del tamaño de la banda. La sombra repite el filtro del piloto v3.
 */

export interface PeticionDeCapa {
  readonly spec: TypographySpec;
  readonly texto: string;
  /** Origen de la pluma y línea de base, en píxeles de la capa. */
  readonly x: number;
  readonly lineaDeBase: number;
  readonly ancho: number;
  readonly alto: number;
  readonly degradado?: { readonly desdeY: number; readonly hastaY: number; readonly opacidad: number };
}

export interface CapaDeRotulo {
  /** PNG RGBA con sombra (y degradado si lo hay). */
  readonly png: Buffer;
  /** RGBA crudo del mismo PNG, ancho × alto × 4. */
  readonly rgba: Buffer;
  /** Alfa de la tinta sola (sin sombra ni degradado), un byte por píxel de la capa. */
  readonly mascaraTinta: Uint8Array;
  /** Caja de tinta [x0, x1] × [y0, y1] con alfa ≥ 128. */
  readonly tinta: { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number };
  readonly fuente: string;
}

const escapar = (valor: string) => valor.replace(/[<>&"]/g, c => `&#${c.charCodeAt(0)};`);

export class RenderizadorDeRotulos {
  constructor(private readonly motor: MotorTexto, private readonly catalogo: CatalogoTipografico) {}

  /** Id de catálogo de la fuente del TypographySpec, buscada por archivo: solo fuentes reales y con licencia. */
  idDeFuente(spec: Pick<TypographySpec, 'archivo' | 'familia'>): string {
    const entrada = this.catalogo.listar().find(({ archivo }) => archivo === spec.archivo);
    if (!entrada) throw new Error(`La fuente ${spec.archivo} no está en el catálogo tipográfico.`);
    if (entrada.familia !== spec.familia) throw new Error(`La fuente ${spec.archivo} es ${entrada.familia}, no ${spec.familia}.`);
    return entrada.id;
  }

  async capa(peticion: PeticionDeCapa): Promise<CapaDeRotulo> {
    const { spec, texto, x, lineaDeBase, ancho, alto, degradado } = peticion;
    const fuente = this.idDeFuente(spec);
    const ejes = { ...(spec.peso !== undefined ? { wght: spec.peso } : {}), ...spec.ejes };
    const trazo = this.motor.trazar({ fuente, ejes, tracking: 0 }, texto, spec.cuerpoPx, x, lineaDeBase);
    const { sombra } = spec;
    const filtro = sombra
      ? `<filter id="s" x="-5%" y="-30%" width="110%" height="160%"><feDropShadow dx="${sombra.x}" dy="${sombra.y}" stdDeviation="${sombra.difusionPx}" flood-color="${escapar(sombra.color)}" flood-opacity="${sombra.opacidad}"/></filter>`
      : '';
    const gradiente = degradado
      ? '<linearGradient id="gr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/>'
        + `<stop offset="1" stop-color="#000" stop-opacity="${degradado.opacidad}"/></linearGradient>`
      : '';
    const rect = degradado ? `<rect x="0" y="${degradado.desdeY}" width="${ancho}" height="${degradado.hastaY - degradado.desdeY}" fill="url(#gr)"/>` : '';
    const svg = (conEfectos: boolean) => `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}">`
      + `<defs>${conEfectos ? gradiente + filtro : ''}</defs>${conEfectos ? rect : ''}`
      + `<g fill="${escapar(spec.color)}"${conEfectos && sombra ? ' filter="url(#s)"' : ''}><path d="${trazo}"/></g></svg>`;

    const png = await sharp(Buffer.from(svg(true))).png().toBuffer();
    const rgba = await sharp(png).ensureAlpha().raw().toBuffer();
    const limpia = await sharp(Buffer.from(svg(false))).ensureAlpha().raw().toBuffer();
    const mascaraTinta = new Uint8Array(ancho * alto);
    let [x0, y0, x1, y1] = [ancho, alto, -1, -1];
    for (let i = 0; i < mascaraTinta.length; i++) {
      const a = limpia[i * 4 + 3]!;
      mascaraTinta[i] = a;
      if (a < 128) continue;
      const px = i % ancho;
      const py = Math.floor(i / ancho);
      x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
    if (x1 < 0) throw new Error(`El rótulo «${texto}» no deja tinta dentro de la capa.`);
    return { png, rgba, mascaraTinta, tinta: { x0, y0, x1, y1 }, fuente };
  }
}
