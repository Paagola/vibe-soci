/**
 * Acceso fijo a los reels en curso cuando el lienzo está cerrado: sin él, al salir de un reel (o al navegar por
 * el chat) no había ningún sitio desde el que volver. Lista los reels del servidor (`GET /api/reels`) y abre el
 * elegido con `activar`, que vuelve a poner el lienzo de fondo.
 */
import { useEffect, useState } from 'react';
import { Clapperboard, ChevronUp } from 'lucide-react';
import { useReel } from './contexto';
import { reels, type ResumenDeReel } from '@/lib/reels';
import { ETIQUETA_DE_PASO, type PasoDeReel } from '@/lib/lienzoReel';

const ETIQUETA_PARADA: Record<string, string> = {
  concepto: 'Parada 1 · concepto', fotogramas: 'Parada 2 · fotogramas',
  control_tanda: 'Parada 3 · control y tanda', master: 'Parada 4 · máster',
};

export function estadoDe(r: ResumenDeReel): string {
  if (r.paradaPendiente) return `Tu decisión · ${ETIQUETA_PARADA[r.paradaPendiente.parada] ?? r.paradaPendiente.parada}`;
  if (r.avanzando) return 'En curso';
  if (r.paso === 'entregado') return 'Entregado';
  if (r.paso === 'bloqueado') return 'Bloqueado';
  return ETIQUETA_DE_PASO[r.paso as PasoDeReel] ?? r.paso;
}

export function useListaDeReels() {
  const activo = Boolean(useReel().reelId);
  const [lista, setLista] = useState<ResumenDeReel[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (activo) return;
    let vivo = true;
    const leer = () => reels.listar().then(({ reels }) => {
      if (!vivo) return;
      setLista(reels.sort((a, b) => b.fecha.localeCompare(a.fecha)));
      setError(false);
    }, () => { if (vivo) setError(true); });
    leer();
    const t = window.setInterval(leer, 5000);
    return () => { vivo = false; window.clearInterval(t); };
  }, [activo]);
  return { lista, error };
}

export function AccesoAReels({ lista: ordenados }: { lista?: ResumenDeReel[] }) {
  const { reelId, activar } = useReel();
  const [abierto, setAbierto] = useState(false);
  if (reelId || !ordenados?.length) return null;
  const vivos = ordenados.filter((r) => r.paso !== 'entregado');
  const principal = vivos[0] ?? ordenados[0]!;
  const atencion = ordenados.some((r) => r.paradaPendiente);

  return (
    <div className="estudio-acceso-reels">
      <div className="cristal flex min-w-0 items-center gap-1 rounded-full p-1 text-sm text-papel">
        <button
          type="button"
          onClick={() => { setAbierto(false); activar(principal.reelId); }}
          className="flex min-w-0 items-center gap-2 rounded-full px-3 py-1.5 hover:bg-white/10"
          aria-label={`Volver al reel ${principal.local || principal.reelId}: ${estadoDe(principal)}`}
        >
          <span className="relative flex size-2.5 shrink-0">
            {atencion || principal.avanzando ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#f5c518] opacity-75 motion-reduce:hidden" /> : null}
            <span className={`relative inline-flex size-2.5 rounded-full ${principal.paradaPendiente ? 'bg-[#f5c518]' : principal.avanzando ? 'bg-[#2440e0]' : 'bg-[#12a36b]'}`} />
          </span>
          <Clapperboard className="size-4 shrink-0" aria-hidden />
          <span className="truncate font-medium">Reel {principal.local || principal.reelId}</span>
          <span className="estudio-acceso-reels__estado">· {estadoDe(principal)}</span>
        </button>
        {ordenados.length > 1 ? (
          <button
            type="button"
            onClick={() => setAbierto((a) => !a)}
            aria-expanded={abierto}
            className="flex items-center gap-1 rounded-full px-2 py-1.5 hover:bg-white/10"
          >
            <span>{ordenados.length}<span className="sr-only"> reels, ver todos</span></span> <ChevronUp className={`size-4 transition-transform ${abierto ? '' : 'rotate-180'}`} aria-hidden />
          </button>
        ) : null}
      </div>
      {abierto ? (
        <ul className="cristal estudio-acceso-reels__lista max-h-80 overflow-auto rounded-2xl p-1 text-sm text-papel">
          {ordenados.map((r) => (
            <li key={r.reelId}>
              <button
                type="button"
                onClick={() => { setAbierto(false); activar(r.reelId); }}
                className="flex w-full flex-col items-start rounded-xl px-3 py-2 text-left hover:bg-white/10"
              >
                <span className="font-medium">{r.local || r.reelId}</span>
                <span className="text-xs opacity-70">{estadoDe(r)} · {new Date(r.fecha).toLocaleString('es-ES')}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
