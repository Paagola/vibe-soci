import { CalendarDays, Camera, ClipboardList, LayoutDashboard, LayoutGrid, MessagesSquare, Plus, Sparkles, type LucideIcon } from 'lucide-react';

function Acceso({ icono: Icono, etiqueta, nombre = etiqueta, principal, onClick, deshabilitado, actual, dialogo, controla, abierto }: {
  icono: LucideIcon;
  etiqueta: string;
  nombre?: string;
  principal?: boolean;
  onClick: () => void;
  deshabilitado?: boolean;
  actual?: boolean;
  dialogo?: boolean;
  controla?: string;
  abierto?: boolean;
}) {
  return (
    <button type="button" className="estudio-lateral__boton" data-principal={principal ? '' : undefined} onClick={onClick} disabled={deshabilitado}
      title={nombre} aria-label={nombre} aria-current={actual ? 'page' : undefined}
      aria-haspopup={dialogo ? 'dialog' : undefined} aria-controls={controla} aria-expanded={abierto}>
      <span className="estudio-lateral__aro" aria-hidden="true"><Icono size={18} strokeWidth={1.75} /></span>
      <span className="estudio-lateral__etiqueta">{etiqueta}</span>
    </button>
  );
}

export function NavegacionEstudio(p: {
  inicio: boolean;
  viendoPanel: boolean;
  catalogoAbierto: boolean;
  campanasAbiertas: boolean;
  puedeCrearPieza: boolean;
  puedeAbrirEncargo: boolean;
  nueva: () => void;
  foto: () => void;
  pieza: () => void;
  encargo: () => void;
  conversaciones: () => void;
  campanas: () => void;
  panel: () => void;
  catalogo: () => void;
}) {
  return (
    <nav className="estudio-lateral" aria-label="Estudio">
      <div className="estudio-lateral__grupo" role="group" aria-label="Herramientas principales">
        <Acceso icono={Plus} etiqueta="Nueva" nombre="Nueva conversación" principal actual={p.inicio} onClick={p.nueva} />
        <Acceso icono={Camera} etiqueta="Subir foto" onClick={p.foto} />
        <Acceso icono={Sparkles} etiqueta="Post o carrusel" deshabilitado={!p.puedeCrearPieza} onClick={p.pieza} />
        <Acceso icono={ClipboardList} etiqueta="Encargo" deshabilitado={!p.puedeAbrirEncargo} onClick={p.encargo} />
      </div>
      <div className="estudio-lateral__grupo" role="group" aria-label="Gestión del estudio">
        <Acceso icono={MessagesSquare} etiqueta="Conversaciones" dialogo controla="historial" onClick={p.conversaciones} />
        <Acceso icono={CalendarDays} etiqueta="Campañas" dialogo abierto={p.campanasAbiertas} onClick={p.campanas} />
        <Acceso icono={LayoutDashboard} etiqueta="Panel" nombre="Panel del estudio" actual={p.viendoPanel} onClick={p.panel} />
      </div>
      <div className="estudio-lateral__grupo" role="group" aria-label="Herramientas secundarias">
        <Acceso icono={LayoutGrid} etiqueta="Más herramientas" dialogo abierto={p.catalogoAbierto} onClick={p.catalogo} />
      </div>
    </nav>
  );
}
