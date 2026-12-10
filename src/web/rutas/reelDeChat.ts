import express, { type Request } from 'express';
import { z } from 'zod';
import {
  crearProductorReelDeChatSimulado, ENLACE_DE_REEL_CHAT, referenciaDeReelChatSimulada,
} from '../../adaptadores/simulado/reel/reelDeChatSimulado.js';
import type { ServicioChat } from '../../aplicacion/chat/servicioChat.js';
import type { ProductorReelDeChat } from '../../aplicacion/productor/reelDeChat.js';
import { ErrorDeUsuario } from '../../dominio/errores.js';
import { ErrorDeComanda } from '../../dominio/reel/comanda.js';
import { AutorizacionDeReelChat, PropuestaDeReelChat, vistaDeReelChat } from '../../dominio/reel/reelDeChat.js';
import { ExpedienteOcupado } from '../../puertos/AlmacenExpedientesReel.js';
import { ErrorHttp } from '../errores.js';
import type { Estudio } from '../estudio.js';
import { claseDeSubidaDeReel, guardarSubidaDeReel } from '../subidasDeReel.js';

const EnlaceDeReferencia = z.strictObject({ url: z.string().max(2048).pipe(z.url()) });
const noEncontrado = () => new ErrorHttp(404, 'NO_ENCONTRADO', 'Ese recurso del chat no está disponible.');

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

export function rutasDeReelDeChat(estudio: Estudio, chat: ServicioChat): express.Router {
  const rutas = express.Router();
  let simulado: ProductorReelDeChat | undefined;
  const productor = () => simulado ??= crearProductorReelDeChatSimulado(estudio.config.carpetaDatosSimulado);
  rutas.use('/:id/reel', async (req, _res, next) => {
    if (!estudio.simulado()) throw noEncontrado();
    try { await chat.leer(req.params.id); } catch (error) {
      if (error instanceof ErrorDeUsuario) throw noEncontrado();
      throw error;
    }
    next();
  }, express.json({ limit: '8kb' }));

  rutas.get('/:id/reel', async (req, res) => {
    const e = await productor().leer(req.params.id);
    res.set('Cache-Control', 'no-store').json({ reel: e ? vistaDeReelChat(e) : null });
  });

  rutas.post('/:id/reel/referencia', async (req, res) => {
    const e = await productor().abrir(req.params.id, async carpeta => {
      if (req.is('application/json')) {
        const { url } = validar(EnlaceDeReferencia, req.body);
        if (url !== ENLACE_DE_REEL_CHAT) throw new ErrorHttp(422, 'REFERENCIA_INACCESIBLE', 'No se pudo abrir ese enlace de ensayo.');
        return referenciaDeReelChatSimulada(carpeta);
      }
      if (!req.is('video/mp4')) throw new ErrorHttp(400, 'SUBIDA_NO_VALIDA', 'Comparte un vídeo MP4 o un enlace de ensayo.');
      const longitud = req.get('content-length');
      const archivo = await guardarSubidaDeReel(carpeta, nombreDeAdjunto(req), req, longitud ? Number(longitud) : undefined);
      return { tipo: 'adjunto', nombre: archivo.nombre, ruta: archivo.ruta, duracionS: archivo.duracionS! };
    });
    res.status(201).json({ reel: vistaDeReelChat(e) });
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

  const errores: express.ErrorRequestHandler = (error, _req, _res, next) => {
    if (error instanceof ExpedienteOcupado) return next(new ErrorHttp(409, error.codigo, 'Hay otra operación sobre este reel. Consulta su estado.'));
    if (error instanceof ErrorDeComanda) return next(new ErrorHttp(error.codigo === 'DATOS_NO_VALIDOS' ? 400 : 409, error.codigo, error.message));
    next(error);
  };
  rutas.use(errores);
  return rutas;
}
