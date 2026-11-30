/**
 * Acceso fijo a los reels en curso cuando el lienzo está cerrado: sin él, al salir de un reel (o al navegar por
 * el chat) no había ningún sitio desde el que volver. Lista los reels del servidor (`GET /api/reels`) y abre el
 * elegido con `activar`, que vuelve a poner el lienzo de fondo.
 */
import { useEffect, useState } from 'react';
import { Clapperboard, ChevronUp } from 'lucide-react';
import { useReel } from './contexto';
import { reels, type ResumenDeReel } from '@/lib/reels';

const ETIQUETA_PARADA: Record<string, string> = {
  concepto: 'Parada 1 · concepto', fotogramas: 'Parada 2 · fotogramas',
  control_tanda: 'Parada 3 · control y tanda', master: 'Parada 4 · máster',
};

function estadoDe(r: ResumenDeReel): string {
  if (r.paradaPendiente) return `Tu decisión · ${ETIQUETA_PARADA[r.paradaPendiente.parada] ?? r.paradaPendiente.parada}`;
  if (r.avanzando) return 'En curso';
  if (r.paso === 'entregado') return 'Entregado';
  if (r.paso === 'bloqueado') return 'Bloqueado';
  return r.paso;
}

export function AccesoAReels() {
  const { reelId, activar } = useReel();
  const [lista, setLista] = useState<ResumenDeReel[]>([]);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (reelId) return;
    let vivo = true;
    const leer = () => reels.listar().then((r) => { if (vivo) setLista(r.reels); }, () => {});
    leer();
    const t = window.setInterval(leer, 5000);
    return () => { vivo = false; window.clearInterval(t); };
  }, [reelId]);

  if (reelId || lista.length === 0) return null;
  const ordenados = [...lista].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const vivos = ordenados.filter((r) => r.paso !== 'entregado');
  const principal = vivos[0] ?? ordenados[0]!;
  const atencion = ordenados.some((r) => r.paradaPendiente);

  return (
    <div className="fixed left-20 top-4 z-40 flex flex-col items-start gap-2">
      <div className="cristal flex items-center gap-1 rounded-full py-1 pl-1 pr-1 text-sm text-[#ece8dc] shadow-lg">
        <button
          type="button"
          onClick={() => activar(principal.reelId)}
          className="flex items-center gap-2 rounded-full px-3 py-1.5 hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#9ba8ff]"
          aria-label={`Volver al reel ${principal.local || principal.reelId}: ${estadoDe(principal)}`}
        >
          <span className="relative flex size-2.5">
            {atencion || principal.avanzando ? <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#f5c518] opacity-75 motion-reduce:hidden" /> : null}
            <span className={`relative inline-flex size-2.5 rounded-full ${principal.paradaPendiente ? 'bg-[#f5c518]' : principal.avanzando ? 'bg-[#2440e0]' : 'bg-[#12a36b]'}`} />
          </span>
          <Clapperboard className="size-4" aria-hidden />
          <span className="font-medium">Reel {principal.local || principal.reelId}</span>
          <span className="opacity-70">· {estadoDe(principal)}</span>
        </button>
        {ordenados.length > 1 ? (
          <button
            type="button"
            onClick={() => setAbierto((a) => !a)}
            aria-expanded={abierto}
            aria-label="Ver todos los reels"
            className="flex items-center gap-1 rounded-full px-2 py-1.5 hover:bg-white/10"
          >
            {ordenados.length} <ChevronUp className={`size-4 transition-transform ${abierto ? '' : 'rotate-180'}`} aria-hidden />
          </button>
        ) : null}
      </div>
      {abierto ? (
        <ul className="cristal max-h-80 w-80 overflow-auto rounded-2xl p-1 text-sm text-[#ece8dc] shadow-lg">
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
