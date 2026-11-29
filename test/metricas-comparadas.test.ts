import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import {
  duplicadosDeTramo, medirBanda, medirEvidenciaComparada, medirTextoComparado, reducirVideo,
} from '../src/adaptadores/video/metricasComparadas.js';
import { AnalisisDeReferencia } from '../src/dominio/reel/contratos/referencia.js';
import { compararLuz, EvidenciaComparada, puntuarMovimiento, techosDeEvidencia, UMBRAL_RIGIDEZ } from '../src/dominio/reel/evidenciaComparada.js';

let dir = '';
const ruta = (nombre: string) => join(dir, nombre);
const lavfi = (fuente: string) => ['-f', 'lavfi', '-i', fuente];
function ffmpeg(args: string[], salida: string): void {
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...args, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '12', salida]);
}

before(() => {
  dir = mkdtempSync(join(tmpdir(), 'metricas-comparadas-'));
  // Cuadrado blanco que cruza a la izquierda (y sale) / a la derecha (y sale), sobre gris.
  for (const [nombre, x] of [['izquierda.mp4', '300-170*t'], ['derecha.mp4', '0+170*t']] as const) {
    ffmpeg([...lavfi('color=c=0x606060:s=360x640:r=25:d=3'), ...lavfi('color=c=white:s=60x60:r=25:d=3'),
      '-filter_complex', `[0][1]overlay=x='${x}':y=290:shortest=1`], ruta(nombre));
  }
  // Imagen fija animada con zoompan frente a vídeo con movimiento local (ruido temporal + objeto que se mueve).
  ffmpeg([...lavfi('testsrc2=s=720x1280:r=1:d=1'), '-vf', "zoompan=z='1+0.002*on':d=75:s=360x640:fps=25", '-frames:v', '75'], ruta('fija-zoom.mp4'));
  ffmpeg([...lavfi('testsrc2=s=360x640:r=25:d=3'), '-vf', 'noise=alls=40:allf=t'], ruta('real.mp4'));
  // Banda superior oscura y banda inferior clara.
  ffmpeg([...lavfi('color=c=0x181818:s=360x320:r=25:d=2'), ...lavfi('color=c=0xd8c8b0:s=360x320:r=25:d=2'),
    '-filter_complex', '[0][1]vstack'], ruta('luz.mp4'));
  // «Rótulo» blanco (rectángulo 200×30) con un cuadrado oscuro que lo cruza por delante (lo tapa) o por detrás (el texto queda entero).
  const rotulo = 'drawbox=x=80:y=300:w=200:h=30:color=white:t=fill';
  ffmpeg([...lavfi('color=c=0x806040:s=360x640:r=25:d=3'), ...lavfi('color=c=0x101010:s=80x80:r=25:d=3'),
    '-filter_complex', `[0]${rotulo}[f];[f][1]overlay=x='400-170*t':y=275:shortest=1`], ruta('rotulo-detras.mp4'));
  ffmpeg([...lavfi('color=c=0x806040:s=360x640:r=25:d=3'), ...lavfi('color=c=0x101010:s=80x80:r=25:d=3'),
    '-filter_complex', `[0][1]overlay=x='400-170*t':y=275:shortest=1,${rotulo}`], ruta('rotulo-delante.mp4'));
  // Recorte rígido desplazado (4 px por fotograma) sobre un fondo con textura, frente al mismo recorte que se deforma (ruido temporal).
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...lavfi('testsrc2=s=360x640:r=1:d=1'), '-vf', 'boxblur=3', '-frames:v', '1', ruta('fondo.png')]);
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...lavfi('testsrc2=s=120x120:r=1:d=1'), '-frames:v', '1', ruta('sprite.png')]);
  const imagenes = ['-loop', '1', '-i', ruta('fondo.png'), '-loop', '1', '-i', ruta('sprite.png')];
  ffmpeg([...imagenes, '-filter_complex', "[0][1]overlay=x='300-100*t':y=260,fps=25", '-t', '3'], ruta('rigido.mp4'));
  ffmpeg([...imagenes, '-filter_complex', "[1]format=yuv420p,noise=alls=90:allf=t[s];[0][s]overlay=x='300-100*t':y=260,fps=25", '-t', '3'], ruta('deforma.mp4'));
  // Dos bandas con el mismo clip, con el clip en espejo, y con un movimiento propio que empieza 0,8 s más tarde.
  ffmpeg([...lavfi('color=c=0x606060:s=360x320:r=25:d=3'), ...lavfi('color=c=white:s=60x60:r=25:d=3'),
    '-filter_complex', "[0][1]overlay=x='300-120*t':y=130:shortest=1,split[a][b];[a][b]vstack"], ruta('duplicado.mp4'));
  ffmpeg([...lavfi('color=c=0x606060:s=360x320:r=25:d=3'), ...lavfi('color=c=white:s=60x60:r=25:d=3'),
    '-filter_complex', "[0][1]overlay=x='300-120*t':y=130:shortest=1,split[a][b];[b]hflip[c];[a][c]vstack"], ruta('espejo.mp4'));
  ffmpeg([...lavfi('color=c=0x606060:s=360x320:r=25:d=3'), ...lavfi('color=c=white:s=60x60:r=25:d=3'),
    ...lavfi('color=c=0x606060:s=360x320:r=25:d=3'), ...lavfi('color=c=white:s=60x60:r=25:d=3'),
    '-filter_complex', "[0][1]overlay=x='300-120*t':y=130:shortest=1[a];[2][3]overlay=x='300-150*max(0\\,t-0.8)':y=130:shortest=1[b];[a][b]vstack"], ruta('propio.mp4'));
  // Cuadrado que llega al borde justo al final del tramo, todavía moviéndose (no ha salido).
  ffmpeg([...lavfi('color=c=0x606060:s=360x640:r=25:d=3'), ...lavfi('color=c=white:s=60x60:r=25:d=3'),
    '-filter_complex', "[0][1]overlay=x='300-110*t':y=290:shortest=1"], ruta('al-borde.mp4'));
});
after(() => { if (dir) rmSync(dir, { recursive: true, force: true }); });

const todo = { id: 'todo', y: 0, alto: 640 };
const tramo = (tOut: number) => ({ id: 't', tIn: 0, tOut });

describe('movimiento del sujeto', () => {
  test('un cuadrado que cruza a la izquierda frente a uno a la derecha', async () => {
    const izq = medirBanda(await reducirVideo(ruta('izquierda.mp4')), tramo(3), todo).movimiento;
    const der = medirBanda(await reducirVideo(ruta('derecha.mp4')), tramo(3), todo).movimiento;
    assert.equal(izq.direccion, 'izquierda', JSON.stringify(izq));
    assert.equal(der.direccion, 'derecha', JSON.stringify(der));
    assert.ok(izq.desplazamientoRel < -0.5 && der.desplazamientoRel > 0.5, `${izq.desplazamientoRel} ${der.desplazamientoRel}`);
    assert.equal(izq.saleDeCuadro, true);
    assert.equal(der.saleDeCuadro, true);
    assert.ok(izq.energiaMedia > 0);
    assert.equal(puntuarMovimiento(izq, izq), 10);
    assert.ok(puntuarMovimiento(izq, der) < 6);
  });
});

describe('sale de cuadro', () => {
  test('llegar al borde moviéndose al final del tramo no es salir; salir y quedar quieto sí', async () => {
    const borde = medirBanda(await reducirVideo(ruta('al-borde.mp4')), tramo(3), todo).movimiento;
    const sale = medirBanda(await reducirVideo(ruta('izquierda.mp4')), tramo(3), todo).movimiento;
    assert.equal(borde.direccion, 'izquierda');
    assert.equal(borde.saleDeCuadro, false, JSON.stringify(borde));
    assert.equal(sale.saleDeCuadro, true, JSON.stringify(sale));
  });
});

describe('rigidez del sujeto', () => {
  test('un recorte rígido desplazado es rígido; el mismo recorte deformándose no', async () => {
    const rigido = medirBanda(await reducirVideo(ruta('rigido.mp4')), tramo(3), todo).movimiento;
    const deforma = medirBanda(await reducirVideo(ruta('deforma.mp4')), tramo(3), todo).movimiento;
    assert.ok(rigido.rigidez! >= UMBRAL_RIGIDEZ, JSON.stringify(rigido));
    assert.ok(deforma.rigidez! < UMBRAL_RIGIDEZ, JSON.stringify(deforma));
  });
});

describe('sujeto duplicado entre bandas', () => {
  const bandas = [{ id: 'arriba', y: 0, alto: 320 }, { id: 'abajo', y: 320, alto: 320 }];
  test('el mismo clip en dos bandas (también en espejo) se marca; un movimiento propio no', async () => {
    const igual = duplicadosDeTramo(await reducirVideo(ruta('duplicado.mp4')), tramo(3), bandas);
    const espejo = duplicadosDeTramo(await reducirVideo(ruta('espejo.mp4')), tramo(3), bandas);
    const propio = duplicadosDeTramo(await reducirVideo(ruta('propio.mp4')), tramo(3), bandas);
    assert.equal(igual.get('abajo')?.duplicadoDe, 'arriba', JSON.stringify([...igual]));
    assert.equal(igual.get('arriba')?.duplicadoDe, null);
    assert.equal(espejo.get('abajo')?.duplicadoDe, 'arriba', JSON.stringify([...espejo]));
    assert.equal(espejo.get('abajo')?.duplicado?.espejo, true);
    assert.equal(propio.get('abajo')?.duplicadoDe, null, JSON.stringify([...propio]));
  });
});

describe('vídeo real frente a imagen fija con zoom', () => {
  test('zoompan sobre una imagen fija no es vídeo real; ruido y objeto en movimiento sí', async () => {
    const fija = medirBanda(await reducirVideo(ruta('fija-zoom.mp4')), tramo(3), todo).videoReal;
    const real = medirBanda(await reducirVideo(ruta('real.mp4')), tramo(3), todo).videoReal;
    assert.equal(fija.esVideoReal, false, JSON.stringify(fija));
    assert.equal(real.esVideoReal, true, JSON.stringify(real));
    assert.ok(fija.residuoLocal < real.residuoLocal);
  });
});

describe('luz y paleta', () => {
  test('una banda oscura frente a una clara supera el umbral; la misma banda no', async () => {
    const video = await reducirVideo(ruta('luz.mp4'));
    const oscura = medirBanda(video, tramo(2), { id: 'arriba', y: 0, alto: 320 }).luz;
    const clara = medirBanda(video, tramo(2), { id: 'abajo', y: 320, alto: 320 }).luz;
    assert.ok(oscura.muestras.every(m => m.media < 40), JSON.stringify(oscura.muestras));
    assert.ok(clara.muestras.every(m => m.media > 180), JSON.stringify(clara.muestras));
    assert.equal(compararLuz(oscura, clara).supera, true);
    assert.equal(compararLuz(oscura, oscura).supera, false);
    assert.equal(oscura.paleta.length > 0, true);
  });
});

describe('tipografía y orden de capas', () => {
  const referencia = {
    texto: 'Rotulo', cajaDeTinta: { x: 80, y: 300, ancho: 200, alto: 30 }, alturaVersalPx: 30, xInicio: 80, lineaDeBase: 330,
    color: '#FFFFFF', efectos: [], fuenteCandidata: { familia: 'Montserrat', archivo: 'montserrat/Montserrat[wght].ttf', peso: 400, cuerpoPx: 30, errorDeAnchoPct: 0 },
  };
  const rotulo = (rutaVideo: string) => ({
    ruta: rutaVideo, id: 'r', texto: 'Rotulo', color: '#FFFFFF', region: { x: 40, y: 270, ancho: 300, alto: 90 },
    frameIn: 0, frameOut: 75, tramos: [{ id: 't', tIn: 0, tOut: 3 }], fps: 25, referencia, escala: 1,
  });

  test('la caja de tinta se mide y el error de ancho es ≈ 0 con el mismo texto', async () => {
    const r = await medirTextoComparado(rotulo(ruta('rotulo-detras.mp4')));
    assert.ok(r.tipografia.caja, 'hay caja');
    assert.ok(Math.abs(r.tipografia.caja!.ancho - 200) <= 2, JSON.stringify(r.tipografia.caja));
    assert.ok(r.tipografia.errorAnchoPct! <= 1, String(r.tipografia.errorAnchoPct));
    assert.equal(r.tipografia.conforme, true);
    assert.equal(r.tipografia.origenEsperado, 'medida_referencia');
  });

  test('el sujeto tapa el rótulo ⇒ rotuloDelante false; el rótulo queda entero ⇒ true', async () => {
    const detras = await medirTextoComparado(rotulo(ruta('rotulo-detras.mp4')));
    const delante = await medirTextoComparado(rotulo(ruta('rotulo-delante.mp4')));
    assert.equal(detras.capas[0]!.rotuloDelante, false, JSON.stringify(detras.capas));
    assert.equal(delante.capas[0]!.rotuloDelante, true, JSON.stringify(delante.capas));
    assert.ok(delante.capas[0]!.fotogramas.length > 0);
    assert.ok(detras.capas[0]!.fraccionVisibleMin! < 0.95);
  });
});

describe('fixture real de cócteles', () => {
  const fixture = new URL('fixtures/reel/cocteles-evidencia.json', import.meta.url);
  const piloto = new URL('../diseno/reel/piloto-cocteles/', import.meta.url);
  const v2 = new URL('cocteles-v2.mp4', piloto);
  const ref = new URL('referencia/pin-511017888998079557.mp4', piloto);

  test('el fixture es EvidenciaComparada válida para v2 y v3; la referencia no tiene sujetos duplicados', () => {
    const datos = JSON.parse(readFileSync(fixture, 'utf8')) as { v2: unknown; v3: unknown };
    for (const v of [datos.v2, datos.v3]) {
      const ev = EvidenciaComparada.parse(v);
      assert.equal(ev.tramos.length, 9);
      assert.equal(ev.rotulos.length > 0, true);
      assert.ok(ev.tramos.every(t => t.referencia?.movimiento.duplicadoDe === null), 'en la referencia cada banda tiene su clip');
    }
  });

  test('recalcula el tramo 2 de la banda superior (referencia y v2) y coincide con el fixture', { timeout: 60_000 }, async (t) => {
    if (!existsSync(v2) || !existsSync(ref)) return t.skip('faltan los MP4 del piloto');
    const datos = JSON.parse(readFileSync(fixture, 'utf8')) as { v2: EvidenciaComparada };
    const guardado = datos.v2.tramos.find(e => e.tramo === 'elaboracion' && e.banda === 'clover-club')!;
    const master = medirBanda(await reducirVideo(v2.pathname), { id: 'detalle', ...guardado.tiempo.master }, { id: 'clover-club', y: 0, alto: 640 });
    const referencia = medirBanda(await reducirVideo(ref.pathname), { id: 'elaboracion', ...guardado.tiempo.referencia }, { id: 'superior', y: 0, alto: 423 });
    // Tolerancias pequeñas: otra versión de FFmpeg puede escalar distinto en el último nivel de gris.
    for (const [medido, fijado] of [[master, guardado.master!], [referencia, guardado.referencia!]] as const) {
      assert.equal(medido.movimiento.direccion, fijado.movimiento.direccion);
      assert.equal(medido.movimiento.saleDeCuadro, fijado.movimiento.saleDeCuadro);
      assert.ok(Math.abs(medido.movimiento.desplazamientoRel - fijado.movimiento.desplazamientoRel) <= 0.03);
      assert.equal(medido.videoReal.esVideoReal, fijado.videoReal.esVideoReal);
      assert.ok(Math.abs(medido.videoReal.residuoLocal - fijado.videoReal.residuoLocal) <= 0.5, `${medido.videoReal.residuoLocal} ≠ ${fijado.videoReal.residuoLocal}`);
      medido.luz.muestras.forEach((m, i) => assert.ok(Math.abs(m.media - fijado.luz.muestras[i]!.media) <= 2));
    }
    assert.equal(guardado.master!.videoReal.esVideoReal, true, 'v2, detalle del Clover: recorte de un bruto Magi (movimiento local medido)');
  });

  test('máster con un tramo menos ⇒ esperados = tramos × bandas de la referencia; la celda faltante sin evidencia y en faltantes', { timeout: 60_000 }, async (t) => {
    const v3 = new URL('cocteles-v3.mp4', piloto);
    if (!existsSync(v3) || !existsSync(ref)) return t.skip('faltan los MP4 del piloto');
    const analisis = AnalisisDeReferencia.parse(JSON.parse(readFileSync(new URL('referencia/analisis.json', piloto), 'utf8')));
    const paquete = JSON.parse(readFileSync(new URL('montaje-v3/paquete-montaje.json', piloto), 'utf8')) as { bandas: { bandaId: string; y: number; alto: number }[] };
    const bandas = paquete.bandas.map(b => ({ id: b.bandaId, y: b.y, alto: b.alto }));
    // Solo apertura y detalle: el máster no tiene tramo equivalente al último de la referencia.
    const tramos = [{ id: 'apertura', tIn: 0, tOut: 4.6 }, { id: 'detalle', tIn: 4.6, tOut: 6.8 }];
    const ev = await medirEvidenciaComparada({
      referencia: { ruta: ref.pathname, analisis }, master: { ruta: v3.pathname, tramos, bandas }, rotulos: [],
    });
    const ultimo = analisis.tramos.at(-1)!.id;
    assert.equal(ev.esperados.length, analisis.tramos.length * analisis.bandas.length);
    assert.deepEqual(ev.faltantes, bandas.map(b => ({ tramo: ultimo, banda: b.id })));
    assert.deepEqual(ev.sobrantes, []);
    assert.equal(ev.tramos.length, tramos.length * bandas.length);
    assert.ok(ev.tramos.every(e => e.tramo !== ultimo));
    const techos = techosDeEvidencia(ev, { desviacionesAnotadas: [] });
    for (const f of ev.faltantes!) {
      const techo = techos.techos.find(x => x.tramo === f.tramo && x.banda === f.banda)!;
      assert.deepEqual([techo.calidad, techo.parecido], [0, 0]);
      assert.ok(techo.motivos.some(m => m.includes('UNVERIFIED')));
    }
  });
});
