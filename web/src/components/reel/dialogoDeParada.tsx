import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useReel } from './contexto';

export function DialogoDeParada({ titulo, cerrar, children, revisionDeAcciones, mostrarAviso = true }: {
  titulo: string; cerrar: () => void; children: ReactNode; revisionDeAcciones?: string; mostrarAviso?: boolean;
}) {
  const id = useId();
  const dialogo = useRef<HTMLDialogElement>(null);
  const encabezado = useRef<HTMLHeadingElement>(null);
  const alerta = useRef<HTMLParagraphElement>(null);
  const { aviso: avisoDelReel } = useReel();
  const aviso = mostrarAviso ? avisoDelReel : undefined;
  useLayoutEffect(() => {
    const nodo = dialogo.current;
    if (nodo && !nodo.open) {
      nodo.showModal();
      encabezado.current?.focus();
    }
  }, []);
  useLayoutEffect(() => {
    if (aviso) alerta.current?.scrollIntoView({ block: 'nearest' });
  }, [aviso]);
  useLayoutEffect(() => {
    // Una instantánea del servidor puede retirar el control que tenía el foco.
    if (dialogo.current?.open && document.activeElement === document.body) encabezado.current?.focus();
  }, [revisionDeAcciones]);

  return (
    <dialog ref={dialogo} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); cerrar(); }}
      className="movimiento-dialogo m-auto max-h-[90dvh] w-[min(42rem,94vw)] overflow-y-auto rounded-2xl bg-papel p-0 text-tinta shadow-2xl backdrop:bg-black/65 [&_:focus-visible]:outline-cobalto">
      <header className="flex items-start gap-2 border-b border-tinta/15 px-4 py-3 sm:px-6">
        <h2 id={id} ref={encabezado} tabIndex={-1} className="font-display my-auto min-w-0 flex-1 text-xl sm:text-2xl">{titulo}</h2>
        <button type="button" aria-label="Cerrar" onClick={cerrar} className="grid size-9 shrink-0 place-items-center rounded-lg hover:bg-tinta/10">
          <X className="size-5" aria-hidden="true" />
        </button>
      </header>
      <div className="grid gap-3 px-4 py-4 text-sm break-words sm:px-6">
        {children}
        {aviso && <p ref={alerta} role="alert" className="rounded-xl border border-tinta/25 bg-mostaza/30 p-3">{aviso}</p>}
      </div>
    </dialog>
  );
}
