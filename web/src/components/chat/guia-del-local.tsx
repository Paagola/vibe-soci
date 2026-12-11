import { useEffect, useId, useState, type Ref } from 'react';
import { bibliotecaDeElementos } from '@/lib/bibliotecaDeElementos';
import type { ModoGuiaReel } from '@/lib/reelEnChat';

export function GuiaDelLocal({ localInicial, bloqueado, campo, modo = 'manual', fotosRef, avisoFotos, alCambiarFotos }: {
  localInicial?: string; bloqueado: boolean; campo: string; modo?: ModoGuiaReel;
  fotosRef?: Ref<HTMLInputElement>; avisoFotos?: string; alCambiarFotos?: () => void;
}) {
  const ayudaFotos = useId();
  const [locales, setLocales] = useState<Array<{slug: string; nombre: string}>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const peticion = new AbortController();
    void bibliotecaDeElementos.locales(peticion.signal).then(setLocales, () => {
      if (!peticion.signal.aborted) setError(true);
    });
    return () => peticion.abort();
  }, []);
  return <fieldset disabled={bloqueado} className="space-y-3 rounded-xl border border-border p-3">
    <legend className="px-1 font-semibold">{modo === 'automatica' ? 'Material del local' : 'Guía 3D del local'}</legend>
    {error && <p role="alert">No se pudieron cargar los locales. Vuelve a abrir el chat.</p>}
    {locales?.length === 0 && <p role="status">Da de alta un local en el estudio antes de preparar el reel.</p>}
    <label className="grid gap-1">
      Local del reel
      <select className={campo} name="guia-local" required key={locales ? 'lista' : 'carga'}
        defaultValue={locales?.find(l => l.slug === localInicial)?.slug ?? ''}>
        <option value="">{locales ? 'Elige un local registrado' : 'Cargando locales…'}</option>
        {locales?.map(l => <option key={l.slug} value={l.slug}>{l.nombre}</option>)}
      </select>
    </label>
    {modo === 'automatica' ? <>
      <label className="grid gap-1">
        Fotos de platos del local
        <input ref={fotosRef} className={campo} type="file" name="guia-fotos" accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          multiple required aria-invalid={Boolean(avisoFotos)} aria-describedby={avisoFotos ? `${ayudaFotos} ${avisoFotos}` : ayudaFotos}
          onChange={alCambiarFotos} />
      </label>
      <p id={ayudaFotos} className="text-muted-foreground">De una a tres fotos JPG o PNG, hasta 3 MiB cada una.</p>
      <label className="flex min-h-11 items-center gap-2">
        <input type="checkbox" name="guia-permiso" required className="size-4 shrink-0 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" />
        Tengo permiso para usar este material. Autorizo el envío a Gemini para preparar los encuadres y a Happy Wan para generar el vídeo cuando autorice cada etapa.
      </label>
    </> : <CamposGuiaManual campo={campo} />}
  </fieldset>;
}

function CamposGuiaManual({ campo }: { campo: string }) {
  return <>
    <label className="grid gap-1">Idea del reel<textarea className={campo} name="guia-idea" required maxLength={400} rows={2} /></label>
    <p>Exporta tres fotogramas verticales 9:16 de la escena 3D de tu local. Cada PNG admite hasta 3 MiB.</p>
    <div className="grid gap-2 sm:grid-cols-3">
      {['Inicio', 'Desarrollo', 'Cierre'].map((momento, i) => <label key={momento} className="grid gap-1">
        PNG de {momento.toLowerCase()}
        <input type="file" className={campo} accept="image/png,.png" name={`guia-png-${i}`} required />
      </label>)}
    </div>
    <div className="grid gap-2 sm:grid-cols-2">
      {([['camara', 'Cámara y movimiento'], ['posicion', 'Posición y encuadre'], ['continuidad', 'Continuidad entre momentos'], ['objetos', 'Objetos del plano']] as const).map(([id, etiqueta]) =>
        <label key={id} className="grid gap-1">{etiqueta}
          <textarea className={campo} name={`guia-${id}`} required maxLength={1000} rows={2} />
        </label>)}
    </div>
    <label className="flex min-h-11 items-center gap-2">
      <input type="checkbox" name="guia-permiso" required />
      Tengo permiso para usar la guía y la referencia de este local.
    </label>
  </>;
}
