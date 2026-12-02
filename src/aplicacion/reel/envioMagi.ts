/**
 * Ciclo de un envío Magi dentro del Productor: cotizado → enviando → remoto → descargable → verificado | rechazado | fallido.
 * Reglas del contrato con Higgsfield:
 *   - cola: una generación activa por cuenta (ColaMagi), el turno se libera solo tras guardar un estado terminal;
 *   - persistencia previa: «enviando» se guarda antes del POST y el ID remoto antes de la primera consulta;
 *   - timeout seguro: si el envío no responde, se recupera por la clave o se pide conciliación; nunca se reenvía a ciegas;
 *     si la consulta no responde, se vuelve a consultar el mismo ID en el siguiente avance.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ElementoComparable } from '../../dominio/inventario.js';
import type { ShotContract } from '../../dominio/reel/contratos/plano.js';
import type { GeneracionDeReel, RegistroMagi } from '../../dominio/reel/generacion.js';
import type { SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { ColaMagi } from '../../puertos/ColaMagi.js';
import type { DetectorManos } from '../../puertos/DetectorManos.js';
import { EnvioRechazado, type GeneradorVideo } from '../../puertos/GeneradorVideo.js';
import type { RevisorVisual } from '../../puertos/RevisorVisual.js';
import type { AnalisisBruto, EntradaAnalisisBruto } from '../../adaptadores/video/analizarBrutoMagi.js';
import { huella, identidadDeArchivo } from './prepararGeneracion.js';
import { revisarImagenReel } from './revisionDeSalidaReel.js';
import { FPS_MULTITOMA, recortarMultitoma, type TomaMagi } from '../../dominio/reel/multitoma.js';
import { detectarCortes } from '../../adaptadores/video/herramientasReel.js';
import { ejecutarFFmpeg, sondearVideo } from '../../adaptadores/video/procesosVideo.js';

export type AnalizadorBruto = (entrada: EntradaAnalisisBruto) => Promise<Pick<AnalisisBruto, 'direccion' | 'fotogramas'>>;

export interface ContextoEnvio {
  reelId: string;
  gen: GeneracionDeReel;
  sesion: SesionDeExpedienteReel;
  carpeta: string;
  guardar(): Promise<void>;
  video: GeneradorVideo;
  cola: ColaMagi;
  revisor: RevisorVisual;
  analizar: AnalizadorBruto;
  detectorManos?: DetectorManos;
}

export interface PlanoDelEnvio {
  contrato: ShotContract;
  elementos: readonly ElementoComparable[];
  elementoQueSale?: string;
  /** Fotograma aprobado del que parte el vídeo: frente de la revisión de las muestras. */
  fotogramaAprobado: string;
}

const TERMINALES = new Set<RegistroMagi['estado']>(['verificado', 'rechazado', 'fallido']);
const carpetaSegura = (texto: string) => texto.replace(/[^a-zA-Z0-9_.-]/g, '_');

/** 'espera' si hay que volver más tarde (turno ocupado, trabajo en curso, respuesta perdida o conciliación pendiente). */
export async function procesarEnvioMagi(
  c: ContextoEnvio, registro: RegistroMagi, plano: PlanoDelEnvio, secuencia?: readonly (TomaMagi & PlanoDelEnvio)[],
): Promise<'espera' | 'fin'> {
  if (TERMINALES.has(registro.estado)) return 'fin';
  const turno = { cuentaId: registro.cuentaId, reelId: c.reelId, clave: registro.clave };
  if (!(await c.cola.reservar(turno))) return 'espera';
  const terminar = async (estado: RegistroMagi['estado'], motivo?: string) => {
    registro.estado = estado;
    if (motivo) registro.motivo = motivo;
    await c.guardar();
    await c.cola.liberar(turno);
    return 'fin' as const;
  };

  if (registro.estado === 'cotizado') {
    registro.estado = 'enviando';
    await c.guardar();
    try {
      registro.trabajo = await c.video.enviar({ ...registro.parametros, estimadoMaximoUsd: registro.gasto.estimadoUsd }, registro.clave);
      registro.estado = 'remoto';
      await c.guardar();
      c.sesion.registrar({ tipo: 'magi_enviado', clave: registro.clave, requestId: registro.trabajo.requestId } as { tipo: string });
    } catch (error) {
      if (error instanceof EnvioRechazado) {
        registro.gasto.debitadoUsd = 0;
        return terminar('fallido', `Envío rechazado sin cargo: ${error.message}`);
      }
      if (!(await recuperar(c, registro))) return 'espera';
    }
  } else if (registro.estado === 'enviando' && !(await recuperar(c, registro))) {
    return 'espera';
  }

  if (registro.estado === 'remoto') {
    const estado = await c.video.consultar(registro.trabajo!).catch(() => undefined);
    if (!estado || estado.estado === 'pendiente') return 'espera';
    if (estado.debitadoUsd !== undefined) registro.gasto.debitadoUsd = estado.debitadoUsd;
    if (estado.estado === 'fallido') {
      if (estado.reembolsadoUsd !== undefined) registro.gasto.reembolsadoUsd = estado.reembolsadoUsd;
      c.sesion.registrar({ tipo: 'magi_fallido', clave: registro.clave, ...registro.gasto } as { tipo: string });
      const conciliar = estado.debitadoUsd === undefined ? ' Débito y reembolso sin informar: concilia en Higgsfield.' : '';
      return terminar('fallido', estado.motivo + conciliar);
    }
    registro.urlVideo = estado.urlVideo;
    registro.estado = 'descargable';
    await c.guardar();
    c.sesion.registrar({ tipo: 'magi_completado', clave: registro.clave, ...registro.gasto } as { tipo: string });
  }

  // descargable: se baja, se guarda con huella y se analiza antes de liberar el turno.
  const carpeta = join(c.carpeta, 'brutos', `${registro.clase}-${carpetaSegura(registro.planoId)}-${registro.clave.slice(0, 12)}`);
  if (!registro.bruto) {
    const bytes = await c.video.descargar(registro.urlVideo!).catch(() => undefined);
    if (!bytes) return 'espera';
    await mkdir(join(carpeta, 'muestras'), { recursive: true });
    const original = join(carpeta, 'bruto.mp4');
    await writeFile(original, bytes);
    const ruta = secuencia ? join(carpeta, 'bruto-25fps.mp4') : original;
    if (secuencia) {
      await ejecutarFFmpeg(original, ['-map', '0:v:0', '-vf', `setpts=PTS-STARTPTS,fps=${FPS_MULTITOMA}`,
        '-an', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-y', ruta]);
    }
    registro.bruto = await identidadDeArchivo(ruta);
    await c.guardar();
  }
  const ruta = registro.bruto.ruta;
  if (secuencia) {
    if (!registro.recortes) {
      const { duracionVideo } = await sondearVideo(ruta);
      const { cortes } = await detectarCortes({ rutaVideo: ruta, umbral: 0.18 });
      try {
        registro.recortes = recortarMultitoma(secuencia,
          cortes.map(corte => Math.round(corte.tiempoSegundos * FPS_MULTITOMA)), Math.round(duracionVideo * FPS_MULTITOMA));
      } catch (error) {
        return terminar('rechazado', (error as Error).message);
      }
      await c.guardar();
    }
    for (const [indice, recorte] of registro.recortes.entries()) {
      const toma = secuencia[indice]!;
      if (!recorte.revision) {
        const muestras = join(carpeta, 'muestras', String(indice + 1));
        await mkdir(muestras, { recursive: true });
        const analisis = await c.analizar({
          archivo: ruta, carpetaFotogramas: muestras, contrato: toma.contrato, duracionSegundos: toma.frames / FPS_MULTITOMA,
          ventana: { inicio: recorte.desde / FPS_MULTITOMA, fin: recorte.hasta / FPS_MULTITOMA },
        });
        if (!analisis.direccion.aprobada) return terminar('rechazado', `${toma.planoId}: ${analisis.direccion.motivo}`);
        recorte.revision = await revisarImagenReel(c.revisor, {
          real: toma.fotogramaAprobado, generada: analisis.fotogramas.contacto,
        }, toma.elementos, { detectorManos: c.detectorManos });
        await c.guardar();
      }
      const encuadre = recorte.revision.respuestas.toma;
      if (recorte.revision.final === 'DESCARTA' || !encuadre?.mismoLado || !encuadre.mismaDistancia || !encuadre.mismoPuntoDeVista) {
        return terminar('rechazado', `${toma.planoId}: el plano medido no coincide con la referencia o el inventario aprobado.`);
      }
    }
    registro.revision = { direccion: { aprobada: true, motivo: `${registro.recortes.length} tomas comprobadas en sus intervalos medidos.` } };
    return terminar('verificado');
  }

  const analisis = await c.analizar({
    archivo: ruta, carpetaFotogramas: join(carpeta, 'muestras'), contrato: plano.contrato, duracionSegundos: registro.parametros.duracion,
  });
  if (!analisis.direccion.aprobada) {
    registro.revision = { direccion: analisis.direccion };
    return terminar('rechazado', `Dirección de salida: ${analisis.direccion.motivo}`);
  }
  const muestras = {} as NonNullable<NonNullable<RegistroMagi['revision']>['muestras']>;
  for (const nombre of ['inicio', 'contacto', 'salida'] as const) {
    const imagen = analisis.fotogramas[nombre];
    const revision = await revisarImagenReel(c.revisor, { real: plano.fotogramaAprobado, generada: imagen }, plano.elementos, {
      detectorManos: c.detectorManos,
      ...(nombre === 'salida' && plano.contrato.movimientoSujeto.salidaCompleta && plano.elementoQueSale ? { ausente: plano.elementoQueSale } : {}),
    });
    muestras[nombre] = { ...(await identidadDeArchivo(imagen)), revision };
  }
  registro.revision = { direccion: analisis.direccion, muestras };
  const descartes = Object.entries(muestras).filter(([, m]) => m.revision.final === 'DESCARTA');
  if (descartes.length) {
    return terminar('rechazado', descartes.map(([nombre, m]) => `${nombre}: ${m.revision.motivos.join('; ')}`).join(' · '));
  }
  return terminar('verificado');
}

/** Tras un envío sin respuesta: busca el trabajo por su clave si el proveedor puede; si no, pide conciliación humana. */
async function recuperar(c: ContextoEnvio, registro: RegistroMagi): Promise<boolean> {
  const trabajo = c.video.recuperar ? await c.video.recuperar(registro.clave).catch(() => undefined) : undefined;
  if (trabajo) {
    registro.trabajo = trabajo;
    registro.estado = 'remoto';
    await c.guardar();
    c.sesion.registrar({ tipo: 'magi_recuperado', clave: registro.clave, requestId: trabajo.requestId } as { tipo: string });
    return true;
  }
  c.gen.solicitud = {
    parada: 'conciliacion', huella: huella(['conciliacion', registro.clave]), objeto: { tipo: 'video', clave: registro.clave },
    peticion: {
      tipo: 'aclaracion', objetivo: `Conciliar el envío Magi sin respuesta de ${registro.planoId} (${registro.clase}).`,
      pregunta: `El envío no devolvió ID. Busca en Higgsfield un trabajo con Idempotency-Key ${registro.clave}: `
        + 'indica su request_id y status_url, o confirma que no existe. No se reenvía hasta entonces.',
    },
  };
  await c.guardar();
  return false;
}
