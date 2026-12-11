import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { guiaDeVertidoCasaClassic } from './casaClassic.js';
import { GuiaLocalDeReelChat, MaterialDeGuia3D, type ExpedienteDeReelChat } from '../../dominio/reel/reelDeChat.js';
import { huella } from '../../dominio/reel/huella.js';

const maxBytes = 3 * 1024 * 1024;
const momentos = ['Inicio', 'Desarrollo', 'Cierre'];
export const AltaDeGuiaDelLocal = z.strictObject({
  local: GuiaLocalDeReelChat.shape.local,
  idea: z.string().trim().min(1).max(400),
  permisoUso: z.literal(true),
  restricciones: MaterialDeGuia3D.shape.restricciones,
  png: z.array(z.string().max(4 * Math.ceil(maxBytes / 3)).regex(/^[A-Za-z0-9+/]+={0,2}$/)).length(3),
});
const Manifiesto = z.strictObject({
  idea: AltaDeGuiaDelLocal.shape.idea,
  restricciones: AltaDeGuiaDelLocal.shape.restricciones,
  huellas: z.array(MaterialDeGuia3D.shape.fotogramas.element.shape.sha256).length(3),
  permisoConfirmadoEn: z.iso.datetime(),
});

export class FotogramaDelLocalInvalido extends Error {}

export function guiasDelLocal(datos: string) {
  const privada = join(datos, 'reel-chat', 'guias-locales');
  const casaClassic = guiaDeVertidoCasaClassic();
  const hash = (m: z.infer<typeof Manifiesto>) => huella([m.idea, m.restricciones, m.huellas]);
  const escena = (id: string, guia: z.infer<typeof GuiaLocalDeReelChat>) => huella(['guia-local-v1', id, guia.local, guia.revision]);
  const carpetaLocal = (id: string, local: string) => {
    if (!/^[a-z0-9][a-z0-9-]{0,80}$/.test(id)) throw new Error('Conversación inválida.');
    return join(privada, id, local);
  };
  async function leer(id: string, guia: z.infer<typeof GuiaLocalDeReelChat>) {
    const { local, revision } = GuiaLocalDeReelChat.parse(guia);
    const carpeta = join(carpetaLocal(id, local), revision);
    try {
      const m = Manifiesto.parse(JSON.parse(await readFile(join(carpeta, 'guia.json'), 'utf8')));
      if (hash(m) === revision) return { m, carpeta };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  return {
    leer,
    async guardar(id: string, alta: z.infer<typeof AltaDeGuiaDelLocal>) {
      const fotos: Buffer[] = [];
      for (const [indice, codificada] of alta.png.entries()) {
        try {
          const datosPng = Buffer.from(codificada, 'base64');
          if (datosPng.length > maxBytes || datosPng.toString('base64') !== codificada) throw new Error();
          const imagen = sharp(datosPng, { limitInputPixels: 16_000_000 });
          const { format, width, height, pages } = await imagen.metadata();
          if (format !== 'png' || !width || !height || width * 16 !== height * 9 || (pages ?? 1) !== 1) throw new Error();
          fotos.push(await imagen.resize(1080, 1920, { withoutEnlargement: true }).png().toBuffer());
        } catch {
          throw new FotogramaDelLocalInvalido(`El fotograma ${momentos[indice]} debe ser un PNG vertical 9:16 y pesar hasta 3 MiB.`);
        }
      }
      const m = {
        idea: alta.idea, restricciones: alta.restricciones,
        huellas: fotos.map(f => createHash('sha256').update(f).digest('hex')),
        permisoConfirmadoEn: new Date().toISOString(),
      };
      const revision = hash(m);
      const padre = carpetaLocal(id, alta.local);
      await mkdir(padre, { recursive: true, mode: 0o700 });
      const temporal = await mkdtemp(join(padre, '.guia-'));
      try {
        await Promise.all(fotos.map((f, i) => writeFile(join(temporal, `${i}.png`), f)));
        await writeFile(join(temporal, 'guia.json'), JSON.stringify(m));
        try {
          await rename(temporal, join(padre, revision));
        } catch (error) {
          if (!['EEXIST', 'ENOTEMPTY'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
        }
      } finally {
        await rm(temporal, { recursive: true, force: true });
      }
      return { local: alta.local, revision };
    },
    revisionEscena(e: ExpedienteDeReelChat) {
      return e.guiaLocal ? escena(e.conversacionId, e.guiaLocal) : casaClassic.revisionEscena(e);
    },
    async prepararGuia(e: ExpedienteDeReelChat) {
      if (!e.guiaLocal) return casaClassic.prepararGuia(e);
      const leida = await leer(e.conversacionId, e.guiaLocal);
      if (!leida || leida.m.idea !== e.propuesta.idea) return;
      return {
        escena: escena(e.conversacionId, e.guiaLocal),
        restricciones: leida.m.restricciones,
        fotogramas: leida.m.huellas.map((sha256, i) => ({ sha256, etiqueta: momentos[i]!, ruta: join(leida.carpeta, `${i}.png`) })),
      };
    },
  };
}
