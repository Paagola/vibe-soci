/**
 * Fase 6 · El Productor de la generación de un reel: fotogramas Nano Banana Pro (GeneradorFoto, API de Gemini)
 * y vídeo Magi 2 (GeneradorVideo, API HTTP de Higgsfield). Avanza por paradas humanas tipadas con
 * PeticionAlProductor (Fase 5) y aprobadas por huella:
 *   (a) fotogramas generados (revision_creativa, incluye la cotización del control),
 *   (b) control de 4 s del plano de mayor riesgo (revision_creativa),
 *   (c) gasto de la tanda completa antes de lanzarla (gasto).
 * Todo el estado vive en el expediente; cada avance se puede repetir sin duplicar cargos.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { ViaDeConfirmacion } from '../../dominio/brief.js';
import { ErrorDeComanda, MENSAJE_SIN_VIA } from '../../dominio/reel/comanda.js';
import { Texto } from '../../dominio/reel/contratos/comun.js';
import { gastoMagiUsd, GeneracionDeReel, magiSinAcceso, RegistroMagi, videosDeMontaje, type ParadaGeneracion } from '../../dominio/reel/generacion.js';
import { MODELO_HAPPY_WAN } from '../../dominio/reel/modelosDeVideo.js';
import { SEGUNDOS_MULTITOMA } from '../../dominio/reel/multitoma.js';
import { MENSAJE_HUELLA_OBSOLETA } from '../../dominio/reel/tableroDeActivos.js';
import type { AlmacenExpedientesReel, SesionDeExpedienteReel } from '../../puertos/AlmacenExpedientesReel.js';
import type { ColaMagi } from '../../puertos/ColaMagi.js';
import type { DetectorManos } from '../../puertos/DetectorManos.js';
import type { GeneradorFoto } from '../../puertos/Foto.js';
import { PeticionVideo, type GeneradorVideo, type TrabajoVideo } from '../../puertos/GeneradorVideo.js';
import type { RevisorVisual } from '../../puertos/RevisorVisual.js';
import { analizarBrutoMagi } from '../../adaptadores/video/analizarBrutoMagi.js';
import { procesarEnvioMagi, type AnalizadorBruto, type ContextoEnvio } from './envioMagi.js';
import { huella, identidadDeArchivo, prepararGeneracion, type EntradaGeneracionReel, type PlanoParaGenerar } from './prepararGeneracion.js';
import { revisarImagenReel } from './revisionDeSalidaReel.js';
import type { Via } from '../post/ganchos.js';

export type { EntradaGeneracionReel } from './prepararGeneracion.js';

export interface OpcionesProductorGeneracion {
  almacen: AlmacenExpedientesReel;
  foto: GeneradorFoto;
  revisor: RevisorVisual;
  video: GeneradorVideo;
  colaMagi: ColaMagi;
  carpetaDatos: string;
  /** GEMINI_FACTURACION=si. Sin ella no se generan imágenes con datos reales de cliente. */
  facturacionGemini: boolean;
  analizarBruto?: AnalizadorBruto;
  detectorManos?: DetectorManos;
  ahora?: () => Date;
}

export type Conciliacion = { trabajo: TrabajoVideo } | { sinTrabajo: true } | { regenerarFotograma: true };

type Preparada = Awaited<ReturnType<typeof prepararGeneracion>>;

/** Estados de un Magi enviado y aún sin resultado terminal: no se pueden descartar sin perder el cargo ni el turno. */
const EN_CURSO = new Set<RegistroMagi['estado']>(['enviando', 'remoto', 'descargable']);

/** Lo que produce un fotograma Nano: todo el plano preparado salvo su vídeo (contrato, prompt, referencias con SHA-256, foto real, elementos y banda). */
export function huellaDeEntradaFoto(plano: PlanoParaGenerar): string {
  const { magi: _magi, ...entrada } = plano;
  return huella(['fotograma', entrada]);
}
interface Contexto extends ContextoEnvio { prep: Preparada; privacidad: string }

export class ProductorGeneracionReel {
  constructor(private readonly o: OpcionesProductorGeneracion) {}

  private ahora(): Date { return this.o.ahora?.() ?? new Date(); }

  /** El generador de vídeo que no es Magi 2 declara su perfil: la entrada lo lleva si no lo traía. */
  private conPerfil(entrada: EntradaGeneracionReel): EntradaGeneracionReel {
    return entrada.perfilVideo || !this.o.video.perfil ? entrada : { ...entrada, perfilVideo: this.o.video.perfil };
  }

  async avanzar(entrada: EntradaGeneracionReel): Promise<GeneracionDeReel> {
    const prep = await prepararGeneracion(this.conPerfil(entrada));
    return this.o.almacen.conExpediente(entrada.plan.reelId, async sesion => {
      const c = await this.contexto(sesion, prep);
      const sinAcceso = c.gen.videos.find(magiSinAcceso);
      if (c.gen.estado === 'bloqueado' && sinAcceso) await this.pedirAccesoMagi(c, sinAcceso);
      if (c.gen.estado === 'bloqueado' && !c.gen.videos.length && prep.montajeCompacto
        && c.gen.motivo?.startsWith('Fotogramas descartados por la comprobación de salida:')) {
        await this.recuperarInsertos(c);
      }
      if (c.gen.estado === 'en_proceso' && !c.gen.solicitud) await this.seguir(c);
      return c.gen;
    });
  }

  /**
   * Aprueba la parada vigente si la huella es la que se presentó y la decide una persona por una vía humana
   * (web o terminal); cualquier otra vía o huella se rechaza.
   */
  async aprobar(reelId: string, huellaAprobada: string, persona: string, via: Via): Promise<GeneracionDeReel> {
    const viaHumana = ViaDeConfirmacion.safeParse(via);
    if (!viaHumana.success) throw new ErrorDeComanda('SIN_VIA', MENSAJE_SIN_VIA);
    return this.o.almacen.conExpediente(reelId, async sesion => {
      const expediente = await sesion.leer();
      const gen = expediente.generacion;
      const solicitud = gen?.solicitud;
      if (!gen || !solicitud || solicitud.parada === 'conciliacion') {
        throw new ErrorDeComanda('FUERA_DE_PASO', 'La huella no corresponde a la solicitud vigente de generación.');
      }
      if (solicitud.huella !== huellaAprobada) throw new ErrorDeComanda('REVISION_OBSOLETA', MENSAJE_HUELLA_OBSOLETA);
      gen.aprobaciones.push({
        parada: solicitud.parada, huella: huellaAprobada, persona: Texto.parse(persona), fecha: this.ahora().toISOString(), via: viaHumana.data,
        ...(solicitud.peticion.tipo === 'gasto' ? { estimadoUsd: solicitud.peticion.estimadoUsd } : {}),
      });
      gen.solicitud = undefined;
      await sesion.guardar({ ...expediente, generacion: GeneracionDeReel.parse(gen) });
      sesion.registrar({
        tipo: 'aprobacion_generacion', quien: 'usuario', registro: 'CONFIRMACION',
        parada: solicitud.parada, huella: huellaAprobada, persona, via: viaHumana.data,
      } as { tipo: string });
      return gen;
    });
  }

  /** Resuelve una respuesta perdida con lo que la persona comprobó en el proveedor. */
  async conciliar(reelId: string, huellaVigente: string, resolucion: Conciliacion, persona: string): Promise<GeneracionDeReel> {
    return this.o.almacen.conExpediente(reelId, async sesion => {
      const expediente = await sesion.leer();
      const gen = expediente.generacion;
      const solicitud = gen?.solicitud;
      if (!gen || solicitud?.parada !== 'conciliacion' || solicitud.huella !== huellaVigente || !solicitud.objeto) {
        throw new Error('La huella no corresponde a la conciliación vigente.');
      }
      const objeto = solicitud.objeto;
      if (objeto.tipo === 'foto') {
        if (!('regenerarFotograma' in resolucion)) throw new Error('Un fotograma perdido solo se concilia autorizando regenerarlo.');
        gen.fotoEnCurso = undefined;
      } else {
        const registro = gen.videos.find(v => v.clave === objeto.clave);
        if (!registro || 'regenerarFotograma' in resolucion) throw new Error('La conciliación de vídeo indica un trabajo o su ausencia.');
        if (magiSinAcceso(registro)) {
          if (!('sinTrabajo' in resolucion)) throw new Error('El proveedor confirmó que no se creó un trabajo. Habilita Magi 2 antes de reintentar.');
          gen.descartados ??= { fotogramas: [], videos: [] };
          gen.descartados.videos.push(RegistroMagi.parse(registro));
          registro.gasto.debitadoUsd = undefined;
          registro.motivo = undefined;
        }
        if ('trabajo' in resolucion) Object.assign(registro, { trabajo: resolucion.trabajo, estado: 'remoto' });
        else registro.estado = 'cotizado';
      }
      gen.solicitud = undefined;
      await sesion.guardar({ ...expediente, generacion: GeneracionDeReel.parse(gen) });
      sesion.registrar({ tipo: 'conciliacion_generacion', objeto, resolucion, persona } as { tipo: string });
      return gen;
    });
  }

  /** Solo la tanda verificada y completa llega al montaje. */
  async brutosParaMontaje(reelId: string) {
    const gen = (await this.o.almacen.leer(reelId)).generacion;
    const tanda = videosDeMontaje(gen?.videos ?? []);
    if (gen?.estado !== 'completo' || tanda.some(v => v.estado !== 'verificado' || !v.bruto)) {
      throw new Error(`La generación de ${reelId} no está completa y verificada: queda bloqueada para montaje.`);
    }
    return tanda.map(v => ({ planoId: v.planoId, bruto: v.bruto!, revision: v.revision!, gasto: v.gasto, ...(v.recortes ? { recortes: v.recortes } : {}) }));
  }

  private async contexto(sesion: SesionDeExpedienteReel, prep: Preparada): Promise<Contexto> {
    let expediente = await sesion.leer();
    const { reelId } = expediente;
    if (expediente.revisionHash !== prep.revisionHash) {
      throw new Error('El plan de dirección no corresponde a la revisión vigente del expediente.');
    }
    const gen = expediente.generacion ?? GeneracionDeReel.parse({
      revisionHash: expediente.revisionHash, huellaPlan: prep.huellaPlan, estado: 'en_proceso', fotogramas: [], videos: [], aprobaciones: [],
    });
    const c: Contexto = {
      reelId, gen, sesion, prep, privacidad: expediente.privacidad,
      carpeta: resolve(this.o.carpetaDatos, 'reels', reelId, 'generacion'),
      guardar: async () => {
        expediente = { ...expediente, generacion: GeneracionDeReel.parse(gen) };
        await sesion.guardar(expediente);
      },
      video: this.o.video, cola: this.o.colaMagi, revisor: this.o.revisor,
      analizar: this.o.analizarBruto ?? analizarBrutoMagi, detectorManos: this.o.detectorManos,
    };
    if (gen.huellaPlan !== prep.huellaPlan) await this.reiniciar(c);
    return c;
  }

  /**
   * Reinicio selectivo tras un cambio de plan (p. ej. de plato): se conservan los fotogramas cuya huella de entrada
   * no cambió y los vídeos cuya clave de idempotencia sigue siendo la misma (mismos fotogramas y parámetros); se
   * descartan solo los del plano cambiado. Las aprobaciones y la solicitud se vacían: son por huella.
   * Nunca se descarta un Magi en curso (cobrado y con el turno de la cuenta reservado).
   */
  private async reiniciar(c: Contexto): Promise<void> {
    const { gen, prep } = c;
    const anterior = gen.huellaPlan;
    const entradas = new Map(prep.planos.map(p => [p.planoId, huellaDeEntradaFoto(p)]));
    const fotogramas = gen.fotogramas.filter(f => f.huellaEntrada !== undefined && entradas.get(f.planoId) === f.huellaEntrada);
    const anteriores = gen.fotogramas;
    const fotogramasDescartados = anteriores.filter(f => !fotogramas.includes(f));
    gen.revisionHash = prep.revisionHash;
    gen.fotogramas = fotogramas;
    const vigente = (v: RegistroMagi) => {
      const plano = v.clase === 'control' ? prep.mayorRiesgo : prep.videos.find(p => p.planoId === v.planoId);
      if (!plano?.magi || plano.planoId !== v.planoId || v.cuentaId !== this.o.video.cuentaId) return false;
      try { return this.clave(c, plano, v.clase, this.peticion(c, plano, v.clase)) === v.clave; } catch { return false; }
    };
    const videos = gen.videos.filter(vigente);
    const descartados = gen.videos.filter(v => !videos.includes(v));
    const enCurso = descartados.filter(v => EN_CURSO.has(v.estado));
    if (enCurso.length) {
      throw new ErrorDeComanda('MAGI_EN_CURSO', 'El plan de dirección cambió con Magi en curso para '
        + enCurso.map(v => `${v.clase} de ${v.planoId}`).join(', ')
        + ': termina o concilia ese envío con el plan anterior antes de cambiar sus planos.');
    }
    gen.videos = videos;
    // Lo descartado pasa al historial con su gasto: lo cobrado sigue contando en el registro de gasto.
    const historial = gen.descartados ?? { fotogramas: [], videos: [] };
    gen.descartados = {
      fotogramas: [...historial.fotogramas, ...fotogramasDescartados],
      videos: [...historial.videos, ...descartados],
    };
    gen.aprobaciones = [];
    gen.solicitud = undefined;
    gen.estado = 'en_proceso';
    gen.motivo = undefined;
    gen.huellaPlan = prep.huellaPlan;
    await c.guardar();
    c.sesion.registrar({
      tipo: 'generacion_reiniciada', quien: 'productor', registro: 'DECISION',
      motivo: 'El plan de dirección cambió: se regeneran solo los planos cambiados y se vacían las aprobaciones de generación.',
      huellaAnterior: anterior, huellaPlan: prep.huellaPlan,
      conservados: { fotogramas: fotogramas.map(f => f.planoId), videos: videos.map(v => `${v.clase}:${v.planoId}`) },
      descartados: {
        fotogramas: fotogramasDescartados.map(f => ({ planoId: f.planoId, costeUsd: f.costeUsd })),
        videos: descartados.map(v => ({ clase: v.clase, planoId: v.planoId, estado: v.estado, gasto: v.gasto })),
      },
    } as { tipo: string });
  }

  private aprobada(c: Contexto, parada: ParadaGeneracion): boolean {
    return c.gen.aprobaciones.some(a => a.parada === parada);
  }

  private async bloquear(c: Contexto, motivo: string): Promise<void> {
    c.gen.estado = 'bloqueado';
    c.gen.motivo = motivo;
    await c.guardar();
  }

  private async seguir(c: Contexto): Promise<void> {
    if (!this.aprobada(c, 'fotogramas')) return this.fotogramas(c);
    if (c.prep.videos.length) {
      if (!this.aprobada(c, 'control')) return this.control(c);
      if (!this.aprobada(c, 'tanda')) return this.pedirTanda(c);
      for (const registro of c.gen.videos.filter(v => v.clase === 'tanda')) {
        if (await this.procesarMagi(c, registro) === 'espera') return;
        if (magiSinAcceso(registro)) return this.pedirAccesoMagi(c, registro);
        if (registro.estado !== 'verificado') {
          return this.bloquear(c, `La tanda se detiene: ${registro.planoId} quedó ${registro.estado}. ${registro.motivo ?? ''}`.trim());
        }
      }
    }
    c.gen.estado = 'completo';
    await c.guardar();
  }

  private async fotogramas(c: Contexto): Promise<void> {
    if (c.privacidad === 'real_cliente' && !this.o.facturacionGemini) {
      return this.bloquear(c, 'Datos reales de cliente: la generación de imagen exige GEMINI_FACTURACION=si.');
    }
    if (c.gen.fotoEnCurso) {
      c.gen.solicitud = {
        parada: 'conciliacion', huella: huella(['conciliacion-foto', c.gen.huellaPlan, c.gen.fotoEnCurso]),
        objeto: { tipo: 'foto', planoId: c.gen.fotoEnCurso },
        peticion: {
          tipo: 'aclaracion', objetivo: `Conciliar el fotograma ${c.gen.fotoEnCurso}, enviado a Gemini sin respuesta guardada.`,
          pregunta: 'Gemini no tiene clave de idempotencia y el envío pudo cobrar. ¿Autorizas regenerarlo (nuevo cargo)?',
        },
      };
      return c.guardar();
    }
    for (const plano of c.prep.planos) {
      if (c.gen.fotogramas.some(f => f.planoId === plano.planoId)) continue;
      await this.generarFotograma(c, plano);
    }
    await this.recuperarInsertos(c);
    const descartes = c.gen.fotogramas.filter(f => f.revision.final === 'DESCARTA');
    if (descartes.length) {
      return this.bloquear(c, 'Fotogramas descartados por la comprobación de salida: '
        + descartes.map(f => `${f.planoId} (${f.revision.motivos.join('; ')})`).join(' · '));
    }
    const riesgo = c.prep.mayorRiesgo;
    // Un control conservado en un reinicio selectivo ya está cobrado: no se vuelve a cotizar.
    const conservado = c.gen.videos.find(v => v.clase === 'control' && v.estado !== 'cotizado');
    const control = riesgo.magi && !conservado ? await this.o.video.estimar(this.peticion(c, riesgo, 'control')) : 0;
    const dudosos = c.gen.fotogramas.filter(f => f.revision.final === 'REVISAR').length;
    c.gen.solicitud = {
      parada: 'fotogramas',
      huella: huella(['fotogramas', c.gen.huellaPlan, c.gen.fotogramas.map(f => [f.planoId, f.normalizado.sha256, f.revision.final]), control]),
      peticion: {
        tipo: 'revision_creativa', artefactoRef: `${c.reelId}/fotogramas`,
        objetivo: `Aprueba ${c.gen.fotogramas.length} fotogramas (${dudosos} para revisar)`
          + (!riesgo.magi ? '.'
            : conservado ? `; el ${this.controlDicho()} de ${riesgo.planoId} ya ${conservado.estado} y conservado, sin cargo nuevo.`
            : ` y lanzar el ${this.controlDicho()} de ${riesgo.planoId}, cotizado en ${control} USD.`),
      },
    };
    await c.guardar();
  }

  /** Si solo falla un inserto fijo, presenta la fotografía original reencuadrada para revisión humana. */
  private async recuperarInsertos(c: Contexto): Promise<void> {
    if (!c.prep.montajeCompacto || c.gen.fotoEnCurso || c.gen.videos.length) return;
    for (const [i, f] of c.gen.fotogramas.entries()) {
      if (f.revision.final !== 'DESCARTA') continue;
      const plano = c.prep.planos.find(p => p.planoId === f.planoId);
      if (!plano || plano.contrato.medio !== 'foto') continue;
      const detalle = /macro|detalle/i.test(plano.contrato.camera.size);
      const fotosDelPlato = plano.referencias.filter(({ papel }) => papel !== 'estilo');
      const fuentes = (detalle ? [plano.real] : fotosDelPlato).filter(({ ruta }, indice, todas) =>
        todas.findIndex(fuente => fuente.ruta === ruta) === indice).slice(0, 2);
      const anchoFoto = Math.round(plano.ancho * 0.9);
      const altoFoto = Math.floor(plano.alto * (fuentes.length === 2 ? 0.34 : 0.54));
      const capas = await Promise.all(fuentes.map(async (fuente, indice) => ({
        input: await sharp(fuente.ruta).rotate().resize(anchoFoto, altoFoto, { fit: 'contain', background: '#161412' }).png().toBuffer(),
        left: Math.floor((plano.ancho - anchoFoto) / 2),
        top: Math.round(plano.alto * (fuentes.length === 2 ? 0.17 + indice * 0.36 : 0.29)),
      })));
      const carpetaPlano = plano.planoId.replace(/[^a-zA-Z0-9_.-]/g, '_');
      const ruta = join(c.carpeta, 'fotogramas', carpetaPlano, 'inserto-documental.png');
      await sharp({ create: { width: plano.ancho, height: plano.alto, channels: 3, background: '#161412' } }).composite(capas).png().toFile(ruta);
      const evidencia = await identidadDeArchivo(ruta);
      c.gen.descartados ??= { fotogramas: [], videos: [] };
      c.gen.descartados.fotogramas.push(f);
      c.gen.fotogramas[i] = {
        planoId: plano.planoId, original: evidencia, normalizado: { ...evidencia, ancho: plano.ancho, alto: plano.alto },
        modelo: 'composicion-documental', costeUsd: 0, fuentesDocumentales: fuentes.map(({ ruta, sha256 }) => ({ ruta, sha256 })),
        huellaEntrada: huellaDeEntradaFoto(plano),
        revision: {
          fecha: this.ahora().toISOString(), revisor: 'Revisión humana pendiente', frente: plano.real.ruta, lista: f.revision.lista,
          elementos: 'REVISAR', toma: 'SIN_COMPROBAR', final: 'REVISAR',
          motivos: ['Inserto compuesto con fotografías originales. Revisa encuadre, continuidad y visibilidad del plato.'],
          respuestas: { checklist: { elementos: [], seguro: false, anatomia: [], anadidos: [], textoNuevo: [], cambiados: [], copiadoDeReferencia: [] } },
        },
      };
      c.gen.estado = 'en_proceso';
      c.gen.motivo = undefined;
      await c.guardar();
      c.sesion.registrar({ tipo: 'inserto_documental', planoId: plano.planoId, costeUsd: 0 } as { tipo: string });
    }
  }

  private async generarFotograma(c: Contexto, plano: PlanoParaGenerar): Promise<void> {
    const marcar = async () => { c.gen.fotoEnCurso = plano.planoId; await c.guardar(); };
    // Si el adaptador reserva al enviar, el marcador se pone justo antes del envío; si no, antes de llamarlo.
    if (!this.o.foto.reservaEnEnvio) await marcar();
    const foto = await this.o.foto.generar({
      id: `${c.reelId}/${plano.planoId}`, prompt: plano.promptFoto, aspectRatio: plano.aspecto, tamano: '2K',
      referencias: plano.referencias.map(r => ({ ruta: r.ruta, etiqueta: r.etiqueta, papel: r.papel })),
      reel: { reelId: c.reelId, planoId: plano.planoId },
      ...(this.o.foto.reservaEnEnvio ? { antesDeEnviar: marcar } : {}),
    });
    const carpeta = join(c.carpeta, 'fotogramas', plano.planoId.replace(/[^a-zA-Z0-9_.-]/g, '_'));
    await mkdir(carpeta, { recursive: true });
    const formato = (await sharp(foto.bytes).metadata()).format;
    const original = join(carpeta, `original.${formato === 'jpeg' ? 'jpg' : formato ?? 'png'}`);
    await writeFile(original, foto.bytes);
    const normalizado = join(carpeta, `normalizado-${plano.ancho}x${plano.alto}.png`);
    await sharp(foto.bytes).resize(plano.ancho, plano.alto, { fit: 'cover', position: 'centre' }).png().toFile(normalizado);
    const revision = await revisarImagenReel(this.o.revisor, { real: plano.real.ruta, generada: normalizado }, plano.elementos, {
      exigirOtraToma: plano.exigirOtraToma, detectorManos: this.o.detectorManos, ahora: this.ahora(),
    });
    c.gen.fotogramas.push({
      planoId: plano.planoId, original: await identidadDeArchivo(original),
      normalizado: { ...(await identidadDeArchivo(normalizado)), ancho: plano.ancho, alto: plano.alto },
      modelo: foto.modelo, costeUsd: foto.costeUsd, revision, prompt: plano.promptFoto, huellaEntrada: huellaDeEntradaFoto(plano),
    });
    c.gen.fotoEnCurso = undefined;
    await c.guardar();
    c.sesion.registrar({ tipo: 'fotograma_generado', planoId: plano.planoId, costeUsd: foto.costeUsd } as { tipo: string });
  }

  private async control(c: Contexto): Promise<void> {
    const riesgo = c.prep.mayorRiesgo;
    let registro = c.gen.videos.find(v => v.clase === 'control');
    if (!registro) {
      registro = await this.cotizar(c, riesgo, 'control');
      c.gen.videos.push(registro);
      await c.guardar();
    }
    if (await this.procesarMagi(c, registro) === 'espera') return;
    if (magiSinAcceso(registro)) return this.pedirAccesoMagi(c, registro);
    if (registro.estado !== 'verificado') {
      return this.bloquear(c, `El ${this.controlDicho()} de ${riesgo.planoId} quedó ${registro.estado}: ${registro.motivo ?? 'sin detalle'}`);
    }
    c.gen.solicitud = {
      parada: 'control',
      huella: huella(['control', c.gen.huellaPlan, registro.clave, registro.bruto?.sha256, registro.revision,
        ...(registro.recortes ? [registro.recortes.map(({ planoId, desde, hasta }) => [planoId, desde, hasta])] : [])]),
      peticion: {
        tipo: 'revision_creativa', artefactoRef: `${c.reelId}/control/${riesgo.planoId}`,
        objetivo: `Revisa el ${this.controlDicho()} de ${riesgo.planoId} (${registro.revision?.direccion.motivo ?? ''}).`,
      },
    };
    await c.guardar();
  }

  private async pedirAccesoMagi(c: Contexto, registro: RegistroMagi): Promise<void> {
    const intentos = c.gen.descartados?.videos.filter(v => v.clave === registro.clave && magiSinAcceso(v)).length ?? 0;
    c.gen.estado = 'en_proceso';
    c.gen.motivo = undefined;
    c.gen.solicitud = {
      parada: 'conciliacion',
      huella: huella(['acceso-magi', registro.clave, intentos]),
      objeto: { tipo: 'video', clave: registro.clave },
      peticion: {
        tipo: 'aclaracion',
        objetivo: 'La cuenta de Higgsfield no tiene acceso a Magi 2 por API. El proveedor rechazó la operación antes de crear un trabajo o cobrar.',
        pregunta: 'Cuando tengas acceso a Magi 2 por API, confirma que no existe un trabajo en el proveedor para reintentar esta misma toma.',
      },
    };
    await c.guardar();
  }

  private async pedirTanda(c: Contexto): Promise<void> {
    const cubiertos = new Set(videosDeMontaje(c.gen.videos).map(v => v.planoId));
    for (const plano of c.prep.videos) {
      if (cubiertos.has(plano.planoId)) continue;
      c.gen.videos.push(await this.cotizar(c, plano, 'tanda'));
    }
    const tanda = c.gen.videos.filter(v => v.clase === 'tanda');
    // Gasto nuevo: solo lo que falta por enviar. Lo conservado de un reinicio selectivo ya está cobrado.
    const nuevos = tanda.filter(v => v.estado === 'cotizado');
    const total = Number(nuevos.reduce((suma, v) => suma + v.gasto.estimadoUsd, 0).toFixed(4));
    const conservados = tanda.filter(v => v.estado !== 'cotizado');
    const cobrado = Number(gastoMagiUsd(conservados).toFixed(4));
    c.gen.solicitud = {
      parada: 'tanda',
      huella: huella(['tanda', c.gen.huellaPlan, tanda.map(v => [v.clave, v.gasto.estimadoUsd])]),
      peticion: {
        tipo: 'gasto', estimadoUsd: total,
        objetivo: `Lanza la tanda Magi de ${nuevos.length} ${nuevos.length === 1 ? 'plano nuevo' : 'planos nuevos'}`
          + ` (${nuevos.reduce((s, v) => s + v.parametros.duracion, 0)} s pedidos).`
          + (conservados.length ? ` Se conservan ${conservados.length} de la tanda anterior, ${cobrado} USD ya cobrados.` : ''),
      },
    };
    await c.guardar();
  }

  /** El control tal como se lo dice la parada a la persona: el modelo y la duración reales («control Happy Wan de 3 s», «control Magi de 4 s»). */
  private controlDicho(): string {
    const perfil = this.o.video.perfil;
    return `control ${perfil?.modelo === 'happy-wan' ? 'Happy Wan' : 'Magi'} de ${perfil?.duracionControlS ?? 4} s`;
  }

  private peticion(c: Contexto, plano: PlanoParaGenerar, clase: RegistroMagi['clase']): PeticionVideo {
    const magi = plano.magi!;
    const secuencia = c.prep.secuencias.get(plano.planoId);
    const ids = secuencia?.tomas.map(t => t.planoId) ?? magi.fotogramas;
    const fotogramas = ids.map(id => {
      const aprobado = c.gen.fotogramas.find(f => f.planoId === id);
      if (!aprobado) throw new Error(`Falta el fotograma aprobado ${id} para el vídeo de ${plano.planoId}.`);
      return { ruta: aprobado.normalizado.ruta, sha256: aprobado.normalizado.sha256, etiqueta: id };
    });
    const perfil = this.o.video.perfil;
    return PeticionVideo.parse({
      ...(perfil ? { modelo: perfil.modelo } : {}),
      aspecto: plano.aspecto, resolucion: perfil?.resolucion ?? '1080p', fotogramas,
      ...(secuencia
        ? { modo: 'reference-to-video', audio: false, duracion: SEGUNDOS_MULTITOMA, prompt: secuencia.prompt }
        : {
          // Happy Wan no tiene fotograma inicial: siempre reference-to-video.
          modo: perfil ? 'reference-to-video' : magi.modo, audio: magi.audio,
          duracion: clase === 'control' ? (perfil?.duracionControlS ?? 4) : magi.duracion, prompt: clase === 'control' ? c.prep.promptControl : magi.prompt,
        }),
    });
  }

  private async cotizar(c: Contexto, plano: PlanoParaGenerar, clase: RegistroMagi['clase']): Promise<RegistroMagi> {
    const parametros = this.peticion(c, plano, clase);
    const estimadoUsd = await this.o.video.estimar(parametros);
    const clave = this.clave(c, plano, clase, parametros);
    c.sesion.registrar({ tipo: 'magi_estimado', clave, planoId: plano.planoId, clase, estimadoUsd } as { tipo: string });
    return RegistroMagi.parse({
      clave, planoId: plano.planoId, clase, cuentaId: this.o.video.cuentaId, modelo: parametros.modelo === 'happy-wan' ? MODELO_HAPPY_WAN : `sand/magi-2/${parametros.modo}`,
      parametros, estado: 'cotizado', gasto: { estimadoUsd },
    });
  }

  /** Clave de idempotencia Magi: encargo, revisión, cuenta, plano, clase y parámetros (con el SHA-256 de cada fotograma). */
  private clave(c: Contexto, plano: PlanoParaGenerar, clase: RegistroMagi['clase'], parametros: PeticionVideo): string {
    const tomas = c.prep.secuencias.get(plano.planoId)?.tomas;
    return huella({
      encargo: c.reelId, revision: c.gen.revisionHash, clase, planoId: plano.planoId, cuenta: this.o.video.cuentaId,
      parametros: { ...parametros, fotogramas: parametros.fotogramas.map(f => [f.etiqueta, f.sha256]) },
      ...(tomas ? { tomas } : {}),
    });
  }

  private planoDelEnvio(c: Contexto, planoId: string) {
    const plano = c.prep.planos.find(p => p.planoId === planoId)!;
    const aprobado = c.gen.fotogramas.find(f => f.planoId === planoId);
    if (!aprobado) throw new Error(`Falta el fotograma aprobado de ${planoId}.`);
    return { contrato: plano.contrato, elementos: plano.elementos, elementoQueSale: plano.elementoQueSale, fotogramaAprobado: aprobado.normalizado.ruta };
  }

  private procesarMagi(c: Contexto, registro: RegistroMagi) {
    const secuencia = c.prep.secuencias.get(registro.planoId)?.tomas.map(toma => ({ ...toma, ...this.planoDelEnvio(c, toma.planoId) }));
    return procesarEnvioMagi(c, registro, this.planoDelEnvio(c, registro.planoId), secuencia);
  }
}
