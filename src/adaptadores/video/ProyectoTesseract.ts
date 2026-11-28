import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import type { Disponibilidad } from '../../puertos/CompositorMotionGraphics.js';
import type { CapaEditable, EditorDeProyecto, ProyectoEmpaquetado, RepresentacionEditable } from '../../puertos/EditorDeProyecto.js';
import { zipAlmacenado } from '../ficheros/zipAlmacenado.js';
import { detectarBinario } from './binarios.js';
import { ffmpeg } from './ffmpegMontaje.js';

/**
 * Adaptador Tesseract (`tsrct` 0.8.0): empaqueta un .tsrct con capas nativas (Video, Text, Image, Audio), medios y
 * fuentes, con el formato observado en piloto-cocteles/cocteles-v2.tsrct (metadata v2 + fx-composition v1).
 * Solo se usa si `tsrct` está instalado; si no, el montaje registra «sin editable» y el máster sale de FFmpeg.
 * La reapertura con `tsrct` no se ha podido verificar en esta máquina: el resultado lo declara.
 */

const sha = (datos: Buffer) => createHash('sha256').update(datos).digest('hex');
const ms = (frames: number, fps: number) => Math.round((frames / fps) * 1000);
const TIPOS: Record<string, { kind: string; contentType: string }> = {
  '.mp4': { kind: 'video', contentType: 'video/mp4' },
  '.mov': { kind: 'video', contentType: 'video/quicktime' },
  '.png': { kind: 'image', contentType: 'image/png' },
  '.wav': { kind: 'audio', contentType: 'audio/wav' },
  '.ttf': { kind: 'font', contentType: 'font/ttf' },
  '.otf': { kind: 'font', contentType: 'font/otf' },
};

function uuidDe(semilla: string): string {
  const h = sha(Buffer.from(semilla));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function rgbaDe(hex: string, alfa = 1): number[] {
  const valor = hex.replace('#', '');
  return [0, 2, 4].map(i => Number((Number.parseInt(valor.slice(i, i + 2), 16) / 255).toFixed(4))).concat(alfa);
}

export interface OpcionesTesseract { readonly carpetas?: string[]; readonly ahora?: () => Date }

export class ProyectoTesseract implements EditorDeProyecto {
  readonly nombre = 'tesseract';

  constructor(private readonly opciones: OpcionesTesseract = {}) {}

  disponible(): Promise<Disponibilidad> {
    return detectarBinario('tsrct', this.opciones.carpetas);
  }

  async empaquetar(representacion: RepresentacionEditable, destino: string): Promise<ProyectoEmpaquetado> {
    const { formato } = representacion;
    const { fps } = formato;
    const temporal = await mkdtemp(join(dirname(destino), '.tsrct-'));
    try {
      const activos = new Map<string, { nombre: string; datos: Buffer }>();
      const activo = async (id: string, ruta: string) => {
        if (!activos.has(id)) activos.set(id, { nombre: basename(ruta), datos: await readFile(ruta) });
        return id;
      };
      const capas: unknown[] = [];
      for (const [indice, capa] of representacion.capas.entries()) {
        const id = indice + 1;
        const activeRange = { start: ms(capa.desdeFrame, fps), duration: ms(capa.hastaFrame - capa.desdeFrame, fps) };
        capas.push(await this.#capa(capa, id, activeRange, activo, temporal));
      }
      const project = Buffer.from(JSON.stringify({
        $schema: 'https://jerboa.dev/schemas/fx-composition/editable/v1/document', formatVersion: 1,
        colorManagement: { workingSpace: 'legacyDisplay' }, dimensions: { width: formato.width, height: formato.height },
        duration: formato.durationFrames / fps,
        // Tesseract lista las capas del frente al fondo.
        composition: { id: 'main', name: representacion.timelineId, layers: capas.reverse(), dynamics: { entries: [] } },
      }, null, 2));
      const entradas = [...activos.entries()].map(([id, { nombre, datos }]) => ({ id, nombre: `assets/${uuidDe(`${id}:${sha(datos)}`)}/${nombre}`, datos }));
      const ahora = (this.opciones.ahora?.() ?? new Date()).toISOString();
      const metadata = Buffer.from(JSON.stringify({
        $schema: 'urn:tesseract:file:metadata:v2', format: 'tesseract', formatVersion: 2, fxSchemaVersion: 92,
        documentId: uuidDe(representacion.timelineId), createdAt: ahora, modifiedAt: ahora,
        generator: { name: 'pase-hydrogen', version: '0.1.0', engineVersion: '0.8.0' },
        project: { path: 'project.json', contentType: 'application/vnd.tesseract.fx-composition+json', byteLength: project.length, sha256: sha(project) },
        assets: Object.fromEntries(entradas.map(({ id, nombre, datos }) => [id, {
          path: nombre, ...(TIPOS[extname(nombre).toLowerCase()] ?? { kind: 'data', contentType: 'application/octet-stream' }),
          byteLength: datos.length, sha256: sha(datos),
        }])),
      }, null, 2));
      const zip = zipAlmacenado([
        ...entradas.map(({ nombre, datos }) => ({ nombre, datos })),
        { nombre: 'project.json', datos: project }, { nombre: 'metadata.json', datos: metadata },
      ]);
      await writeFile(destino, zip, { flag: 'wx' });
      return { ruta: destino, sha256: sha(zip), reaperturaVerificada: false };
    } finally {
      await rm(temporal, { recursive: true, force: true });
    }
  }

  async #capa(capa: CapaEditable, id: number, activeRange: { start: number; duration: number }, activo: (id: string, ruta: string) => Promise<string>, temporal: string) {
    const transform = (x: number, y: number) => ({
      anchorPoint: [0, 0], opacity: 100, orientation: [0, 0, 0], position: [x, y], rotation: 0, rotationX: 0, rotationY: 0, scale: [100, 100], skew: 0, skewAxis: 0,
    });
    const reproduccion = {
      playback: {
        inputOffsetMs: 0, inputRange: { duration: activeRange.duration, start: 0 },
        mapping: { input: { duration: activeRange.duration, start: 0 }, output: activeRange, type: 'linear' }, type: 'windowed',
      },
      sourceIntrinsicDuration: activeRange.duration, sourceRange: { duration: activeRange.duration, start: 0 },
    };
    switch (capa.tipo) {
      case 'video': {
        let ruta = capa.ruta;
        if (capa.mate) {
          // Sujeto con alfa nativo: ProRes 4444 a partir del fondo limpio y su mate.
          ruta = join(temporal, `${capa.nombre.replace(/[^a-zA-Z0-9_-]/g, '_')}.mov`);
          await ffmpeg([{ ruta: capa.ruta }, { ruta: capa.mate }], [
            '-loglevel', 'error', '-filter_complex', '[0:v]format=rgba[f];[1:v]format=gray[m];[f][m]alphamerge,format=yuva444p10le[v]',
            '-map', '[v]', '-c:v', 'prores_ks', '-profile:v', '4444', ruta,
          ]);
        }
        const assetId = await activo(capa.nombre, ruta);
        return {
          id, name: capa.nombre, type: 'Video', blendMode: 'normal', activeRange, source: { assetId }, ...reproduccion,
          transform: transform(capa.region.x, capa.region.y),
        };
      }
      case 'texto': {
        const fuente = await readFile(capa.rutaFuente);
        const fontAssetId = await activo(`font-${sha(fuente)}`, capa.rutaFuente);
        return {
          id, name: capa.nombre, type: 'Text', blendMode: 'normal', activeRange,
          sourceText: {
            allCaps: false, applyFill: true, applyStroke: false, baselineShift: 0, boxText: false, fillColor: rgbaDe(capa.color),
            fontAssetId, fontFamily: capa.familia, fontSize: capa.cuerpoPx, fontStyle: 'Regular', fontVariation: capa.ejes,
            justification: 'left', strokeOverFill: false, strokeWidth: 0, text: capa.texto, tracking: 0,
          },
          transform: transform(capa.x, capa.lineaDeBase),
          ...(capa.sombra ? {
            dropShadow: { color: rgbaDe(capa.sombra.color, capa.sombra.opacidad), blurRadius: capa.sombra.difusionPx, spreadRadius: 0, blendMode: 'normal', offset: [capa.sombra.x, capa.sombra.y] },
          } : {}),
        };
      }
      case 'imagen':
        return { id, name: capa.nombre, type: 'Image', blendMode: 'normal', activeRange, source: { assetId: await activo(capa.nombre, capa.ruta) }, transform: transform(0, 0) };
      case 'audio':
        return { id, name: capa.nombre, type: 'Audio', volume: 1, windowMs: 50, source: { assetId: await activo(capa.nombre, capa.ruta) }, ...reproduccion };
    }
  }
}
