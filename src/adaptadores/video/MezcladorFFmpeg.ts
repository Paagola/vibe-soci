import { access, mkdtemp, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { PistaDeAudio } from '../../dominio/reel/contratos/paqueteMontaje.js';
import { evaluarSonoridad, FRECUENCIA_DE_MUESTREO, muestrasPorFotograma } from '../../dominio/reel/sonido.js';
import type { InformeDeMezcla, MezcladorDeAudio, PeticionDeMezcla, PistaRegistrada, Silencio } from '../../puertos/MezcladorDeAudio.js';
import { bloqueLoudnorm, ffmpeg, numeroFinito } from './ffmpegMontaje.js';

const RANGO_LRA = 11;

async function medir(ruta: string, objetivo: PeticionDeMezcla['objetivo']) {
  const { stderr } = await ffmpeg([{ ruta }], [
    '-loglevel', 'info', '-vn',
    '-af', `loudnorm=I=${objetivo.integradoLufs}:TP=${objetivo.picoMaxDbtp}:LRA=${RANGO_LRA}:print_format=json`, '-f', 'null', '-',
  ]);
  return bloqueLoudnorm(stderr);
}

export async function detectarSilencios(ruta: string, umbralDb = -50, minimoSegundos = 0.5): Promise<Silencio[]> {
  const { stderr } = await ffmpeg([{ ruta }], [
    '-loglevel', 'info', '-vn', '-af', `silencedetect=noise=${umbralDb}dB:d=${minimoSegundos}`, '-f', 'null', '-',
  ]);
  const silencios: Silencio[] = [];
  for (const [, tipo, valor] of stderr.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (tipo === 'start') silencios.push({ inicioSegundos: Math.max(0, Number(valor)), finSegundos: null });
    else if (silencios.length) silencios[silencios.length - 1] = { ...silencios.at(-1)!, finSegundos: Number(valor) };
  }
  return silencios;
}

async function duracion(ruta: string): Promise<{ segundos: number; frecuencia: number }> {
  const { stderr } = await ffmpeg([{ ruta }], ['-loglevel', 'info', '-f', 'null', '-']);
  const [, h, m, s] = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr) ?? [];
  const [, hz] = /Audio: [^,]+, (\d+) Hz/.exec(stderr) ?? [];
  return { segundos: Number(h) * 3600 + Number(m) * 60 + Number(s), frecuencia: Number(hz) };
}

export class MezcladorFFmpeg implements MezcladorDeAudio {
  detectarSilencios = detectarSilencios;

  async mezclar(peticion: PeticionDeMezcla): Promise<InformeDeMezcla> {
    const pistas = z.array(PistaDeAudio).min(1, 'El máster necesita al menos una pista con procedencia y licencia.').parse(peticion.pistas);
    const { fps, durationFrames, objetivo, destino } = peticion;
    const porFotograma = muestrasPorFotograma(fps);
    const totalMuestras = durationFrames * porFotograma;
    if (await access(destino).then(() => true, () => false)) throw Object.assign(new Error(`La mezcla ya existe y no se sobrescribe: ${destino}`), { code: 'EEXIST' });
    const temporal = await mkdtemp(join(dirname(destino), '.mezcla-'));
    try {
      const ramas = pistas.map((pista, i) => `[${i}:a]aresample=${FRECUENCIA_DE_MUESTREO},aformat=sample_fmts=fltp:channel_layouts=stereo,`
        + `volume=${pista.gananciaDb}dB,${pista.finFrame ? `atrim=end=${(pista.finFrame - pista.inicioFrame) / fps},asetpts=PTS-STARTPTS,` : ''}adelay=${pista.inicioFrame * porFotograma}S:all=1[a${i}]`);
      const suma = pistas.length > 1
        ? `${pistas.map((_, i) => `[a${i}]`).join('')}amix=inputs=${pistas.length}:normalize=0:duration=longest[m]`
        : '[a0]anull[m]';
      const previa = join(temporal, 'previa.wav');
      await ffmpeg(pistas.map(({ ruta }) => ({ ruta })), [
        '-loglevel', 'error', '-filter_complex',
        `${ramas.join(';')};${suma};[m]apad=whole_len=${totalMuestras},atrim=end_sample=${totalMuestras}[s]`,
        '-map', '[s]', '-c:a', 'pcm_s24le', '-ar', String(FRECUENCIA_DE_MUESTREO), previa,
      ]);

      const primera = await medir(previa, objetivo);
      if (numeroFinito(primera.input_i) === null) throw new Error('La mezcla es muda: loudnorm no puede medirla.');
      const normalizada = join(temporal, 'normalizada.wav');
      const { stderr } = await ffmpeg([{ ruta: previa }], [
        '-loglevel', 'info', '-af',
        `loudnorm=I=${objetivo.integradoLufs}:TP=${objetivo.picoMaxDbtp}:LRA=${RANGO_LRA}:measured_I=${primera.input_i}:`
        + `measured_TP=${primera.input_tp}:measured_LRA=${primera.input_lra}:measured_thresh=${primera.input_thresh}:`
        + `offset=${primera.target_offset}:linear=true:print_format=json,aresample=${FRECUENCIA_DE_MUESTREO}`,
        '-c:a', 'pcm_s24le', '-ar', String(FRECUENCIA_DE_MUESTREO), normalizada,
      ]);
      const segunda = bloqueLoudnorm(stderr);
      const final = await medir(normalizada, objetivo);
      const medida = { integradoLufs: numeroFinito(final.input_i), picoDbtp: numeroFinito(final.input_tp), lraLu: numeroFinito(final.input_lra) };
      const evaluacion = evaluarSonoridad(medida, objetivo);
      if (!evaluacion.cumple) throw new Error(`La mezcla no cumple la sonoridad: ${evaluacion.incidencias.join(' ')}`);
      const { segundos, frecuencia } = await duracion(normalizada);
      if (Math.abs(segundos - durationFrames / fps) > 1 / fps) {
        throw new Error(`El audio dura ${segundos.toFixed(3)} s y el montaje ${(durationFrames / fps).toFixed(3)} s.`);
      }
      const silencios = await detectarSilencios(normalizada);
      await rename(normalizada, destino);
      const registradas: PistaRegistrada[] = pistas.map(({ trackId, tipo, procedencia, autor, licencia, inicioFrame, gananciaDb }) => ({
        trackId, tipo, procedencia, autor, licencia, usoComercial: 'si', inicioFrame, gananciaDb,
      }));
      return {
        ruta: destino, integradoLufs: medida.integradoLufs!, picoDbtp: medida.picoDbtp!, lraLu: medida.lraLu,
        duracionSegundos: segundos, frecuencia, normalizacion: segunda.normalization_type === 'linear' ? 'lineal' : 'dinamica',
        silencios, pistas: registradas,
      };
    } finally {
      await rm(temporal, { recursive: true, force: true });
    }
  }
}
