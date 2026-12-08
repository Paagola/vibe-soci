/** Proceso hijo de la prueba de carrera del cerrojo (SOCI-59): espera la barrera, entra al expediente y anota entrada y salida. */
import { appendFileSync } from 'node:fs';
import { AlmacenExpedientesReelFicheros } from '../../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
const [carpeta, id, barrera, espera, log] = process.argv.slice(2) as [string, string, string, string, string];
while (Date.now() < Number(barrera)) { /* espera activa hasta la barrera */ }
const almacen = new AlmacenExpedientesReelFicheros(carpeta);
try {
  await almacen.conExpediente(id, async () => {
    appendFileSync(log, `in ${process.pid} ${Date.now()}\n`);
    await new Promise(r => setTimeout(r, Number(espera)));
    appendFileSync(log, `out ${process.pid} ${Date.now()}\n`);
  });
} catch (e) {
  const err = e as { name?: string; codigo?: string; message?: string };
  appendFileSync(log, `err ${process.pid} ${err.codigo ?? err.name} ${Date.now()}\n`);
}
