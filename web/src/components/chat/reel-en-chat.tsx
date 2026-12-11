import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { EtiquetaSimulado, useModoSimulado } from '@/components/reel/modo';
import {
  ReelChatError, autorizacionDeVideo, envioIncierto, guia3DVigente, maximoAutorizable, permiteAprobarIdea, permiteReanudar,
  reelEnChat, requiereGuia3D, requierePermisoDeReferencia, type ModoGuiaReel, type ReelChat,
} from '@/lib/reelEnChat';
import { Guia3DDelReel } from './guia-3d-del-reel';
import { GuiaDelLocal } from './guia-del-local';
import { BibliotecaDeElementos } from './biblioteca-de-elementos';
import { LimiteDeEtapa, PresupuestoDeEtapa, importeReelChat } from './presupuesto-reel-chat';

const boton = 'min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:opacity-60 aria-busy:opacity-60';
const campo = 'min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const titulos: Record<ReelChat['estado'], string> = {
  propuesta: 'Propuesta de reel',
  por_autorizar: 'Autorizar reel',
  generando: 'Generando el reel',
  entregado: 'Reel entregado',
  bloqueado: 'Reel bloqueado',
};

type DestinoFoco = 'titulo' | 'aviso' | 'enlace' | 'permiso' | 'archivo' | 'idea' | 'guia' | 'fotos';
type Aviso = { texto: string; campo?: DestinoFoco };
const avisoDePermiso = 'Confirma que tienes permiso para usar el vídeo de referencia.';
const mensajeDe = (e: unknown) => e instanceof Error ? e.message : 'El estudio no pudo completar la operación.';

export function ReelEnChat({ conversacionId, localInicial, entradaDeReel = false }: { conversacionId: string; localInicial?: string; entradaDeReel?: boolean }) {
  const simulado = useModoSimulado();
  return <TarjetaReel key={conversacionId} id={conversacionId} simulado={simulado} localInicial={localInicial} entradaDeReel={entradaDeReel} />;
}

function TarjetaReel({ id, simulado, localInicial, entradaDeReel }: { id: string; simulado: boolean; localInicial?: string; entradaDeReel: boolean }) {
  const identificador = useId();
  const [reel, setReel] = useState<ReelChat | null>();
  const [pilotoDisponible, setPilotoDisponible] = useState(false);
  const [guiaAutomaticaDisponible, setGuiaAutomaticaDisponible] = useState(false);
  const [modoGuia, setModoGuia] = useState<ModoGuiaReel>('automatica');
  const elegirModoGuia = entradaDeReel && !simulado;
  const entradaAutomatica = elegirModoGuia && modoGuia === 'automatica';
  const [preferenciaDePiloto, setPilotoElegido] = useState<boolean>();
  const pilotoElegido = entradaAutomatica || (preferenciaDePiloto ?? elegirModoGuia);
  const [inaccesible, setInaccesible] = useState<{ texto: string; local?: boolean }>();
  const [url, setUrl] = useState('');
  const [permisoUso, setPermisoUso] = useState(false);
  const [archivo, setArchivo] = useState<File>();
  const [borrador, setBorrador] = useState<{ revision: string; idea: string }>();
  const [aviso, setAviso] = useState<Aviso>();
  const [ocupado, setOcupado] = useState(false);
  const [lecturaPendiente, setLecturaPendiente] = useState(false);
  const [expedienteRecuperado, setExpedienteRecuperado] = useState<string>();
  const vida = useRef<AbortController>(null);
  const escritura = useRef(false);
  const lectura = useRef<AbortController>(null);
  const tarjeta = useRef<HTMLElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const avisoRef = useRef<HTMLParagraphElement>(null);
  const enlaceRef = useRef<HTMLInputElement>(null);
  const permisoRef = useRef<HTMLInputElement>(null);
  const archivoRef = useRef<HTMLInputElement>(null);
  const ideaRef = useRef<HTMLTextAreaElement>(null);
  const guiaRef = useRef<HTMLHeadingElement>(null);
  const fotosRef = useRef<HTMLInputElement>(null);
  const destino = useRef<DestinoFoco>(null);
  const focoDentro = useRef<HTMLElement | null>(null);
  const focoSiRetirado = useRef<HTMLElement | null>(null);
  const tituloId = `${identificador}-titulo`;
  const avisoId = `${identificador}-aviso`;
  const pilotoAyudaId = `${identificador}-piloto`;
  const modoAyudaId = `${identificador}-modo`;
  const motivoId = `${identificador}-motivo-presupuesto`;

  useLayoutEffect(() => {
    const anterior = focoSiRetirado.current;
    const objetivo = destino.current;
    focoSiRetirado.current = null;
    destino.current = null;
    if (objetivo) {
      const origen = focoDentro.current;
      focoDentro.current = null;
      if (origen && (document.activeElement === document.body || document.activeElement === origen)) {
        ({ titulo, aviso: avisoRef, enlace: enlaceRef, permiso: permisoRef, archivo: archivoRef, idea: ideaRef, guia: guiaRef, fotos: fotosRef })[objetivo].current?.focus();
      }
    } else if (anterior && !anterior.isConnected && document.activeElement === document.body) {
      titulo.current?.focus();
    }
  });

  const leer = useCallback(async (recuperar = false) => {
    if (escritura.current || lectura.current) return;
    const consulta = new AbortController();
    lectura.current = consulta;
    try {
      const { reel: actual, happyWanHttp, motivoHappyWan, guiaAutomatica } = await reelEnChat.leerVista(id, consulta.signal);
      if (consulta.signal.aborted) return;
      const enfocado = document.activeElement;
      if (enfocado instanceof HTMLElement && tarjeta.current?.contains(enfocado)) focoSiRetirado.current = enfocado;
      setReel(actual);
      setPilotoDisponible(happyWanHttp);
      setGuiaAutomaticaDisponible(guiaAutomatica === true);
      setInaccesible(motivoHappyWan ? { texto: motivoHappyWan } : undefined);
      if (recuperar) {
        if (actual?.estado === 'generando') setExpedienteRecuperado(actual.reelId);
        setAviso(undefined);
      }
      setLecturaPendiente(false);
    } catch (e) {
      if (consulta.signal.aborted) return;
      if (e instanceof ReelChatError && e.code === 'LOCAL_REEL_NO_DISPONIBLE') {
        setInaccesible({ texto: e.message, local: true });
      } else if (e instanceof ReelChatError && e.status === 404) {
        setInaccesible({ texto: 'Este estudio no encuentra el reel de este chat. Abre otro desde Crear → Nuevo reel.' });
      } else {
        setAviso({ texto: 'No se pudo consultar el estado del reel. Vuelve a cargar su estado.' });
        setLecturaPendiente(true);
      }
    } finally {
      if (lectura.current === consulta) lectura.current = null;
    }
  }, [id]);

  useEffect(() => {
    vida.current = new AbortController();
    void leer(true);
    const alVolver = () => { if (!document.hidden) void leer(); };
    document.addEventListener('visibilitychange', alVolver);
    window.addEventListener('online', alVolver);
    return () => {
      vida.current?.abort();
      lectura.current?.abort();
      lectura.current = null;
      document.removeEventListener('visibilitychange', alVolver);
      window.removeEventListener('online', alVolver);
    };
  }, [leer]);

  const piloto = Boolean(reel && requiereGuia3D(reel));
  const preparandoGuia = piloto && reel?.guia3D?.estado === 'preparando';
  const etapaGuia = reel?.presupuesto?.video ? 'video' : 'propuesta';
  const faltaGuia = Boolean(piloto && reel && reel.estado !== 'entregado'
    && reel.reanudacion?.motivo !== 'ya_enviado' && !(reel.automatica && reel.estado === 'propuesta')
    && !guia3DVigente(reel, etapaGuia));
  const pilotoInterrumpido = piloto && !pilotoDisponible;
  const pilotoNoDisponible = 'El piloto Happy Wan no está disponible. Consulta el estado para comprobar si vuelve a estar habilitado.';
  const puedeEnviar = (pilotoElegido ? pilotoDisponible : simulado) && (!entradaAutomatica || guiaAutomaticaDisponible);
  const incierto = envioIncierto(reel);
  const estadoPreparacion = reel?.presupuesto?.preparacion?.estado;
  const estadoVideo = reel?.presupuesto?.video?.estado;
  const preparando = estadoPreparacion === 'reservado' || estadoPreparacion === 'en_curso';
  const enCurso = !incierto && (preparandoGuia || preparando || reel?.estado === 'generando'
    || estadoPreparacion === 'cotizando' || estadoVideo === 'cotizando');

  useEffect(() => {
    if (!enCurso) return;
    const intervalo = window.setInterval(() => { if (!document.hidden) void leer(); }, 1800);
    return () => window.clearInterval(intervalo);
  }, [leer, enCurso]);

  async function actuar(operacion: () => Promise<ReelChat | null>, campoError?: DestinoFoco) {
    if (escritura.current || lecturaPendiente || pilotoInterrumpido) return;
    const turno = vida.current;
    escritura.current = true;
    lectura.current?.abort();
    lectura.current = null;
    focoDentro.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setOcupado(true);
    setAviso(undefined);
    try {
      const actual = await operacion();
      if (turno?.signal.aborted) return;
      if (actual?.estado !== reel?.estado) destino.current = 'titulo';
      if (document.activeElement === focoDentro.current) focoSiRetirado.current = focoDentro.current;
      setReel(actual);
    } catch (e) {
      if (turno?.signal.aborted) return;
      if (reel && e instanceof ReelChatError && e.code === 'LOCAL_REEL_NO_DISPONIBLE') {
        setInaccesible({ texto: e.message, local: true });
        return;
      }
      const conflicto = e instanceof ReelChatError && e.status === 409;
      const resultadoIncierto = !(e instanceof ReelChatError) || e.status >= 500;
      let actual = e instanceof ReelChatError ? e.reel : undefined;
      if (actual === undefined && (conflicto || resultadoIncierto)) {
        try {
          const vista = await reelEnChat.leerVista(id, turno?.signal);
          if (turno?.signal.aborted) return;
          actual = vista.reel;
          setPilotoDisponible(vista.happyWanHttp);
          setGuiaAutomaticaDisponible(vista.guiaAutomatica === true);
          if (actual?.estado === 'generando') setExpedienteRecuperado(actual.reelId);
        } catch {
          if (turno?.signal.aborted) return;
          setLecturaPendiente(true);
        }
      }
      if (actual !== undefined) setReel(actual);
      if (envioIncierto(actual) || (actual?.bloqueo?.presupuesto && conflicto)) {
        destino.current = 'titulo';
        return;
      }
      if (e instanceof ReelChatError && e.code === 'ENVIO_INCIERTO') setLecturaPendiente(true);
      const faltaPermiso = campoError === 'enlace' && e instanceof ReelChatError && e.code === 'PERMISO_REFERENCIA_REQUERIDO';
      const campo = faltaPermiso ? 'permiso' : e instanceof ReelChatError && [400, 413, 422].includes(e.status)
        ? e.code === 'FOTOS_INVALIDAS' ? 'fotos' : campoError : undefined;
      destino.current = campo ?? 'aviso';
      if (e instanceof ReelChatError && e.code === 'PILOTO_NO_DISPONIBLE') {
        setPilotoDisponible(false);
        setAviso({ texto: pilotoNoDisponible });
      } else if (e instanceof ReelChatError && (e.code === 'GUIA_3D_NO_DISPONIBLE' || e.code === 'GUIA_3D_OBSOLETA')) {
        destino.current = actual ? 'guia' : 'aviso';
        if (!actual) setAviso({ texto: mensajeDe(e) });
      } else if (e instanceof ReelChatError && e.code === 'REVISION_OBSOLETA') {
        if (actual) setBorrador(undefined);
        const anterior = reel?.estado === 'propuesta' ? reel.presupuesto?.preparacion?.maximoUsd : reel?.presupuesto?.video?.maximoUsd;
        const vigente = reel?.estado === 'propuesta' ? actual?.presupuesto?.preparacion?.maximoUsd : actual?.presupuesto?.video?.maximoUsd;
        const cambio = anterior !== undefined && vigente !== undefined && anterior !== vigente
          ? ` El máximo pasó de ${importeReelChat(anterior)} a ${importeReelChat(vigente)}.` : '';
        setAviso({ texto: `La revisión ha cambiado.${cambio} Revisa los datos vigentes antes de confirmar de nuevo.` });
      } else if (faltaPermiso) {
        setPermisoUso(false);
        setAviso({ texto: avisoDePermiso, campo });
      } else if (e instanceof ReelChatError && e.code === 'REFERENCIA_DEMASIADO_GRANDE' && campo === 'enlace') {
        setAviso({ texto: 'El vídeo supera 256 MiB. Corrige el enlace o elige un MP4 más pequeño.', campo });
      } else if (e instanceof ReelChatError && e.code === 'REFERENCIA_INACCESIBLE' && campo === 'enlace') {
        setAviso({ texto: 'No se pudo abrir el enlace. Corrígelo o elige un MP4.', campo });
      } else {
        setAviso({ texto: mensajeDe(e), campo });
      }
    } finally {
      escritura.current = false;
      if (!turno?.signal.aborted) setOcupado(false);
    }
  }

  function enviarReferencia(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const origen = archivo ?? url.trim();
    if (escritura.current || lecturaPendiente || !puedeEnviar) return;
    if (!origen) {
      setAviso({ texto: 'Pega un enlace o elige un archivo MP4.', campo: 'enlace' });
      enlaceRef.current?.focus();
      return;
    }
    if (typeof origen === 'string' && requierePermisoDeReferencia(origen) && !permisoUso) {
      focoDentro.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      destino.current = 'permiso';
      setAviso({ texto: avisoDePermiso, campo: 'permiso' });
      return;
    }
    const datosGuia = simulado ? undefined : new FormData(e.currentTarget);
    void actuar(async () => {
      const signal = vida.current?.signal;
      const guia = datosGuia && (entradaAutomatica
        ? await reelEnChat.guardarGuiaAutomatica(id, datosGuia, signal)
        : await reelEnChat.guardarGuiaLocal(id, datosGuia));
      signal?.throwIfAborted();
      return reelEnChat.referencia(id, origen, permisoUso, pilotoElegido, guia, entradaAutomatica ? 'automatica' : undefined);
    }, !datosGuia || entradaAutomatica ? archivo ? 'archivo' : 'enlace' : undefined);
  }

  if (inaccesible) return entradaDeReel || inaccesible.local ? (
    <section className="hoja space-y-3 rounded-2xl border border-border px-4 py-3 text-sm text-foreground" aria-label="Nuevo reel">
      <h2 className="text-base font-semibold">Nuevo reel</h2>
      <p role="status">{inaccesible.texto}</p>
      <button type="button" className={boton} onClick={() => void leer()}>Consultar estado</button>
    </section>
  ) : null;
  if (!(entradaDeReel || simulado || pilotoDisponible || piloto || pilotoElegido)) return null;
  const bloqueado = ocupado || lecturaPendiente;
  const idea = borrador && borrador.revision === reel?.propuesta.revision ? borrador.idea : reel?.propuesta.idea ?? '';
  const preparacion = reel?.presupuesto?.preparacion;
  const video = reel?.presupuesto?.video;
  const limite = reel?.bloqueo?.presupuesto;
  const consentimiento = maximoAutorizable(preparacion);
  const puedeReanudar = !pilotoInterrumpido && permiteReanudar(reel, expedienteRecuperado === reel?.reelId);
  const puedeAprobar = !pilotoInterrumpido && permiteAprobarIdea(reel);
  const autorizar = pilotoInterrumpido ? undefined : autorizacionDeVideo(reel);
  const tituloActual = preparando ? 'Preparando el reel' : reel?.automatica && reel.estado === 'propuesta'
    ? 'Preparar encuadres con IA' : reel ? titulos[reel.estado] : elegirModoGuia ? 'Nuevo reel real' : 'Referencia para reel';
  const estadoVisible = incierto ? 'El envío puede haberse cobrado. Pendiente de conciliación.'
    : pilotoInterrumpido && !aviso && reel?.estado !== 'entregado' ? pilotoNoDisponible
    : ocupado ? 'Enviando al estudio…'
    : reel === undefined && !lecturaPendiente ? 'Consultando el estado del reel…'
    : puedeReanudar && reel?.reanudacion?.motivo === 'sin_intento' ? 'Hay una operación autorizada que se puede reanudar.'
    : preparando ? reel?.automatica ? 'El estudio está preparando los encuadres con IA.' : 'El estudio está preparando los insumos.'
    : estadoPreparacion === 'cotizando' || estadoVideo === 'cotizando' ? 'Calculando presupuesto…'
    : reel?.estado === 'generando' ? 'El estudio está preparando el MP4.'
    : reel?.estado === 'entregado' ? 'El MP4 está listo.' : '';
  const faltaCotizacion = !pilotoInterrumpido && !faltaGuia && ((reel?.estado === 'propuesta' && !preparando && estadoPreparacion !== 'cotizando' && !puedeAprobar && !puedeReanudar)
    || (reel?.estado === 'por_autorizar' && estadoVideo !== 'cotizando' && !autorizar && !puedeReanudar));
  const consultar = (pilotoInterrumpido && reel?.estado !== 'entregado')
    || (faltaGuia && !preparandoGuia) || (pilotoElegido && !pilotoDisponible && reel === null) || lecturaPendiente || Boolean(limite) || incierto || faltaCotizacion;
  const descrito = (destinoCampo: DestinoFoco) => aviso?.campo === destinoCampo ? avisoId : undefined;

  return (
    <section ref={tarjeta} aria-labelledby={tituloId} className="hoja w-full min-w-0 space-y-3 rounded-2xl border border-border px-4 py-3 text-sm text-foreground">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id={tituloId} ref={titulo} tabIndex={-1} aria-describedby={limite && limite.motivo !== 'incertidumbre' ? motivoId : undefined} className="text-base font-semibold">
          {tituloActual}
        </h2>
        <EtiquetaSimulado activa={simulado} />
        {piloto && <span className="font-semibold">{simulado ? 'Laboratorio 3D' : 'Piloto Happy Wan'}</span>}
      </div>
      {reel?.local && <p className="wrap-anywhere text-muted-foreground">Local · {reel.local}</p>}
      {reel && <p className="wrap-anywhere text-muted-foreground">Referencia · {reel.referencia.nombre}</p>}
      <p role="status" className={estadoVisible ? 'text-muted-foreground' : 'sr-only'}>{estadoVisible}</p>
      {aviso && <p id={avisoId} ref={avisoRef} tabIndex={-1} role={aviso.campo ? undefined : 'alert'} className="wrap-anywhere text-destructive">{aviso.texto}</p>}

      {reel === null && (
        <form className="space-y-3" onSubmit={enviarReferencia}>
          {elegirModoGuia && <fieldset disabled={bloqueado} aria-describedby={modoAyudaId}
            className="rounded-xl border border-border px-3 pb-3">
            <legend className="px-1 font-semibold">Modo del reel</legend>
            <div className="flex flex-wrap gap-x-5">
              {([['automatica', 'Analizar reel'], ['manual', 'Avanzado']] as const).map(([valor, etiqueta]) =>
                <label key={valor} className="flex min-h-11 items-center gap-2">
                  <input type="radio" name="modo-guia" value={valor} checked={modoGuia === valor}
                    className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    onChange={() => { setModoGuia(valor); setAviso(undefined); }} />
                  {etiqueta}
                </label>)}
            </div>
            <p id={modoAyudaId} role="status" className="text-muted-foreground">
              {entradaAutomatica ? guiaAutomaticaDisponible
                ? 'Añade fotos de platos del local y un vídeo de referencia. El estudio registrará el material y calculará el presupuesto para preparar los encuadres con IA.'
                : 'Analizar reel requiere Gemini con facturación y topes positivos de imagen y análisis. Puedes usar Avanzado con una guía propia.'
                : 'Usa una guía 3D propia con tres PNG y sus indicaciones de cámara, posición, continuidad y objetos.'}
            </p>
          </fieldset>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0 space-y-2">
              <label className="grid gap-1">
                Enlace de referencia
                <input ref={enlaceRef} type="url" className={campo} value={url} readOnly={bloqueado}
                  aria-invalid={Boolean(descrito('enlace'))} aria-describedby={descrito('enlace')} onChange={(e) => {
                    setUrl(e.target.value);
                    setPermisoUso(false);
                    if (archivoRef.current) archivoRef.current.value = '';
                    setArchivo(undefined);
                    setAviso(undefined);
                  }} />
              </label>
              {requierePermisoDeReferencia(url) && (
                <label className="flex min-h-11 items-center gap-2">
                  <input ref={permisoRef} type="checkbox" checked={permisoUso} disabled={bloqueado}
                    className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    aria-invalid={Boolean(descrito('permiso'))} aria-describedby={descrito('permiso')}
                    onChange={(e) => {
                      setPermisoUso(e.target.checked);
                      if (aviso?.campo === 'permiso') setAviso(undefined);
                    }} />
                  Confirmo que tengo permiso para usar este vídeo.
                </label>
              )}
            </div>
            <label className="grid min-w-0 content-start gap-1">
              Archivo MP4
              <input ref={archivoRef} type="file" accept="video/mp4,.mp4" className={campo}
                disabled={bloqueado} aria-invalid={Boolean(descrito('archivo'))} aria-describedby={descrito('archivo')}
                onChange={(e) => {
                  const elegido = e.target.files?.[0];
                  setArchivo(elegido);
                  if (elegido) {
                    setUrl('');
                    setPermisoUso(false);
                  }
                  setAviso(undefined);
                }} />
            </label>
          </div>
          {!entradaAutomatica && (pilotoDisponible || pilotoElegido) && <div className="space-y-1">
            <label className="flex min-h-11 items-center gap-2 font-semibold">
              <input type="checkbox" checked={pilotoElegido} aria-disabled={bloqueado} aria-describedby={pilotoAyudaId}
                className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onChange={(e) => {
                  if (escritura.current || bloqueado) return;
                  setPilotoElegido(e.target.checked);
                  setAviso(undefined);
                }} />
              {simulado ? 'Usar laboratorio 3D' : 'Usar piloto Happy Wan'}
            </label>
            <p id={pilotoAyudaId} className="text-muted-foreground">
              {simulado
                ? 'El estudio prepara la guía y renderiza una prueba local. Gasto real · 0 USD.'
                : 'Si autorizas el importe, Happy Wan recibirá las imágenes aprobadas y las restricciones de la guía 3D. El MP4 de inspiración queda en el estudio.'}
            </p>
          </div>}
          {!simulado && pilotoElegido && (!entradaAutomatica || guiaAutomaticaDisponible) &&
            <GuiaDelLocal localInicial={localInicial} bloqueado={bloqueado} campo={campo}
              modo={entradaAutomatica ? 'automatica' : 'manual'} fotosRef={fotosRef} avisoFotos={descrito('fotos')}
              alCambiarFotos={() => { if (aviso?.campo === 'fotos') setAviso(undefined); }} />}
          <button type="submit" className={boton} aria-disabled={bloqueado || !puedeEnviar}>
            {entradaAutomatica ? 'Enviar material y calcular presupuesto' : 'Enviar referencia'}
          </button>
        </form>
      )}

      {simulado && (reel === null || reel?.estado === 'propuesta') && <BibliotecaDeElementos localInicial={localInicial} />}

      {reel?.estado === 'entregado' && reel.entrega && (
        <div className="space-y-3">
          <video aria-label="Reel entregado" className="aspect-[9/16] max-h-[45vh] max-w-full rounded-xl bg-black"
            controls playsInline preload="metadata" src={reel.entrega.url} />
          <a className="inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={reel.entrega.url} download={reel.entrega.nombre}>Descargar MP4</a>
        </div>
      )}
      {simulado && reel?.presupuesto && <p className="text-muted-foreground">Gasto real · 0 USD.</p>}
      {preparacion && !video && <PresupuestoDeEtapa etapa="Preparación" presupuesto={preparacion} />}
      {video && (
        <>
          <p>{simulado && piloto ? 'Render local 3D' : 'Happy Wan (HTTP)'} · {reel?.propuesta.duracionS} s{piloto && !simulado ? ' · 720p · Sin audio' : ''}</p>
          <PresupuestoDeEtapa etapa="Vídeo" presupuesto={video} />
        </>
      )}
      {piloto && reel && <Guia3DDelReel reel={reel} etapa={etapaGuia} titulo={guiaRef}
        vistaPrevia={simulado || reel.local || reel.automatica ? `/api/chat/${encodeURIComponent(id)}/reel/guia` : undefined} />}
      {limite && <LimiteDeEtapa bloqueo={limite} motivoId={motivoId} />}
      {faltaCotizacion && !limite && !incierto && (
        <p className="text-muted-foreground">El estudio todavía no ha facilitado un presupuesto para este paso.</p>
      )}

      {reel?.estado === 'propuesta' && !preparando && (
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          if (!puedeAprobar) return;
          const ideaEditada = !reel.automatica && idea !== reel.propuesta.idea ? idea : undefined;
          void actuar(() => reelEnChat.propuesta(id, reel.propuesta.revision, ideaEditada, consentimiento), reel.automatica ? undefined : 'idea');
        }}>
          <p>Duración prevista · {reel.propuesta.duracionS} s</p>
          {reel.automatica ? <p>Revisa el presupuesto y autoriza la preparación. Podrás revisar los tres fotogramas antes de autorizar el vídeo.</p> : <label className="grid gap-1">
            Idea del reel
            <textarea ref={ideaRef} className={campo} rows={3} value={idea} required readOnly={Boolean(reel.local) || bloqueado || incierto || puedeReanudar || pilotoInterrumpido}
              aria-invalid={Boolean(descrito('idea'))} aria-describedby={descrito('idea')} onChange={(e) => {
                setBorrador({ revision: reel.propuesta.revision, idea: e.target.value });
                setAviso(undefined);
              }} />
          </label>}
          {puedeAprobar && (
            <button type="submit" className={boton} aria-disabled={lecturaPendiente} aria-busy={ocupado}>
              {reel.automatica && consentimiento
                ? `Autorizar preparación hasta ${importeReelChat(consentimiento.maximoUsd)}`
                : !consentimiento ? 'Aprobar propuesta' : consentimiento.maximoUsd === 0 ? 'Aprobar idea'
                : `Aprobar idea y autorizar preparación hasta ${importeReelChat(consentimiento.maximoUsd)}`}
            </button>
          )}
        </form>
      )}

      {reel?.estado === 'por_autorizar' && !reel.automatica && (
        <p className="whitespace-pre-wrap wrap-anywhere">{reel.propuesta.idea}</p>
      )}
      {autorizar && (
        <>
          {(!video || (simulado && piloto)) && (
            <>
              <p>Importe simulado · <strong>{importeReelChat(autorizar.importeUsd)}</strong>. Gasto real · 0 USD.</p>
              <p className="wrap-anywhere text-muted-foreground">Revisión · {autorizar.revision}</p>
            </>
          )}
          <button type="button" className={boton} aria-disabled={lecturaPendiente} aria-busy={ocupado}
            onClick={() => void actuar(() => reelEnChat.autorizar(id, autorizar))}>
            {simulado && piloto ? 'Autorizar render de prueba' : video ? `Autorizar ${piloto ? 'vídeo de Happy Wan' : 'vídeo'} hasta ${importeReelChat(autorizar.importeUsd)}` : 'Autorizar generación simulada'}
          </button>
        </>
      )}

      {reel?.estado === 'bloqueado' && !limite && !incierto && (
        <p className="wrap-anywhere">{reel.bloqueo?.mensaje ?? 'El estudio no pudo completar el reel.'}</p>
      )}
      {puedeReanudar && (
        <button type="button" className={boton} aria-disabled={lecturaPendiente} aria-busy={ocupado}
          onClick={() => void actuar(() => reelEnChat.reanudar(id))}>
          {preparacion && !video ? 'Reanudar preparación' : 'Reanudar generación'}
        </button>
      )}
      {consultar && (
        <button type="button" className={boton} aria-disabled={ocupado} onClick={() => void leer(true)}>
          {lecturaPendiente ? 'Volver a cargar el estado' : 'Consultar estado'}
        </button>
      )}
      {preparacion && video && <PresupuestoDeEtapa etapa="Preparación" presupuesto={preparacion} />}
    </section>
  );
}
