import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import express, { type Response, type Request } from 'express';
import { z } from 'zod';
import {
  crearProductorReelDeChatSimulado, ENLACE_DE_REEL_CHAT, referenciaDeReelChatSimulada,
} from '../../adaptadores/simulado/reel/reelDeChatSimulado.js';
import { AlmacenLocalesFicheros } from '../../adaptadores/ficheros/AlmacenLocalesFicheros.js';
import { AltaDeGuiaAutomatica, crearPreparacionAutomaticaReel, MAXIMO_PREPARACION_AUTOMATICA_USD, type PreparacionAutomaticaReel } from '../../adaptadores/guia3d/preparacionAutomaticaReel.js';
import { AltaDeGuiaDelLocal, FotogramaDelLocalInvalido, guiasDelLocal } from '../../adaptadores/guia3d/guiaDelLocal.js';
import { descargarMp4Directo, ReferenciaDemasiadoGrande } from '../../adaptadores/video/descargarReferencia.js';
import type { ServicioChat } from '../../aplicacion/chat/servicioChat.js';
import type { PilotoHappyWanDeReelChat } from '../../aplicacion/productor/presupuestoReelChat.js';
import { ErrorDeFotogramaDeReferencia, LocalDeReelObsoleto, PilotoDeReelChatNoDisponible, ProductorReelDeChat } from '../../aplicacion/productor/reelDeChat.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { ErrorDeComanda } from '../../dominio/reel/comanda.js';
import { AutorizacionDeReelChat, ErrorDePresupuestoReelChat, GuiaLocalDeReelChat, PropuestaDeReelChat, vistaDeReelChat } from '../../dominio/reel/reelDeChat.js';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';
import { describirError, ErrorHttp } from '../errores.js';
import type { Estudio } from '../estudio.js';
import { claseDeSubidaDeReel, guardarSubidaDeReel } from '../subidasDeReel.js';

const EnlaceDeReferencia = z.strictObject({ url: z.string().max(2048).pipe(z.url()), permisoUso: z.boolean().optional() });
const noEncontrado = () => new ErrorHttp(404, 'NO_ENCONTRADO', 'Ese recurso del chat no está disponible.');
const enlaceInaccesible = () => new ErrorHttp(422, 'REFERENCIA_INACCESIBLE', 'No se pudo abrir el enlace autorizado. Puedes adjuntar un MP4.');

function validar<T>(esquema: z.ZodType<T>, datos: unknown): T {
  const validacion = esquema.safeParse(datos);
  if (!validacion.success) throw new ErrorHttp(400, 'DATOS_NO_VALIDOS', 'Revisa los datos de la solicitud del reel.');
  return validacion.data;
}

function nombreDeAdjunto(req: Request): string {
  let nombre = '';
  try { nombre = decodeURIComponent(req.get('x-nombre-archivo') ?? ''); } catch { /* Cabecera inválida. */ }
  if (!nombre || nombre.length > 200 || /[/\\\p{Cc}]/u.test(nombre) || claseDeSubidaDeReel(nombre) !== 'video') {
    throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', 'Adjunta un vídeo MP4 con un nombre de archivo válido.');
  }
  return nombre;
}

export interface PilotosDeReelDeChat {
  real?: PilotoHappyWanDeReelChat;
  motivoReal?: string;
  automatico?: PreparacionAutomaticaReel;
  simulado?: PilotoHappyWanDeReelChat;
}

export function rutasDeReelDeChat(
  estudio: Estudio, chat: ServicioChat, descargar = descargarMp4Directo,
  crear?: (carpeta: string) => ProductorReelDeChat,
  pilotos: PilotosDeReelDeChat = {},
): express.Router {
  const rutas = express.Router();
  const automatico = pilotos.real && (pilotos.automatico ?? crearPreparacionAutomaticaReel(estudio.config));
  const guias = guiasDelLocal(estudio.config.carpetaDatos);
  const localesReales = new AlmacenLocalesFicheros(join(estudio.config.carpetaDatos, 'locales'));
  const localVigente = async (id: string, local: string) => {
    if (!(await localesReales.existe(local))) return false;
    const conversacion = await chat.leer(id).catch(error => {
      if (error instanceof ErrorDeUsuario) return undefined;
      throw error;
    });
    if (!conversacion) return false;
    const confirmado = conversacion.hechos?.local ?? conversacion.encargoCampana?.local;
    return !confirmado || confirmado === local;
  };
  const errorLocal = () => new ErrorHttp(409, 'LOCAL_REEL_NO_DISPONIBLE',
    'El local de este reel ya no coincide con el chat o no está registrado. Abre otro chat para el local correcto.');
  const existente = new Map<'simulado' | 'real', ProductorReelDeChat>();
  const productor = (res: Response) => {
    const modo: 'simulado' | 'real' = res.locals.modoReelChat;
    let instancia = existente.get(modo);
    if (!instancia) {
      const carpeta = modo === 'simulado' ? estudio.config.carpetaDatosSimulado : estudio.config.carpetaDatos;
      const real = modo === 'real' ? pilotos.real : undefined;
      instancia = crear?.(carpeta) ?? (real
        ? new ProductorReelDeChat(join(carpeta, 'reel-chat'), real.video, real, real, localVigente,
          automatico && { maximoUsd: MAXIMO_PREPARACION_AUTOMATICA_USD, preparar: automatico.preparar })
        : crearProductorReelDeChatSimulado(carpeta, { topeUsd: estudio.config.happyWanTopeUsd, piloto: pilotos.simulado }));
      existente.set(modo, instancia);
    }
    return instancia;
  };
  rutas.use('/:id/reel', async (req, res, next) => {
    const modo = estudio.simulado() ? 'simulado' : 'real';
    try {
      await chat.leer(req.params.id);
    } catch (error) {
      if (error instanceof ErrorDeUsuario) throw noEncontrado();
      throw error;
    }
    if (modo === 'real' && !pilotos.real) {
      if ((req.method === 'GET' || req.method === 'HEAD') && req.path === '/') {
        const motivo = pilotos.motivoReal ?? 'el servidor arrancó sin el piloto real habilitado.';
        res.set('Cache-Control', 'no-store').json({
          reel: null,
          capacidades: { happyWanHttp: false, motivoHappyWan: `Happy Wan no está disponible: ${motivo} Revisa el .env del servidor y reinicia con npm run estudio.` },
        });
        return;
      }
      throw noEncontrado();
    }
    res.locals.modoReelChat = modo;
    if (modo === 'real') {
      const reel = await productor(res).leer(req.params.id);
      if (reel?.guiaLocal && !(await localVigente(req.params.id, reel.guiaLocal.local))) {
        if ((req.method === 'GET' || req.method === 'HEAD') && req.path !== '/') throw noEncontrado();
        throw errorLocal();
      }
    }
    next();
  });

  rutas.post('/:id/reel/guia-local', (req, res, next) => {
    if (res.locals.modoReelChat !== 'real') throw noEncontrado();
    next();
  }, express.json({ limit: '13mb' }), async (req, res) => {
    const alta = validar(AltaDeGuiaDelLocal, req.body);
    if (!(await localVigente(req.params.id, alta.local))) throw errorLocal();
    if (await productor(res).leer(req.params.id)) throw new ErrorHttp(409, 'YA_HAY_REEL', 'Abre otro chat para preparar una nueva guía.');
    try {
      res.status(201).json({ guia: await guias.guardar(req.params.id, alta) });
    } catch (error) {
      if (error instanceof FotogramaDelLocalInvalido) throw new ErrorHttp(422, 'FOTOGRAMA_INVALIDO', error.message);
      throw error;
    }
  });

  rutas.post('/:id/reel/guia-automatica', express.json({ limit: '13mb' }), async (req, res) => {
    if (res.locals.modoReelChat !== 'real' || !automatico) throw noEncontrado();
    const alta = validar(AltaDeGuiaAutomatica, req.body);
    if (!(await localVigente(req.params.id, alta.local))) throw errorLocal();
    if (await productor(res).leer(req.params.id)) throw new ErrorHttp(409, 'YA_HAY_REEL', 'Abre otro chat para preparar un nuevo reel.');
    try {
      res.status(201).json({ guia: await automatico.guardar(req.params.id, alta) });
    } catch (error) {
      if (error instanceof FotogramaDelLocalInvalido) throw new ErrorHttp(422, 'FOTOGRAMA_INVALIDO', error.message);
      throw error;
    }
  });

  rutas.use('/:id/reel', express.json({ limit: '8kb' }));

  rutas.get('/:id/reel', async (req, res) => {
    const e = await productor(res).leerParaVista(req.params.id);
    const piloto = res.locals.modoReelChat === 'real' ? pilotos.real : pilotos.simulado;
    res.set('Cache-Control', 'no-store').json({ reel: e ? vistaDeReelChat(e) : null, ...(piloto && { capacidades: { happyWanHttp: true, ...(res.locals.modoReelChat === 'real' && automatico && { guiaAutomatica: true }) } }) });
  });

  rutas.post('/:id/reel/referencia', async (req, res) => {
    if (req.query.piloto !== undefined && (req.query.piloto !== 'happy-wan' || req.query.presupuesto !== 'etapas')) {
      throw new ErrorHttp(400, 'DATOS_NO_VALIDOS', 'El piloto necesita el presupuesto por etapas.');
    }
    const solicitarPiloto = req.query.piloto === 'happy-wan';
    if (solicitarPiloto ? !(res.locals.modoReelChat === 'real' ? pilotos.real : pilotos.simulado)
      : res.locals.modoReelChat === 'real') throw new PilotoDeReelChatNoDisponible();
    const real = res.locals.modoReelChat === 'real';
    let guia;
    if (real) {
      const origen = GuiaLocalDeReelChat.safeParse({ local: req.query.local, revision: req.query.guia });
      if (!origen.success) throw new ErrorHttp(400, 'GUIA_LOCAL_REQUERIDA', 'Elige el local y carga su guía 3D antes de compartir la referencia.');
      if (!(await localVigente(req.params.id, origen.data.local))) throw errorLocal();
      if (req.query.modoGuia === 'automatica') {
        if (!(await automatico?.leer(req.params.id, origen.data))) {
          throw new ErrorHttp(409, 'FOTOS_LOCAL_NO_DISPONIBLES', 'Carga las fotos de los platos de este local en esta conversación.');
        }
        guia = { origen: origen.data, automatica: true as const, idea: 'Analizar la referencia y preparar tres encuadres con las fotos del local.' };
      } else {
        const preparada = await guias.leer(req.params.id, origen.data);
        if (!preparada) throw new ErrorHttp(409, 'GUIA_LOCAL_NO_DISPONIBLE', 'Carga la guía 3D de este local en esta conversación.');
        guia = { origen: origen.data, idea: preparada.m.idea };
      }
    }
    const cancelacion = new AbortController();
    const cancelar = () => cancelacion.abort();
    res.once('close', cancelar);
    if (res.destroyed) cancelar();
    let archivoAdquirido: string | undefined;
    try {
      const e = await productor(res).abrir(req.params.id, async carpeta => {
        if (req.is('application/json')) {
          const { url, permisoUso } = validar(EnlaceDeReferencia, req.body);
          if (url === ENLACE_DE_REEL_CHAT) {
            if (real) throw new ErrorHttp(422, 'REFERENCIA_DE_PRUEBA', 'Adjunta tu MP4 o comparte un enlace autorizado al material real.');
            return referenciaDeReelChatSimulada(carpeta);
          }
          if (permisoUso !== true) {
            throw new ErrorHttp(400, 'PERMISO_REFERENCIA_REQUERIDO', 'Confirma que tienes permiso para usar el vídeo de referencia.');
          }
          const permisoEnlace = { origen: new URL(url).origin, confirmadoEn: new Date().toISOString() };
          const ruta = join(carpeta, `${randomUUID()}.mp4`);
          try {
            const metadata = await descargar({
              url, rutaSalida: ruta, origenes: estudio.config.reelChatOrigenesMp4 ?? [], signal: cancelacion.signal,
            });
            archivoAdquirido = ruta;
            return { tipo: 'enlace', nombre: 'Referencia MP4', ruta, duracionS: metadata.duracionSegundos, permisoEnlace };
          } catch (error) {
            if (error instanceof ReferenciaDemasiadoGrande) {
              throw new ErrorHttp(413, 'REFERENCIA_DEMASIADO_GRANDE', 'El vídeo supera 256 MiB.');
            }
            throw enlaceInaccesible();
          }
        }
        if (!req.is('video/mp4')) throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', 'Comparte un vídeo MP4 o un enlace MP4 autorizado.');
        const longitud = req.get('content-length');
        const archivo = await guardarSubidaDeReel(carpeta, nombreDeAdjunto(req), req, longitud ? Number(longitud) : undefined);
        archivoAdquirido = archivo.ruta;
        return { tipo: 'adjunto', nombre: archivo.nombre, ruta: archivo.ruta, duracionS: archivo.duracionS! };
      }, cancelacion.signal, req.query.presupuesto === 'etapas', solicitarPiloto, guia);
      archivoAdquirido = undefined;
      if (!res.destroyed) res.status(201).json({ reel: vistaDeReelChat(e) });
    } catch (error) {
      if (!cancelacion.signal.aborted) throw error;
    } finally {
      res.off('close', cancelar);
      if (archivoAdquirido) await rm(archivoAdquirido, { force: true });
    }
  });

  rutas.post('/:id/reel/propuesta', async (req, res) => {
    const e = await productor(res).aprobar(req.params.id, validar(PropuestaDeReelChat, req.body));
    res.json({ reel: vistaDeReelChat(e) });
  });

  rutas.post('/:id/reel/autorizar', async (req, res) => {
    const e = await productor(res).autorizar(req.params.id, validar(AutorizacionDeReelChat, req.body));
    res.status(e.estado === 'generando' ? 202 : 200).json({ reel: vistaDeReelChat(e) });
  });

  rutas.post('/:id/reel/reanudar', async (req, res) => {
    validar(z.strictObject({}), req.body ?? {});
    const e = await productor(res).reanudar(req.params.id);
    res.status(e.estado === 'generando' ? 202 : 200).json({ reel: vistaDeReelChat(e) });
  });

  rutas.get('/:id/reel/guia/:sha256', async (req, res) => {
    const real = res.locals.modoReelChat === 'real';
    if (!(real ? pilotos.real : pilotos.simulado)) throw noEncontrado();
    const bytes = await productor(res).fotogramaDeGuia(req.params.id, req.params.sha256, real);
    if (!bytes) throw noEncontrado();
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }).type('png').send(bytes);
  });

  rutas.get('/:id/reel/entrega', async (req, res) => {
    const ruta = await productor(res).entrega(req.params.id);
    if (!ruta) throw noEncontrado();
    res.sendFile(ruta, { dotfiles: 'allow', headers: { 'Cache-Control': 'private, no-store' } });
  });

  const errores: express.ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof LocalDeReelObsoleto) return next(errorLocal());
    if (error instanceof ErrorDePresupuestoReelChat) {
      const { status, error: cuerpo } = describirError(new ErrorHttp(error.codigo === 'AUTORIZACION_INSUFICIENTE' ? 400 : 409, error.codigo, error.message));
      res.status(status).json({ error: cuerpo, reel: vistaDeReelChat(error.reel) });
      return;
    }
    if (error instanceof PilotoDeReelChatNoDisponible) return next(new ErrorHttp(409, 'PILOTO_NO_DISPONIBLE', error.message));
    if (error instanceof ExpedienteOcupado) return next(new ErrorHttp(409, error.codigo, 'Hay otra operación sobre este reel. Consulta su estado.'));
    if (error instanceof ErrorDeFotogramaDeReferencia && error.tipoDeReferencia === 'enlace') return next(enlaceInaccesible());
    if (error instanceof ErrorDeComanda) return next(new ErrorHttp(error.codigo === 'DATOS_NO_VALIDOS' ? 400 : 409, error.codigo, error.message));
    next(error);
  };
  rutas.use(errores);
  return rutas;
}
