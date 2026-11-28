import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PaqueteDeMontaje } from '../src/dominio/reel/contratos/index.js';
import { planificarMontaje } from '../src/dominio/reel/planDeMontaje.js';
const carpeta = new URL('../diseno/reel/piloto-cocteles/montaje-v3/', import.meta.url);
// Constantes del propio piloto: el plan se compara con ellas, no con valores tecleados de nuevo.
type RotulosPiloto = { BANDAS: Record<string, { texto: string; x: number; y: number }>; CUERPO: number; PESO: number };
const { BANDAS, CUERPO, PESO } = await import(new URL('rotulos.mjs', carpeta).href) as RotulosPiloto;
const paqueteV3 = (): PaqueteDeMontaje => PaqueteDeMontaje.parse(JSON.parse(readFileSync(new URL('paquete-montaje.json', carpeta), 'utf8')));
const montar = readFileSync(new URL('montar.sh', carpeta), 'utf8');
const fps = 25;

test('el plan del v3 reproduce los cortes de montar.sh en cada banda', () => {
  const [apertura, detalle, cierre] = [...montar.matchAll(/trim=0:([\d.]+)/g)].map(([, s]) => Math.round(Number(s) * fps));
  assert.deepEqual([apertura, detalle, cierre], [115, 55, 130]);
  const plan = planificarMontaje(paqueteV3());
  assert.deepEqual(plan.bandas.map(({ bandaId, region }) => [bandaId, region.y, region.alto]), Object.keys(BANDAS).map((id, i) => [id, i * 640, 640]));
  for (const banda of plan.bandas) {
    assert.deepEqual(banda.segmentos.map(s => [s.destino.desde, s.destino.hasta]), [[0, apertura], [apertura, apertura! + detalle!], [apertura! + detalle!, 300]]);
    assert.deepEqual(banda.segmentos.map(s => [s.origen.desde, s.origen.hasta, s.reverse]), [[0, apertura, false], [0, detalle, false], [0, cierre, true]]);
    assert.match(banda.segmentos[0]!.origen.ruta, /-arrastre\.mp4$/);
    assert.match(banda.segmentos[1]!.origen.ruta, /-detalle\.mp4$/);
    assert.equal(banda.segmentos[2]!.origen.ruta, banda.segmentos[0]!.origen.ruta);
  }
  assert.equal(plan.formato.durationFrames, 300);
});

test('los rótulos del plan caen en las posiciones, fuente y cuerpo de rotulos.mjs', () => {
  const plan = planificarMontaje(paqueteV3());
  for (const banda of plan.bandas) {
    const esperado = BANDAS[banda.bandaId]!;
    for (const segmento of banda.segmentos) {
      const [rotulo] = segmento.rotulos;
      assert.equal(rotulo!.texto, esperado.texto);
      assert.deepEqual([rotulo!.x, rotulo!.lineaDeBase], [esperado.x, esperado.y]);
      assert.deepEqual([rotulo!.spec.cuerpoPx, rotulo!.spec.ejes?.wght], [CUERPO, PESO]);
      assert.deepEqual([rotulo!.desde, rotulo!.hasta], [0, segmento.duracion]);
    }
  }
});

test('las capas quedan fondo / texto / sujeto y el texto se revela tras el sujeto', () => {
  const plan = planificarMontaje(paqueteV3());
  const sentidos = { 'clover-club': 'izquierda', 'old-fashioned': 'derecha', 'espresso-martini': 'izquierda' };
  for (const banda of plan.bandas) {
    const [apertura, detalle, cierre] = banda.segmentos;
    assert.deepEqual(apertura!.capas, ['fondo', 'texto', 'sujeto']);
    assert.deepEqual(detalle!.capas, ['fondo', 'texto']);
    assert.deepEqual(cierre!.capas, ['fondo', 'texto', 'sujeto']);
    assert.deepEqual(apertura!.rotulos[0]!.aparicion, { tipo: 'revelado', sentido: sentidos[banda.bandaId as keyof typeof sentidos], mascaraRef: apertura!.sujeto!.mascaraRef });
    assert.deepEqual(detalle!.rotulos[0]!.aparicion, { tipo: 'directa' });
    // montar.sh hace fade=in:st=0:d=0.6 y luego reverse: en el tiempo del montaje es un fundido de salida de 15 fotogramas.
    assert.match(montar, /fade=in:st=0:d=0\.6:alpha=1/);
    assert.deepEqual(cierre!.rotulos[0]!.salida, { tipo: 'fundido', frames: 15 });
    assert.equal(apertura!.sujeto!.mascara.metodo, 'diferencia');
  }
});

test('la pregunta final es un gráfico del catálogo con el fundido y la posición del piloto', () => {
  const [, st, d] = /fade=in:st=([\d.]+):d=([\d.]+):alpha=1\[q\]/.exec(montar) ?? [];
  const [grafico] = planificarMontaje(paqueteV3()).graficos;
  const pregunta = grafico!.efecto;
  assert.deepEqual([grafico!.x, grafico!.lineaDeBase, grafico!.spec.cuerpoPx], [138, 1840, 56]);
  assert.equal(pregunta!.entrada.effectId, 'titulo-fundido');
  assert.equal(pregunta!.receta.frameIn, Math.round(Number(st) * fps));
  assert.equal(pregunta!.params.fundidoEntradaFrames, Math.round(Number(d) * fps));
  assert.equal(pregunta!.params.texto, '¿Cuál pides?');
});

test('el plan rechaza huecos, rótulos que revelan sin sujeto y velocidades que no cuadran', () => {
  const conHueco = paqueteV3();
  conHueco.manifest.segments[1]!.timelineInFrame = 116;
  conHueco.manifest.segments[1]!.textoAnclado[0]!.frameIn = 116;
  conHueco.manifest.segments[1]!.sourceOutFrame = 54;
  assert.throws(() => planificarMontaje(conHueco), /hueco|solape/);

  const sinSujeto = paqueteV3();
  sinSujeto.manifest.segments[0]!.layers.sujeto = null;
  assert.throws(() => planificarMontaje(sinSujeto), /sujeto/);

  const velocidad = paqueteV3();
  velocidad.manifest.segments[0]!.speed = 2;
  assert.throws(() => planificarMontaje(velocidad), /velocidad/);
});

test('una transición xfade solapa los segmentos su duración y valida su rango', () => {
  const paquete = paqueteV3();
  const [, detalle] = paquete.manifest.segments;
  detalle!.transitionIn = { id: 'xfade', durationFrames: 10 };
  detalle!.timelineInFrame = 105;
  detalle!.sourceOutFrame = 65;
  detalle!.textoAnclado[0]!.frameIn = 105;
  const banda = planificarMontaje(paquete).bandas[0]!;
  assert.equal(banda.segmentos[1]!.transicion.entrada.effectId, 'xfade');
  assert.equal(banda.segmentos[1]!.transicion.frames, 10);
  detalle!.transitionIn = { id: 'xfade', durationFrames: 40 };
  assert.throws(() => planificarMontaje(paquete), /xfade/);
});
