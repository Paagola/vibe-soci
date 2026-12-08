/**
 * Fase 9 · interfaz · tarea 1 · La comanda del reel por la web: rutas `/api/reels` sobre el Productor real con las
 * etapas simuladas (sin red ni gasto), contra un servidor en un puerto aleatorio y carpetas temporales. Cada decisión
 * humana lleva `via: 'web'` puesta por el servidor; el progreso llega por SSE; los medios solo salen del expediente.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { after, before, describe, it } from 'node:test';
import sharp from 'sharp';
import { RAIZ, type Config } from '../src/config.js';
import { crearEtapasRealesDelReel } from '../src/contenedorReel.js';
import { huellaDelInventario } from '../src/dominio/inventario.js';
import { crearEstudio } from '../src/web/estudio.js';
import { crearApp } from '../src/web/servidor.js';
import { proyectarPeticiones } from '../src/web/decididoDeReel.js';

const PLATOS = [
  { platoId: 'old-fashioned', nombre: 'Old Fashioned', color: 'orange' },
  { platoId: 'espresso-martini', nombre: 'Espresso Martini', color: 'brown' },
  { platoId: 'clover-club', nombre: 'Clover Club', color: 'pink' },
] as const;
const REFERENCIA = 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4';
const PARADAS = ['concepto', 'fotogramas', 'control_tanda', 'master'] as const;

type Vista = Record<string, any>;

function configDe(carpeta: string, extra: Partial<Config> = {}): Config {
  return {
    geminiModelo: 'x', geminiFacturacion: false, geminiTopeUsd: 1, geminiModeloImagen: 'gemini-3-pro-image',
    hfModelo: 'marketing-studio/image', hfResolucion: '2k', limiteImagenesDia: 40,
    carpetaDatos: join(carpeta, 'datos'), carpetaDatosSimulado: join(carpeta, 'datos-simulado'),
    carpetaBiblioteca: join(carpeta, 'biblioteca'), zonaHoraria: 'Europe/Madrid', ...extra,
  } as Config;
}

describe('API web · comanda del reel (simulado)', () => {
  let carpeta: string;
  let servidor: Server;
  let base: string;
  let estudio: ReturnType<typeof crearEstudio>;
  const platos: unknown[] = [];

  const pedir = async (metodo: string, ruta: string, cuerpo?: unknown) => {
    const r = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: cuerpo === undefined ? {} : { 'Content-Type': 'application/json' },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    });
    return { status: r.status, datos: (await r.json().catch(() => ({}))) as Record<string, any> };
  };
  const vista = async (id: string): Promise<Vista> => {
    const r = await pedir('GET', `/api/reels/${id}`);
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    return r.datos.vista;
  };
  /** Avanza en segundo plano (202) y espera a que el trabajo termine. */
  const avanzar = async (id: string, cuerpo: Record<string, unknown> = {}): Promise<Vista> => {
    const r = await pedir('POST', `/api/reels/${id}/avanzar`, cuerpo);
    assert.equal(r.status, 202, JSON.stringify(r.datos));
    for (;;) {
      const v = await vista(id);
      if (!v.trabajo.avanzando) {
        assert.equal(v.trabajo.error, undefined, JSON.stringify(v.trabajo.error));
        return v;
      }
      await new Promise(res => setTimeout(res, 20));
    }
  };
  const decidir = (id: string, cuerpo: Record<string, unknown>) => pedir('POST', `/api/reels/${id}/decisiones`, cuerpo);
  const entrada = (reelId: string) => ({
    reelId, privacidad: 'sintetico', local: 'hara', marca: 'Hará',
    nota: 'Tres cócteles de la carta: Old Fashioned, Espresso Martini y Clover Club.',
    referencia: { ruta: REFERENCIA, duracionS: 12.1 },
    platos, mezcla: { rotulos: [{ rotuloId: 'r1', texto: 'Old Fashioned' }], audio: null, efectos: [] },
  });
  const esInventario = (v: Vista) => v.paradaPendiente?.parada === 'concepto' && v.paradaPendiente.contenido.fase === 'inventario';
  const esLectura = (v: Vista) => v.paradaPendiente?.parada === 'concepto' && v.paradaPendiente.contenido.fase === 'lectura';
  /** La decisión que una persona toma en la web ante la parada pendiente (sin `via`: la pone el servidor). */
  const decisionAnte = (v: Vista, conservarIds: string[] = []) => {
    const p = v.paradaPendiente;
    if (esInventario(v)) return { tipo: 'confirmar_inventario', revision: p.huella, persona: 'Ana' };
    if (esLectura(v)) return { tipo: 'confirmar_lectura', revision: v.lecturaReferencia.huella, persona: 'Ana', conservarIds };
    const conceptoId = p.parada === 'concepto' ? p.contenido.lote.conceptos[1].id : undefined;
    return { tipo: 'aprobar', parada: p.parada, revision: p.huella, persona: 'Ana', ...(conceptoId ? { conceptoId } : {}) };
  };
  const carpetaDelReel = (id: string) => join(carpeta, 'datos-simulado', 'reels', id);
  const bitacora = (id: string) => readFileSync(join(carpetaDelReel(id), 'bitacora.jsonl'), 'utf8')
    .split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, unknown>);

  before(async () => {
    carpeta = await mkdtemp(join(tmpdir(), 'estudio-web-reels-'));
    const fotos = join(carpeta, 'datos-simulado', 'fotos');
    await mkdir(fotos, { recursive: true });
    for (const p of PLATOS) {
      const foto = join(fotos, `${p.platoId}.png`);
      await sharp({ create: { width: 24, height: 40, channels: 3, background: p.color } }).png().toFile(foto);
      const elementos = [{ nombre: p.nombre, estado: 'servido en copa', recuento: 1, origen: 'NOTA' as const }];
      platos.push({ platoId: p.platoId, nombre: p.nombre, foto, inventario: { estado: 'PROPUESTO', elementos, huella: huellaDelInventario(elementos) } });
    }
    estudio = crearEstudio(configDe(carpeta), { simuladoAlArrancar: true, carpetaPlantillas: join(RAIZ, 'plantillas') });
    servidor = crearApp(estudio).listen(0, '127.0.0.1');
    await new Promise(r => servidor.once('listening', r));
    base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
  });

  after(async () => {
    servidor.closeAllConnections();
    await new Promise(r => servidor.close(r));
    await rm(carpeta, { recursive: true, force: true });
  });

  it('flujo completo por la web hasta entregado, con via web en confirmar_inventario y en cada aprobación', async () => {
    const creada = await pedir('POST', '/api/reels', entrada('reel-web'));
    assert.equal(creada.status, 201, JSON.stringify(creada.datos));
    assert.equal(creada.datos.reelId, 'reel-web');
    assert.equal(creada.datos.vista.paso, 'analisis');
    // La misma comanda otra vez reanuda (no crea otra).
    assert.equal((await pedir('POST', '/api/reels', entrada('reel-web'))).status, 200);

    const mostradas: string[] = [];
    let v: Vista = creada.datos.vista;
    let revisionCreativa: unknown;
    for (let i = 0; i < 12; i++) {
      v = await avanzar('reel-web');
      if (v.paso === 'entregado') break;
      assert.ok(v.paradaPendiente, `se detuvo sin parada en ${v.paso}: ${v.bloqueo?.motivo ?? ''}`);
      mostradas.push(esInventario(v) ? 'inventario' : esLectura(v) ? 'lectura' : v.paradaPendiente.parada);
      const decision = decisionAnte(v, ['montaje-en-bandas']);
      if (v.paradaPendiente.parada === 'master') {
        const revision = v.paradaPendiente.contenido.revisionCreativa;
        revisionCreativa = revision;
        assert.deepEqual(revision.fidelidad.rasgos.map((r: Vista) => [r.id, r.estado]), [['montaje-en-bandas', 'conservado']]);
        const mejora = revision.cambios.find((c: Vista) => c.referencia && c.propuesta && c.valor && c.evaluacion === 'mejora');
        assert.deepEqual(mejora?.verificacion, {
          estado: 'verificada', fotograma: 0, tiempoS: 0, observacion: 'Observación ficticia del máster simulado.',
        });
        assert.equal(revision.similitud.estado, 'dentro_del_limite');

        const eventos = await fetch(`${base}/api/reels/reel-web/eventos`, { signal: AbortSignal.timeout(5_000) });
        const lector = eventos.body!.getReader();
        const decodificador = new TextDecoder();
        let mensaje = '';
        try {
          while (!mensaje.includes('\n\n')) {
            const { value, done } = await lector.read();
            assert.ok(!done, 'el flujo SSE se cerró antes de enviar la instantánea');
            mensaje += decodificador.decode(value, { stream: true });
          }
          const datos = JSON.parse(/^data: (.+)$/m.exec(mensaje)![1]!);
          assert.deepEqual(datos.paradaPendiente.contenido.revisionCreativa, revision);
        } finally {
          await lector.cancel();
        }
      }
      const r = await decidir('reel-web', decision);
      assert.equal(r.status, 200, JSON.stringify(r.datos));
    }
    assert.equal(v.paso, 'entregado');
    assert.deepEqual(v.decidido.master.revisionCreativa, revisionCreativa);
    assert.deepEqual(mostradas, ['inventario', 'lectura', ...PARADAS]);
    for (const p of PARADAS) {
      assert.equal(v.paradas[p].estado, 'aprobada', p);
      assert.equal(v.paradas[p].aprobacion.via, 'web', p);
      assert.equal(v.paradas[p].aprobacion.persona, 'Ana', p);
    }
    const confirmaciones = bitacora('reel-web').filter(e => e.tipo === 'inventario_confirmado');
    assert.equal(confirmaciones.length, PLATOS.length);
    assert.ok(confirmaciones.every(e => e.via === 'web' && e.persona === 'Ana'));

    // Gasto por proveedor, tablero y medios de cada nodo.
    assert.ok(v.gasto.gemini.totalUsd >= 0 && v.gasto.higgsfield.magiUsd > 0);
    assert.ok(v.tablero.length > 0);
    assert.match(v.medios.referencia, /^\/api\/reels\/reel-web\/fuente\?ruta=/);
    assert.equal(v.medios.platos.length, PLATOS.length);
    assert.equal(v.medios.fotogramas.length, PLATOS.length);
    assert.ok(v.medios.videos.some((x: Vista) => x.clase === 'control') && v.medios.videos.some((x: Vista) => x.clase === 'tanda'));
    assert.equal(v.medios.master.version, 1);
    assert.ok(v.medios.capas.length > 0);
    assert.ok(v.medios.portada);
    assert.equal(v.medios.entrega.version, 1);
    // SOCI-60: el total es el del manifiesto del paquete, no el de los medios que la web sirve.
    const manifiesto = await pedir('GET', '/api/reels/reel-web/entrega');
    assert.equal(v.medios.entrega.totalEntradas, manifiesto.datos.paquete.archivos.length);
    assert.ok(v.medios.entrega.totalEntradas >= v.medios.entrega.archivos.length);
    assert.ok(v.tablero.every((a: Vista) => v.medios.porRuta[a.ruta]), 'cada activo del tablero tiene su URL');

    const master = await fetch(`${base}${v.medios.master.url}`);
    assert.equal(master.status, 200);
    assert.match(master.headers.get('content-type') ?? '', /video\/mp4/);
    await master.arrayBuffer();

    const entrega = await pedir('GET', '/api/reels/reel-web/entrega');
    assert.equal(entrega.status, 200);
    assert.equal(entrega.datos.paquete.version, 1);
    assert.ok(entrega.datos.paquete.archivos.some((a: Vista) => a.tipo === 'portada'));
    const criticos = JSON.parse(readFileSync(join(carpetaDelReel('reel-web'), 'entrega', 'v1', 'criticos.json'), 'utf8'));
    assert.deepEqual(criticos.revisionCreativa, revisionCreativa);

    const lista = await pedir('GET', '/api/reels');
    assert.deepEqual(lista.datos.reels.map((r: Vista) => [r.reelId, r.paso]), [['reel-web', 'entregado']]);
    assert.ok(lista.datos.reels[0].fecha);
    assert.equal('bloqueo' in lista.datos.reels[0], false, 'sin bloqueo no aparece el campo');
  });

  it('la vista proyecta lo ya decidido (concepto y lote, inventario confirmado, gasto aprobado, críticos y desviaciones)', async () => {
    const v = await vista('reel-web');
    assert.equal(v.paso, 'entregado');
    assert.equal(v.paradaPendiente, undefined);
    const { concepto, inventarios, gastoAprobado, master } = v.decidido;
    assert.equal(concepto.conceptoId, 'contraste');
    assert.deepEqual(concepto.conceptos.map((c: Vista) => c.id), ['demostracion', 'contraste', 'revelacion']);
    assert.ok(concepto.conceptos.every((c: Vista) => c.titular && c.gancho && c.mecanismo));
    assert.equal(concepto.persona, 'Ana');
    assert.deepEqual(inventarios.map((i: Vista) => [i.platoId, i.estado]), PLATOS.map(p => [p.platoId, 'CONFIRMADO']));
    assert.ok(gastoAprobado.totalUsd > 0);
    assert.equal(master.version, 1);
    assert.equal(master.informes.fidelidad.reviewerRole, 'visual_fidelity');
    assert.equal(master.informes.editorial.reviewerRole, 'editorial_social');
    assert.ok(Array.isArray(master.desviacionesAceptadas));
    // En la parada pendiente, lo decidido no se adelanta: aún no hay máster aprobado.
    const enParada = (await pedir('POST', '/api/reels', entrada('reel-decidido'))).datos.vista;
    assert.deepEqual(enParada.decidido, { inventarios: [] });
  });

  it('una edición de rótulo tras la parada 4 solo caduca la parada 4', async () => {
    const r = await decidir('reel-web', {
      tipo: 'cambiar_mezcla', cambio: { tipo: 'rotulo', rotulo: { rotuloId: 'r1', texto: 'Espresso Martini' } }, persona: 'Ana',
    });
    assert.equal(r.status, 200, JSON.stringify(r.datos));
    assert.deepEqual(PARADAS.map(p => r.datos.vista.paradas[p].estado), ['aprobada', 'aprobada', 'aprobada', 'sin_mostrar']);
    const v = await avanzar('reel-web');
    assert.equal(v.paso, 'parada_master');
    assert.equal(v.paradaPendiente.parada, 'master');
    assert.equal(v.medios.master.version, 2);
    assert.equal(v.medios.entrega, undefined, 'la entrega v1 ya no es la vigente');
  });

  it('409 con huella vieja, 409 fuera de paso, 400 si el cuerpo trae su propia vía y 404 si el reel no existe', async () => {
    assert.equal((await pedir('POST', '/api/reels', entrada('reel-409'))).status, 201);
    const v = await avanzar('reel-409');
    assert.ok(esInventario(v));

    const vieja = await decidir('reel-409', { tipo: 'confirmar_inventario', revision: 'f'.repeat(64), persona: 'Ana' });
    assert.equal(vieja.status, 409);
    assert.equal(vieja.datos.error.code, 'REVISION_OBSOLETA');

    const fuera = await decidir('reel-409', {
      tipo: 'aprobar', parada: 'concepto', revision: v.paradaPendiente.huella, persona: 'Ana', conceptoId: 'demostracion',
    });
    assert.equal(fuera.status, 409);
    assert.equal(fuera.datos.error.code, 'FUERA_DE_PASO');

    const otraParada = await decidir('reel-409', { tipo: 'aprobar', parada: 'master', revision: v.paradaPendiente.huella, persona: 'Ana' });
    assert.equal(otraParada.status, 409);

    const conVia = await decidir('reel-409', { tipo: 'confirmar_inventario', revision: v.paradaPendiente.huella, persona: 'Ana', via: 'terminal' });
    assert.equal(conVia.status, 400);
    const sinPersona = await decidir('reel-409', { tipo: 'confirmar_inventario', revision: v.paradaPendiente.huella });
    assert.equal(sinPersona.status, 400);

    assert.equal((await pedir('GET', '/api/reels/no-existe')).status, 404);
    assert.equal((await pedir('GET', '/api/reels/no-existe/entrega')).status, 404);
    assert.equal((await pedir('GET', '/api/reels/reel-409/entrega')).status, 404, 'sin paquete todavía');
  });

  it('SOCI-4: confirma lo que se conserva del pin y caduca las cuatro aprobaciones al editar la lectura', async t => {
    const id = 'reel-lectura-r1';
    assert.equal((await pedir('POST', '/api/reels', entrada(id))).status, 201);
    const inventario = await avanzar(id);
    assert.equal((await decidir(id, decisionAnte(inventario))).status, 200);
    let v = await avanzar(id);
    assert.equal(v.paradaPendiente.contenido.fase, 'lectura');
    const { huella, lectura, editable } = v.lecturaReferencia;
    assert.equal(editable, true);
    assert.equal(lectura.fichas.length, 9);
    const revelado = lectura.mecanismos.find((m: Vista) => m.tipo === 'revelado');
    const ritmo = lectura.mecanismos.find((m: Vista) => m.tipo === 'ritmo');
    const bandas = lectura.recursos.find((m: Vista) => /tres bandas/i.test(m.descripcion));
    assert.match(revelado.descripcion, /revelado por capas/i);
    assert.ok(revelado.evidencia.some((e: Vista) => e.tramoId === 'arrastre' && e.tIn === 0 && e.tOut > e.tIn));
    assert.deepEqual(ritmo.evidencia.map((e: Vista) => [e.tramoId, e.tIn, e.tOut]), [
      ['arrastre', 0, 5.03], ['elaboracion', 5.03, 6.57], ['servicio', 6.57, 12.1],
    ]);
    assert.ok(bandas.evidencia.every((e: Vista) => e.tOut > e.tIn));
    t.diagnostic(`Revelado por capas en ${revelado.evidencia[0].tIn}–${revelado.evidencia[0].tOut} s. ${bandas.descripcion} Ritmo 0–5,03 / 5,03–6,57 / 6,57–12,1 s.`);

    const preferencia = { revision: huella, persona: 'Ana', conservarIds: [revelado.id, bandas.id], gustoManager: 'El nombre aparece al pasar la copa.' };
    const fuera = await decidir(id, { tipo: 'aprobar', parada: 'concepto', revision: v.paradaPendiente.huella, persona: 'Ana' });
    assert.equal(fuera.datos.error.code, 'FUERA_DE_PASO');
    const ajena = await decidir(id, { tipo: 'confirmar_lectura', ...preferencia, conservarIds: ['rasgo-ajeno'] });
    assert.equal(ajena.status, 409);
    assert.equal(ajena.datos.error.code, 'DATOS_NO_VALIDOS');
    const confirmado = await decidir(id, { tipo: 'confirmar_lectura', ...preferencia });
    assert.equal(confirmado.status, 200, JSON.stringify(confirmado.datos));
    const confirmacion = confirmado.datos.vista.lecturaReferencia;
    assert.equal(confirmacion.confirmada, true);
    assert.equal(confirmacion.lectura.gustoManager, preferencia.gustoManager);
    assert.deepEqual(new Set(confirmacion.lectura.conservarIds), new Set(preferencia.conservarIds));
    assert.ok(confirmacion.lectura.descartes.some((r: Vista) => r.id === ritmo.id));
    v = await avanzar(id);
    assert.equal(v.paradaPendiente.contenido.fase, 'conceptos');
    const conceptos = v.paradaPendiente.contenido.lote.conceptos;
    for (const concepto of conceptos) {
      assert.deepEqual(new Set(concepto.conserva), new Set(preferencia.conservarIds));
      assert.ok(concepto.cambia.length);
      assert.ok(concepto.porQueCambia);
    }
    for (let i = 0; i < PARADAS.length; i++) {
      assert.equal(v.paradaPendiente.parada, PARADAS[i]);
      const r = await decidir(id, decisionAnte(v));
      assert.equal(r.status, 200, JSON.stringify(r.datos));
      if (i === 0) {
        const [decidido] = r.datos.vista.decidido.concepto.conceptos;
        for (const campo of ['conserva', 'cambia', 'porQueCambia']) assert.deepEqual(decidido[campo], conceptos[0][campo]);
      }
      v = await avanzar(id);
    }
    assert.equal(v.paso, 'entregado');
    const antes = v;
    const edicion = { tipo: 'editar_lectura', ...preferencia, revision: confirmacion.huella };
    const identica = await decidir(id, { ...edicion, conservarIds: [...preferencia.conservarIds].reverse() });
    assert.equal(identica.status, 200);
    assert.equal(identica.datos.vista.paso, 'entregado');
    assert.equal(identica.datos.vista.lecturaReferencia.confirmada, true);
    const editada = await decidir(id, { ...edicion, gustoManager: undefined, conservarIds: [] });
    assert.equal(editada.status, 200, JSON.stringify(editada.datos));
    v = editada.datos.vista;
    assert.equal(v.paradaPendiente.contenido.fase, 'lectura');
    assert.equal(v.lecturaReferencia.confirmada, false);
    assert.equal(v.lecturaReferencia.lectura.gustoManager, undefined);
    assert.deepEqual(v.lecturaReferencia.lectura.conservarIds, []);
    assert.notEqual(v.lecturaReferencia.huella, confirmacion.huella);
    assert.deepEqual(v.gasto.totalUsd, antes.gasto.totalUsd);
    assert.equal(v.medios.entrega, undefined);
    for (const p of PARADAS) assert.equal(v.paradas[p].aprobacion, undefined, p);
    assert.deepEqual(bitacora(id).filter(e => e.tipo === 'aprobacion_invalidada').map(e => e.parada), [...PARADAS]);
    const vieja = await decidir(id, { ...edicion, tipo: 'confirmar_lectura' });
    assert.equal(vieja.datos.error.code, 'REVISION_OBSOLETA');
    assert.equal((await decidir(id, { tipo: 'confirmar_lectura', revision: v.lecturaReferencia.huella, persona: 'Ana', conservarIds: [] })).status, 200);
    assert.equal((await avanzar(id)).paradaPendiente.contenido.fase, 'conceptos');
  });

  it('SSE: snapshot al conectar, event: agente al avanzar y snapshot tras una decisión', async () => {
    assert.equal((await pedir('POST', '/api/reels', entrada('reel-sse'))).status, 201);
    const control = new AbortController();
    const r = await fetch(`${base}/api/reels/reel-sse/eventos`, { signal: control.signal });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type') ?? '', /text\/event-stream/);
    const lector = r.body!.getReader();
    const decodificador = new TextDecoder();
    let pendiente = '';
    const eventos: { evento: string; datos: Vista }[] = [];
    /** Lee bloques SSE hasta que `condicion` se cumple con alguno nuevo. */
    const hasta = async (condicion: (e: { evento: string; datos: Vista }) => boolean) => {
      for (;;) {
        const hallado = eventos.find(condicion);
        if (hallado) return hallado;
        const { value, done } = await lector.read();
        assert.ok(!done, 'el flujo SSE se cerró');
        pendiente += decodificador.decode(value, { stream: true });
        let corte: number;
        while ((corte = pendiente.indexOf('\n\n')) >= 0) {
          const bloque = pendiente.slice(0, corte);
          pendiente = pendiente.slice(corte + 2);
          if (bloque.startsWith(':')) continue;
          const evento = /^event: (.+)$/m.exec(bloque)?.[1] ?? 'message';
          const datos = bloque.split('\n').filter(l => l.startsWith('data: ')).map(l => l.slice(6)).join('\n');
          eventos.push({ evento, datos: JSON.parse(datos) as Vista });
        }
      }
    };
    try {
      const inicial = await hasta(e => e.evento === 'message');
      assert.equal(inicial.datos.reelId, 'reel-sse');
      assert.equal(inicial.datos.paso, 'analisis');
      assert.ok(inicial.datos.medios, 'el snapshot es la vista proyectada, con medios');

      assert.equal((await pedir('POST', '/api/reels/reel-sse/avanzar', {})).status, 202);
      const agente = await hasta(e => e.evento === 'agente');
      assert.equal(typeof agente.datos.rol, 'string');
      assert.equal(typeof agente.datos.accion, 'string');
      assert.equal(typeof agente.datos.desde, 'string');
      const enParada = await hasta(e => e.evento === 'message' && esInventario(e.datos) && !e.datos.trabajo.avanzando);

      const antes = eventos.length;
      const d = await decidir('reel-sse', { tipo: 'confirmar_inventario', revision: enParada.datos.paradaPendiente.huella, persona: 'Ana' });
      assert.equal(d.status, 200, JSON.stringify(d.datos));
      const trasDecidir = await hasta(e => eventos.indexOf(e) >= antes && e.evento === 'message' && !e.datos.paradaPendiente);
      assert.equal(trasDecidir.datos.reelId, 'reel-sse');
      assert.equal((await pedir('POST', '/api/reels/reel-sse/avanzar', {})).status, 202);
      const lectura = await hasta(e => e.evento === 'message' && esLectura(e.datos) && !e.datos.trabajo.avanzando);
      assert.equal(lectura.datos.lecturaReferencia.confirmada, false);
      assert.equal(lectura.datos.lecturaReferencia.huella, (await vista('reel-sse')).lecturaReferencia.huella);
    } finally {
      control.abort();
    }
  });

  it('medios: sirve un fotograma del expediente y la referencia; rechaza ../, rutas absolutas y archivos no citados', async () => {
    const v = await vista('reel-web');
    const fotograma = await fetch(`${base}${v.medios.fotogramas[0].url}`);
    assert.equal(fotograma.status, 200);
    assert.match(fotograma.headers.get('content-type') ?? '', /image\/png/);
    await fotograma.arrayBuffer();

    const referencia = await fetch(`${base}${v.medios.referencia}`);
    assert.equal(referencia.status, 200);
    await referencia.arrayBuffer();

    for (const ruta of [
      '/api/reels/reel-web/medios/..%2Freel-409%2Fexpediente.json',
      '/api/reels/reel-web/medios/%2e%2e/%2e%2e/fotos/old-fashioned.png',
      '/api/reels/reel-web/medios/%2Fetc%2Fhosts',
      '/api/reels/reel-web/medios/expediente.json',
      '/api/reels/reel-web/medios/bitacora.jsonl',
      `/api/reels/reel-web/fuente?ruta=${encodeURIComponent('package.json')}`,
      `/api/reels/reel-web/fuente?ruta=${encodeURIComponent('/etc/hosts')}`,
      `/api/reels/reel-web/fuente?ruta=${encodeURIComponent('../' + REFERENCIA)}`,
    ]) {
      const r = await fetch(`${base}${ruta}`);
      assert.equal(r.status, 404, ruta);
      await r.arrayBuffer();
    }
  });

  it('medios: un JSON citado por el expediente (informe de críticos) no se sirve: solo imagen, vídeo y audio', async () => {
    const exp = JSON.parse(readFileSync(join(carpetaDelReel('reel-web'), 'expediente.json'), 'utf8')) as Vista;
    const informe = relative(carpetaDelReel('reel-web'), exp.comanda.informeCriticos.ruta);
    assert.match(informe, /\.json$/);
    const r = await fetch(`${base}/api/reels/reel-web/medios/${informe.split('/').map(encodeURIComponent).join('/')}`);
    assert.equal(r.status, 404);
    await r.arrayBuffer();
    const v = await vista('reel-web');
    assert.ok(Object.keys(v.medios.porRuta).every(ruta => !/\.jsonl?$/.test(ruta)), 'ninguna URL para JSON');
  });

  it('medios: una comanda que cita su propio expediente, su bitácora o archivos del proyecto fuera de diseno/ no los saca', async () => {
    const propia = carpetaDelReel('reel-citas');
    const fuera = join(RAIZ, 'plantillas', 'fotos', 'gamba-roja-de-palamos.png');
    const citas = platos.map((p, i) => ({
      ...(p as Record<string, unknown>), foto: [join(propia, 'expediente.json'), join(propia, 'bitacora.jsonl'), fuera][i],
    }));
    const creada = await pedir('POST', '/api/reels', { ...entrada('reel-citas'), platos: citas });
    assert.equal(creada.status, 201, JSON.stringify(creada.datos));
    assert.deepEqual(creada.datos.vista.medios.platos.map((p: Vista) => p.foto), [undefined, undefined, undefined]);
    for (const ruta of [
      '/api/reels/reel-citas/medios/expediente.json',
      '/api/reels/reel-citas/medios/bitacora.jsonl',
      `/api/reels/reel-citas/fuente?ruta=${encodeURIComponent(join(propia, 'expediente.json'))}`,
      `/api/reels/reel-citas/fuente?ruta=${encodeURIComponent(fuera)}`,
      `/api/reels/reel-citas/fuente?ruta=${encodeURIComponent(relative(process.cwd(), fuera))}`,
    ]) {
      const r = await fetch(`${base}${ruta}`);
      assert.equal(r.status, 404, ruta);
      await r.arrayBuffer();
    }
    // La referencia bajo diseno/ sí sale.
    const referencia = await fetch(`${base}${creada.datos.vista.medios.referencia}`);
    assert.equal(referencia.status, 200);
    await referencia.arrayBuffer();
  });
  it('mantiene el estado del avance de la misma instantánea aunque termine al preparar el GET', async () => {
    const id = 'reel-vista-en-vuelo';
    const creada = await pedir('POST', '/api/reels', entrada(id));
    assert.equal(creada.status, 201);
    const productor = estudio.reels().productor;
    const avanzarSinPausa = productor.avanzarComanda;
    const vistaSinPausa = productor.vista;
    let liberarAvance!: () => void;
    const esperarGET = new Promise<void>(resolver => { liberarAvance = resolver; });
    let enVuelo: ReturnType<typeof avanzarSinPausa> | undefined;
    productor.avanzarComanda = (reelId, opciones) => enVuelo = esperarGET.then(() => avanzarSinPausa(reelId, opciones));
    let capturada = false;
    productor.vista = async reelId => {
      const leida = await vistaSinPausa(reelId);
      if (reelId === id && !capturada) {
        capturada = true;
        liberarAvance();
        await enVuelo;
        await new Promise<void>(fin => setImmediate(fin));
      }
      return leida;
    };
    try {
      assert.equal((await pedir('POST', `/api/reels/${id}/avanzar`, { unPaso: true })).status, 202);
      const anterior = await vista(id);
      assert.equal(anterior.paso, creada.datos.vista.paso);
      assert.equal(anterior.trabajo.avanzando, true);
      const actual = await vista(id);
      assert.notEqual(actual.paso, anterior.paso);
      assert.equal(actual.trabajo.avanzando, false);
    } finally {
      liberarAvance();
      productor.avanzarComanda = avanzarSinPausa;
      productor.vista = vistaSinPausa;
    }
  });

});

describe('API web · peticiones de conciliación', () => {
  const pendiente = (id: string) => ({ id, origen: 'generacion', estado: 'pendiente', huella: 'h', peticion: { tipo: 'aclaracion', objetivo: 'o', pregunta: 'p' } });
  it('marca la petición de conciliación vigente con lo que se concilia (vídeo o fotograma)', () => {
    const video = { generacion: { solicitud: { parada: 'conciliacion', huella: 'x', objeto: { tipo: 'video', clave: 'c' } } } } as never;
    const foto = { generacion: { solicitud: { parada: 'conciliacion', huella: 'x', objeto: { tipo: 'foto', planoId: 'p' } } } } as never;
    const otra = { id: 'orquestacion:1', origen: 'orquestacion', estado: 'pendiente', huella: 'h', peticion: { tipo: 'gasto', objetivo: 'o', estimadoUsd: 1 } };
    const [conVideo, sinTocar] = proyectarPeticiones(video, [pendiente('generacion:conciliacion:abc'), otra] as never);
    assert.deepEqual((conVideo as Vista).conciliacion, { objeto: 'video' });
    assert.equal((sinTocar as Vista).conciliacion, undefined);
    assert.deepEqual((proyectarPeticiones(foto, [pendiente('generacion:conciliacion:abc')] as never)[0] as Vista).conciliacion, { objeto: 'foto' });
    // Sin conciliación vigente en la generación (o ya resuelta), nada.
    assert.equal((proyectarPeticiones({} as never, [pendiente('generacion:conciliacion:abc')] as never)[0] as Vista).conciliacion, undefined);
  });
});

describe('Estudio · cableado real del reel', () => {
  it('construye las etapas reales (Gemini, Magi, FFmpeg, entrega) sin llamar a nada', async t => {
    const carpeta = await mkdtemp(join(tmpdir(), 'estudio-reel-real-'));
    t.after(() => rm(carpeta, { recursive: true, force: true }));
    const config = configDe(carpeta, { geminiApiKey: 'clave-falsa', hfKey: 'id:secreto' } as Partial<Config>);
    const llamadas: unknown[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (...a: unknown[]) => { llamadas.push(a); throw new Error('sin red en las pruebas'); }) as typeof fetch;
    try {
      const etapas = crearEtapasRealesDelReel(config, { marcaDelLocal: async () => { throw new Error('no se usa'); } });
      for (const etapa of ['analisis', 'direccion', 'generacion', 'montaje', 'critica', 'entrega'] as const) assert.ok(etapas[etapa], etapa);
      assert.equal(typeof etapas.modelosUsd, 'number');
    } finally {
      globalThis.fetch = original;
    }
    assert.deepEqual(llamadas, []);
  });
});
