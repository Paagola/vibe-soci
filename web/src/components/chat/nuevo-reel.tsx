/**
 * Tarjeta «Nuevo reel» del chat (fase 9, interfaz, tarea 3): vídeo de referencia (subida a disco por
 * `POST /api/reels/subidas`, o una ruta bajo `diseno/` o datos), duración declarada (la propone el servidor al sondear el
 * MP4), local, platos con su inventario propuesto, nota y mezcla inicial (rótulos y audio con licencia y uso comercial).
 * Al crear: `POST /api/reels` con la comanda (`comandaDelFormulario`), el lienzo pasa al fondo y arranca el primer paso.
 */
import { useEffect, useState } from 'react';
import { Clapperboard, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import type { Local } from '@/lib/api';
import { avisoDeAudio, comandaDelFormulario, type FormularioDeReel, type PlatoDelFormulario, type Privacidad, type UsoComercial } from '@/lib/formularioReel';
import { ErrorDeReel, subirAlReel } from '@/lib/reels';
import { EncargoPorPlanos } from './encargoPorPlanos';
import { conciliarLocal, descartarBorrador, guardarBorrador, leerBorrador, localDeLaLista, nombreDeArchivo } from '@/lib/borradorDeReel';
import { useReel } from '@/components/reel/contexto';

const campo = 'w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-acento';
const etiqueta = 'grid gap-1 text-sm';
const nuevoPlato = (): PlatoDelFormulario => ({ nombre: '', elementos: [{ nombre: '', estado: '', recuento: '' }] });

type ResultadoDeSubida = Awaited<ReturnType<typeof subirAlReel>>;

/**
 * Subida de archivo operable con teclado (SOCI-56): el `<input type=file>` queda en el orden de foco, visualmente
 * oculto (`sr-only`, no `hidden`), y la etiqueta que lo envuelve dibuja el anillo de foco con `focus-within`.
 * `alSubir` recibe también el nombre original para mostrarlo en lugar de la ruta del servidor.
 */
function Subida({ acepta, texto, alSubir }: { acepta: string; texto: string; alSubir: (s: ResultadoDeSubida, nombre: string) => void }) {
  const [progreso, setProgreso] = useState<number>();
  const [fallo, setFallo] = useState<string>();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-acento">
        {progreso !== undefined ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
        {progreso !== undefined ? `Subiendo ${Math.round(progreso * 100)} %` : texto}
        <input type="file" accept={acepta} className="sr-only" disabled={progreso !== undefined} onChange={(e) => {
          const archivo = e.target.files?.[0];
          e.target.value = '';
          if (!archivo) return;
          setFallo(undefined);
          setProgreso(0);
          subirAlReel(archivo, setProgreso).then((s) => alSubir(s, archivo.name), (err: Error) => setFallo(err.message)).finally(() => setProgreso(undefined));
        }} />
      </label>
      {fallo && <span role="alert" className="text-xs text-destructive">{fallo}</span>}
    </span>
  );
}

export function TarjetaNuevoReel({ locales, cerrar }: { locales: Local[]; cerrar: () => void }) {
  const { crear } = useReel();
  const guardado = leerBorrador();
  const [f, setF] = useState<FormularioDeReel>(guardado?.f ?? {
    local: locales[0]?.slug ?? '', marca: locales[0]?.nombre, privacidad: 'real_cliente', nota: '',
    referencia: { ruta: '', duracionS: '' }, platos: [nuevoPlato()], rotulos: [''],
  });
  const [nombres, setNombres] = useState<Record<string, string>>(guardado?.nombres ?? {});
  const [editarRuta, setEditarRuta] = useState(false);
  // El borrador sobrevive al desmontaje (p. ej. al dar de alta un local); se descarta al crear o al cerrar a propósito.
  useEffect(() => { guardarBorrador({ f, nombres }); }, [f, nombres]);
  // El local de un borrador antiguo puede no existir ya (o no haberse cargado): se elige el primero disponible.
  const [avisoDeLocal, setAvisoDeLocal] = useState<string>();
  useEffect(() => {
    // Con el aviso en pantalla el local queda vacío hasta que la persona elija: no se rellena con el primero.
    const c = conciliarLocal(f.local, locales, !avisoDeLocal);
    if (!c) return;
    setF((x) => ({ ...x, local: c.local, marca: c.marca }));
    if (c.aviso) setAvisoDeLocal(c.aviso);
  }, [locales, f.local, avisoDeLocal]);
  const recordar = (ruta: string, nombre: string) => setNombres((n) => ({ ...n, [ruta]: nombre }));
  const cerrarYDescartar = () => { descartarBorrador(); cerrar(); };
  const [errores, setErrores] = useState<string[]>([]);
  const [creando, setCreando] = useState(false);
  const cambiar = (c: Partial<FormularioDeReel>) => setF((x) => ({ ...x, ...c }));
  const cambiarPlato = (i: number, c: Partial<PlatoDelFormulario>) => setF((x) => ({ ...x, platos: x.platos.map((p, j) => (j === i ? { ...p, ...c } : p)) }));
  const aviso = avisoDeAudio(f.audio);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = comandaDelFormulario(f);
    if (!r.ok) return setErrores(r.errores);
    if (!localDeLaLista(f.local, locales)) return setErrores(['El local elegido ya no existe: elige otro de la lista.']);
    setErrores([]);
    setCreando(true);
    try {
      await crear(r.comanda as unknown as Record<string, unknown>);
      descartarBorrador();
      cerrar();
    } catch (err) {
      // El 400 trae el motivo de cada campo (`detalles`, con su ruta): se enseñan todos, no solo el resumen.
      const detalles = err instanceof ErrorDeReel ? err.detalles : [];
      setErrores([(err as Error).message, ...detalles.filter((d) => d !== (err as Error).message)]);
    } finally {
      setCreando(false);
    }
  };

  return (
    <form onSubmit={(e) => void enviar(e)} aria-labelledby="titulo-nuevo-reel" className="hoja grid gap-4 rounded-xl border border-border p-4 sm:p-5">
      <header className="flex items-center gap-2">
        <Clapperboard className="size-5 text-acento" />
        <h2 id="titulo-nuevo-reel" className="mr-auto font-display text-xl font-semibold">Nuevo reel</h2>
        <button type="button" onClick={cerrarYDescartar} className="rounded-lg p-1.5 hover:bg-accent" aria-label="Cerrar el formulario"><X className="size-4" /></button>
      </header>

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">Vídeo de referencia</legend>
        <div className="flex flex-wrap items-center gap-2">
          <Subida acepta="video/mp4" texto="Subir MP4" alSubir={(s, nombre) => { recordar(s.ruta, nombre); setEditarRuta(false); cambiar({ referencia: { ruta: s.ruta, duracionS: s.duracionS !== undefined ? String(s.duracionS) : f.referencia.duracionS } }); }} />
          <span className="text-xs text-muted-foreground">o escribe su ruta (bajo <code>diseno/</code> o la carpeta de datos)</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
          {nombres[f.referencia.ruta] && !editarRuta ? (
            <p className={`${campo} flex items-center justify-between gap-2`} data-testid="video-subido">
              <span className="min-w-0 truncate" title={f.referencia.ruta}><span className="sr-only">Vídeo subido: </span>{nombreDeArchivo(f.referencia.ruta, nombres)}</span>
              <button type="button" className="shrink-0 text-xs underline" onClick={() => setEditarRuta(true)}>Cambiar ruta</button>
            </p>
          ) : (
            <input aria-label="Ruta del vídeo de referencia" className={campo} value={f.referencia.ruta} placeholder="diseno/reel/…/referencia.mp4"
              onChange={(e) => cambiar({ referencia: { ...f.referencia, ruta: e.target.value } })} />
          )}
          <input aria-label="Duración declarada (s)" className={campo} inputMode="decimal" value={f.referencia.duracionS} placeholder="Duración (s)"
            onChange={(e) => cambiar({ referencia: { ...f.referencia, duracionS: e.target.value } })} />
        </div>
        <p className="text-xs text-muted-foreground">La duración declarada se compara con el MP4: si no casa (referencia truncada), el análisis se detiene.</p>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={etiqueta}>Local
          <select className={campo} value={f.local} onChange={(e) => { setAvisoDeLocal(undefined); cambiar({ local: e.target.value, marca: locales.find((l) => l.slug === e.target.value)?.nombre }); }}>
            {!locales.length && <option value="">(sin locales)</option>}
            {locales.length > 0 && !f.local && <option value="">Elige un local…</option>}
            {locales.map((l) => <option key={l.slug} value={l.slug}>{l.nombre} · {l.ciudad}</option>)}
          </select>
          {avisoDeLocal && <span role="status" className="text-xs font-semibold text-[#b8321c]">{avisoDeLocal}</span>}
        </label>
        <label className={etiqueta}>Privacidad
          <select className={campo} value={f.privacidad} onChange={(e) => cambiar({ privacidad: e.target.value as Privacidad })}>
            <option value="real_cliente">Cliente real</option>
            <option value="anonimizado">Anonimizado</option>
            <option value="sintetico">Sintético</option>
          </select>
        </label>
      </div>
      <label className={etiqueta}>Nota para el Productor
        <textarea className={campo} rows={2} value={f.nota} placeholder="Qué platos, qué se quiere contar y para qué." onChange={(e) => cambiar({ nota: e.target.value })} />
      </label>

      <fieldset className="grid gap-3">
        <legend className="mb-1 text-sm font-semibold">Platos e inventario propuesto</legend>
        {f.platos.map((p, i) => (
          <div key={i} className="grid gap-2 rounded-lg border border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <input aria-label={`Nombre del plato ${i + 1}`} className={`${campo} min-w-40 flex-1`} value={p.nombre} placeholder={`Plato ${i + 1}`} onChange={(e) => cambiarPlato(i, { nombre: e.target.value })} />
              <Subida acepta="image/jpeg,image/png,image/webp" texto={p.foto ? 'Cambiar foto' : 'Foto del plato'} alSubir={(s, nombre) => { recordar(s.ruta, nombre); cambiarPlato(i, { foto: s.ruta }); }} />
              {p.foto && <span className="min-w-0 truncate text-xs text-muted-foreground" title={p.foto}>✓ {nombreDeArchivo(p.foto, nombres)}</span>}
              {f.platos.length > 1 && <button type="button" aria-label={`Quitar el plato ${i + 1}`} className="rounded-lg p-1.5 hover:bg-accent" onClick={() => cambiar({ platos: f.platos.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>}
            </div>
            {p.elementos.map((el, j) => (
              <div key={j} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_4.5rem] gap-2">
                <input aria-label={`Plato ${i + 1}, elemento ${j + 1}`} className={campo} value={el.nombre} placeholder="qué (p. ej. hielo)"
                  onChange={(e) => cambiarPlato(i, { elementos: p.elementos.map((x, k) => (k === j ? { ...x, nombre: e.target.value } : x)) })} />
                <input aria-label={`Plato ${i + 1}, estado ${j + 1}`} className={campo} value={el.estado} placeholder="cómo (en bloque)"
                  onChange={(e) => cambiarPlato(i, { elementos: p.elementos.map((x, k) => (k === j ? { ...x, estado: e.target.value } : x)) })} />
                <input aria-label={`Plato ${i + 1}, recuento ${j + 1}`} className={campo} inputMode="numeric" value={el.recuento} placeholder="nº"
                  onChange={(e) => cambiarPlato(i, { elementos: p.elementos.map((x, k) => (k === j ? { ...x, recuento: e.target.value } : x)) })} />
              </div>
            ))}
            <button type="button" className="justify-self-start text-xs font-semibold text-acento" onClick={() => cambiarPlato(i, { elementos: [...p.elementos, { nombre: '', estado: '', recuento: '' }] })}>+ Elemento</button>
          </div>
        ))}
        <button type="button" className="inline-flex items-center gap-1 justify-self-start text-sm font-semibold text-acento" onClick={() => cambiar({ platos: [...f.platos, nuevoPlato()] })}><Plus className="size-4" /> Plato</button>
        <p className="text-xs text-muted-foreground">El inventario se confirma en la parada 1, en el lienzo o en el chat.</p>
      </fieldset>

      <EncargoPorPlanos f={f} cambiar={cambiar} nombres={nombres} recordar={recordar} Subida={Subida} campo={campo} etiqueta={etiqueta} />

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">Mezcla inicial</legend>
        {f.rotulos.map((t, i) => (
          <input key={i} aria-label={`Rótulo ${i + 1}`} className={campo} value={t} placeholder={`Rótulo ${i + 1} (opcional)`}
            onChange={(e) => cambiar({ rotulos: f.rotulos.map((x, j) => (j === i ? e.target.value : x)) })} />
        ))}
        <button type="button" className="justify-self-start text-xs font-semibold text-acento" onClick={() => cambiar({ rotulos: [...f.rotulos, ''] })}>+ Rótulo</button>
        <div className="flex flex-wrap items-center gap-2">
          <Subida acepta="audio/mpeg,audio/mp4,audio/aac,audio/wav,.m4a" texto={f.audio?.ruta ? 'Cambiar pista' : 'Pista de audio (opcional)'}
            alSubir={(s, nombre) => { recordar(s.ruta, nombre); cambiar({ audio: { ruta: s.ruta, licencia: f.audio?.licencia ?? '', usoComercial: f.audio?.usoComercial ?? '' } }); }} />
          {f.audio?.ruta && <span className="min-w-0 truncate text-xs text-muted-foreground" title={f.audio.ruta}>✓ {nombreDeArchivo(f.audio.ruta, nombres)}</span>}
          {f.audio && <button type="button" className="text-xs underline" onClick={() => cambiar({ audio: undefined })}>Quitar audio</button>}
        </div>
        {f.audio && (
          <div className="grid gap-2 sm:grid-cols-2">
            <input aria-label="Licencia de la pista" className={campo} value={f.audio.licencia} placeholder="Licencia (p. ej. Artlist, CC-BY 4.0)"
              onChange={(e) => cambiar({ audio: { ...f.audio!, licencia: e.target.value } })} />
            <select aria-label="Uso comercial de la pista" className={campo} value={f.audio.usoComercial} onChange={(e) => cambiar({ audio: { ...f.audio!, usoComercial: e.target.value as UsoComercial | '' } })}>
              <option value="">Uso comercial…</option>
              <option value="si">Sí, permitido</option>
              <option value="no">No</option>
              <option value="pendiente">Pendiente de confirmar</option>
            </select>
          </div>
        )}
        <p className="text-xs text-muted-foreground">{aviso ?? 'El audio necesita licencia y uso comercial «sí»: sin ellos el Productor bloquea la pista.'}</p>
      </fieldset>

      {errores.length > 0 && <ul role="alert" className="list-disc space-y-0.5 pl-5 text-sm text-destructive">{errores.map((e) => <li key={e}>{e}</li>)}</ul>}
      <div className="flex justify-end">
        <button type="submit" disabled={creando} className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {creando && <Loader2 className="size-4 animate-spin" />} Crear el reel
        </button>
      </div>
    </form>
  );
}
