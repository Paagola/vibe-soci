/**
 * La tipografía y los estados de Society en el chat.
 */
import type { Conversacion } from '@/lib/api';
import { cn } from '@/lib/utils';
import { MascotaSociety } from './mascota';

export function Destello({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('destello inline-block size-[0.42em] align-top', className)}>
      <path fill="currentColor" d="M12 0c.6 6.2 5.8 11.4 12 12-6.2.6-11.4 5.8-12 12-.6-6.2-5.8-11.4-12-12C6.2 11.4 11.4 6.2 12 0Z" />
    </svg>
  );
}

/** Titular DynaPuff de Society con peso de énfasis para la segunda parte. */
export function Titular(p: { grande: string; cursiva?: string; tamano?: 'md' | 'lg' | 'xl'; className?: string; destello?: boolean }) {
  const tam = p.tamano === 'xl' ? 'text-[64px] sm:text-[84px]' : p.tamano === 'lg' ? 'text-[44px]' : 'text-[34px]';
  return (
    <h3 className={cn('titulo-society', tam, p.className)}>
      {p.grande}
      {p.cursiva && <span className="titulo-enfasis ml-[0.18em] text-[0.92em]">{p.cursiva}</span>}
      {p.destello !== false && <Destello className="ml-1" />}
    </h3>
  );
}

/** Lo que está haciendo el agente ahora mismo, sacado de la conversación (o nada si está parado). */
export function actividadDe(c?: Conversacion): { texto: string; detalle?: string } | undefined {
  if (!c) return undefined;
  const bloques = c.mensajes.flatMap((m) => m.bloques);
  const produciendo = c.piezas.find((p) => p.estado === 'PRODUCIENDO');
  if (produciendo) {
    const paso = [...produciendo.progreso].reverse().find((x) => x.estado === 'en-curso');
    const total = produciendo.plan?.diapositivas.length ?? 0;
    const listas = produciendo.diapositivas.filter((d) => d.png).length;
    const texto = paso ? paso.texto.replace(/^Foto nueva de la diapositiva/, 'Fotografiando la lámina').replace(/^Diseño de la diapositiva/, 'Componiendo la lámina') : 'Montando la pieza';
    return { texto, ...(total ? { detalle: `${listas} de ${total} listas` } : {}) };
  }
  const editando = c.piezas.find((p) => p.edicion);
  if (editando) {
    const a = editando.agentes?.at(-1);
    return { texto: a ? a.accion : 'Retocando las capas', detalle: `${editando.edicion!.laminas.length === 1 ? 'lámina' : 'láminas'} ${editando.edicion!.laminas.join(', ')}` };
  }
  const planificando = c.piezas.find((p) => p.estado === 'PROPUESTA' && !p.plan);
  if (planificando) return { texto: [...planificando.progreso].reverse().find((x) => x.estado === 'en-curso')?.texto ?? 'Planificando cada lámina' };
  const refs = bloques.find((b) => b.tipo === 'referencias' && b.estado === 'BUSCANDO');
  if (refs && refs.tipo === 'referencias') return { texto: refs.progreso.at(-1) ?? 'Buscando referencias en Pinterest' };
  if (bloques.some((b) => b.tipo === 'conceptos' && b.estado === 'BUSCANDO')) return { texto: 'Pensando tres maneras de contarlo' };
  const herramienta = bloques.find((b) => b.tipo === 'herramienta' && b.estado === 'EN_CURSO');
  if (herramienta && herramienta.tipo === 'herramienta') return { texto: herramienta.progreso.at(-1) ?? 'Trabajando con la herramienta' };
  if (c.pensando) return { texto: 'El director está pensando' };
  return undefined;
}

export function AgenteTrabajando({ c }: { c?: Conversacion }) {
  const a = actividadDe(c);
  return (
    <div role="status" aria-atomic="true" className={cn('estudio-director-estado', !a && 'h-0')}>
      {a && (
        <div className="cristal estudio-director-estado__ficha movimiento-estado">
          <MascotaSociety pose="espera" />
          <span className="estudio-director-estado__texto">
            <span key={a.texto} className="relevo">{a.texto}</span>
            {a.detalle && <small>{a.detalle}</small>}
          </span>
        </div>
      )}
    </div>
  );
}
