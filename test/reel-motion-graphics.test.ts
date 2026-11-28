import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { CatalogoTipografico } from '../src/adaptadores/compositor/tipografias.js';
import { MotorTexto } from '../src/adaptadores/compositor/MotorTexto.js';
import { CompositorMotionGraphicsSimulado } from '../src/adaptadores/simulado/CompositorMotionGraphicsSimulado.js';
import { CompositorHyperFrames, composicionDeTitulo } from '../src/adaptadores/video/CompositorHyperFrames.js';
import { MontadorFFmpeg } from '../src/adaptadores/video/MontadorFFmpeg.js';
import { RenderizadorDeRotulos } from '../src/adaptadores/video/rotulosRGBA.js';
import type { PaqueteDeMontaje } from '../src/dominio/reel/contratos/index.js';
import { planificarMontaje } from '../src/dominio/reel/planDeMontaje.js';
import type { CompositorMotionGraphics, PeticionDeTitulo } from '../src/puertos/CompositorMotionGraphics.js';
import { blancos, crearMontajeSintetico, fotogramaRgb } from './fixtures/reel-montaje-sintetico.js';

const carpetaTipografias = new URL('../recursos/tipografias', import.meta.url).pathname;
const catalogo = new CatalogoTipografico(carpetaTipografias);
const rotulos = new RenderizadorDeRotulos(new MotorTexto(catalogo), catalogo);
let carpeta = '';
let paquete: PaqueteDeMontaje;

before(async () => {
  ({ carpeta, paquete } = await crearMontajeSintetico());
  // Abajo entra con DirectionalWipe (8 fotogramas) y el título final es el GSAP «subida».
  const cierre = paquete.manifest.segments[3]!;
  Object.assign(cierre, { transitionIn: { id: 'gl-transitions/DirectionalWipe', durationFrames: 8 }, timelineInFrame: 7, sourceOutFrame: 23 });
  cierre.textoAnclado[0]!.frameIn = 7;
  paquete.efectos.titulo = {
    ...paquete.efectos.titulo!, effectId: 'titulo-gsap/subida', version: '1.0.0', fallback: { effectId: 'titulo-fundido', version: '1.0.0' },
    params: { texto: 'Hola', typographyRef: 'titulo', bandaId: 'lienzo', entradaFrames: 8, desplazamientoPx: 16 },
  };
});
after(() => rm(carpeta, { recursive: true, force: true }));

async function montar(compositor: CompositorMotionGraphics, nombre: string) {
  const montador = new MontadorFFmpeg({ rotulos, carpetaTipografias, compositor });
  const trabajo = join(carpeta, `trabajo-${nombre}`);
  await mkdir(trabajo);
  const corte = await montador.corteLimpio(planificarMontaje(paquete), { destino: join(carpeta, `corte-${nombre}.mp4`), trabajo, raiz: carpeta });
  return montador.componer(corte, { destino: join(carpeta, `master-${nombre}.mp4`), perfil: 'master' });
}

test('la composición HyperFrames es determinista, local y solo lleva la representación del efecto', () => {
  const peticion: PeticionDeTitulo = {
    efecto: { effectId: 'titulo-gsap/subida', version: '1.0.0', params: { texto: '¿Cuál pides?', entradaFrames: 12, desplazamientoPx: 16 }, frames: 95, easing: 'ease-out' },
    ancho: 1080, alto: 1920, fps: 25, spec: paquete.tipografias.titulo!, rutaFuente: '/x/Montserrat[wght].ttf', x: 138, lineaDeBase: 1840, directorio: '/tmp/x',
  };
  const html = composicionDeTitulo(peticion);
  assert.equal(html, composicionDeTitulo(peticion));
  assert.doesNotMatch(html, /https?:|Date\.now|Math\.random|repeat:\s*-1/);
  assert.match(html, /gsap\.timeline\(\{ paused: true \}\)/);
  assert.match(html, /x="138" y="1840"/);
  assert.match(html, />¿Cuál pides\?</);
});

test('sin HyperFrames instalado el adaptador lo declara y la transición GL no se inventa', async () => {
  const raiz = await mkdtemp(join(tmpdir(), 'hf-'));
  const compositor = new CompositorHyperFrames({ raiz, carpetas: [] });
  const estado = await compositor.disponible();
  assert.equal(estado.disponible, false);
  assert.match(estado.motivo!, /hyperframes no está instalado/);
  await assert.rejects(compositor.renderizarTransicion({} as never), /shader/);
  await rm(raiz, { recursive: true, force: true });
});

test('con el compositor disponible, la transición GL y el título GSAP pasan por él con su representación', async () => {
  const compositor = new CompositorMotionGraphicsSimulado(rotulos);
  const master = await montar(compositor, 'hf');
  assert.deepEqual(master.efectos.map(({ ref, aplicado }) => [ref, aplicado.effectId, aplicado.motor]), [
    ['abajo.cierre', 'gl-transitions/DirectionalWipe', 'hyperframes'], ['titulo', 'titulo-gsap/subida', 'hyperframes'],
  ]);
  assert.deepEqual(compositor.llamadas.map(({ tipo, efecto }) => [tipo, efecto.frames]), [['transicion', 8], ['titulo', 10]]);
  for (const { claves, efecto } of compositor.llamadas) {
    assert.ok(!claves.some(clave => /manifest|segments|paquete|expediente/i.test(clave)), claves.join());
    assert.ok(Object.isFrozen(efecto));
  }
  assert.ok(blancos(await fotogramaRgb(master.ruta, 28), 1080, { x0: 300, y0: 940, x1: 500, y1: 998 }) > 0.05);
});

test('sin compositor disponible se aplica la alternativa FFmpeg del catálogo y se anota el motivo', async () => {
  const master = await montar(new CompositorMotionGraphicsSimulado(rotulos, { disponible: false, motivo: 'HyperFrames apagado' }), 'alternativa');
  assert.deepEqual(master.efectos.map(({ aplicado }) => [aplicado.effectId, aplicado.motor]), [['xfade', 'ffmpeg'], ['titulo-fundido', 'ffmpeg']]);
  for (const efecto of master.efectos) assert.match(efecto.motivo!, /HyperFrames apagado/);
});

test('si el render del compositor falla, el montaje sigue con la alternativa', async () => {
  const roto = new CompositorMotionGraphicsSimulado(rotulos);
  roto.renderizarTitulo = async () => { throw new Error('sin alfa'); };
  const master = await montar(roto, 'roto');
  const titulo = master.efectos.find(({ ref }) => ref === 'titulo')!;
  assert.equal(titulo.aplicado.effectId, 'titulo-fundido');
  assert.match(titulo.motivo!, /sin alfa/);
});
