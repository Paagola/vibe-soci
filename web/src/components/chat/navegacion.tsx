import { useId, useRef } from 'react';
import { Activity, CalendarDays, Camera, ChevronDown, ClipboardList, Ellipsis, Film, House, LayoutGrid, MessagesSquare, Plus, Sparkles, type LucideIcon } from 'lucide-react';

interface AccesoProps {
  icono: LucideIcon;
  etiqueta: string;
  breve?: string;
  nombre?: string;
  onClick?: () => void;
  deshabilitado?: boolean;
  actual?: boolean;
  dialogo?: boolean;
  controla?: string;
  abierto?: boolean;
  destinoMenu?: string;
  estilo?: 'crear' | 'mas';
}

function Acceso({ icono: Icono, etiqueta, breve, nombre, onClick, deshabilitado, actual, dialogo, controla, abierto, destinoMenu, estilo }: AccesoProps) {
  return (
    <button type="button" className="estudio-navegacion__boton" data-estilo={estilo}
      onClick={onClick} disabled={deshabilitado} aria-label={nombre}
      aria-current={actual ? 'page' : undefined} aria-haspopup={dialogo ? 'dialog' : undefined}
      aria-controls={controla} aria-expanded={abierto} popoverTarget={destinoMenu}>
      <span className="estudio-navegacion__simbolo" aria-hidden="true">
        <Icono size={17} strokeWidth={1.8} />
      </span>
      {breve ? (
        <>
          <span className="estudio-navegacion__larga">{etiqueta}</span>
          <span className="estudio-navegacion__breve">{breve}</span>
        </>
      ) : <span>{etiqueta}</span>}
      {estilo === 'crear' && <ChevronDown className="estudio-navegacion__flecha" aria-hidden="true" size={14} />}
    </button>
  );
}

export function NavegacionEstudio(p: {
  inicio: boolean;
  viendoConversacion: boolean;
  viendoPanel: boolean;
  creandoReel: boolean;
  planeandoCampana: boolean;
  catalogoAbierto: boolean;
  campanasAbiertas: boolean;
  puedeCrearPieza: boolean;
  puedeAbrirEncargo: boolean;
  nueva: () => void;
  foto: () => void;
  pieza: () => void;
  reel: () => void;
  encargo: () => void;
  nuevaCampana: () => void;
  conversaciones: () => void;
  campanas: () => void;
  panel: () => void;
  catalogo: () => void;
}) {
  const idCrear = useId();
  const idMas = useId();
  const crear = useRef<HTMLDivElement>(null);
  const mas = useRef<HTMLDivElement>(null);
  const elegir = (menu: HTMLDivElement | null, accion: () => void) => {
    menu?.hidePopover();
    accion();
  };

  return (
    <nav className="estudio-navegacion" aria-label="Estudio" data-mas-activo={p.viendoPanel || p.catalogoAbierto || undefined}>
      <div className="estudio-navegacion__destinos" role="group" aria-label="Vistas">
        <Acceso icono={House} etiqueta="Inicio" actual={p.inicio} onClick={p.nueva} />
        <Acceso icono={MessagesSquare} etiqueta="Conversaciones" breve="Chat" actual={p.viendoConversacion}
          dialogo controla="historial" onClick={p.conversaciones} />
        <Acceso icono={CalendarDays} etiqueta="Campañas" actual={p.planeandoCampana} dialogo abierto={p.campanasAbiertas} onClick={p.campanas} />
      </div>
      <div className="estudio-navegacion__grupo" role="group" aria-label="Gestión">
        <Acceso icono={Activity} etiqueta="Actividad" actual={p.viendoPanel} onClick={p.panel} />
        <Acceso icono={LayoutGrid} etiqueta="Herramientas" dialogo abierto={p.catalogoAbierto} onClick={p.catalogo} />
      </div>
      <Acceso icono={Plus} etiqueta="Crear" estilo="crear" destinoMenu={idCrear} />
      <div ref={crear} id={idCrear} popover="auto" className="estudio-navegacion__menu" data-menu="crear"
        role="group" aria-labelledby={idCrear + '-titulo'}>
        <h2 id={idCrear + '-titulo'}>Crear</h2>
        <Acceso icono={Sparkles} etiqueta="Post o carrusel" deshabilitado={!p.puedeCrearPieza} onClick={() => elegir(crear.current, p.pieza)} />
        <Acceso icono={Film} etiqueta="Nuevo reel" actual={p.creandoReel} onClick={() => elegir(crear.current, p.reel)} />
        <Acceso icono={Camera} etiqueta="Subir foto" onClick={() => elegir(crear.current, p.foto)} />
        <div className="estudio-navegacion__regla" />
        <Acceso icono={ClipboardList} etiqueta="Nuevo encargo" deshabilitado={!p.puedeAbrirEncargo} onClick={() => elegir(crear.current, p.encargo)} />
        <Acceso icono={CalendarDays} etiqueta="Nueva campaña" actual={p.planeandoCampana} onClick={() => elegir(crear.current, p.nuevaCampana)} />
        <Acceso icono={MessagesSquare} etiqueta="Nueva conversación" onClick={() => elegir(crear.current, p.nueva)} />
      </div>
      <Acceso icono={Ellipsis} etiqueta="Más" estilo="mas" destinoMenu={idMas} />
      <div ref={mas} id={idMas} popover="auto" className="estudio-navegacion__menu" data-menu="mas"
        role="group" aria-labelledby={idMas + '-titulo'}>
        <h2 id={idMas + '-titulo'}>Más</h2>
        <Acceso icono={Activity} etiqueta="Actividad" actual={p.viendoPanel} onClick={() => elegir(mas.current, p.panel)} />
        <Acceso icono={LayoutGrid} etiqueta="Herramientas" dialogo abierto={p.catalogoAbierto} onClick={() => elegir(mas.current, p.catalogo)} />
      </div>
    </nav>
  );
}
