import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import sharp from 'sharp';
import { guiaDeVertidoCasaClassic } from '../src/adaptadores/guia3d/casaClassic.js';
import { MaterialDeGuia3D, type ExpedienteDeReelChat } from '../src/dominio/reel/reelDeChat.js';

test('la guía local consta de los tres PNG RGB fijados para el vertido de Casa Classic', async () => {
  const guia = guiaDeVertidoCasaClassic();
  const expediente = {} as ExpedienteDeReelChat;
  const material = MaterialDeGuia3D.parse(await guia.prepararGuia(expediente));
  assert.equal(guia.revisionEscena(expediente), material.escena);
  assert.deepEqual(material.fotogramas.map(f => f.etiqueta.split(' · ')[1]), [
    'antes del vertido', 'durante el vertido', 'después del vertido',
  ]);
  assert.equal(new Set(material.fotogramas.map(f => f.sha256)).size, 3);
  for (const { ruta, sha256 } of material.fotogramas) {
    const bytes = await readFile(ruta);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256);
    const { format, channels, width, height } = await sharp(bytes).metadata();
    assert.deepEqual({ format, channels, width, height }, { format: 'png', channels: 3, width: 396, height: 704 });
  }
});
