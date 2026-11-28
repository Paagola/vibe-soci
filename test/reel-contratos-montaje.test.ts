import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EffectRecipe, ShotContract, TextoMedido, TimelineManifest, TypographySpec } from '../src/dominio/reel/contratos/index.js';

const archivo = 'montserrat/Montserrat[wght].ttf';
const textoMedido = {
  texto: 'Old Fashioned',
  cajaDeTinta: { x: 315, y: 284, ancho: 214, alto: 21 },
  alturaVersalPx: 21,
  xInicio: 315,
  lineaDeBase: 305,
  color: '#FFFFFF',
  efectos: [],
  fuenteCandidata: { familia: 'Montserrat', archivo, peso: 400, cuerpoPx: 30, errorDeAnchoPct: 1 },
  apareceAlPasoDe: 'copa y mano',
  bandaId: 'central',
};

test('TextoMedido conserva caja, versal, línea de base y error de ancho', () => {
  assert.deepEqual(TextoMedido.parse(textoMedido), textoMedido);
});

test('TextoMedido rechaza un ancho de tinta de cero píxeles', () => {
  assert.equal(TextoMedido.safeParse({ ...textoMedido, cajaDeTinta: { ...textoMedido.cajaDeTinta, ancho: 0 } }).success, false);
});

const tipografia = {
  familia: 'Montserrat',
  archivo,
  ejes: { wght: 400 },
  cuerpoPx: 45,
  posicionPorBanda: [{ bandaId: 'central', x: 473, lineaDeBase: 458 }],
  color: '#FFFFFF',
  sombra: { color: '#000000', opacidad: 0.35, difusionPx: 2.5, x: 0, y: 0 },
  aparicion: { tipo: 'al_paso_de', sujeto: 'copa y mano' },
  salida: { tipo: 'fundido', duracionFrames: 12 },
};

test('TypographySpec acepta una fuente variable y una fuente con peso fijo', () => {
  assert.deepEqual(TypographySpec.parse(tipografia), tipografia);
  const { ejes, ...sinEjes } = tipografia;
  assert.deepEqual(TypographySpec.parse({ ...sinEjes, peso: 400 }), { ...sinEjes, peso: 400 });
});

test('TypographySpec rechaza una fuente sin peso ni ejes activos', () => {
  assert.equal(TypographySpec.safeParse({ ...tipografia, ejes: {} }).success, false);
});

const capas = {
  fondo: 'fondo-barra',
  texto: ['rotulo-03'],
  sujeto: { assetRef: 'copa-y-mano', mascaraRef: 'mate-copa-y-mano' },
};
const plano = {
  shotId: 'shot_03',
  storyFunction: 'Revelar el nombre de la bebida.',
  duration: { targetFrames: 70, fps: 25 },
  sourceAssets: ['asset_frame_03_approved'],
  subjectIdentity: 'old-fashioned',
  initialState: 'Vaso sobre la barra.',
  action: 'Arrastrar el vaso a la derecha.',
  finalState: 'Barra vacía con el nombre visible.',
  camera: { size: 'close-up', angle: 'three-quarter', movement: 'fixed' },
  lighting: { source: 'window-left', mustPreserve: true, modo: 'ESTUDIO' },
  continuity: ['same_glass'],
  textSafeArea: 'lower-left',
  exclusions: ['no invented lettering'],
  acceptanceCriteria: ['El vaso y la mano desaparecen del cuadro.'],
  medio: 'video',
  movimientoSujeto: { direccion: 'derecha', contacto: 'Dedos alrededor del vaso.', salidaCompleta: true, prohibiciones: ['no gira'] },
  capas,
};

test('ShotContract conserva el contacto, la dirección y la máscara del sujeto', () => {
  assert.deepEqual(ShotContract.parse(plano), plano);
});

test('ShotContract rechaza una capa de sujeto sin máscara', () => {
  assert.equal(ShotContract.safeParse({
    ...plano,
    capas: { ...capas, sujeto: { assetRef: 'copa-y-mano' } },
  }).success, false);
});

test('ShotContract exige declarar la capa de sujeto, incluso cuando el plano no la separa', () => {
  const { sujeto, ...sinSujeto } = capas;
  assert.equal(ShotContract.safeParse({ ...plano, capas: sinSujeto }).success, false);
  const integrado = { ...plano, capas: { ...sinSujeto, sujeto: null } };
  assert.deepEqual(ShotContract.parse(integrado), integrado);
});

const segmento = {
  segmentId: 'seg_03',
  shotId: 'shot_03',
  sourceAssetId: 'magi_clip_03',
  sourceInFrame: 38,
  sourceOutFrame: 108,
  timelineInFrame: 150,
  timelineOutFrame: 220,
  speed: 1,
  transitionIn: { id: 'cut', durationFrames: 0 },
  layers: capas,
  textoAnclado: [{ layerId: 'rotulo-03', texto: 'Old Fashioned', typographyRef: 'tipo-base', bandaId: 'central', frameIn: 150, frameOut: 220 }],
  approvalRef: 'approval_clip_03_v2',
};
const montaje = {
  timelineId: 'timeline_rev_04',
  format: { width: 1080, height: 1920, fps: 25, durationFrames: 350 },
  segments: [segmento],
  audioTracks: [],
  graphics: [],
  renderProfile: 'society_reel_1080x1920_h264_aac_v1',
};

test('TimelineManifest conserva origen, destino, ancla y aprobación en fotogramas', () => {
  assert.deepEqual(TimelineManifest.parse(montaje), montaje);
});

test('TimelineManifest rechaza un intervalo vacío y un ancla fuera del segmento', () => {
  const resultado = TimelineManifest.safeParse({
    ...montaje,
    segments: [{ ...segmento, sourceOutFrame: 38, textoAnclado: [{ ...segmento.textoAnclado[0], frameOut: 221 }] }],
  });
  assert.equal(resultado.success, false);
  if (!resultado.success) {
    assert.deepEqual(resultado.error.issues.map(issue => issue.path), [
      ['segments', 0, 'sourceOutFrame'], ['segments', 0, 'textoAnclado', 0, 'frameOut'],
    ]);
  }
});

const efecto = {
  effectId: 'gl-transition/ripple', version: '1.0.0', params: { amplitude: 0.35 },
  frameIn: 24, frameOut: 40, easing: 'linear', region: 'lienzo_completo', layerPriority: 1, license: 'MIT',
  purpose: 'Revelar el cambio de escala.', fallback: { effectId: 'cut', version: '1' }, previewRef: 'preview:ripple',
};

test('EffectRecipe conserva parámetros, ventana, licencia, alternativa y previsualización', () => {
  assert.deepEqual(EffectRecipe.parse(efecto), efecto);
});

test('EffectRecipe rechaza recetas con campos de código ejecutable', () => {
  assert.equal(EffectRecipe.safeParse({ ...efecto, shell: 'ffmpeg -i input.mp4' }).success, false);
});

test('EffectRecipe requiere declarar la región, incluso para un efecto de lienzo completo', () => {
  const { region, ...sinRegion } = efecto;
  assert.equal(EffectRecipe.safeParse(sinRegion).success, false);
});
