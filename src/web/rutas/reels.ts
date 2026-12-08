/**
 * Fase 9 · interfaz · La comanda del reel por la web, sobre el Productor de El Pase (`comandaReel.ts`) del modo activo
 * (etapas simuladas o reales, ver `contenedorReel.ts`).
 *
 *   GET  /api/reels                      lista: reelId, paso, parada pendiente, fecha
 *   POST /api/reels                      cuerpo = ComandaDeEntrada → 201 { reelId, vista } (200 si ya existía igual)
 *   GET  /api/reels/:id                  { vista }
 *   POST /api/reels/:id/avanzar          { unPaso? } → 202 { trabajo }; el progreso llega por SSE
 *   POST /api/reels/:id/decisiones       decisión discriminada por `tipo` (+ persona); el servidor pone `via: 'web'`
 *   GET  /api/reels/:id/eventos          SSE: `data: <vista>` al conectar y tras cada cambio; `event: agente`;
 *                                        `event: error` si un avance en segundo plano falla; latido cada 25 s
 *   GET  /api/reels/:id/medios/*ruta     archivos de la carpeta del reel citados por el expediente
 *   GET  /api/reels/:id/fuente?ruta=     insumos citados fuera de la carpeta, bajo diseno/ o datos (referencia, fotos,
 *                                        análisis); medios y fuentes: solo imagen, vídeo y audio
 *   GET  /api/reels/:id/entrega          { paquete, sha256, obsoleto? } del último paquete de entrega, o 404
 *
 * La «vista» es la `VistaDeComanda` del Productor más `trabajo` (avance en segundo plano), `medios` (URLs) y
 * `decidido` (lo ya aprobado, ver `decididoDeReel.ts`); la petición de conciliación lleva `conciliacion.objeto`.
 * Los errores de la comanda (`ErrorDeComanda`) son 409 con su código: REVISION_OBSOLETA, FUERA_DE_PASO,
 * TRABAJO_EN_CURSO…
 */
import { readdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { Router, type Request } from 'express';
import { z } from 'zod';
import type { DecisionDeComanda, VistaDeComanda } from '../../aplicacion/productor/comandaReel.js';
import { CambiosDePlano } from '../../aplicacion/productor/edicionDePlanoReel.js';
import type { BloqueoDeComanda } from '../../dominio/reel/produccionDeComanda.js';
import { leerPaqueteDeEntrega } from '../../aplicacion/reel/entregarReel.js';
import { RAIZ } from '../../config.js';
import { familiasDelCatalogo } from '../tipografiasDeReel.js';
import type { ReelDelModo } from '../../contenedorReel.js';
import { CambioDeMezcla, CambioDePlato, ComandaDeEntrada, ErrorDeComanda, ParadaDeComanda } from '../../dominio/reel/comanda.js';
import { Texto } from '../../dominio/reel/contratos/comun.js';
import { ReelId, type ExpedienteDeReel } from '../../dominio/reel/expediente.js';
import { EleccionDeLectura } from '../../dominio/reel/lecturaDeReferencia.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { validar } from '../../dominio/validacion.js';
import { ElementoDelInventario } from '../../dominio/brief.js';
import { huellaDelInventario } from '../../dominio/inventario.js';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';
import { decididoDelReel, proyectarPeticiones, type DecididoDelReel } from '../decididoDeReel.js';
import { describirError, ErrorHttp } from '../errores.js';
import type { Estudio } from '../estudio.js';
import { guardarSubidaDeReel } from '../subidasDeReel.js';
import { citasDelReel, mediosDelReel, resolverFuente, resolverMedio, type MediosDelReel } from '../mediosDeReel.js';

/** Avance en segundo plano de un reel (uno a la vez por reel). */
export interface TrabajoDeReel {
  avanzando: boolean;
  desde?: string;
  error?: { code: string; message: string; fecha: string };
}

export type VistaDeReelWeb = Omit<VistaDeComanda, 'peticiones'> & {
  peticiones: ReturnType<typeof proyectarPeticiones>;
  trabajo: TrabajoDeReel; medios: MediosDelReel; decidido: DecididoDelReel;
};

const CuerpoAvanzar = z.strictObject({ unPaso: z.boolean().optional() });

const Revision = z.string().trim().min(1).max(200);
const Humana = { persona: z.string().trim().min(1).max(80) };
const Conciliacion = z.union([
  z.strictObject({ trabajo: z.strictObject({ requestId: z.string().min(1), urlEstado: z.url() }) }),
  z.strictObject({ sinTrabajo: z.literal(true) }),
  z.strictObject({ regenerarFotograma: z.literal(true) }),
]);
/** Refleja `DecisionDeComanda` sin `via`: la vía la pone el servidor (una vía en el cuerpo es un 400). */
const CuerpoDecision = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.literal('confirmar_inventario'), revision: Revision, ...Humana }),
  EleccionDeLectura.extend({ tipo: z.enum(['confirmar_lectura', 'editar_lectura']), revision: Revision, ...Humana }),
  z.strictObject({ tipo: z.literal('aprobar'), parada: ParadaDeComanda, revision: Revision, conceptoId: z.string().min(1).optional(), ...Humana }),
  z.strictObject({ tipo: z.literal('rechazar'), parada: ParadaDeComanda, revision: Revision, motivo: z.string().trim().min(3).max(500), ...Humana }),
  z.strictObject({
    tipo: z.literal('resolver_peticion'), peticionId: z.string().min(1), revision: Revision, autorizar: z.boolean().optional(),
    respuesta: z.string().trim().min(1).max(2000).optional(), conciliacion: Conciliacion.optional(), ...Humana,
  }),
  z.strictObject({ tipo: z.literal('cambiar_plato'), platoId: z.string().min(1), cambios: CambioDePlato, ...Humana }),
  z.strictObject({ tipo: z.literal('editar_brief'), revision: Revision, nota: Texto, ...Humana }),
  z.strictObject({ tipo: z.literal('editar_plano'), revision: Revision, shotId: z.string().min(1), cambios: CambiosDePlano, ...Humana }),
  z.strictObject({ tipo: z.literal('cambiar_mezcla'), cambio: CambioDeMezcla, ...Humana }),
  z.strictObject({
    tipo: z.literal('resolver_reserva'), resultado: z.enum(['cobrada', 'no_cobrada']), reservaId: z.string().min(1).optional(),
    importeUsd: z.number().positive().max(1000).optional(), ...Humana,
  }),
  z.strictObject({ tipo: z.literal('mensaje'), texto: z.string().trim().min(1).max(2000), ...Humana }),
]);

const LATIDO_MS = 25_000;

/** Los errores de la comanda son conflictos con el estado vigente: 409 con su código. */
async function comoHttp<T>(tarea: () => Promise<T>): Promise<T> {
  try {
    return await tarea();
  } catch (error) {
    if (error instanceof ErrorDeComanda) throw new ErrorHttp(409, error.codigo, error.message);
    if (error instanceof ExpedienteOcupado) throw new ErrorHttp(409, 'TRABAJO_EN_CURSO', error.message);
    throw error;
  }
}

/**
 * El formulario «Nuevo reel» manda los inventarios PROPUESTOS sin `huella`: la calcula el servidor con
 * `huellaDelInventario` (el cliente no duplica el dominio). Una huella presente no se toca (y el dominio la valida).
 */
export function completarHuellasDeInventario(cuerpo: unknown): unknown {
  if (!cuerpo || typeof cuerpo !== 'object' || !Array.isArray((cuerpo as { platos?: unknown }).platos)) return cuerpo;
  const c = cuerpo as { platos: unknown[] };
  return {
    ...c,
    platos: c.platos.map((p) => {
      const inv = (p as { inventario?: Record<string, unknown> } | null)?.inventario;
      if (!inv || typeof inv !== 'object' || inv.huella !== undefined) return p;
      const elementos = z.array(ElementoDelInventario).min(1).safeParse(inv.elementos);
      return elementos.success ? { ...(p as object), inventario: { ...inv, huella: huellaDelInventario(elementos.data) } } : p;
    }),
  };
}

export function rutasDeReels(estudio: Estudio): Router {
  const rutas = Router();
  const trabajos = new Map<string, TrabajoDeReel>();
  const oyentes = new Map<string, Set<(error?: TrabajoDeReel['error']) => void>>();
  const claveDe = (modo: ReelDelModo, reelId: string) => `${modo.carpetaDatos}::${reelId}`;
  const trabajoDe = (modo: ReelDelModo, reelId: string): TrabajoDeReel => trabajos.get(claveDe(modo, reelId)) ?? { avanzando: false };
  const notificar = (clave: string, error?: TrabajoDeReel['error']) => {
    for (const fn of oyentes.get(clave) ?? []) fn(error);
  };
  /** Raíces de las que puede salir un insumo citado fuera de la carpeta del reel. */
  // `diseno/` (referencias del repositorio) y las carpetas de datos (sus subidas incluidas): nunca el resto del proyecto.
  const raicesDeFuentes = () => [join(RAIZ, 'diseno'), estudio.config.carpetaDatos, estudio.config.carpetaDatosSimulado];

  /** El reel del modo activo; 404 si el id no es válido, no hay expediente o no lleva comanda. */
  async function reelDe(req: Request): Promise<{ modo: ReelDelModo; reelId: string; exp: ExpedienteDeReel }> {
    const reelId = String(req.params.id);
    const modo = estudio.reels();
    const exp = ReelId.safeParse(reelId).success ? await modo.almacen.leer(reelId).catch(() => undefined) : undefined;
    if (!exp?.comanda) throw new ErrorHttp(404, 'NO_ENCONTRADO', `No existe el reel ${reelId}.`);
    return { modo, reelId, exp };
  }

  async function proyectar(
    modo: ReelDelModo, reelId: string, vista?: VistaDeComanda, trabajo = trabajoDe(modo, reelId),
  ): Promise<VistaDeReelWeb> {
    const v = vista ?? await modo.productor.vista(reelId);
    const exp = await modo.almacen.leer(reelId);
    const citas = await citasDelReel(modo.carpetaDatos, exp, raicesDeFuentes());
    return {
      ...v, peticiones: proyectarPeticiones(exp, v.peticiones), trabajo,
      medios: mediosDelReel(exp, v, citas), decidido: decididoDelReel(exp),
    };
  }

  // ------------------------------------------------------------------------------------------------- Comandas

  // Familias del catálogo tipográfico para el selector del encargo por planos (antes de `/:id`).
  rutas.get('/tipografias', async (_req, res) => {
    res.json({ familias: await familiasDelCatalogo(join(RAIZ, 'recursos', 'tipografias')) });
  });

  rutas.get('/', async (_req, res) => {
    const modo = estudio.reels();
    const carpeta = resolve(modo.carpetaDatos, 'reels');
    const entradas = await readdir(carpeta, { withFileTypes: true }).catch(() => []);
    const reels = [];
    for (const d of entradas) {
      if (!d.isDirectory() || !ReelId.safeParse(d.name).success) continue;
      const exp = await modo.almacen.leer(d.name).catch(() => undefined);
      if (!exp?.comanda) continue;
      const v = await modo.productor.vista(d.name);
      const fecha = (await stat(join(carpeta, d.name, 'expediente.json'))).mtime.toISOString();
      reels.push({
        reelId: d.name, paso: v.paso, local: exp.comanda.entrada.local, fecha, avanzando: trabajoDe(modo, d.name).avanzando,
        paradaPendiente: v.paradaPendiente
          ? { parada: v.paradaPendiente.parada, ...(isFase(v.paradaPendiente.contenido) ? { fase: v.paradaPendiente.contenido.fase } : {}) }
          : null,
        ...(v.bloqueo ? { bloqueo: resumenDeBloqueo(v.bloqueo, v.paso) } : {}),
      });
    }
    reels.sort((a, b) => b.fecha.localeCompare(a.fecha));
    res.json({ reels, simulado: modo.simulado });
  });

  // Subida del formulario «Nuevo reel» (vídeo de referencia, fotos, audio): el cuerpo crudo va a disco a trozos.
  rutas.post('/subidas', async (req, res) => {
    const nombre = decodeURIComponent(req.get('x-nombre-archivo') ?? '');
    if (!nombre) throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', 'Falta el nombre del archivo (cabecera X-Nombre-Archivo).');
    const longitud = req.get('content-length');
    const subida = await guardarSubidaDeReel(join(estudio.reels().carpetaDatos, 'subidas-reel'), nombre, req, longitud ? Number(longitud) : undefined);
    res.status(201).json({ subida });
  });

  rutas.post('/', async (req, res) => {
    const entrada = validar(ComandaDeEntrada, completarHuellasDeInventario(req.body), 'La comanda del reel no es válida.');
    const modo = estudio.reels();
    const existia = Boolean(await modo.almacen.leer(entrada.reelId).catch(() => undefined));
    const vista = await comoHttp(() => modo.productor.crearComanda(entrada));
    res.status(existia ? 200 : 201).json({ reelId: entrada.reelId, vista: await proyectar(modo, entrada.reelId, vista) });
  });

  rutas.get('/:id', async (req, res) => {
    const { modo, reelId } = await reelDe(req);
    res.json({ vista: await proyectar(modo, reelId) });
  });

  rutas.post('/:id/avanzar', async (req, res) => {
    const { modo, reelId } = await reelDe(req);
    const { unPaso } = validar(CuerpoAvanzar, req.body ?? {}, 'El avance no es válido.');
    const clave = claveDe(modo, reelId);
    if (trabajos.get(clave)?.avanzando) throw new ErrorHttp(409, 'TRABAJO_EN_CURSO', `El reel ${reelId} ya está avanzando.`);
    const trabajo: TrabajoDeReel = { avanzando: true, desde: new Date().toISOString() };
    trabajos.set(clave, trabajo);
    notificar(clave);
    void modo.productor.avanzarComanda(reelId, unPaso ? { maxEtapas: 1 } : {}).then(
      () => {
        trabajos.set(clave, { avanzando: false });
        notificar(clave);
      },
      (error: unknown) => {
        const { code, message } = error instanceof ErrorDeComanda
          ? { code: error.codigo, message: error.message }
          : error instanceof ExpedienteOcupado ? { code: 'TRABAJO_EN_CURSO', message: error.message } : describirError(error).error;
        const fallo = { code, message, fecha: new Date().toISOString() };
        trabajos.set(clave, { avanzando: false, error: fallo });
        notificar(clave, fallo);
      },
    );
    res.status(202).json({ trabajo });
  });

  rutas.post('/:id/decisiones', async (req, res) => {
    const { modo, reelId } = await reelDe(req);
    const cuerpo = validar(CuerpoDecision, req.body, 'La decisión no es válida.');
    const decision = { ...cuerpo, via: 'web' } as DecisionDeComanda;
    const vista = await comoHttp(() => modo.productor.decidir(reelId, decision));
    res.json({ vista: await proyectar(modo, reelId, vista) });
  });

  // ------------------------------------------------------------------------------------------------- En vivo

  rutas.get('/:id/eventos', async (req, res) => {
    const { modo, reelId } = await reelDe(req);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    let cerrado = false;
    // En orden: cada instantánea se proyecta (lee el expediente) antes de escribir la siguiente.
    let cola = Promise.resolve();
    const enCola = (escribir: () => Promise<string | undefined>) => {
      cola = cola.then(async () => {
        const texto = await escribir();
        if (!cerrado && texto) res.write(texto);
      }).catch(() => undefined);
    };
    const instantanea = (vista?: VistaDeComanda) => {
      // La proyección espera al disco. Conserva el estado del avance al poner la vista en la cola.
      const trabajo = trabajoDe(modo, reelId);
      enCola(async () => `data: ${JSON.stringify(await proyectar(modo, reelId, vista, trabajo))}\n\n`);
    };
    const evento = (nombre: string, datos: unknown) => enCola(async () => `event: ${nombre}\ndata: ${JSON.stringify(datos)}\n\n`);

    instantanea();
    const dejar = modo.productor.alEvento(e => {
      if (e.reelId !== reelId) return;
      if (e.tipo === 'comanda') instantanea(e.vista);
      else evento('agente', { rol: e.rol, accion: e.accion, desde: e.desde, ...(e.zona ? { zona: e.zona } : {}), estado: e.estado });
    });
    const clave = claveDe(modo, reelId);
    const alTrabajo = (error?: TrabajoDeReel['error']) => {
      if (error) evento('error', error);
      instantanea();
    };
    oyentes.set(clave, (oyentes.get(clave) ?? new Set()).add(alTrabajo));
    const latido = setInterval(() => res.write(': latido\n\n'), LATIDO_MS);
    req.on('close', () => {
      cerrado = true;
      clearInterval(latido);
      dejar();
      oyentes.get(clave)?.delete(alTrabajo);
    });
  });

  // ------------------------------------------------------------------------------------------------- Medios

  rutas.get('/:id/medios/*ruta', async (req, res) => {
    const { modo, exp } = await reelDe(req);
    const ruta = await resolverMedio(await citasDelReel(modo.carpetaDatos, exp, raicesDeFuentes()), ([] as string[]).concat(req.params.ruta ?? []));
    if (!ruta) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'Ese medio no es de este reel.');
    res.sendFile(ruta, { dotfiles: 'allow', headers: { 'Cache-Control': 'no-cache' } });
  });

  rutas.get('/:id/fuente', async (req, res) => {
    const { modo, exp } = await reelDe(req);
    const pedida = typeof req.query.ruta === 'string' ? req.query.ruta : '';
    const ruta = pedida && await resolverFuente(await citasDelReel(modo.carpetaDatos, exp, raicesDeFuentes()), pedida);
    if (!ruta) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'Ese archivo no es de este reel.');
    res.sendFile(ruta, { dotfiles: 'allow', headers: { 'Cache-Control': 'no-cache' } });
  });

  rutas.get('/:id/entrega', async (req, res) => {
    const { exp } = await reelDe(req);
    const entrega = exp.comanda?.entrega;
    const paquete = entrega && await leerPaqueteDeEntrega(resolve(entrega.ruta)).catch(() => undefined);
    if (!entrega || !paquete) throw new ErrorHttp(404, 'NO_ENCONTRADO', 'Este reel aún no tiene paquete de entrega.');
    res.json({ paquete, sha256: entrega.sha256, ...(entrega.obsoleto ? { obsoleto: entrega.obsoleto } : {}) });
  });

  return rutas;
}

/**
 * SOCI-60 · Bloqueo en la lista de reels: motivo corto y saneado (el texto completo está en la vista del reel), paso y, si procede, el del control.
 * Se quitan las rutas absolutas (el motivo puede traer el `error.message` de un agente) y se corta por grafemas, sin partir un emoji.
 */
const MOTIVO_CORTO = 160;
const RUTA_ABSOLUTA = /(?:[A-Za-z]:\\[^\s"'<>|,;)]+|\/(?:[^\s"'<>|/]+\/)+[^\s"'<>|/]*|~\/[^\s"'<>|,;)]+)/g;
export function motivoCorto(motivo: string): string {
  const limpio = motivo.replace(RUTA_ABSOLUTA, '…').replace(/\s+/g, ' ').trim();
  const grafemas = [...new Intl.Segmenter('es', { granularity: 'grapheme' }).segment(limpio)].map(g => g.segment);
  return grafemas.length > MOTIVO_CORTO ? `${grafemas.slice(0, MOTIVO_CORTO - 1).join('').trimEnd()}…` : limpio;
}
export function resumenDeBloqueo(b: BloqueoDeComanda, paso: string) {
  return {
    motivo: motivoCorto(b.motivo), paso, ...(b.parada ? { parada: b.parada } : {}), ...(b.reintentable ? { reintentable: true as const } : {}),
    ...(b.control ? { control: { motivo: b.control.motivo, detalle: motivoCorto(b.control.detalle) } } : {}),
  };
}

const isFase = (contenido: unknown): contenido is { fase: string } =>
  typeof contenido === 'object' && contenido !== null && typeof (contenido as { fase?: unknown }).fase === 'string';
