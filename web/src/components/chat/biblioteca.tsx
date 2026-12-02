import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Clapperboard, GalleryHorizontalEnd, Image as ImagenIcono, Play } from 'lucide-react';
import type { Formato, ResumenConversacion } from '@/lib/api';
import { reels, type ResumenDeReel, type VistaDeReelWeb } from '@/lib/reels';
import { useReel } from '@/components/reel/contexto';
import { estadoDe } from '@/components/reel/acceso';
import { MascotaSociety } from './mascota';

export type PiezaReciente = {
  resumen: ResumenConversacion;
  formato?: Formato;
  estado?: string;
  idea?: string;
  laminas?: number;
  imagenes: string[];
  salida?: boolean;
};

const fechaCorta = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' });

const tituloDe = (p: PiezaReciente) => p.idea?.match(/^«([^»]+)»/)?.[1] || p.idea || p.resumen.titulo;

export function BibliotecaReciente({ piezas, abrir, historial, error, reintentar }: {
  piezas?: PiezaReciente[];
  abrir: (id: string) => void;
  historial: () => void;
  error: boolean;
  reintentar: () => void;
}) {
  // Primero las piezas con láminas terminadas; los borradores conservan su propio estado.
  const destacadas = piezas && [...piezas].sort((a, b) => Number(Boolean(b.salida)) - Number(Boolean(a.salida))).slice(0, 3);
  const pendientes = piezas?.filter(p => p.estado && p.estado !== 'Lista' && !destacadas?.includes(p)).slice(0, 2);
  return <section className="estudio-biblioteca" aria-labelledby="estudio-piezas">
    <header className="estudio-seccion">
      <h2 id="estudio-piezas">Publicaciones recientes</h2>
      <button type="button" className="estudio-enlace" onClick={historial}>Ver conversaciones <ArrowUpRight aria-hidden="true" size={15} /></button>
    </header>
    {destacadas?.length ? <ul className="estudio-contactos">
      {destacadas.map(p => <li key={p.resumen.id}>
        <button type="button" className="estudio-pieza" onClick={() => abrir(p.resumen.id)}>
          <span className="estudio-pieza__previa" data-apilada={p.imagenes.length > 1 || undefined} aria-hidden="true">
            <ImagenIcono size={27} strokeWidth={1.2} />
            {p.imagenes.map((url, i) => <img
              key={url} src={url} alt="" draggable={false} decoding="async" loading={i === 0 ? 'eager' : 'lazy'}
              onLoad={e => { e.currentTarget.dataset.enfocada = ''; }}
              onError={e => { e.currentTarget.hidden = true; }}
            />)}
          </span>
          <span className="estudio-pieza__rotulo">
            {p.formato === 'carrusel' || (!p.formato && p.resumen.tipos?.includes('carrusel')) ? <GalleryHorizontalEnd aria-hidden="true" size={15} /> : <ImagenIcono aria-hidden="true" size={15} />}
            <span>{p.formato === 'carrusel' || (!p.formato && p.resumen.tipos?.includes('carrusel')) ? 'Carrusel' : 'Post'}</span>
            {p.laminas && p.laminas > 1 ? <span>{p.laminas} láminas</span> : null}
          </span>
          <span className="estudio-pieza__titulo" title={p.idea || p.resumen.titulo}>{tituloDe(p)}</span>
          <span className="estudio-pieza__rotulo">
            <time dateTime={p.resumen.actualizada}>{fechaCorta.format(new Date(p.resumen.actualizada))}</time>
            {p.estado && <span>{p.estado}</span>}
            {!p.salida && p.imagenes.length > 0 && <span>Foto de partida</span>}
          </span>
        </button>
      </li>)}
    </ul> : error ? <div className="estudio-vacio estudio-vacio--error">
      <MascotaSociety pose="conexion" />
      <div>
        <p role="alert">No se pudieron cargar las piezas.</p>
        <button type="button" className="estudio-enlace" onClick={reintentar}>Volver a cargar</button>
      </div>
    </div> : <p className="estudio-vacio" role="status">{destacadas ? 'Las piezas que prepares aparecerán aquí.' : 'Cargando piezas…'}</p>}
    {!!pendientes?.length && <div className="estudio-pendientes">
      <h3>Publicaciones pendientes</h3>
      <ul>{pendientes.map(p => <li key={p.resumen.id}>
        <button type="button" onClick={() => abrir(p.resumen.id)}>
          <span>{tituloDe(p)}</span><small>{p.estado}</small><ArrowUpRight aria-hidden="true" size={15} />
        </button>
      </li>)}</ul>
    </div>}
  </section>;
}

export function ReelsRecientes({ lista, error }: { lista?: ResumenDeReel[]; error: boolean }) {
  const { activar, reelId } = useReel();
  const recientes = lista?.slice(0, 2);
  return <section className="estudio-biblioteca" aria-labelledby="estudio-reels">
    <header className="estudio-seccion">
      <h2 id="estudio-reels">Reels</h2>
    </header>
    {recientes?.length ? <ul className="estudio-tiras-reel">
      {recientes.map(r => <ReelReciente key={r.reelId} reel={r} abrir={() => activar(r.reelId)} activo={Boolean(reelId)} />)}
    </ul> : <p className="estudio-vacio" role={error ? 'alert' : 'status'}>{error ? 'No se pudieron cargar los reels.' : lista ? 'Los reels que prepares aparecerán aquí.' : 'Cargando reels…'}</p>}
  </section>;
}

function ReelReciente({ reel, abrir, activo }: { reel: ResumenDeReel; abrir: () => void; activo: boolean }) {
  const [medios, setMedios] = useState<VistaDeReelWeb['medios']>();
  const [duracion, setDuracion] = useState<{ url: string; segundos: number }>();
  const [controles, mostrarControles] = useState<string>();
  const [fallo, setFallo] = useState<string>();
  const reproductor = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (activo) return;
    let vigente = true;
    void reels.leer(reel.reelId).then(v => { if (vigente) setMedios(v.medios); }, () => {});
    return () => { vigente = false; };
  }, [activo, reel.reelId, reel.fecha, reel.paso]);

  const video = medios?.master?.preview ?? medios?.master?.url ?? medios?.videos.find(v => v.url)?.url;
  const fotograma = medios?.portada ?? medios?.fotogramas[0]?.url;
  const poster = fotograma ?? medios?.analisis[0]?.url;
  const referencia = !video && !fotograma ? medios?.referencia : undefined;
  const url = video ?? referencia;
  const segundos = duracion?.url === url ? duracion?.segundos : undefined;
  const reloj = segundos === undefined ? undefined : `${Math.floor(segundos / 60)}:${String(Math.floor(segundos % 60)).padStart(2, '0')}`;
  const titulo = reel.local || reel.reelId;

  return <li className="estudio-reel">
    <div className="estudio-reel__previa">
      <Clapperboard size={25} aria-hidden="true" strokeWidth={1.2} />
      {url && fallo !== url ? <>
        <video ref={reproductor} key={url} src={url} poster={poster} controls={controles === url} tabIndex={controles === url ? 0 : -1} playsInline preload="metadata"
          aria-label={`${referencia ? 'Referencia' : 'Vista previa'} de ${titulo}`}
          onLoadedMetadata={e => {
            const v = e.currentTarget;
            if (Number.isFinite(v.duration)) {
              setDuracion({ url, segundos: v.duration });
              if (!poster && v.currentTime === 0 && v.duration > 0) v.currentTime = Math.min(.12, v.duration / 4);
            }
          }}
          onError={() => setFallo(url)} />
        {controles !== url && <button type="button" className="estudio-reel__reproducir"
          aria-label={`Reproducir ${referencia ? 'referencia' : 'vista previa'} de ${titulo}`}
          onClick={() => {
            mostrarControles(url);
            void reproductor.current?.play().catch(() => {});
            reproductor.current?.focus();
          }}>
          <Play size={16} aria-hidden="true" fill="currentColor" />
        </button>}
      </>
        : poster ? <img src={poster} alt="" loading="lazy" decoding="async" onError={e => { e.currentTarget.hidden = true; }} /> : null}
      {(reloj || referencia) && <span className="estudio-reel__tiempo">{[referencia && 'Referencia', reloj].filter(Boolean).join(' · ')}</span>}
    </div>
    <button type="button" className="estudio-reel__abrir" onClick={abrir} aria-label={`Abrir reel ${titulo}`}>
      <span>{titulo}</span><ArrowUpRight aria-hidden="true" size={15} />
    </button>
    <p>{estadoDe(reel)}</p>
  </li>;
}
