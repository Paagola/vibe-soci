import { useId, type Ref } from 'react';
import { guia3DVigente, type ReelChat } from '@/lib/reelEnChat';

export function Guia3DDelReel({ reel, etapa, titulo, vistaPrevia }: {
  reel: ReelChat; etapa: 'propuesta' | 'video'; titulo: Ref<HTMLHeadingElement>; vistaPrevia?: string;
}) {
  const estadoId = useId();
  const guia = reel.guia3D;
  const nombre = reel.automatica ? 'Encuadres del reel' : 'Guía 3D de la escena';
  const vigente = guia3DVigente(reel, etapa);
  const estado = vigente ? 'Vigente para esta revisión.'
    : guia?.motivo || (guia?.estado === 'preparando' ? (reel.automatica ? 'Preparando los encuadres con IA…' : 'Preparando la guía para esta escena…')
      : guia?.estado === 'vigente' || guia?.estado === 'obsoleta' ? (reel.automatica ? 'Los encuadres pertenecen a otra revisión.' : 'La guía 3D pertenece a otra revisión.')
        : guia?.estado === 'fallida' ? (reel.automatica ? 'No se pudieron preparar los encuadres.' : 'No se pudo preparar la guía 3D.')
          : reel.automatica ? 'Los encuadres estarán disponibles después de la preparación.' : 'La guía 3D todavía no está disponible.');

  return <div className="space-y-2 rounded-xl border border-border p-3">
    <h3 ref={titulo} tabIndex={-1} aria-describedby={estadoId} className="font-semibold">{nombre}</h3>
    {reel.automatica && reel.estado === 'por_autorizar' && (
      <div>
        <h4 className="font-semibold">Idea propuesta</h4>
        <p className="whitespace-pre-wrap wrap-anywhere">{reel.propuesta.idea}</p>
      </div>
    )}
    <p id={estadoId} className={vigente ? 'text-muted-foreground' : 'wrap-anywhere'}>{estado}</p>
    {vigente && guia?.referencias?.length ? <ul aria-label={reel.automatica ? 'Fotogramas propuestos' : 'Fotogramas de la guía 3D'} className={vistaPrevia ? 'grid grid-cols-3 gap-2' : 'space-y-1'}>
      {guia.referencias.map(({ etiqueta, sha256 }) => <li key={`${etiqueta}-${sha256}`} className="wrap-anywhere">
        {vistaPrevia && <img src={`${vistaPrevia}/${encodeURIComponent(sha256)}`} alt="" width={270} height={480} className="mb-1 h-auto w-full rounded-md" />}
        {etiqueta}
      </li>)}
    </ul> : null}
    {vigente && guia?.restricciones && <dl className="space-y-1 wrap-anywhere">
      <div><dt className="font-semibold">Cámara</dt><dd>{guia.restricciones.camara}</dd></div>
      <div><dt className="font-semibold">Posición</dt><dd>{guia.restricciones.posicion}</dd></div>
      <div><dt className="font-semibold">Continuidad</dt><dd>{guia.restricciones.continuidad}</dd></div>
      <div><dt className="font-semibold">Objetos</dt><dd>{guia.restricciones.objetos}</dd></div>
    </dl>}
  </div>;
}
