import { join } from 'node:path';
import { Router } from 'express';
import { AlmacenLocalesFicheros } from '../../adaptadores/ficheros/AlmacenLocalesFicheros.js';
import { AlmacenActivosFicheros } from '../../adaptadores/ficheros/AlmacenActivosFicheros.js';
import {
  BibliotecaDeElementos, ElementoDeReelNoDisponible, MAXIMO_REFERENCIAS_DE_ELEMENTOS, SeleccionDeElementos,
} from '../../aplicacion/reel/bibliotecaDeElementos.js';
import { IdDeActivo } from '../../dominio/activos.js';
import { ErrorHttp } from '../errores.js';
import type { Estudio } from '../estudio.js';

export function rutasDeElementosDeReel(estudio: Estudio): Router {
  const rutas = Router();
  async function biblioteca(local: string) {
    if (!IdDeActivo.safeParse(local).success) throw new ErrorHttp(400, 'DATOS_NO_VALIDOS', 'El local no es válido.');
    const { config } = estudio;
    const datos = estudio.simulado() ? config.carpetaDatosSimulado : config.carpetaDatos;
    const raiz = join(datos, 'locales');
    const locales = new AlmacenLocalesFicheros(raiz);
    if (!await locales.existe(local)) throw new ErrorHttp(404, 'LOCAL_NO_ENCONTRADO', 'El local no está disponible en este modo.');
    return new BibliotecaDeElementos(new AlmacenActivosFicheros(raiz));
  }

  rutas.get('/locales/:local/elementos', async (req, res) => {
    const elementos = await (await biblioteca(req.params.local)).listar(req.params.local);
    res.set('Cache-Control', 'no-store').json({ elementos, maximoReferencias: MAXIMO_REFERENCIAS_DE_ELEMENTOS });
  });

  rutas.post('/locales/:local/elementos/resolver', async (req, res) => {
    const seleccion = SeleccionDeElementos.safeParse(req.body);
    if (!seleccion.success) throw new ErrorHttp(400, 'DATOS_NO_VALIDOS', 'Elige de uno a tres elementos distintos.');
    try {
      const resueltos = await (await biblioteca(req.params.local)).resolver(req.params.local, seleccion.data);
      res.json({ elementos: resueltos.map(({ elemento }) => elemento) });
    } catch (error) {
      if (!(error instanceof ElementoDeReelNoDisponible)) throw error;
      throw new ErrorHttp(error.codigo === 'ELEMENTO_NO_ENCONTRADO' ? 404 : 409, error.codigo, error.message);
    }
  });
  return rutas;
}
