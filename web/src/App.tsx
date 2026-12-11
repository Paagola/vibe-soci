/**
 * El estudio, entero, es este chat.
 * - El historial se abre desde la cabecera del estudio.
 * - Arriba, el recorrido de la conversación (foto → ficha → plan → producción → listo): siempre sabes en qué paso estás.
 * - Portada: el orbe (escribes, piensa mientras responde el director y la respuesta se despliega) y tres maneras de
 *   empezar.
 * - Conversación: los mensajes con sus tarjetas (ficha del plato, plan, progreso, pieza, herramientas y encargos).
 * - Navegación: destinos del estudio, creación y herramientas.
 * La conversación vive en el servidor y llega por SSE.
 */
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Markdown from 'react-markdown';
import { GalleryHorizontalEnd, Square, Wand2 } from 'lucide-react';
import { ChatCampana } from '@/components/chat/campana';
import { PanelAgencia } from '@/components/agencia';
import { PromptInput } from '@/components/ui/ai-chat-input';
import { TarjetaReferencias } from '@/components/chat/referencias';
import { TarjetaConceptos } from '@/components/chat/conceptos';
import { PanelDeHerramientas } from '@/components/chat/bandeja';
import { NavegacionEstudio } from '@/components/chat/navegacion';
import { InicioEstudio } from '@/components/chat/inicio';
import { AccesoAReels, useListaDeReels } from '@/components/reel/acceso';
import { useReel } from '@/components/reel/contexto';
import { TarjetaEncargo } from '@/components/chat/encargo';
import { TarjetaHerramienta } from '@/components/chat/herramienta';
import { Historial, Recorrido } from '@/components/chat/lateral';
import { AgenteTrabajando } from '@/components/chat/society';
import { MascotaSociety } from '@/components/chat/mascota';
import { MesaDeEdicion } from '@/components/chat/mesa';
import { ReelEnChat } from '@/components/chat/reel-en-chat';
import { TarjetaHechos, TarjetaPlan, TarjetaProgreso, VisorPieza } from '@/components/chat/tarjetas';
import { aBase64, api, type Bloque, type Conversacion, type Esfuerzo, type Formato, type Herramienta, type Local, type Mensaje, type ResumenConversacion } from '@/lib/api';
import { cn } from '@/lib/utils';

const PanelEstudio = lazy(() => import('@/components/panel-estudio'));

const FORMATOS: Record<string, Formato | 'auto'> = { Automático: 'auto', Post: 'post', Carrusel: 'carrusel' };
const ESFUERZOS: Record<string, Esfuerzo> = { Rápido: 'rapido', Normal: 'normal', Máximo: 'maximo' };
const ICONOS = {
  Automático: <Wand2 className="size-3.5" />,
  Post: <Square className="size-3.5" />,
  Carrusel: <GalleryHorizontalEnd className="size-3.5" />,
};

const idDeLaRuta = () => /^\/c\/([a-z0-9-]+)/.exec(location.pathname)?.[1];
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rutaCampana = '/campanas/nueva';

export default function App() {
  const { lista: reels, error: errorReels } = useListaDeReels();
  const { reelId, plegarChat } = useReel();
  const [conversacion, setConversacion] = useState<Conversacion>();
  const [locales, setLocales] = useState<Local[]>([]);
  const [herramientas, setHerramientas] = useState<Herramienta[]>([]);
  const [conversaciones, setConversaciones] = useState<ResumenConversacion[]>();
  const [errorConversaciones, setErrorConversaciones] = useState(false);
  const [chatCampana, setChatCampana] = useState(location.pathname === rutaCampana);
  const [localChatCampana, setLocalChatCampana] = useState<string>();
  const [panel, setPanel] = useState(false);
  const [actividad, verActividad] = useState(location.pathname === '/panel');
  const [destinoAgencia, setDestinoAgencia] = useState<{ local?: string; campana?: string }>({});
  const [revision, refrescarPanel] = useState(0);
  const gestionar = (local?: string, campana?: string) => { setDestinoAgencia({ local, campana }); setAgenciaAbierta(true); };
  const nuevaCampana = (local?: string) => {
    plegarChat(false);
    setAgenciaAbierta(false);
    historialMovil.current?.close();
    setLocalChatCampana(local);
    setChatCampana(true);
    verActividad(false);
    setConversacion(undefined);
    if (location.pathname !== rutaCampana) history.pushState(null, '', rutaCampana);
  };
  const [agenciaAbierta, setAgenciaAbierta] = useState(false);
  const [error, setError] = useState<string>();
  const [enviando, setEnviando] = useState(false);
  const [texto, setTexto] = useState('');
  const [portada, setPortada] = useState(!idDeLaRuta());
  const creandoConversacionDeReel = useRef(false);
  const historialMovil = useRef<HTMLDialogElement>(null);
  const fin = useRef<HTMLDivElement>(null);
  /** Los mensajes que ya estaban al abrir la conversación: solo los nuevos entran como una hoja que cae. */
  const iniciales = useRef<Set<string>>(new Set());
  const abierta = useRef<string | undefined>(undefined);
  if (conversacion && abierta.current !== conversacion.id) {
    abierta.current = conversacion.id;
    iniciales.current = new Set(conversacion.mensajes.map((m) => m.id));
  }
  const foto = useRef<HTMLInputElement>(null);

  const refrescarLista = useCallback(() => api.conversaciones().then(
    lista => { setConversaciones(lista); setErrorConversaciones(false); },
    () => { setErrorConversaciones(true); },
  ), []);

  const abrir = useCallback(
    async (id?: string) => {
      plegarChat(false);
      historialMovil.current?.close();
      verActividad(false);
      setChatCampana(false);
      if (!id) {
        setConversacion(undefined);
        setPortada(true);
        if (location.pathname !== '/') history.pushState(null, '', '/');
        return;
      }
      try {
        setConversacion(await api.leer(id));
        setPortada(false);
        if (idDeLaRuta() !== id) history.pushState(null, '', `/c/${id}`);
      } catch {
        setConversacion(undefined);
        setPortada(true);
        history.replaceState(null, '', '/');
      }
    },
    [plegarChat],
  );

  useEffect(() => {
    const sincronizar = () => {
      if (location.pathname === '/panel' || location.pathname === rutaCampana) {
        plegarChat(false);
        verActividad(location.pathname === '/panel');
        setChatCampana(location.pathname === rutaCampana);
      } else void abrir(idDeLaRuta());
    };
    sincronizar();
    void refrescarLista();
    api.locales().then(setLocales, (e: Error) => setError(e.message));
    api.herramientas().then(setHerramientas, () => {});
    const atras = sincronizar;
    window.addEventListener('popstate', atras);
    return () => window.removeEventListener('popstate', atras);
  }, [abrir, plegarChat, refrescarLista]);

  useEffect(() => {
    if (!conversacion?.id) return;
    return api.escuchar(conversacion.id, setConversacion);
  }, [conversacion?.id]);

  // El historial se pone al día cuando cambia el título de la conversación abierta.
  useEffect(() => {
    if (conversacion?.id) void refrescarLista();
  }, [conversacion?.id, conversacion?.titulo, refrescarLista]);

  useEffect(() => {
    const reducirMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!portada) fin.current?.scrollIntoView({ behavior: reducirMovimiento ? 'instant' : 'smooth', block: 'end' });
  }, [portada, conversacion?.id, conversacion?.mensajes.length, conversacion?.pensando, conversacion?.piezas.map((p) => `${p.estado}${p.progreso.length}${p.edicion ? 'e' : ''}`).join()]);

  const asegurar = async (): Promise<Conversacion> => {
    if (conversacion) return conversacion;
    const c = await api.crear();
    setConversacion(c);
    history.pushState(null, '', `/c/${c.id}`);
    return c;
  };

  const mostrarChat = (c: Conversacion, iniciarReel = false) => {
    plegarChat(false);
    verActividad(false);
    setChatCampana(false);
    setPortada(false);
    if (idDeLaRuta() !== c.id || iniciarReel) history.pushState(null, '', `/c/${c.id}${iniciarReel ? '?reel=1' : ''}`);
  };

  const enviar = async (valor: string, meta: { model: string; effort: string; attachments: File[] }) => {
    setError(undefined);
    setEnviando(true);
    try {
      const c = await asegurar();
      const imagenes = await Promise.all(meta.attachments.map(async (f) => ({ nombre: f.name, datos: await aBase64(f) })));
      await api.enviar(c.id, { texto: valor, imagenes, formato: FORMATOS[meta.model] ?? 'auto', esfuerzo: ESFUERZOS[meta.effort] ?? 'normal' });
      setTexto('');
      mostrarChat(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setEnviando(false);
    }
  };

  /** Desde el orbe: el mensaje y, cuando el director contesta, su respuesta para la tarjeta del orbe. */
  const preguntarDesdeElOrbe = async (valor: string): Promise<string> => {
    const c = await asegurar();
    await api.enviar(c.id, { texto: valor, imagenes: [], formato: 'auto', esfuerzo: 'normal' });
    for (let i = 0; i < 120; i++) {
      await esperar(1000);
      const x = await api.leer(c.id);
      const respuesta = [...x.mensajes].reverse().find((m) => m.rol === 'asistente');
      if (!x.pensando && respuesta) return respuesta.texto.replace(/[*_#>`]/g, '').slice(0, 170);
    }
    return 'Sigo con ello en el chat.';
  };

  const subirFotos = async (files: FileList | null) => {
    if (!files?.length) return;
    await enviar('Aquí tienes la foto del plato.', { model: 'Automático', effort: 'Normal', attachments: [...files] });
  };

  const abrirHerramienta = async (h: Herramienta) => {
    setError(undefined);
    try {
      const c = await asegurar();
      if (h.especial === 'encargo') await api.abrirEncargo(c.id);
      else await api.abrirHerramienta(c.id, h.id);
      mostrarChat(c);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };
  const abrirPorId = (id: string) => {
    const h = herramientas.find((x) => x.id === id);
    if (h) void abrirHerramienta(h);
  };

  const ocupado = enviando || Boolean(conversacion?.pensando);
  const verPanel = () => {
    plegarChat(false);
    if (!actividad) history.pushState(null, '', '/panel');
    verActividad(true);
    setChatCampana(false);
  };
  const iniciarReel = async () => {
    if (creandoConversacionDeReel.current) return;
    creandoConversacionDeReel.current = true;
    const origen = location.href;
    setError(undefined);
    try {
      const nueva = await api.crear();
      if (location.href !== origen) {
        void refrescarLista();
        return;
      }
      setConversacion(nueva);
      mostrarChat(nueva, true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir un chat para el reel.');
    } finally {
      creandoConversacionDeReel.current = false;
    }
  };
  const entradaDeReel = !actividad && !chatCampana && !portada && idDeLaRuta() === conversacion?.id
    && new URLSearchParams(location.search).get('reel') === '1';
  const mostrarInicio = portada && !actividad && !chatCampana;
  const puedeCrearPieza = herramientas.some(h => h.id === 'pieza');
  const puedeAbrirEncargo = herramientas.some(h => h.id === 'encargo');
  const verConversaciones = () => { void refrescarLista(); historialMovil.current?.showModal(); };
  const accesoReels = !reelId && !!reels?.length ? <AccesoAReels lista={reels} /> : null;
  const cabeceraConversacion = !actividad && !chatCampana && !portada && conversacion;

  return (
    <div className="estudio-shell flex h-dvh flex-col overflow-clip">
      <dialog ref={historialMovil} id="historial" aria-labelledby="titulo-historial"
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        className="movimiento-dialogo m-auto max-h-[90dvh] w-[min(42rem,94vw)] overflow-hidden rounded-2xl border border-border bg-popover text-foreground shadow-xl backdrop:bg-black/60">
        <Historial conversaciones={conversaciones ?? []} actual={actividad || chatCampana || portada ? undefined : conversacion?.id}
          abrir={id => void abrir(id)} cerrar={() => historialMovil.current?.close()}
          gestionar={() => { historialMovil.current?.close(); gestionar(); }} />
      </dialog>
      <NavegacionEstudio
        inicio={mostrarInicio}
        viendoConversacion={!actividad && !chatCampana && !portada && Boolean(conversacion)}
        viendoPanel={actividad}
        creandoReel={entradaDeReel}
        planeandoCampana={chatCampana}
        catalogoAbierto={panel}
        campanasAbiertas={agenciaAbierta}
        puedeCrearPieza={puedeCrearPieza}
        puedeAbrirEncargo={puedeAbrirEncargo}
        nueva={() => void abrir()}
        foto={() => foto.current?.click()}
        pieza={() => abrirPorId('pieza')}
        reel={() => void iniciarReel()}
        encargo={() => abrirPorId('encargo')}
        nuevaCampana={() => nuevaCampana()}
        conversaciones={verConversaciones}
        campanas={() => gestionar()}
        panel={verPanel}
        catalogo={() => setPanel(true)}
      />
      <div className="estudio-mesa flex min-h-0 min-w-0 flex-1 flex-col">
        {!mostrarInicio && !cabeceraConversacion && accesoReels && <div className="estudio-utilidad">{accesoReels}</div>}
        {cabeceraConversacion && (
          <header className="grid shrink-0 grid-cols-[minmax(0,1fr)] gap-2 border-b border-border px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h1 className="max-w-full truncate font-display text-xl font-semibold">{cabeceraConversacion.titulo}</h1>
              {accesoReels}
            </div>
            <Recorrido c={cabeceraConversacion} />
          </header>
        )}

        <input ref={foto} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => void subirFotos(e.target.files)} />

        {actividad ? <Suspense fallback={<p role="status" className="p-6">Cargando panel…</p>}><PanelEstudio gestionar={gestionar} revision={revision} /></Suspense> : chatCampana ? <ChatCampana key={localChatCampana ?? 'chat-campana'} localInicial={localChatCampana} alCrear={() => refrescarPanel(n => n + 1)} /> : portada ? (
          <InicioEstudio conversaciones={conversaciones} reels={reels} accesoReels={accesoReels} error={error} preguntar={preguntarDesdeElOrbe}
            revision={revision} gestionar={gestionar}
            errorConversaciones={errorConversaciones} errorReels={errorReels} repetirLectura={() => void refrescarLista()}
            alResponder={() => setTimeout(() => setPortada(false), 2200)} continuar={() => setPortada(false)}
            historial={verConversaciones} abrir={id => void abrir(id)} foto={() => foto.current?.click()}
            pieza={() => abrirPorId('pieza')} reel={() => void iniciarReel()} encargo={() => abrirPorId('encargo')}
            campana={() => nuevaCampana()} puedeCrearPieza={puedeCrearPieza} puedeAbrirEncargo={puedeAbrirEncargo} />
        ) : (
          <>
            <main key={conversacion?.id} className="min-h-0 flex-1 overflow-y-auto">
              <div className="movimiento-vista mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-6 px-4 pb-10 pt-6" data-entrada="chat">
                {conversacion?.encargoCampana && <details className="hoja rounded-xl border border-border p-4" open={!conversacion.piezas.length}>
                  <summary className="cursor-pointer font-semibold">Encargo del director · {conversacion.encargoCampana.brief?.campana ?? conversacion.titulo}</summary>
                  <p className="mt-3 whitespace-pre-line text-sm">{conversacion.encargoCampana.indicaciones}</p>
                </details>}
                {conversacion?.mensajes.map((m) => (
                  <BurbujaMensaje key={m.id} m={m} c={conversacion} locales={locales} herramientas={herramientas} nuevo={!iniciales.current.has(m.id)} />
                ))}
                {conversacion?.piezas
                  .filter((p) => p.edicion)
                  .map((p) => (
                    <MesaDeEdicion key={`edicion-${p.id}`} conversacion={conversacion} pieza={p} />
                  ))}
                {conversacion && <ReelEnChat conversacionId={conversacion.id} localInicial={conversacion.hechos?.local} entradaDeReel={entradaDeReel} />}
                <div ref={fin} />
              </div>
            </main>
            <footer className="movimiento-vista shrink-0 space-y-3 px-4 pb-4 pt-2" data-entrada="chat">
              <AgenteTrabajando {...(conversacion ? { c: conversacion } : {})} />
              <PromptInput
                onSubmit={enviar}
                value={texto}
                onChange={setTexto}
                placeholder="Escribe al director o pide un cambio…"
                models={Object.keys(FORMATOS)}
                modelIcons={ICONOS}
                efforts={Object.keys(ESFUERZOS)}
                collapsedWidth={720}
                expandedWidth={720}
                submitDisabled={ocupado}
                className="mx-auto"
              />
              {error && <p className="text-center text-sm text-destructive">{error}</p>}
            </footer>
          </>
        )}
      </div>

      {panel && <PanelDeHerramientas herramientas={herramientas} abrir={abrirHerramienta} cerrar={() => setPanel(false)} />}
      {agenciaAbierta && <PanelAgencia localInicial={destinoAgencia.local} campanaInicial={destinoAgencia.campana}
        nueva={nuevaCampana} cerrar={() => { setAgenciaAbierta(false); refrescarPanel(n => n + 1); }} />}
    </div>
  );
}

function BurbujaMensaje({ m, c, locales, herramientas, nuevo }: { m: Mensaje; c: Conversacion; locales: Local[]; herramientas: Herramienta[]; nuevo: boolean }) {
  const imagenes = m.imagenes.map((id) => c.imagenes.find((i) => i.id === id)).filter((i): i is Conversacion['imagenes'][number] => Boolean(i));
  if (m.rol === 'usuario') {
    return (
      <div className={cn('flex flex-col items-end gap-2', nuevo && 'hoja-entra')}>
        {imagenes.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2">
            {imagenes.map((i) => (
              <img key={i.id} src={api.archivo(c.id, i.archivo)} alt={i.nombre} className="h-40 max-w-56 rounded-xl border border-border object-cover" />
            ))}
          </div>
        )}
        {m.texto && <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-cobalto px-4 py-2.5 text-sm font-medium wrap-anywhere text-white">{m.texto}</div>}
      </div>
    );
  }
  return (
    <div className={cn('flex gap-3', nuevo && 'hoja-entra')}>
      <span className="estudio-director-avatar" aria-hidden="true">
        <MascotaSociety pose="saludo" />
      </span>
      <div className="grid min-w-0 flex-1 gap-3">
        {m.texto && (
          <div className="hoja max-w-[68ch] rounded-2xl rounded-tl-sm border border-border px-4 py-3 text-[15px] leading-relaxed wrap-anywhere text-foreground [&_a]:text-acento [&_a]:underline [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_pre]:overflow-x-auto [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:pl-5">
            <Markdown>{m.texto}</Markdown>
          </div>
        )}
        {m.bloques.map((b) => (
          <BloqueDelMensaje key={b.id} b={b} c={c} locales={locales} herramientas={herramientas} />
        ))}
      </div>
    </div>
  );
}

function BloqueDelMensaje({ b, c, locales, herramientas }: { b: Bloque; c: Conversacion; locales: Local[]; herramientas: Herramienta[] }) {
  const pieza = 'pieza' in b ? c.piezas.find((p) => p.id === b.pieza) : undefined;
  switch (b.tipo) {
    case 'hechos':
      return <TarjetaHechos conversacion={c} bloque={b} locales={locales} />;
    case 'plan':
      return pieza ? <TarjetaPlan conversacion={c} bloque={b} pieza={pieza} /> : null;
    case 'progreso':
      return <TarjetaProgreso conversacion={c} {...(pieza ? { pieza } : {})} />;
    case 'pieza':
      return pieza ? <VisorPieza conversacion={c} pieza={pieza} mostrar={b.mostrar} /> : null;
    case 'herramienta': {
      const h = herramientas.find((x) => x.id === b.herramienta);
      return <TarjetaHerramienta conversacion={c} bloque={b} locales={locales} {...(h ? { herramienta: h } : {})} />;
    }
    case 'referencias':
      return <TarjetaReferencias conversacion={c} bloque={b} />;
    case 'conceptos':
      return <TarjetaConceptos conversacion={c} bloque={b} />;
    case 'encargo':
      return <TarjetaEncargo conversacion={c} bloque={b} locales={locales} />;
    case 'error':
      return <div className={cn('rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive')}>{b.texto}</div>;
  }
}
