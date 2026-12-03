import { useEffect, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { estadoPieza, formatoPieza, hoy } from '@/components/agencia';
import { agencia, type PiezaCampana } from '@/lib/agencia';

const diaSemana = new Intl.DateTimeFormat('es', { weekday: 'short' });
const fechaCompleta = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long' });
const intervalo = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', year: 'numeric' });

function desplazar(dia: Date, dias: number) {
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate() + dias, 12);
}

function fechaClave(dia: Date) {
  const mes = String(dia.getMonth() + 1).padStart(2, '0');
  const fecha = String(dia.getDate()).padStart(2, '0');
  return `${dia.getFullYear()}-${mes}-${fecha}`;
}

type Publicacion = { pieza: PiezaCampana; local: string; nombreLocal: string; campana: string; nombreCampana: string; indice: number };

export function Planificacion({ revision, abrir, gestionar }: {
  revision: number;
  abrir: (id: string) => void;
  gestionar: (local?: string, campana?: string) => void;
}) {
  const hoyClave = hoy();
  const [fecha, setFecha] = useState(() => new Date(hoyClave + 'T12:00:00'));
  const [intento, reintentar] = useState(0);
  const [agenda, setAgenda] = useState<{ porFecha: Map<string, Publicacion[]>; simulado: boolean }>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let vigente = true;
    setError(false);
    async function cargar() {
      try {
        const { locales, simulado } = await agencia.locales();
        const agendas = await Promise.all(locales.map(local => agencia.leer(local.slug)));
        const porFecha = new Map<string, Publicacion[]>();
        agendas.forEach((agendaLocal, posicion) => {
          const local = locales[posicion]!;
          for (const campana of agendaLocal.campanas) {
            campana.piezas.forEach((pieza, indice) => {
              const lista = porFecha.get(pieza.fecha) ?? [];
              lista.push({ pieza, indice, local: local.slug, nombreLocal: local.nombre, campana: campana.id, nombreCampana: campana.nombre });
              porFecha.set(pieza.fecha, lista);
            });
          }
        });
        if (vigente) setAgenda({ porFecha, simulado });
      } catch {
        if (vigente) setError(true);
      }
    }
    void cargar();
    return () => { vigente = false; };
  }, [revision, intento]);

  const lunes = desplazar(fecha, -((fecha.getDay() + 6) % 7));
  const dias = Array.from({ length: 7 }, (_, indice) => desplazar(lunes, indice));
  const clave = fechaClave(fecha);
  const publicaciones = agenda?.porFecha.get(clave) ?? [];
  const simulado = agenda?.simulado ?? false;

  return (
    <section className="estudio-plan" aria-labelledby="estudio-plan-titulo">
      <header className="estudio-plan__cabecera">
        <div>
          <h2 id="estudio-plan-titulo">Calendario editorial</h2>
          <p aria-live="polite">{intervalo.formatRange(lunes, dias[6]!)}</p>
        </div>
        <div className="estudio-plan__semana" role="group" aria-label="Cambiar semana">
          <button type="button" aria-label="Semana anterior" onClick={() => setFecha(d => desplazar(d, -7))}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" onClick={() => setFecha(new Date(hoyClave + 'T12:00:00'))}>Hoy</button>
          <button type="button" aria-label="Semana siguiente" onClick={() => setFecha(d => desplazar(d, 7))}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
      </header>
      <div className="estudio-plan__dias" role="group" aria-label="Días de la semana">
        {dias.map(dia => {
          const id = fechaClave(dia);
          const cantidad = agenda?.porFecha.get(id)?.length ?? 0;
          return (
            <button type="button" key={id} onClick={() => setFecha(dia)} aria-pressed={id === clave}
              aria-current={id === hoyClave ? 'date' : undefined}
              aria-label={fechaCompleta.format(dia) + (cantidad ? `, ${cantidad} ${cantidad === 1 ? 'publicación' : 'publicaciones'}` : '')}>
              <span>{diaSemana.format(dia)}</span>
              <time dateTime={id}>{dia.getDate()}</time>
              {cantidad > 0 && <span className="estudio-plan__cantidad" aria-hidden="true">{cantidad}</span>}
            </button>
          );
        })}
      </div>
      <div className="estudio-plan__dia">
        <div className="estudio-plan__resumen">
          <h3 aria-live="polite">{fechaCompleta.format(fecha)}</h3>
          <button type="button" className="estudio-enlace" onClick={() => gestionar()}>Ver campañas <ArrowUpRight size={15} aria-hidden="true" /></button>
        </div>
        {error && <div role="alert" className="estudio-plan__mensaje">
          <p>No se pudo actualizar el calendario.</p>
          <button className="estudio-enlace" type="button" onClick={() => reintentar(n => n + 1)}>Volver a cargar</button>
        </div>}
        {!error && !publicaciones.length && <p className="estudio-plan__mensaje" role="status">{agenda ? 'No hay publicaciones previstas para este día.' : 'Cargando publicaciones…'}</p>}
        {!!publicaciones.length && <ul className="estudio-plan__publicaciones">
          {publicaciones.map(({ pieza, local, nombreLocal, campana, nombreCampana, indice }) => (
            <li key={JSON.stringify([local, campana, indice])}>
              <button type="button" onClick={() => pieza.conversacion ? abrir(pieza.conversacion) : gestionar(local, campana)}>
                <span className="estudio-plan__formato" data-formato={pieza.formato}>{formatoPieza(pieza)}</span>
                <span className="estudio-plan__pieza">
                  <strong>{pieza.enfoque || nombreCampana}</strong>
                  <small>{nombreLocal} · {nombreCampana}</small>
                </span>
              <small className="estudio-plan__estado">{estadoPieza(pieza, simulado).texto}</small>
                <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>}
      </div>
    </section>
  );
}
