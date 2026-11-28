import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import sharp from 'sharp';
import { AlmacenExpedientesReelFicheros } from '../src/adaptadores/ficheros/AlmacenExpedientesReelFicheros.js';
import { ColaMagiFicheros } from '../src/adaptadores/ficheros/ColaMagiFicheros.js';
import {
  ProductorGeneracionReel, type EntradaGeneracionReel, type OpcionesProductorGeneracion,
} from '../src/aplicacion/reel/productorGeneracion.js';
import type { PeticionFoto } from '../src/puertos/Foto.js';
import type { GeneradorVideo, TrabajoVideo } from '../src/puertos/GeneradorVideo.js';

const revisionHash = 'a'.repeat(64);
const cuentaId = 'cuenta-taller';
const espera = { estado: 'pendiente' } as const;
const listo = { estado: 'completado', urlVideo: 'https://cdn.test/raw.mp4', debitadoUsd: 0.32 } as const;
const timeout = () => new DOMException('Respuesta perdida', 'TimeoutError');

async function taller(t: TestContext, { perderEnvio = false, fallar = false, esperar = false, perderConsulta = false } = {}) {
  const carpeta = await mkdtemp(join(tmpdir(), 'fase6-productor-'));
  t.after(() => rm(carpeta, { recursive: true, force: true }));
  const real = join(carpeta, 'real.png');
  const foto = await sharp({ create: { width: 16, height: 28, channels: 3, background: 'red' } }).png().toBuffer();
  await writeFile(real, foto);
  const almacen = new AlmacenExpedientesReelFicheros(carpeta);
  const trabajos = new Map<string, TrabajoVideo>();
  const eventos: string[] = [];
  const peticionesFoto: PeticionFoto[] = [];
  let consultas = 0;
  let reelActual = 'reel-a';
  const video: GeneradorVideo = {
    cuentaId,
    estimar: async peticion => peticion.duracion * 0.08,
    async enviar(peticion, clave) {
      assert.equal(peticion.aspecto, '9:16');
      assert.equal(peticion.audio, false);
      assert.ok(!trabajos.has(clave), 'no debe reenviar el mismo trabajo');
      const requestId = String(trabajos.size + 1);
      const trabajo = { requestId, urlEstado: 'https://api.higgsfield.ai/requests/' + requestId + '/status' };
      trabajos.set(clave, trabajo);
      eventos.push('cargo');
      if (perderEnvio && requestId === '1') throw timeout();
      return trabajo;
    },
    async recuperar(clave) {
      eventos.push('recuperar');
      return trabajos.get(clave);
    },
    async consultar(trabajo) {
      eventos.push('consulta');
      const expediente = await almacen.leer(reelActual);
      assert.ok(expediente.generacion?.videos.some(j => j.trabajo?.requestId === trabajo.requestId), 'ID persistido antes de GET');
      consultas++;
      if (perderConsulta && consultas === 1) throw timeout();
      if (esperar) return espera;
      if (fallar && trabajo.requestId === '2') return { estado: 'fallido', motivo: 'Fallo remoto', debitadoUsd: 0.48, reembolsadoUsd: 0.48 };
      return listo;
    },
    async descargar() { return Buffer.from('doble de vídeo'); },
  };
  const crearProductor = (proveedor: GeneradorVideo = video, extra: Partial<OpcionesProductorGeneracion> = {}) => new ProductorGeneracionReel({
    almacen, video: proveedor, colaMagi: new ColaMagiFicheros(carpeta), carpetaDatos: carpeta, facturacionGemini: true,
    foto: {
      nombre: 'doble Nano', disponible: () => ({ ok: true }), estimarUsd: async () => 0.15,
      async generar(peticion) {
        assert.equal(peticion.tamano, '2K');
        peticionesFoto.push(peticion);
        eventos.push('foto');
        return { bytes: foto, modelo: 'gemini-3-pro-image', tier: 'SIMULADO', costeUsd: 0, detalle: 'doble' };
      },
    },
    revisor: {
      nombre: 'doble visual',
      comprobarElementos: async () => ({
        elementos: [{ nombre: 'Copa', esperado: 1, visto: 1, presente: true, nota: '' }],
        anatomia: [], anadidos: [], textoNuevo: [], cambiados: [], copiadoDeReferencia: [], seguro: true,
      }),
      compararToma: async () => ({
        alturaReal: 'plana', alturaNueva: 'plana', mismoLado: false, mismaDistancia: false,
        mismoPuntoDeVista: false, mismaDistribucion: false, explicacion: '',
      }),
      contarAnatomia: async () => ({ piezas: [{ nombre: 'Copa', esperado: 1, cabezas: null, colas: null, cuerpos: 1, nota: '' }], seguro: true }),
    },
    analizarBruto: async () => ({
      direccion: { aprobada: true, motivo: 'doble' },
      fotogramas: { inicio: real, contacto: real, salida: real },
    }),
    ...extra,
  });

  async function alta(reelId: string, privacidad: 'sintetico' | 'real_cliente' = 'sintetico'): Promise<EntradaGeneracionReel> {
    await almacen.guardar({ reelId, revisionHash, privacidad, contenido: {} });
    const planos = ['p1', 'p2'].map(shotId => ({
      tramoId: shotId, bandaId: 'vertical', inicioFrame: 0, elementos: ['Copa'], rotulosAlPaso: [],
      pautaDeLuz: { modo: 'ESTUDIO' as const, lectura: 'luz', pauta: 'pauta' },
      prompts: { fotograma: 'Genera la copa', movimiento: 'Keep the cup.' },
      contrato: {
        shotId, storyFunction: 'Mostrar copa', duration: { targetFrames: 150, fps: 25 }, sourceAssets: ['real'],
        subjectIdentity: 'copa', initialState: 'Copa en la mesa', action: 'La mano sostiene la copa', finalState: 'Copa en la mesa',
        camera: { size: 'Primer plano', angle: 'Frontal', movement: 'Fija' }, lighting: { source: 'Ventana', mustPreserve: true },
        continuity: [], textSafeArea: 'Arriba', exclusions: [], acceptanceCriteria: ['Conserva la copa'], medio: 'video' as const,
        movimientoSujeto: { direccion: 'sin_desplazamiento' as const, contacto: 'La mano toca la copa', salidaCompleta: false, prohibiciones: [] },
        magiEnIngles: {
          sujeto: 'The cup', estadoInicial: 'The cup rests on the table', gestoUnico: 'The hand holds the cup',
          agarreMano: 'The hand grips the cup by its handle', estadoFinal: 'The cup remains on the table',
          camara: 'Static front view', continuidad: [], prohibiciones: [],
        },
        capas: { fondo: 'fondo', texto: [], sujeto: null },
      },
    }));
    return {
      plan: { reelId, revisionHash, conceptoId: 'c1', planos, rotulos: [], desviaciones: [], riesgo: { shotId: 'p1', motivo: 'Manos', duracionSegundos: 4 } },
      bandas: [{ id: 'vertical', ancho: 1080, alto: 1920 }],
      activos: { real: { ruta: real, etiqueta: 'Copa real' } },
      inventario: [{ nombre: 'Copa', estado: 'intacta', recuento: 1 }],
      planos: planos.map(({ contrato }) => ({
        planoId: contrato.shotId, referenciaReal: 'real',
        magi: { modo: 'image-to-video', duracion: 6, audio: false },
      })),
    };
  }

  return {
    almacen, crearProductor, video, alta, eventos, trabajos, peticionesFoto, carpeta,
    usarReel: (reelId: string) => { reelActual = reelId; },
  };
}

async function aprobar(productor: ProductorGeneracionReel, entrada: EntradaGeneracionReel, parada: string) {
  const estado = await productor.avanzar(entrada);
  assert.equal(estado.solicitud?.parada, parada);
  const huella = estado.solicitud!.huella;
  await assert.rejects(productor.aprobar(entrada.plan.reelId, 'b'.repeat(64), 'productora'), /vigente/);
  await productor.aprobar(entrada.plan.reelId, huella, 'productora');
}

test('Productor reanuda envío y consulta tras pérdidas sin duplicar el cargo ni saltar aprobaciones', async t => {
  const taller6 = await taller(t, { perderEnvio: true, perderConsulta: true });
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  await aprobar(productor, entrada, 'fotogramas');
  assert.deepEqual(taller6.eventos, ['foto', 'foto']);
  const primerIntocable = await productor.avanzar(entrada);
  assert.equal(primerIntocable.videos[0]?.trabajo?.requestId, '1');
  const reanudado = taller6.crearProductor();
  await aprobar(reanudado, entrada, 'control');
  assert.equal(taller6.trabajos.size, 1);
  await aprobar(reanudado, entrada, 'tanda');
  assert.equal(taller6.trabajos.size, 1);
  const final = await reanudado.avanzar(entrada);
  assert.equal(final.estado, 'completo');
  assert.equal(final.videos.length, 3);
  assert.equal(taller6.eventos.filter(x => x === 'cargo').length, 3);
  assert.equal((await reanudado.brutosParaMontaje('reel-a')).length, 2);
});

test('un fallo remoto registra importes separados y bloquea el resto de la tanda y el montaje', async t => {
  const taller6 = await taller(t, { fallar: true });
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor();
  for (const parada of ['fotogramas', 'control', 'tanda']) await aprobar(productor, entrada, parada);
  const final = await productor.avanzar(entrada);
  assert.equal(final.estado, 'bloqueado');
  assert.equal(final.videos[1]?.estado, 'fallido');
  assert.deepEqual(final.videos[1]?.gasto, { estimadoUsd: 0.48, debitadoUsd: 0.48, reembolsadoUsd: 0.48 });
  await productor.avanzar(entrada);
  assert.equal(taller6.trabajos.size, 2);
  await assert.rejects(productor.brutosParaMontaje('reel-a'), /montaje/);
});

test('una cuenta solo tiene un Magi activo entre reels y productores independientes', async t => {
  const taller6 = await taller(t, { esperar: true });
  const entradaA = await taller6.alta('reel-a');
  const entradaB = await taller6.alta('reel-b');
  const primero = taller6.crearProductor();
  const segundo = taller6.crearProductor();
  await aprobar(primero, entradaA, 'fotogramas');
  await aprobar(segundo, entradaB, 'fotogramas');
  await primero.avanzar(entradaA);
  taller6.usarReel('reel-b');
  await segundo.avanzar(entradaB);
  assert.equal(taller6.trabajos.size, 1);
  assert.equal((await taller6.almacen.leer('reel-b')).generacion?.videos[0]?.estado, 'cotizado');
});

test('con datos reales de cliente y sin GEMINI_FACTURACION=si no se genera ninguna imagen', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a', 'real_cliente');
  const estado = await taller6.crearProductor(taller6.video, { facturacionGemini: false }).avanzar(entrada);
  assert.equal(estado.estado, 'bloqueado');
  assert.match(estado.motivo ?? '', /GEMINI_FACTURACION=si/);
  assert.deepEqual(taller6.eventos, []);
  // Con facturación activada, el mismo expediente real sí genera (tras desbloquearlo con un expediente nuevo).
  const otra = await taller6.alta('reel-b', 'real_cliente');
  const conFacturacion = await taller6.crearProductor().avanzar(otra);
  assert.equal(conFacturacion.solicitud?.parada, 'fotogramas');
});

test('cada fotograma guarda original y normalizado 1080 × 1920 con SHA-256, referencias con papel, 9:16 y 2K', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const estado = await taller6.crearProductor().avanzar(entrada);
  assert.equal(estado.fotogramas.length, 2);
  for (const fotograma of estado.fotogramas) {
    assert.match(fotograma.original.sha256, /^[a-f0-9]{64}$/);
    assert.notEqual(fotograma.original.sha256, fotograma.normalizado.sha256);
    const meta = await sharp(fotograma.normalizado.ruta).metadata();
    assert.deepEqual([meta.width, meta.height], [1080, 1920]);
    assert.equal((await sharp(fotograma.original.ruta).metadata()).width, 16, 'el original se conserva tal cual');
    assert.equal(fotograma.revision.final, 'PASA');
  }
  assert.deepEqual(taller6.peticionesFoto.map(p => [p.aspectRatio, p.reel?.planoId, p.referencias.map(r => r.papel)]),
    [['9:16', 'p1', ['foto_real']], ['9:16', 'p2', ['foto_real']]]);
  assert.equal(estado.solicitud?.peticion.tipo, 'revision_creativa');
  assert.match(estado.solicitud?.peticion.objetivo ?? '', /control Magi de 4 s de p1, cotizado en 0.32 USD/);
});

test('sin recuperación por clave, un envío perdido pide conciliación y no se reenvía', async t => {
  const taller6 = await taller(t, { perderEnvio: true });
  const { recuperar: _sinRecuperar, ...sinRecuperar } = taller6.video;
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor(sinRecuperar);
  await aprobar(productor, entrada, 'fotogramas');
  const perdido = await productor.avanzar(entrada);
  assert.equal(perdido.solicitud?.parada, 'conciliacion');
  assert.equal(perdido.solicitud?.peticion.tipo, 'aclaracion');
  assert.equal(perdido.videos[0]?.estado, 'enviando');
  await productor.avanzar(entrada);
  await taller6.crearProductor(sinRecuperar).avanzar(entrada);
  assert.equal(taller6.eventos.filter(x => x === 'cargo').length, 1, 'ningún reenvío a ciegas');
  await assert.rejects(productor.aprobar('reel-a', perdido.solicitud!.huella, 'productora'), /vigente/);
  const trabajo = [...taller6.trabajos.values()][0]!;
  await productor.conciliar('reel-a', perdido.solicitud!.huella, { trabajo }, 'productora');
  const control = await productor.avanzar(entrada);
  assert.equal(control.solicitud?.parada, 'control');
  assert.equal(taller6.eventos.filter(x => x === 'cargo').length, 1);
  assert.deepEqual(control.videos[0]?.gasto, { estimadoUsd: 0.32, debitadoUsd: 0.32 });
});

test('un bruto que no sale por el lado declarado queda rechazado y bloquea la tanda y el montaje', async t => {
  const taller6 = await taller(t);
  const entrada = await taller6.alta('reel-a');
  const productor = taller6.crearProductor(taller6.video, {
    analizarBruto: async () => ({ direccion: { aprobada: false, motivo: 'gira sobre sí mismo' }, fotogramas: { inicio: '', contacto: '', salida: '' } }),
  });
  await aprobar(productor, entrada, 'fotogramas');
  const estado = await productor.avanzar(entrada);
  assert.equal(estado.estado, 'bloqueado');
  assert.equal(estado.videos[0]?.estado, 'rechazado');
  assert.match(estado.videos[0]?.motivo ?? '', /gira sobre sí mismo/);
  assert.equal(estado.solicitud, undefined, 'no se pide aprobar un control rechazado');
  await assert.rejects(productor.brutosParaMontaje('reel-a'), /montaje/);
  // El turno de la cuenta queda libre para otro reel.
  const otra = await taller6.alta('reel-b');
  const segundo = taller6.crearProductor();
  await aprobar(segundo, otra, 'fotogramas');
  taller6.usarReel('reel-b');
  assert.equal((await segundo.avanzar(otra)).solicitud?.parada, 'control');
});
