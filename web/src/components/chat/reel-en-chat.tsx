import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { EtiquetaSimulado, useModoSimulado } from '@/components/reel/modo';
import { ReelChatError, reelEnChat, requierePermisoDeReferencia, type ReelChat } from '@/lib/reelEnChat';

const boton = 'min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-disabled:opacity-60 aria-busy:opacity-60';
const campo = 'min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const usd = new Intl.NumberFormat('es-ES', { maximumSignificantDigits: 17 });
const titulos: Record<ReelChat['estado'], string> = {
  propuesta: 'Propuesta de reel',
  por_autorizar: 'Autorizar reel',
  generando: 'Generando el reel',
  entregado: 'Reel entregado',
  bloqueado: 'Reel bloqueado',
};

type DestinoFoco = 'titulo' | 'aviso' | 'enlace' | 'permiso' | 'archivo' | 'idea';
type Aviso = { texto: string; campo?: DestinoFoco };
const avisoDePermiso = 'Confirma que tienes permiso para usar el vídeo de referencia.';
const mensajeDe = (e: unknown) => e instanceof Error ? e.message : 'El estudio no pudo completar la operación.';

export function ReelEnChat({ conversacionId }: { conversacionId: string }) {
  const simulado = useModoSimulado();
  return simulado ? <TarjetaReel key={conversacionId} id={conversacionId} /> : null;
}

function TarjetaReel({ id }: { id: string }) {
  const identificador = useId();
  const [reel, setReel] = useState<ReelChat | null>();
  const [inaccesible, setInaccesible] = useState(false);
  const [url, setUrl] = useState('');
  const [permisoUso, setPermisoUso] = useState(false);
  const [archivo, setArchivo] = useState<File>();
  const [borrador, setBorrador] = useState<{ revision: string; idea: string }>();
  const [aviso, setAviso] = useState<Aviso>();
  const [ocupado, setOcupado] = useState(false);
  const [lecturaPendiente, setLecturaPendiente] = useState(false);
  const [reanudable, setReanudable] = useState(false);
  const vida = useRef<AbortController>(null);
  const escritura = useRef(false);
  const lectura = useRef<AbortController>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  const avisoRef = useRef<HTMLParagraphElement>(null);
  const enlaceRef = useRef<HTMLInputElement>(null);
  const permisoRef = useRef<HTMLInputElement>(null);
  const archivoRef = useRef<HTMLInputElement>(null);
  const ideaRef = useRef<HTMLTextAreaElement>(null);
  const destino = useRef<DestinoFoco>(null);
  const focoDentro = useRef<HTMLElement | null>(null);
  const tituloId = `${identificador}-titulo`;
  const avisoId = `${identificador}-aviso`;

  useLayoutEffect(() => {
    const objetivo = destino.current;
    destino.current = null;
    if (!objetivo || !focoDentro.current) return;
    if (document.activeElement !== document.body && document.activeElement !== focoDentro.current) return;
    ({ titulo, aviso: avisoRef, enlace: enlaceRef, permiso: permisoRef, archivo: archivoRef, idea: ideaRef })[objetivo].current?.focus();
    focoDentro.current = null;
  });

  const leer = useCallback(async (recuperar = false, enfocar = false) => {
    if (escritura.current || lectura.current) return;
    const consulta = new AbortController();
    lectura.current = consulta;
    try {
      const actual = await reelEnChat.leer(id, consulta.signal);
      if (consulta.signal.aborted) return;
      if (enfocar) destino.current = 'titulo';
      setReel(actual);
      if (recuperar && actual?.estado === 'generando') setReanudable(true);
      setInaccesible(false);
      if (recuperar) setAviso(undefined);
      setLecturaPendiente(false);
    } catch (e) {
      if (consulta.signal.aborted) return;
      if (e instanceof ReelChatError && e.status === 404) setInaccesible(true);
      else {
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

  useEffect(() => {
    if (reel?.estado !== 'generando') return;
    const intervalo = window.setInterval(() => { if (!document.hidden) void leer(); }, 1800);
    return () => window.clearInterval(intervalo);
  }, [leer, reel?.estado]);

  async function actuar(operacion: () => Promise<ReelChat | null>, campoError?: DestinoFoco) {
    if (escritura.current || lecturaPendiente) return;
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
      setReel(actual);
    } catch (e) {
      if (turno?.signal.aborted) return;
      const conflicto = e instanceof ReelChatError && e.status === 409;
      const resultadoIncierto = !(e instanceof ReelChatError) || e.status >= 500;
      if (conflicto || resultadoIncierto) {
        try {
          const actual = await reelEnChat.leer(id, turno?.signal);
          if (turno?.signal.aborted) return;
          setReel(actual);
          if (actual?.estado === 'generando') setReanudable(true);
        } catch {
          if (turno?.signal.aborted) return;
          setLecturaPendiente(true);
        }
      }
      const faltaPermiso = campoError === 'enlace' && e instanceof ReelChatError && e.code === 'PERMISO_REFERENCIA_REQUERIDO';
      const campo = faltaPermiso ? 'permiso' : e instanceof ReelChatError && [400, 413, 422].includes(e.status) ? campoError : undefined;
      destino.current = campo ?? 'aviso';
      if (e instanceof ReelChatError && e.code === 'REVISION_OBSOLETA') {
        setBorrador(undefined);
        setAviso({ texto: 'La revisión ha cambiado. Revisa los datos vigentes antes de confirmar de nuevo.' });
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

  function enviarReferencia(e: FormEvent) {
    e.preventDefault();
    const origen = archivo ?? url.trim();
    if (escritura.current || lecturaPendiente) return;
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
    void actuar(() => reelEnChat.referencia(id, origen, permisoUso), archivo ? 'archivo' : 'enlace');
  }

  if (inaccesible) return null;
  const bloqueado = ocupado || lecturaPendiente;
  const idea = borrador && borrador.revision === reel?.propuesta.revision ? borrador.idea : reel?.propuesta.idea ?? '';
  const autorizar = reel?.autorizacion;
  const puedeReanudar = (reel?.estado === 'generando' && reanudable)
    || (reel?.estado === 'bloqueado' && autorizar && reel.bloqueo?.reintentable);
  const descrito = (destinoCampo: DestinoFoco) => aviso?.campo === destinoCampo ? avisoId : undefined;

  return (
    <section aria-labelledby={tituloId} className="hoja w-full min-w-0 space-y-3 rounded-2xl border border-border px-4 py-3 text-sm text-foreground">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id={tituloId} ref={titulo} tabIndex={-1} className="text-base font-semibold">
          {reel ? titulos[reel.estado] : 'Referencia para reel'}
        </h2>
        <EtiquetaSimulado activa />
      </div>
      {reel && <p className="wrap-anywhere text-muted-foreground">Referencia · {reel.referencia.nombre}</p>}
      <p role="status" className={ocupado || reel === undefined || reel?.estado === 'generando' ? 'text-muted-foreground' : 'sr-only'}>
        {ocupado ? 'Enviando al estudio…' : reel === undefined && !lecturaPendiente ? 'Consultando el estado del reel…'
          : reel?.estado === 'generando' ? 'El estudio está preparando el MP4.' : reel?.estado === 'entregado' ? 'El MP4 está listo.' : ''}
      </p>
      {aviso && <p id={avisoId} ref={avisoRef} tabIndex={-1} role={aviso.campo ? undefined : 'alert'} className="wrap-anywhere text-destructive">{aviso.texto}</p>}
      {lecturaPendiente && (
        <button type="button" className={boton} onClick={(e) => {
          focoDentro.current = e.currentTarget;
          void leer(true, true);
        }}>Volver a cargar el estado</button>
      )}

      {reel === null && (
        <form className="space-y-3" onSubmit={enviarReferencia}>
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
          <button type="submit" className={boton} aria-disabled={bloqueado}>Enviar referencia</button>
        </form>
      )}

      {reel?.estado === 'propuesta' && (
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          void actuar(() => reelEnChat.propuesta(id, reel.propuesta.revision, idea === reel.propuesta.idea ? undefined : idea), 'idea');
        }}>
          <p>Duración prevista · {reel.propuesta.duracionS} s</p>
          <label className="grid gap-1">
            Idea del reel
            <textarea ref={ideaRef} className={campo} rows={3} value={idea} required readOnly={bloqueado}
              aria-invalid={Boolean(descrito('idea'))} aria-describedby={descrito('idea')} onChange={(e) => {
                setBorrador({ revision: reel.propuesta.revision, idea: e.target.value });
                setAviso(undefined);
              }} />
          </label>
          <button type="submit" className={boton} aria-disabled={lecturaPendiente} aria-busy={ocupado}>Aprobar propuesta</button>
        </form>
      )}

      {reel?.estado === 'por_autorizar' && autorizar && (
        <>
          <p className="whitespace-pre-wrap wrap-anywhere">{reel.propuesta.idea}</p>
          <p>Importe simulado · <strong>{usd.format(autorizar.importeUsd)} USD</strong>. Gasto real · 0 USD.</p>
          <p className="wrap-anywhere text-muted-foreground">Revisión · {autorizar.revision}</p>
          <button type="button" className={boton} aria-disabled={lecturaPendiente} aria-busy={ocupado}
            onClick={() => void actuar(() => reelEnChat.autorizar(id, autorizar))}>Autorizar generación simulada</button>
        </>
      )}

      {reel?.estado === 'bloqueado' && <p className="wrap-anywhere">{reel.bloqueo?.mensaje ?? 'El estudio no pudo completar el reel.'}</p>}
      {puedeReanudar && (
        <button type="button" className={boton} aria-disabled={bloqueado}
          onClick={() => void actuar(() => reelEnChat.reanudar(id))}>Reanudar generación</button>
      )}
      {reel?.estado === 'entregado' && reel.entrega && (
        <div className="space-y-3">
          <video aria-label="Reel entregado" className="aspect-[9/16] max-h-[45vh] max-w-full rounded-xl bg-black"
            controls playsInline preload="metadata" src={reel.entrega.url} />
          <a className="inline-flex min-h-11 items-center underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            href={reel.entrega.url} download={reel.entrega.nombre}>Descargar MP4</a>
        </div>
      )}
    </section>
  );
}
