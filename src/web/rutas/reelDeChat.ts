import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import express, { type Request } from 'express';
import { z } from 'zod';
import {
  crearProductorReelDeChatSimulado, ENLACE_DE_REEL_CHAT, referenciaDeReelChatSimulada,
} from '../../adaptadores/simulado/reel/reelDeChatSimulado.js';
import { descargarMp4Directo, ReferenciaDemasiadoGrande } from '../../adaptadores/video/descargarReferencia.js';
import type { ServicioChat } from '../../aplicacion/chat/servicioChat.js';
import type { PilotoHappyWanDeReelChat } from '../../aplicacion/productor/presupuestoReelChat.js';
import { ErrorDeFotogramaDeReferencia, PilotoDeReelChatNoDisponible, type ProductorReelDeChat } from '../../aplicacion/productor/reelDeChat.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { ErrorDeComanda } from '../../dominio/reel/comanda.js';
import { AutorizacionDeReelChat, ErrorDePresupuestoReelChat, PropuestaDeReelChat, vistaDeReelChat } from '../../dominio/reel/reelDeChat.js';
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

export function rutasDeReelDeChat(
  estudio: Estudio, chat: ServicioChat, descargar = descargarMp4Directo,
  crear?: (carpeta: string) => ProductorReelDeChat,
  piloto?: PilotoHappyWanDeReelChat,
): express.Router {
  const rutas = express.Router();
  let simulado: ProductorReelDeChat | undefined;
  const productor = () => simulado ??= (crear
    ? crear(estudio.config.carpetaDatosSimulado)
    : crearProductorReelDeChatSimulado(estudio.config.carpetaDatosSimulado, { topeUsd: estudio.config.happyWanTopeUsd, piloto }));
  rutas.use('/:id/reel', async (req, _res, next) => {
    if (!estudio.simulado()) throw noEncontrado();
    try { await chat.leer(req.params.id); } catch (error) {
      if (error instanceof ErrorDeUsuario) throw noEncontrado();
      throw error;
    }
    next();
  }, express.json({ limit: '8kb' }));

  rutas.get('/:id/reel', async (req, res) => {
    const e = await productor().leerParaVista(req.params.id);
    res.set('Cache-Control', 'no-store').json({ reel: e ? vistaDeReelChat(e) : null, ...(piloto && { capacidades: { happyWanHttp: true } }) });
  });

  rutas.post('/:id/reel/referencia', async (req, res) => {
    if (req.query.piloto !== undefined && (req.query.piloto !== 'happy-wan' || req.query.presupuesto !== 'etapas')) {
      throw new ErrorHttp(400, 'DATOS_NO_VALIDOS', 'El piloto necesita el presupuesto por etapas.');
    }
    const solicitarPiloto = req.query.piloto === 'happy-wan';
    if (solicitarPiloto && !piloto) throw new PilotoDeReelChatNoDisponible();
    const cancelacion = new AbortController();
    const cancelar = () => cancelacion.abort();
    res.once('close', cancelar);
    if (res.destroyed) cancelar();
    let archivoAdquirido: string | undefined;
    try {
      const e = await productor().abrir(req.params.id, async carpeta => {
        if (req.is('application/json')) {
          const { url, permisoUso } = validar(EnlaceDeReferencia, req.body);
          if (url === ENLACE_DE_REEL_CHAT) return referenciaDeReelChatSimulada(carpeta);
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
      }, cancelacion.signal, req.query.presupuesto === 'etapas', solicitarPiloto);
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
    const e = await productor().aprobar(req.params.id, validar(PropuestaDeReelChat, req.body));
    res.json({ reel: vistaDeReelChat(e) });
  });

  rutas.post('/:id/reel/autorizar', async (req, res) => {
    const e = await productor().autorizar(req.params.id, validar(AutorizacionDeReelChat, req.body));
    res.status(e.estado === 'generando' ? 202 : 200).json({ reel: vistaDeReelChat(e) });
  });

  rutas.post('/:id/reel/reanudar', async (req, res) => {
    validar(z.strictObject({}), req.body ?? {});
    const e = await productor().reanudar(req.params.id);
    res.status(e.estado === 'generando' ? 202 : 200).json({ reel: vistaDeReelChat(e) });
  });

  rutas.get('/:id/reel/entrega', async (req, res) => {
    const ruta = await productor().entrega(req.params.id);
    if (!ruta) throw noEncontrado();
    res.sendFile(ruta, { dotfiles: 'allow', headers: { 'Cache-Control': 'private, no-store' } });
  });

  const errores: express.ErrorRequestHandler = (error, _req, res, next) => {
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
