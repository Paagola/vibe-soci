import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { LectorSimulado } from '../src/adaptadores/simulado/LectorSimulado.js';
import { medirMaster, RotuloAMedir, rotulosDesdePaquete } from '../src/adaptadores/video/medicionesMaster.js';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/paqueteMontaje.js';
import { validarMaster, ZONA_SEGURA_9x16, zonaSeguraPara } from '../src/dominio/reel/validadorTecnico.js';

const carpetaPiloto = new URL('../diseno/reel/piloto-cocteles/', import.meta.url);

function clip(destino: string, filtros: string): void {
  execFileSync('ffmpeg', [
    '-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=1080x1920:r=25:d=2', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
    '-vf', `${filtros},format=yuv420p`, '-c:v', 'libx264', '-c:a', 'aac', '-shortest', destino,
  ]);
}

/** Rectángulo que avanza `px` píxeles cada `cadaS` segundos (drawbox no admite `t` en x/w: se encadenan ventanas con enable). */
const rectanguloEnMarcha = (pasos: number, cadaS: number, px: number): string =>
  Array.from({ length: pasos }, (_, k) =>
    `drawbox=x=${100 + k * px}:y=800:w=300:h=60:color=white:t=fill:enable='between(t,${(k * cadaS).toFixed(3)},${((k + 1) * cadaS - 0.001).toFixed(3)})'`).join(',');

const rotulo = (extra: Partial<RotuloAMedir> = {}): RotuloAMedir => RotuloAMedir.parse({
  id: 'r1', texto: 'Hola', frameIn: 0, frameOut: 50, region: { x: 0, y: 700, ancho: 1000, alto: 300 }, color: '#FFFFFF', ...extra,
});

describe('zona segura 9:16', () => {
  test('zonaSeguraPara escala la de referencia', () => {
    assert.deepEqual(ZONA_SEGURA_9x16, { x: 0, y: 150, w: 960, h: 1390 });
    assert.deepEqual(zonaSeguraPara(1080, 1920), { x: 0, y: 150, w: 960, h: 1390 });
    assert.deepEqual(zonaSeguraPara(540, 960), { x: 0, y: 75, w: 480, h: 695 });
  });
});

describe('rotulosDesdePaquete (v3 real)', () => {
  const ruta = new URL('montaje-v3/paquete-montaje.json', carpetaPiloto);
  test('deriva los 9 rótulos con frames y región que contiene la base', { skip: !existsSync(ruta) && 'falta el paquete v3' }, () => {
    const paquete = PaqueteDeMontaje.parse(JSON.parse(readFileSync(ruta, 'utf8')));
    const rotulos = rotulosDesdePaquete(paquete);
    assert.equal(rotulos.length, 9);
    const esp = rotulos.find(r => r.id === 'espresso-martini.apertura')!;
    assert.equal(esp.texto, 'Espresso Martini');
    assert.equal(esp.frameIn, 0);
    assert.equal(esp.frameOut, 115);
    assert.equal(esp.color, '#FFFFFF');
    assert.equal(esp.alPasoDe, true);
    const base = 1280 + 411;
    assert.ok(esp.region.y < base && esp.region.y + esp.region.alto > base, 'la región contiene la base');
    assert.ok(esp.region.x <= 157 && esp.region.x + esp.region.ancho <= 1080);
    assert.equal(rotulos.find(r => r.id === 'espresso-martini.detalle')!.alPasoDe, false);
    assert.equal(rotulos.find(r => r.id === 'clover-club.cierre')!.frameOut, 300);
  });
});

describe('medirMaster sintético', () => {
  async function conCarpeta(fn: (dir: string) => Promise<void>): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), 'medir-master-'));
    try { await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
  }
  const contrato = { ancho: 1080 as const, alto: 1920 as const, fps: 25, duracionMinS: 1, duracionMaxS: 3, videoCodec: 'h264' as const, audioCodec: 'aac' as const };

  test('rectángulo fijo: sin saltos, caja medida, sin negros', async () => {
    await conCarpeta(async (dir) => {
      const ruta = join(dir, 'fijo.mp4');
      clip(ruta, 'drawbox=x=100:y=800:w=300:h=60:color=white:t=fill');
      const lector = new LectorSimulado();
      const { medidas, detalleRotulos } = await medirMaster({ rutaMaster: ruta, rotulos: [rotulo()], lector, carpetaTrabajo: dir });
      assert.equal(medidas.ancho, 1080);
      assert.equal(medidas.fps, 25);
      assert.equal(medidas.videoCodec, 'h264');
      assert.deepEqual(medidas.saltosDeTexto, []);
      assert.deepEqual(medidas.bloquesNegros, []);
      const caja = medidas.rotulos[0]!.caja!;
      assert.ok(Math.abs(caja.x - 100) <= 2 && Math.abs(caja.y - 800) <= 2 && Math.abs(caja.w - 300) <= 3 && Math.abs(caja.h - 60) <= 3, JSON.stringify(caja));
      assert.deepEqual(medidas.rotulos[0]!.zonaSegura, zonaSeguraPara(1080, 1920));
      assert.equal(detalleRotulos[0]!.coincide, true);
      assert.equal(detalleRotulos[0]!.lecturas.length, 1);
      assert.equal(validarMaster(medidas, { ...contrato, duracionMinS: 1.5 }).fallos.filter(f => f.regla === 'salto-de-texto').length, 0);
    });
  });

  test('rectángulo que salta 30 px: un salto; con motivo declarado, salto declarado', async () => {
    await conCarpeta(async (dir) => {
      const ruta = join(dir, 'salto.mp4');
      clip(ruta, "drawbox=x=100:y=800:w=300:h=60:color=white:t=fill:enable='lt(t,1)',drawbox=x=130:y=800:w=300:h=60:color=white:t=fill:enable='gte(t,1)'");
      const sin = await medirMaster({ rutaMaster: ruta, rotulos: [rotulo()], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.equal(sin.medidas.saltosDeTexto.length, 1);
      const s = sin.medidas.saltosDeTexto[0]!;
      assert.equal(s.rotuloId, 'r1');
      assert.ok(Math.abs(s.desplazamientoPx - 30) <= 2, String(s.desplazamientoPx));
      assert.ok(Math.abs(s.tiempoS - 1) <= 0.15, String(s.tiempoS));
      assert.equal(s.motivoDeclarado, false);
      const con = await medirMaster({ rutaMaster: ruta, rotulos: [rotulo({ desplazamientoDeclarado: 'entrada con deslizamiento' })], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.equal(con.medidas.saltosDeTexto[0]!.motivoDeclarado, true);
    });
  });

  const caja = (x: string, extra = '') => `drawbox=x=${x}:y=800:w=300:h=60:color=white:t=fill${extra}`;
  const medirClip = async (dir: string, nombre: string, filtros: string, extra: Partial<RotuloAMedir> = {}) => {
    const ruta = join(dir, `${nombre}.mp4`);
    clip(ruta, filtros);
    return (await medirMaster({ rutaMaster: ruta, rotulos: [rotulo(extra)], lector: new LectorSimulado(), carpetaTrabajo: dir })).medidas;
  };

  test('salto de 30 px con una oclusión temporal encima: se detecta', async () => {
    await conCarpeta(async (dir) => {
      const m = await medirClip(dir, 'oclusion',
        `${caja('100', ":enable='lt(t,1)'")},${caja('130', ":enable='gte(t,1)'")},drawbox=x=300:y=780:w=300:h=100:color=gray:t=fill:enable='between(t,0.8,1.4)'`);
      assert.equal(m.saltosDeTexto.length, 1, JSON.stringify(m.saltosDeTexto));
      assert.ok(Math.abs(m.saltosDeTexto[0]!.desplazamientoPx - 30) <= 3);
    });
  });

  test('salto en el último 20 % del intervalo: se detecta', async () => {
    await conCarpeta(async (dir) => {
      const m = await medirClip(dir, 'final', `${caja('100', ":enable='lt(t,1.7)'")},${caja('130', ":enable='gte(t,1.7)'")}`);
      assert.equal(m.saltosDeTexto.length, 1, JSON.stringify(m.saltosDeTexto));
      assert.ok(m.saltosDeTexto[0]!.tiempoS >= 1.6);
    });
  });

  test('salto de 150 px en x: se detecta con su magnitud', async () => {
    await conCarpeta(async (dir) => {
      const m = await medirClip(dir, 'grande', `${caja('100', ":enable='lt(t,1)'")},${caja('250', ":enable='gte(t,1)'")}`);
      assert.equal(m.saltosDeTexto.length, 1, JSON.stringify(m.saltosDeTexto));
      assert.ok(Math.abs(m.saltosDeTexto[0]!.desplazamientoPx - 150) <= 3);
    });
  });

  test('deriva de 1 px por fotograma y deriva lenta (acumulada): se detectan', async () => {
    await conCarpeta(async (dir) => {
      const rapida = await medirClip(dir, 'deriva1', rectanguloEnMarcha(50, 0.04, 1));
      assert.ok(rapida.saltosDeTexto.length >= 1, 'deriva rápida');
      const lenta = await medirClip(dir, 'deriva2', rectanguloEnMarcha(16, 0.125, 1));
      assert.ok(lenta.saltosDeTexto.length >= 1, 'deriva lenta acumulada');
      assert.ok(lenta.saltosDeTexto.every(x => x.desplazamientoPx > 3));
    });
  });

  test('rótulo sin tinta en todo su intervalo: caja null y rotulo-ausente', async () => {
    await conCarpeta(async (dir) => {
      const m = await medirClip(dir, 'vacio', 'drawbox=x=0:y=0:w=10:h=10:color=white:t=fill');
      assert.equal(m.rotulos[0]!.caja, null);
      assert.deepEqual(validarMaster(m, contrato).fallos.filter(f => f.regla === 'rotulo-ausente').map(f => f.rotuloId), ['r1']);
    });
  });

  test('revelado al paso: ancho creciente con borde izquierdo y base fijos no es salto', async () => {
    await conCarpeta(async (dir) => {
      const ancho = (k: number) => `drawbox=x=100:y=800:w=${30 * (k + 1)}:h=60:color=white:t=fill:enable='between(t,${(k * 0.18).toFixed(3)},${((k + 1) * 0.18 - 0.001).toFixed(3)})'`;
      const filtros = Array.from({ length: 10 }, (_, k) => ancho(k)).join(',');
      const ruta = join(dir, 'paso.mp4');
      clip(ruta, `${filtros},${caja('100', ":enable='gte(t,1.8)'")}`);
      const { medidas } = await medirMaster({ rutaMaster: ruta, rotulos: [rotulo({ alPasoDe: true })], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.deepEqual(medidas.saltosDeTexto, []);
      assert.ok(medidas.rotulos[0]!.caja!.w >= 290, 'el rótulo llega a verse completo');
    });
  });

  test('0,4 s de negro: bloque no declarado, y declarado con fundido', async () => {
    await conCarpeta(async (dir) => {
      const ruta = join(dir, 'negro.mp4');
      clip(ruta, "drawbox=x=0:y=0:w=1080:h=1920:color=black:t=fill:enable='between(t,0.8,1.2)'");
      const a = await medirMaster({ rutaMaster: ruta, rotulos: [], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.equal(a.medidas.bloquesNegros.length, 1);
      assert.equal(a.medidas.bloquesNegros[0]!.declarado, false);
      assert.ok(Math.abs(a.medidas.bloquesNegros[0]!.inicioS - 0.8) <= 0.1);
      assert.equal(validarMaster(a.medidas, contrato).fallos.some(f => f.regla === 'bloque-negro'), true);
      const b = await medirMaster({ rutaMaster: ruta, rotulos: [], fundidosDeclarados: [{ inicioS: 0.7, finS: 1.3 }], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.equal(b.medidas.bloquesNegros[0]!.declarado, true);
    });
  });

  test('un único fotograma negro a 30 fps: se detecta como bloque', async () => {
    await conCarpeta(async (dir) => {
      const ruta = join(dir, 'un-negro.mp4');
      execFileSync('ffmpeg', [
        '-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=540x960:r=30:d=2', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2',
        '-vf', "drawbox=x=0:y=0:w=540:h=960:color=black:t=fill:enable='eq(n,30)',format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast',
        '-c:a', 'aac', '-shortest', ruta,
      ]);
      const { medidas } = await medirMaster({ rutaMaster: ruta, rotulos: [], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.equal(medidas.fps, 30);
      assert.equal(medidas.bloquesNegros.length, 1, JSON.stringify(medidas.bloquesNegros));
      assert.ok(Math.abs(medidas.bloquesNegros[0]!.inicioS - 1) <= 0.05, JSON.stringify(medidas.bloquesNegros));
    });
  });

  test('rótulo largo de 650 fotogramas (más de 200 muestras): se mide sin error', { timeout: 120_000 }, async () => {
    await conCarpeta(async (dir) => {
      const ruta = join(dir, 'largo.mp4');
      execFileSync('ffmpeg', [
        '-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=540x960:r=25:d=26', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=26',
        '-vf', 'drawbox=x=50:y=400:w=200:h=40:color=white:t=fill,format=yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast',
        '-c:a', 'aac', '-shortest', ruta,
      ]);
      const r = rotulo({ frameIn: 0, frameOut: 650, region: { x: 0, y: 350, ancho: 400, alto: 150 } });
      const { medidas, detalleRotulos } = await medirMaster({ rutaMaster: ruta, rotulos: [r], lector: new LectorSimulado(), carpetaTrabajo: dir });
      assert.ok(detalleRotulos[0]!.muestras.length >= 200, String(detalleRotulos[0]!.muestras.length));
      assert.ok(detalleRotulos[0]!.muestras.every(m => m.caja !== null), 'todas las muestras tienen tinta');
      assert.deepEqual(medidas.saltosDeTexto, []);
      const c = medidas.rotulos[0]!.caja!;
      assert.ok(Math.abs(c.x - 50) <= 2 && Math.abs(c.y - 400) <= 2 && Math.abs(c.w - 200) <= 3, JSON.stringify(c));
    });
  });
});

describe('medirMaster sobre cocteles-v3 real', () => {
  const mp4 = new URL('cocteles-v3.mp4', carpetaPiloto);
  const json = new URL('montaje-v3/paquete-montaje.json', carpetaPiloto);
  test('medidas reales del máster v3', { timeout: 300_000 }, async (t) => {
    if (!existsSync(mp4) || !existsSync(json)) return t.skip('falta cocteles-v3.mp4 o su paquete');
    const dir = await mkdtemp(join(tmpdir(), 'medir-v3-'));
    try {
      const paquete = PaqueteDeMontaje.parse(JSON.parse(readFileSync(json, 'utf8')));
      const { medidas, detalleRotulos } = await medirMaster({
        rutaMaster: mp4.pathname, rotulos: rotulosDesdePaquete(paquete), lector: new LectorSimulado(), carpetaTrabajo: dir,
      });
      assert.equal(medidas.ancho, 1080);
      assert.equal(medidas.alto, 1920);
      assert.equal(medidas.fps, 25);
      assert.equal(medidas.videoCodec, 'h264');
      assert.equal(medidas.audioCodec, 'aac');
      assert.ok(Math.abs(medidas.lufs - -15) <= 0.5, String(medidas.lufs));
      assert.deepEqual(medidas.bloquesNegros, []);
      assert.equal(medidas.saltosDeTexto.filter(s => !s.motivoDeclarado).length, 0, JSON.stringify(medidas.saltosDeTexto));
      assert.equal(detalleRotulos.length, 9);
      const informe = validarMaster(medidas, { ancho: 1080, alto: 1920, fps: 25, duracionMinS: 11, duracionMaxS: 13, videoCodec: 'h264', audioCodec: 'aac' });
      // Medido: solo la regla de zona segura, y solo el rótulo de la banda inferior (base ≈ y 1691 dentro de los 380 px de abajo).
      assert.deepEqual([...new Set(informe.fallos.map(f => f.regla))], ['rotulo-fuera-de-zona']);
      assert.ok(informe.fallos.every(f => f.rotuloId!.startsWith('espresso-martini.')), JSON.stringify(informe.fallos));
      assert.equal(informe.fallos.length, 3);
      const esp = medidas.rotulos.find(x => x.id === 'espresso-martini.detalle')!.caja!;
      assert.ok(esp.y + esp.h >= 1691 && esp.y + esp.h > 1540, JSON.stringify(esp));
    } finally { await rm(dir, { recursive: true, force: true }); }
  });
});
