/**
 * Doble determinista de Nano Banana Pro (puerto GeneradorFoto) para los fotogramas del reel en modo simulado y en
 * las pruebas. No gasta ni sale a la red: devuelve un PNG liso cuyo color sale de la huella del id, del prompt y
 * del contenido de las referencias, así que el mismo fotograma pedido igual da los mismos bytes y uno cambiado
 * (otro prompt u otra foto del plato) da otro SHA-256.
 */
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { estimarUsd } from '../../gemini/imagenGemini.js';
import type { FotoGenerada, GeneradorFoto, PeticionFoto } from '../../../puertos/Foto.js';

export interface OpcionesFotoReelSimulada {
  /** Tamaño del PNG devuelto (el Productor lo normaliza a la banda). Por defecto 16 × 28. */
  ancho?: number;
  alto?: number;
  /** Coste que declara cada fotograma. Por defecto 0: el doble no cobra. */
  costeUsd?: number;
  modelo?: string;
}

export class GeneradorFotoReelSimulado implements GeneradorFoto {
  readonly nombre = 'Nano Banana Pro simulado';
  readonly llamadas = { estimar: 0, generar: 0 };
  /** Cada petición recibida, en orden. */
  readonly peticiones: PeticionFoto[] = [];

  constructor(private readonly o: OpcionesFotoReelSimulada = {}) {}

  disponible(): { ok: true } { return { ok: true }; }

  /** La misma fórmula que el adaptador real (tarifa de gemini-3-pro-image), con los tokens aproximados por longitud. */
  async estimarUsd(peticion: PeticionFoto): Promise<number> {
    this.llamadas.estimar++;
    return estimarUsd('gemini-3-pro-image', Math.ceil(peticion.prompt.length / 4) + peticion.referencias.length * 560, peticion.tamano);
  }

  async generar(peticion: PeticionFoto): Promise<FotoGenerada> {
    this.llamadas.generar++;
    this.peticiones.push(peticion);
    await peticion.antesDeEnviar?.();
    const hash = createHash('sha256').update(`${peticion.id}\n${peticion.prompt}`);
    for (const r of peticion.referencias) hash.update(`\n${r.papel ?? ''}:`).update(await readFile(r.ruta));
    const h = hash.digest();
    const bytes = await sharp({
      create: { width: this.o.ancho ?? 16, height: this.o.alto ?? 28, channels: 3, background: { r: h[0]!, g: h[1]!, b: h[2]! } },
    }).png().toBuffer();
    return { bytes, modelo: this.o.modelo ?? 'gemini-3-pro-image', tier: 'SIMULADO', costeUsd: this.o.costeUsd ?? 0, detalle: 'fotograma simulado' };
  }
}
