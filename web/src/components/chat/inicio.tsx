import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, CalendarDays, Camera, Clapperboard, ClipboardList, GalleryHorizontalEnd } from 'lucide-react';
import MorphOrb from '@/components/ui/ai-thiking-orb-and-input';
import { api, type ResumenConversacion } from '@/lib/api';
import { BibliotecaReciente, ReelsRecientes, type PiezaReciente } from './biblioteca';
import { MascotaSociety } from './mascota';
import { Planificacion } from './planificacion';
import type { ResumenDeReel } from '@/lib/reels';

type Props = {
  conversaciones?: ResumenConversacion[];
  reels?: ResumenDeReel[];
  accesoReels?: React.ReactNode;
  revision: number;
  gestionar: (local?: string, campana?: string) => void;
  error?: string;
  errorConversaciones: boolean;
  errorReels: boolean;
  repetirLectura: () => void;
  preguntar: React.ComponentProps<typeof MorphOrb>['onSubmit'];
  alResponder: () => void;
  continuar: () => void;
  historial: () => void;
  abrir: (id: string) => void;
  foto: () => void;
  pieza: () => void;
  reel: () => void;
  encargo: () => void;
  campana: () => void;
  puedeCrearPieza: boolean;
  puedeAbrirEncargo: boolean;
};

const estados = { PROPUESTA: 'Por aprobar', PRODUCIENDO: 'En producción', LISTA: 'Lista', ERROR: 'Requiere revisión', DESCARTADA: 'Descartada' };

function usePiezasRecientes(conversaciones?: ResumenConversacion[]) {
  const candidatas = useMemo(() => conversaciones?.filter(c => c.tipos?.some(t => t === 'carrusel' || t === 'post')).slice(0, 6), [conversaciones]);
  const [leidas, setLeidas] = useState<PiezaReciente[]>();
  useEffect(() => {
    if (!candidatas?.length) return;
    let vigente = true;
    void Promise.all(candidatas.map(async (resumen): Promise<PiezaReciente> => {
      try {
        const c = await api.leer(resumen.id);
        const piezas = c.piezas.filter(p => p.estado !== 'DESCARTADA');
        const pieza = piezas.at(-1);
        if (!pieza) return { resumen, imagenes: c.imagenes.slice(0, 1).map(i => api.archivo(c.id, i.archivo)) };
        const salida = pieza.diapositivas.filter(d => d.movil || d.png).slice(0, 3).map(d => api.archivo(c.id, (d.movil ?? d.png)!));
        return {
          resumen, formato: pieza.formato, estado: estados[pieza.estado], idea: pieza.plan?.idea,
          laminas: pieza.plan?.diapositivas.length ?? (salida.length || undefined),
          imagenes: salida.length ? salida : c.imagenes.slice(0, 1).map(i => api.archivo(c.id, i.archivo)),
          salida: salida.length > 0,
        };
      } catch {
        return { resumen, imagenes: [] };
      }
    })).then(piezas => { if (vigente) setLeidas(piezas); });
    return () => { vigente = false; };
  }, [candidatas]);
  return candidatas?.length === 0 ? [] : leidas;
}

export function InicioEstudio(p: Props) {
  const piezas = usePiezasRecientes(p.conversaciones);
  return <main className="estudio-inicio">
    <div className="estudio-inicio__interior">
      <header className="estudio-inicio__cabecera">
        <h1>Estudio creativo</h1>
        {p.accesoReels}
      </header>
      <div className="estudio-inicio__mesa">
        <Planificacion revision={p.revision} abrir={p.abrir} gestionar={p.gestionar} />
        <div className="estudio-inicio__herramientas">
          <section className="estudio-inicio__director" aria-labelledby="estudio-director">
            <div className="estudio-inicio__director-cabecera">
              <h2 id="estudio-director" className="estudio-inicio__director-titulo">Habla con el director</h2>
              <p>Cuéntame qué quieres publicar.</p>
            </div>
            <div className="estudio-inicio__director-mascota" aria-hidden="true">
              <MascotaSociety pose="saludo" className="estudio-inicio__mascota-saludo" />
              <MascotaSociety pose="espera" className="estudio-inicio__mascota-espera" />
            </div>
            <div className="estudio-inicio__orbe">
              <MorphOrb onSubmit={p.preguntar} minThinkMs={1800} onAnswered={p.alResponder} onContinue={p.continuar} />
            </div>
            {p.error && <p role="alert" className="estudio-inicio__error">{p.error}</p>}
          </section>
          <section className="estudio-inicio__acciones" aria-labelledby="estudio-crear">
            <h2 id="estudio-crear">Empezar un proyecto</h2>
            <div className="estudio-inicio__formatos">
              <Accion icono={GalleryHorizontalEnd} titulo="Post o carrusel" onClick={p.pieza} disabled={!p.puedeCrearPieza} principal />
              <Accion icono={Clapperboard} titulo="Nuevo reel" onClick={p.reel} />
            </div>
            <div className="estudio-inicio__atajos">
              <Accion icono={Camera} titulo="Subir foto" onClick={p.foto} />
              <Accion icono={ClipboardList} titulo="Encargo" onClick={p.encargo} disabled={!p.puedeAbrirEncargo} />
              <Accion icono={CalendarDays} titulo="Nueva campaña" onClick={p.campana} />
            </div>
          </section>
        </div>
      </div>
      <div className="estudio-inicio__proyectos">
        <BibliotecaReciente piezas={piezas} abrir={p.abrir} historial={p.historial} error={p.errorConversaciones} reintentar={p.repetirLectura} />
        <ReelsRecientes lista={p.reels} error={p.errorReels} />
      </div>
    </div>
  </main>;
}

function Accion({ icono: Icono, titulo, onClick, principal, disabled }: {
  icono: typeof Camera; titulo: string; onClick: () => void; principal?: boolean; disabled?: boolean;
}) {
  return <button type="button" className={principal ? 'accion-perla' : undefined} onClick={onClick} disabled={disabled}>
    <Icono aria-hidden="true" size={18} strokeWidth={1.7} />
    <span>{titulo}</span>
    <ArrowUpRight aria-hidden="true" size={15} strokeWidth={1.75} />
  </button>;
}
