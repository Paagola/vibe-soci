import { useId, useRef, useState } from 'react';
import { conceptosDe, contenidoDe, type ConceptoDeReel, type VistaDeReelWeb } from '@/lib/lienzoReel';
import { useReel } from './contexto';
import { ControlesDeParada } from './decisiones';
import { DialogoDeParada } from './dialogoDeParada';
import { LecturaDeReferencia } from './lecturaReferencia';

function ComparacionDeConceptos({ v, conceptos, cerrar }: { v: VistaDeReelWeb; conceptos: ConceptoDeReel[]; cerrar: () => void }) {
  const grupo = useId();
  const { ocupado } = useReel();
  const [seleccion, setSeleccion] = useState<string>();
  const elegido = v.paradas.concepto.estado === 'aprobada' ? v.paradas.concepto.aprobacion?.conceptoId : undefined;
  const eligiendo = contenidoDe(v, 'concepto')?.fase === 'conceptos' && !v.trabajo.avanzando;
  const lectura = v.lecturaReferencia?.lectura;
  const nombres = new Map(lectura ? [...lectura.mecanismos, ...lectura.recursos].map(r => [r.id, r.descripcion]) : []);

  if (!conceptos.length) return <p role="status">Ya no hay propuestas vigentes. Revisa la lectura para continuar.</p>;
  return (
    <fieldset disabled={ocupado} className="grid min-w-0 gap-3">
      <legend className="mb-2 font-semibold">{eligiendo ? 'Elige un concepto para aprobarlo' : 'Propuestas de la Parada 1'}</legend>
      {conceptos.map((c) => (
        <article key={c.id} className="grid gap-2 rounded-xl border border-tinta/15 bg-white/55 p-3">
          {eligiendo ? (
            <label className="flex min-h-8 cursor-pointer items-center gap-2 font-display text-lg">
              <input type="radio" name={grupo} value={c.id} checked={seleccion === c.id} className="size-4 shrink-0 accent-cobalto"
                onChange={() => setSeleccion(c.id)} />
              {c.titular}
            </label>
          ) : <h3 className="font-display text-lg">{c.titular}{elegido === c.id && <span className="ml-2 font-sans text-xs text-cobalto">Elegido</span>}</h3>}
          <p className="text-tinta/80">{c.gancho}</p>
          <dl className="grid gap-x-3 gap-y-1 sm:grid-cols-[max-content_1fr]">
            {c.conserva !== undefined && <><dt className="font-semibold">Conserva</dt><dd>{c.conserva.map(id => nombres.get(id) ?? id).join(' · ') || 'Ningún rasgo'}</dd></>}
            {c.cambia !== undefined && <><dt className="font-semibold">Cambia</dt><dd>{c.cambia.join(' · ') || 'Sin cambios'}</dd></>}
            {c.porQueCambia && <><dt className="font-semibold">Por qué</dt><dd>{c.porQueCambia}</dd></>}
          </dl>
        </article>
      ))}
      {eligiendo && <ControlesDeParada v={v} parada="concepto" conceptoId={conceptos.some(c => c.id === seleccion) ? seleccion : undefined}
        aprobar="Aprobar concepto" alDecidir={cerrar} firmaEnCampo />}
    </fieldset>
  );
}

// Los mandos quedan fuera del plano que desplaza y escala la cámara.
export function MandosDeReferencia({ v }: { v: VistaDeReelWeb }) {
  const { descartarAviso } = useReel();
  const [panel, setPanel] = useState<'lectura' | 'conceptos'>();
  const botonLectura = useRef<HTMLButtonElement>(null);
  const botonConceptos = useRef<HTMLButtonElement>(null);
  const lectura = v.lecturaReferencia;
  const conceptos = lectura ? conceptosDe(v) : [];
  const pendiente = contenidoDe(v, 'concepto')?.fase === 'lectura';
  const abrir = (destino: typeof panel) => { descartarAviso(); setPanel(destino); };
  const cerrar = () => {
    const origen = panel === 'conceptos' ? botonConceptos : botonLectura;
    setPanel(undefined);
    requestAnimationFrame(() => (origen.current ?? botonLectura.current)?.focus());
  };
  const clase = 'min-h-8 rounded-full px-3 text-xs font-semibold';

  if (!lectura) return null;
  return (
    <>
      <button ref={botonLectura} type="button" aria-haspopup="dialog" className={`${clase} ${pendiente ? 'bg-mostaza text-tinta' : 'bg-papel/15 text-papel'}`}
        onClick={() => abrir('lectura')}>{pendiente ? 'Revisar lectura' : 'Ver lectura'}</button>
      {conceptos.length > 0 && <button ref={botonConceptos} type="button" aria-haspopup="dialog" className={`${clase} bg-papel/15 text-papel`}
        onClick={() => abrir('conceptos')}>Comparar conceptos</button>}
      {panel === 'lectura' && (
        <DialogoDeParada titulo="Lectura de la referencia" cerrar={cerrar}>
          <LecturaDeReferencia v={v} lectura={lectura} cerrar={cerrar} />
        </DialogoDeParada>
      )}
      {panel === 'conceptos' && (
        <DialogoDeParada titulo="Comparar conceptos" cerrar={cerrar}>
          <ComparacionDeConceptos key={v.paradas.concepto.huellaVigente} v={v} conceptos={conceptos} cerrar={cerrar} />
        </DialogoDeParada>
      )}
    </>
  );
}
