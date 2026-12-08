/**
 * Cerrojo de escritura de un expediente (`.orquestacion.lock`) entre procesos, con recuperación segura tras una caída.
 *
 * Reglas (SOCI-59, revisión):
 * - El cerrojo aparece COMPLETO y de golpe: se escribe un archivo temporal con `{pid, inicio, token}` y se publica con `link`
 *   (atómico, falla si ya existe). Nunca hay un cerrojo vacío ni a medio escribir, y cada toma tiene su `token` único.
 * - Un cerrojo vivo (o dudoso) nunca se toca. Uno huérfano (su dueño murió, o su pid lo usa otro proceso más joven) se reemplaza con
 *   `rename` atómico del temporal propio, y solo después de comprobar, DENTRO de una sección crítica, que sigue siendo el mismo
 *   cerrojo huérfano. No existe «apartar y devolver»: no hay ningún paso que mueva o borre un cerrojo que pueda ser de otro.
 * - La sección crítica es un segundo archivo `wx` cuyo nombre depende del contenido huérfano (`.limpieza-<hash>`): solo un proceso
 *   limpia ese cerrojo concreto a la vez, y cuando el cerrojo ya no es ese, nadie más limpia nada con ese nombre. No caduca por
 *   tiempo: si el limpiador cae justo dentro (microsegundos), el error dice qué archivos retirar.
 * - Liberar comprueba que el contenido sigue siendo el propio (su token): nadie borra un cerrojo ajeno.
 */
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { link, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';

const ejecutar = promisify(execFile);
/**
 * Tolerancia (s) entre la hora de arranque anotada y la que mide `ps`: cubre el redondeo de `etime` (1 s), la lectura no simultánea
 * y la precisión de `process.uptime()`. Un pid reutilizado arranca después de que el dueño muriera: segundos como mínimo, no décimas.
 */
const TOLERANCIA_S = 5;
const ESPERA_MAXIMA_DE_LIMPIEZA_MS = 5_000;

const aSegundos = () => Date.now() / 1000;
/** Arranque de este proceso (epoch, s). */
const INICIO_DE_ESTE_PROCESO_S = Math.round(aSegundos() - process.uptime());

export interface CerrojoTomado { ruta: string; contenido: string }

export const contenidoDelCerrojo = (token = randomUUID()) => JSON.stringify({ pid: process.pid, inicio: INICIO_DE_ESTE_PROCESO_S, token });

/** Segundos de vida de un proceso según `ps -o etime=` (`[[dd-]hh:]mm:ss`): no depende de la zona horaria; `undefined` si `ps` no responde. */
export async function edadDelProceso(pid: number): Promise<number | undefined> {
  try {
    const { stdout } = await ejecutar('ps', ['-o', 'etime=', '-p', String(pid)], { env: { ...process.env, LC_ALL: 'C' } });
    const m = /^\s*(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)\s*$/.exec(stdout);
    if (!m) return undefined;
    return Number(m[1] ?? 0) * 86_400 + Number(m[2] ?? 0) * 3_600 + Number(m[3]) * 60 + Number(m[4]);
  } catch { return undefined; }
}

type EstadoDelCerrojo = { estado: 'vivo' | 'huerfano' } | { estado: 'incierto'; motivo: string };

/**
 * ¿El cerrojo es de un proceso muerto? «huerfano» solo con certeza: el pid no existe, o existe pero arrancó DESPUÉS de lo anotado
 * (un proceso más joven que el dueño es otro: el pid se reutilizó). Un proceso más viejo que lo anotado no puede ser una
 * reutilización (¿reloj ajustado?): no se decide. Contenido ilegible o formato antiguo con un pid vivo, o `ps` sin respuesta: «incierto».
 */
export async function estadoDelCerrojo(contenido: string, edad: (pid: number) => Promise<number | undefined> = edadDelProceso): Promise<EstadoDelCerrojo> {
  const texto = contenido.trim();
  let pid: number | undefined;
  let inicio: number | undefined;
  if (/^\d+$/.test(texto)) pid = Number(texto);
  else {
    try {
      const datos = JSON.parse(texto) as { pid?: unknown; inicio?: unknown };
      if (Number.isInteger(datos.pid) && Number.isFinite(datos.inicio)) { pid = datos.pid as number; inicio = datos.inicio as number; }
    } catch { /* ilegible */ }
  }
  if (pid === undefined || pid <= 0) return { estado: 'incierto', motivo: texto ? 'su contenido no es un pid' : 'está vacío' };
  try {
    process.kill(pid, 0);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return { estado: 'huerfano' };
    return { estado: 'vivo' }; // EPERM: existe y es de otro usuario
  }
  if (inicio === undefined) return { estado: 'incierto', motivo: `el proceso ${pid} sigue vivo y el cerrojo es del formato antiguo, sin hora de arranque para descartar que el pid se reutilizara` };
  let arranque: number;
  if (pid === process.pid) arranque = INICIO_DE_ESTE_PROCESO_S;
  else {
    const segundos = await edad(pid);
    if (segundos === undefined) return { estado: 'incierto', motivo: `el proceso ${pid} sigue vivo y no se pudo medir su edad (ps)` };
    arranque = Math.round(aSegundos() - segundos);
  }
  if (arranque - inicio > TOLERANCIA_S) return { estado: 'huerfano' };
  if (inicio - arranque > TOLERANCIA_S) return { estado: 'incierto', motivo: `el proceso ${pid} es más antiguo que lo anotado en el cerrojo (¿se ajustó el reloj?)` };
  return { estado: 'vivo' };
}

const dormir = (ms: number) => new Promise(r => setTimeout(r, ms));
const hashDe = (texto: string) => createHash('sha256').update(texto).digest('hex').slice(0, 16);

export async function tomarCerrojo(ruta: string, reelId: string): Promise<CerrojoTomado> {
  const contenido = contenidoDelCerrojo();
  const temporal = `${ruta}.${randomUUID()}.tmp`;
  await writeFile(temporal, contenido, { flag: 'wx' });
  let consumido = false;
  const inicioDeEspera = Date.now();
  try {
    for (;;) {
      try {
        await link(temporal, ruta); // atómico: o es nuestro y completo, o ya existe
        return { ruta, contenido };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      }
      const actual = await readFile(ruta, 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      if (actual === undefined) continue; // lo liberó justo ahora: se vuelve a intentar
      const estado = await estadoDelCerrojo(actual);
      if (estado.estado === 'vivo') throw new ExpedienteOcupado(reelId);
      if (estado.estado === 'incierto') {
        throw new ExpedienteOcupado(reelId, `No se puede saber si el cerrojo es de un proceso vivo: ${estado.motivo}. `
          + `Si ya no hay ningún proceso del Productor usando este reel, retira el archivo ${ruta} y reintenta.`);
      }
      // Huérfano: solo un proceso a la vez lo limpia, y siempre sobre ESE contenido.
      const limpieza = `${ruta}.limpieza-${hashDe(actual)}`;
      const guardia = await open(limpieza, 'wx').catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'EEXIST') return undefined;
        throw error;
      });
      if (!guardia) {
        if (Date.now() - inicioDeEspera > ESPERA_MAXIMA_DE_LIMPIEZA_MS) {
          throw new ExpedienteOcupado(reelId, `Otro proceso está retirando un cerrojo huérfano y no termina. Si ya no hay ningún proceso del Productor `
            + `usando este reel, retira los archivos ${limpieza} y ${ruta} y reintenta.`);
        }
        await dormir(20);
        continue;
      }
      await guardia.close();
      try {
        // Dentro de la sección crítica: ¿sigue siendo exactamente el mismo cerrojo huérfano? Si sí, nadie más puede cambiarlo
        // (su dueño está muerto y los demás limpiadores esperan fuera), y el rename lo sustituye de forma atómica.
        const ahora = await readFile(ruta, 'utf8').catch(() => undefined);
        if (ahora === actual) {
          await rename(temporal, ruta);
          consumido = true;
          return { ruta, contenido };
        }
      } finally {
        await unlink(limpieza).catch(() => undefined);
      }
    }
  } finally {
    if (!consumido) await unlink(temporal).catch(() => undefined);
  }
}

/** Libera el cerrojo solo si sigue siendo el propio (mismo contenido, con su token); nunca borra el de otro. */
export async function liberarCerrojo(c: CerrojoTomado): Promise<void> {
  const actual = await readFile(c.ruta, 'utf8').catch(() => undefined);
  if (actual === c.contenido) await unlink(c.ruta).catch(() => undefined);
}
