/** Las tarjetas que el director pone dentro de sus mensajes: hechos del plato, plan de la pieza, progreso y resultado. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Camera, Check, ChevronLeft, ChevronRight, Download, GalleryHorizontal, ImageIcon, Loader2, Minus, Plus, RotateCcw, Sparkles, X } from 'lucide-react';
import { api, type Bloque, type Conversacion, type Elemento, type Formato, type Hechos, type Local, type Pieza } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Rueda } from './rueda';
import { Composicion } from './composicion';
import { Titular } from './society';
import { AGENTES, MesaEnVivo } from './mesa';

const marco = 'hoja rounded-xl border border-border';
const boton = 'inline-flex items-center justify-center gap-1.5 rounded-lg px-4 h-9 text-sm font-medium transition-all active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none';
const principal = cn(boton, 'h-11 rounded-full px-6 bg-primary text-primary-foreground font-display text-[17px] tracking-wide hover:brightness-95');
const secundario = cn(boton, 'h-11 rounded-full px-5 border border-input text-acento font-semibold hover:bg-accent');
/** Acciones de apoyo: sin borde, para no competir con la principal. */
const discreto = 'inline-flex items-center gap-1.5 rounded-md px-2.5 h-8 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground';
const campo = 'w-full rounded-lg border border-input bg-background/60 px-3 py-2 text-sm outline-none focus:border-ring focus:ring-1 focus:ring-ring/30';
const usd = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;

function Etiqueta({ children }: { children: React.ReactNode }) {
  return <span className="text-sm font-medium text-muted-foreground">{children}</span>;
}

function useEnvio() {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string>();
  const enviar = async (f: () => Promise<unknown>) => {
    setOcupado(true);
    setError(undefined);
    try {
      await f();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setOcupado(false);
    }
  };
  return { ocupado, error, enviar };
}

// ------------------------------------------------------------------ Hechos del plato

export function TarjetaHechos(p: { conversacion: Conversacion; bloque: Extract<Bloque, { tipo: 'hechos' }>; locales: Local[] }) {
  const [h, setH] = useState<Hechos>(p.bloque.propuesta);
  const [formato, setFormato] = useState<Formato | 'auto'>(p.bloque.formato ?? 'auto');
  const { ocupado, error, enviar } = useEnvio();
  const pendiente = p.bloque.estado === 'PENDIENTE';
  const img = (id?: string) => p.conversacion.imagenes.find((i) => i.id === id);
  const foto = img(h.foto);
  const ref = img(h.referencia);
  const cambiar = (i: number, e: Partial<Elemento>) => setH({ ...h, elementos: h.elementos.map((x, k) => (k === i ? { ...x, ...e } : x)) });
  const local = p.locales.find((l) => l.slug === h.local);

  if (!pendiente) {
    return (
      <div className={cn(marco, 'flex items-center gap-3 p-3 text-sm', p.bloque.estado === 'DESCARTADO' && 'opacity-60')}>
        {foto && <img src={api.archivo(p.conversacion.id, foto.archivo)} alt="" className="size-10 rounded-lg object-cover" />}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-medium">
            {p.bloque.estado === 'HECHO' ? <Check className="size-4 text-exito" /> : <X className="size-4" />}
            {h.plato}
          </div>
          <div className="truncate text-muted-foreground">
            {local?.nombre ?? h.local}: {h.elementos.map((e) => `${e.recuento ? `${e.recuento} ` : ''}${e.nombre}`).join(', ')}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(marco, 'overflow-hidden')}>
      <div className="px-4 pt-5">
        <Titular grande="La ficha" cursiva="del plato" />
        <p className="mt-2 text-sm text-muted-foreground">Lo que he visto en la foto. Corrige lo que no sea exacto: los textos solo dirán esto.</p>
      </div>
      <div className="flex gap-4 p-4">
        {foto && (
          <div className="flex shrink-0 flex-col gap-2">
            <img src={api.archivo(p.conversacion.id, foto.archivo)} alt="La foto del plato" className="h-32 w-24 rounded-xl object-cover" />
            {ref && (
              <div className="relative">
                <img src={api.archivo(p.conversacion.id, ref.archivo)} alt="La referencia" className="h-16 w-24 rounded-lg object-cover opacity-80" />
                <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">referencia</span>
              </div>
            )}
          </div>
        )}
        <div className="grid min-w-0 flex-1 gap-3">
          <div className="grid gap-1">
            <Etiqueta>Local</Etiqueta>
            <select disabled={Boolean(p.conversacion.encargoCampana)} className={campo} value={h.local} onChange={(e) => setH({ ...h, local: e.target.value })}>
              {!local && <option value={h.local}>{h.local}</option>}
              {p.locales.map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.nombre}, {l.ciudad}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1">
            <Etiqueta>Plato</Etiqueta>
            <input className={campo} value={h.plato} onChange={(e) => setH({ ...h, plato: e.target.value })} />
          </div>
          {p.conversacion.encargoCampana ? <p className="text-sm">Formato del calendario · {p.conversacion.encargoCampana.canal ?? p.conversacion.encargoCampana.formato} · {p.conversacion.encargoCampana.laminas} lámina(s)</p> : <label className="grid gap-1 text-sm font-medium text-muted-foreground">
            Formato de la pieza
            <select className={campo} value={formato} onChange={(e) => setFormato(e.target.value as Formato | 'auto')}>
              <option value="auto">Automático</option>
              <option value="post">Post</option>
              <option value="carrusel">Carrusel</option>
            </select>
          </label>}
        </div>
      </div>
      {p.conversacion.encargoCampana && p.conversacion.imagenes.filter(i => i.id !== h.referencia).length > 1 && <fieldset className="grid gap-2 px-4 pb-4">
        <legend className="text-sm font-medium">Foto de producto para cada lámina</legend>
        {Array.from({ length: p.conversacion.encargoCampana.laminas }, (_, i) => <label key={i} className="text-sm">Lámina {i + 1}
          <select className={campo} value={h.fotosPorLamina?.find(a => a.lamina === i + 1)?.foto ?? h.foto}
            onChange={e => setH({ ...h, fotosPorLamina: [...(h.fotosPorLamina ?? []).filter(a => a.lamina !== i + 1), { lamina: i + 1, foto: e.target.value }] })}>
            {p.conversacion.imagenes.filter(img => img.id !== h.referencia).map(img => <option key={img.id} value={img.id}>{img.nombre}</option>)}
          </select>
        </label>)}
      </fieldset>}
      <div className="grid gap-2 border-t border-border px-4 py-3">
        <div className="flex items-center justify-between">
          <Etiqueta>Lo que se ve en el plato</Etiqueta>
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setH({ ...h, elementos: [...h.elementos, { nombre: '', estado: '', recuento: null }] })}>
            <Plus className="inline size-3.5" /> Añadir
          </button>
        </div>
        {h.elementos.map((e, i) => (
          <div key={i} className="grid grid-cols-[3.5rem_1fr_1.4fr_auto] items-center gap-2">
            <input className={cn(campo, 'px-2 text-center')} inputMode="numeric" placeholder="nº" value={e.recuento ?? ''} onChange={(x) => cambiar(i, { recuento: x.target.value ? Math.max(1, Number.parseInt(x.target.value, 10) || 1) : null })} />
            <input className={campo} placeholder="elemento" value={e.nombre} onChange={(x) => cambiar(i, { nombre: x.target.value })} />
            <input className={campo} placeholder="cómo está" value={e.estado} onChange={(x) => cambiar(i, { estado: x.target.value })} />
            <button type="button" aria-label="Quitar" className="rounded-full p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" onClick={() => setH({ ...h, elementos: h.elementos.filter((_, k) => k !== i) })}>
              <Minus className="size-4" />
            </button>
          </div>
        ))}
        <div className="mt-1 grid gap-1">
          <Etiqueta>Qué quiere contar el local</Etiqueta>
          <textarea className={cn(campo, 'min-h-16 resize-y')} value={h.mensaje} onChange={(e) => setH({ ...h, mensaje: e.target.value })} />
        </div>
        <p className="text-xs text-muted-foreground">Los textos de las piezas solo dirán lo que pongas aquí. Corrige lo que no sea exacto.</p>
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/40 px-4 py-3">
        {error && <span className="mr-auto text-xs text-destructive">{error}</span>}
        <button type="button" className={secundario} disabled={ocupado} onClick={() => enviar(() => api.hechos(p.conversacion.id, p.bloque.id, { confirmar: false }))}>
          Descartar
        </button>
        <button type="button" className={principal} disabled={ocupado || !h.plato.trim() || !h.elementos.some((e) => e.nombre.trim())} onClick={() => enviar(() => api.hechos(p.conversacion.id, p.bloque.id, { confirmar: true, formato, hechos: { ...h, elementos: h.elementos.filter((e) => e.nombre.trim()) } }))}>
          {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Confirmar
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Plan de la pieza

const PAPEL: Record<string, string> = { portada: 'Portada', detalle: 'Detalle', ambiente: 'Ambiente', proceso: 'Proceso', dato: 'Dato', cierre: 'Cierre', post: 'Post' };

export function TarjetaPlan(p: { conversacion: Conversacion; bloque: { id: string; estado: string }; pieza: Pieza }) {
  const { ocupado, error, enviar } = useEnvio();
  const plan = p.pieza.plan;
  if (!plan) return null;
  const pendiente = p.bloque.estado === 'PENDIENTE';
  const nuevas = plan.diapositivas.filter((d, i) => d.visual.foto === 'generada' && (!p.pieza.rehacer.length || p.pieza.rehacer.includes(i + 1))).length;
  return (
    <div className={cn(marco, 'overflow-hidden', p.bloque.estado === 'DESCARTADO' && 'opacity-60')}>
      <div className="p-4">
        <Titular grande="Tu" cursiva={p.pieza.formato === 'carrusel' ? `carrusel de ${plan.diapositivas.length}` : (p.conversacion.encargoCampana?.canal === 'historia' ? 'historia' : 'post')} />
        {p.pieza.base && <p className="mt-1 text-sm text-muted-foreground">{`Ajuste${p.pieza.rehacer.length ? ` de la ${p.pieza.rehacer.join(', ')}` : ''}`}</p>}
        <p className="mt-1 max-w-[70ch] text-sm text-muted-foreground">{plan.idea}</p>
      </div>
      <ol className="grid gap-px border-t border-border bg-border">
        {plan.diapositivas.map((d, i) => {
          const rehace = !p.pieza.rehacer.length || p.pieza.rehacer.includes(i + 1);
          return (
            <li key={i} className={cn('flex items-center gap-3 px-4 py-2.5', rehace ? 'bg-card' : 'bg-muted text-muted-foreground')}>
              <span className="w-5 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
              <span className="flex size-9 items-center justify-center rounded-md bg-muted text-muted-foreground">
                <Camera className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm">{d.resumen}</div>
                <div className="text-xs text-muted-foreground">
                  {`${PAPEL[d.papel] ?? d.papel}, ${d.visual.foto === 'real' ? 'requiere un plan nuevo' : 'con una foto nueva'}${d.soloFoto ? ', sin texto' : ''}${!rehace ? '. Se queda igual' : ''}`}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-2 border-t border-border bg-muted/40 px-4 py-3">
        <span className="mr-auto text-xs text-muted-foreground">
          {`${nuevas} foto${nuevas === 1 ? '' : 's'} nueva${nuevas === 1 ? '' : 's'}, unos ${usd(p.pieza.costeEstimadoUsd)}`}
          {error && <span className="ml-2 text-destructive">{error}</span>}
        </span>
        {pendiente ? (
          <>
            <button type="button" className={secundario} disabled={ocupado} onClick={() => enviar(() => api.plan(p.conversacion.id, p.bloque.id, false))}>
              Descartar
            </button>
            <button type="button" className={principal} disabled={ocupado} onClick={() => enviar(() => api.plan(p.conversacion.id, p.bloque.id, true))}>
              {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Producir
            </button>
          </>
        ) : (
          <span className="text-xs font-medium">{p.bloque.estado === 'HECHO' ? 'Aprobado' : 'Descartado'}</span>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Progreso: el estudio en directo

/**
 * Mientras se planifica, una línea con el director. Mientras se produce, la mesa en vivo (./mesa.tsx): un marco por
 * lámina y los cursores de los agentes trabajando encima.
 */
export function TarjetaProgreso(p: { conversacion: Conversacion; pieza?: Pieza }) {
  const pieza = p.pieza;
  const pasos = pieza?.progreso ?? [];
  const visible = !pieza || pieza.estado === 'PRODUCIENDO' || pieza.estado === 'ERROR' || (pieza.estado === 'PROPUESTA' && !pieza.plan);
  if (!visible) return null;
  const plan = pieza?.plan;
  if (!pieza || !plan || pieza.estado === 'PROPUESTA') {
    const actual = [...pasos].reverse().find((x) => x.estado === 'en-curso') ?? pasos.at(-1);
    return (
      <div className={cn(marco, 'flex items-center gap-2.5 px-4 py-3 text-sm text-muted-foreground')}>
        <span className="relative flex size-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold" style={{ background: AGENTES.director.color, color: AGENTES.director.tinta }} title="Director">
          D
          <span className="absolute -right-0.5 -bottom-0.5 size-2.5 animate-pulse rounded-full bg-exito ring-2 ring-card" />
        </span>
        <span className="font-semibold text-foreground">Director</span>
        {actual?.texto ?? 'Preparando'}
        {pieza?.error && <span className="text-destructive">{pieza.error}</span>}
      </div>
    );
  }
  return <MesaEnVivo conversacion={p.conversacion} pieza={pieza} />;
}

// ------------------------------------------------------------------ La pieza terminada

export function VisorPieza(p: { conversacion: Conversacion; pieza: Pieza; mostrar?: number }) {
  const listas = useMemo(() => p.pieza.diapositivas.filter((d) => d.png), [p.pieza.diapositivas]);
  const [{ i, direccion }, seleccionar] = useState(() => ({
    i: Math.max(0, listas.findIndex((d) => d.n === p.mostrar)),
    direccion: 0,
  }));
  const ampliacion = useRef<HTMLDialogElement>(null);
  const [rueda, setRueda] = useState(false);
  // La composición se ve una vez por pieza en este navegador (y cuando se pide de nuevo).
  const clave = `compuesta-${p.pieza.id}`;
  const [repeticion, setRepeticion] = useState(() => (sessionStorage.getItem(clave) ? 0 : 1));
  useEffect(() => {
    sessionStorage.setItem(clave, '1');
  }, [clave]);
  if (!listas.length) return <div className={cn(marco, 'p-4 text-sm text-destructive')}>{p.pieza.error ?? 'No hay diapositivas.'}</div>;
  const actual = listas[Math.min(i, listas.length - 1)]!;
  const url = (r?: string) => (r ? api.archivo(p.conversacion.id, r) : '');
  const resumen = p.pieza.plan?.diapositivas[actual.n - 1]?.resumen;
  const ir = (k: number) => {
    seleccionar(anterior => k === anterior.i ? anterior : { i: k, direccion: Math.sign(k - anterior.i) });
    setRepeticion(0);
  };

  const flechas = (clase = '') => (
    <>
      {i > 0 && (
        <button type="button" aria-label="Anterior" onClick={(e) => (e.stopPropagation(), ir(i - 1))} className={cn('absolute left-2 top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white backdrop-blur hover:bg-black/60', clase)}>
          <ChevronLeft className="size-5" />
        </button>
      )}
      {i < listas.length - 1 && (
        <button type="button" aria-label="Siguiente" onClick={(e) => (e.stopPropagation(), ir(i + 1))} className={cn('absolute right-2 top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white backdrop-blur hover:bg-black/60', clase)}>
          <ChevronRight className="size-5" />
        </button>
      )}
    </>
  );

  return (
    <div className={cn(marco, 'visor-estudio overflow-hidden')}>
      <div className="visor-estudio__interior">
        <div className="flex min-w-0 justify-center p-4">
          <div className="mesa-de-luz relative w-full max-w-[316px] rounded-xl p-2" data-direccion-lamina={direccion || undefined}>
            <Composicion key={`${actual.n}-${repeticion}`} capas={(actual.capas ?? []).map(url)} final={url(actual.movil ?? actual.png)} alt={resumen ?? `Lámina ${actual.n}`} animar={repeticion > 0}
              className={direccion && !repeticion ? 'movimiento-lamina' : undefined} />
            <button type="button" aria-label="Ampliar lámina" className="absolute inset-2 cursor-zoom-in rounded-lg" onClick={() => ampliacion.current?.showModal()} />
            {flechas()}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 p-4">
          <div>
            <Titular grande="Así" cursiva="queda" />
            {p.pieza.formato === 'carrusel' && <p className="mt-1 text-sm font-semibold">{`Lámina ${actual.n} de ${p.pieza.plan?.diapositivas.length ?? listas.length}`}</p>}
            {p.pieza.plan && listas.length < p.pieza.plan.diapositivas.length && <p className="mt-1 text-sm text-destructive">{`Entrega incompleta. Hay ${listas.length} láminas disponibles.`}</p>}
            {resumen && <p className="mt-1 text-sm text-muted-foreground">{resumen}</p>}
            {actual.problemas.length > 0 && (
              <p className="mt-2 flex items-start gap-1.5 text-sm text-destructive">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" /> {actual.problemas[0]}
              </p>
            )}
          </div>
          {(actual.decisiones?.length ?? 0) > 0 && (
            <div>
              <h4 className="text-sm font-medium">Lo que decidió el director</h4>
              <ul className="mt-1.5 space-y-1.5 text-sm text-muted-foreground">
                {actual.decisiones!.map((t, k) => (
                  <li key={k} className="flex gap-2">
                    <span aria-hidden="true" className="mt-2 size-1.5 shrink-0 rounded-full bg-acento" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {listas.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Láminas">
              {listas.map((d, k) => (
                <button type="button" aria-pressed={k === Math.min(i, listas.length - 1)} aria-label={`Lámina ${d.n}`} key={d.n} onClick={() => ir(k)} className={cn('overflow-hidden rounded-[6px] ring-1 ring-offset-2 ring-offset-card transition', k === Math.min(i, listas.length - 1) ? 'ring-acento' : 'ring-transparent opacity-65 hover:opacity-100')}>
                  <img src={url(d.movil ?? d.png)} alt="" className="h-[72px] w-[54px] object-cover" />
                </button>
              ))}
            </div>
          )}
          <div className="mt-auto grid gap-2">
            <button type="button" className={cn(principal, 'justify-self-start')} onClick={() => setRepeticion((x) => x + 1)}>
              <RotateCcw className="size-4" /> Ver cómo se compuso
            </button>
            <div className="flex flex-wrap items-center gap-1">
              <a className={discreto} href={url(actual.png)} download={`${p.pieza.id}-${String(actual.n).padStart(2, '0')}.png`}>
                <Download className="size-4" /> Descargar esta
              </a>
              {listas.length > 1 && (
                <button type="button" className={discreto} onClick={() => listas.forEach((d, k) => setTimeout(() => descargar(url(d.png), `${p.pieza.id}-${String(d.n).padStart(2, '0')}.png`), k * 250))}>
                  <ImageIcon className="size-4" /> Todas
                </button>
              )}
              {listas.length > 1 && (
                <button type="button" className={discreto} onClick={() => setRueda(true)}>
                  <GalleryHorizontal className="size-4" /> En rueda
                </button>
              )}
            </div>
          </div>
          {p.pieza.costeRealUsd !== undefined && <p className="text-xs text-tenue">Fotos de esta pieza: {usd(p.pieza.costeRealUsd)}</p>}
        </div>
      </div>
      {rueda && (
        <Rueda
          titulo={p.pieza.formato === 'carrusel' ? 'Carrusel' : (p.conversacion.encargoCampana?.canal === 'historia' ? 'Historia' : 'Post')}
          items={listas.map((d) => ({ title: `${d.n}. ${p.pieza.plan?.diapositivas[d.n - 1]?.resumen ?? ''}`.slice(0, 60), image: url(d.png), href: url(d.png) }))}
          alCerrar={() => setRueda(false)}
        />
      )}
      <dialog ref={ampliacion} aria-label="Vista ampliada de la lámina" className="movimiento-dialogo m-auto max-h-none max-w-none bg-transparent p-0 text-foreground backdrop:bg-black/85"
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
        onKeyDown={e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            ir(Math.max(0, Math.min(listas.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1))));
          }
        }}>
          <div className="relative" data-direccion-lamina={direccion || undefined}>
            <img key={actual.n} src={url(actual.png)} alt={resumen ?? `Lámina ${actual.n}`} loading="lazy"
              className={cn('max-h-[88dvh] max-w-[92vw] rounded-md object-contain', direccion !== 0 && 'movimiento-lamina')} />
            {flechas('p-2')}
            <button type="button" autoFocus aria-label="Cerrar vista ampliada" className="absolute right-2 top-2 rounded-full bg-black/75 p-2 text-white hover:bg-black" onClick={() => ampliacion.current?.close()}>
              <X className="size-5" />
            </button>
          </div>
      </dialog>
    </div>
  );
}

function descargar(href: string, nombre: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = nombre;
  a.click();
}
