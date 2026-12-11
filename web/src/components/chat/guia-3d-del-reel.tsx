import { useId, type Ref } from 'react';
import { guia3DVigente, type ReelChat } from '@/lib/reelEnChat';

export function Guia3DDelReel({ reel, etapa, titulo, vistaPrevia }: {
  reel: ReelChat; etapa: 'propuesta' | 'video'; titulo: Ref<HTMLHeadingElement>; vistaPrevia?: string;
}) {
  const estadoId = useId();
  const guia = reel.guia3D;
  const vigente = guia3DVigente(reel, etapa);
  const estado = vigente ? 'Vigente para esta revisión.'
    : guia?.motivo || (guia?.estado === 'preparando' ? 'Preparando la guía para esta escena…'
      : guia?.estado === 'vigente' || guia?.estado === 'obsoleta' ? 'La guía 3D pertenece a otra revisión.'
        : guia?.estado === 'fallida' ? 'No se pudo preparar la guía 3D.' : 'La guía 3D todavía no está disponible.');

  return <div className="space-y-2 rounded-xl border border-border p-3">
    <h3 ref={titulo} tabIndex={-1} aria-describedby={estadoId} className="font-semibold">Guía 3D de la escena</h3>
    <p id={estadoId} className={vigente ? 'text-muted-foreground' : 'wrap-anywhere'}>{estado}</p>
    {vigente && guia?.referencias?.length ? <ul aria-label="Fotogramas de la guía 3D" className={vistaPrevia ? 'grid grid-cols-3 gap-2' : 'space-y-1'}>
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
