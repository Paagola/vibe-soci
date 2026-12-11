import { useEffect, useRef, useState } from 'react';
import { bibliotecaDeElementos, ErrorDeBiblioteca, type CatalogoDeElementos, type ElementoDeBiblioteca } from '@/lib/bibliotecaDeElementos';
import type { Local } from '@/lib/api';

const funciones = { PERSONAJE: 'Personaje', ENTORNO: 'Entorno', PLATO: 'Plato' };
const control = 'min-h-11 rounded-xl border border-border px-3 py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const accion = `${control} font-semibold aria-disabled:opacity-60`;

export function BibliotecaDeElementos({ localInicial }: { localInicial?: string }) {
  const [abiertaUnaVez, setAbiertaUnaVez] = useState(false);

  return <details className="rounded-xl border border-border px-3" onToggle={(e) => { if (e.currentTarget.open) setAbiertaUnaVez(true); }}>
    <summary className="min-h-11 cursor-pointer py-3 font-semibold focus-visible:outline-2 focus-visible:outline-ring">
      Biblioteca de elementos
    </summary>
    {abiertaUnaVez && <SelectorDeLocal localInicial={localInicial} />}
  </details>;
}

function SelectorDeLocal({ localInicial }: { localInicial?: string }) {
  const [locales, setLocales] = useState<Local[]>();
  const [localElegido, setLocalElegido] = useState<string>();
  const [intento, setIntento] = useState(0);
  const [error, setError] = useState(false);

  useEffect(() => {
    const peticion = new AbortController();
    void bibliotecaDeElementos.locales(peticion.signal).then(
      (datos) => { if (!peticion.signal.aborted) setLocales(datos); },
      () => { if (!peticion.signal.aborted) setError(true); },
    );
    return () => peticion.abort();
  }, [intento]);

  if (error) return <div className="space-y-3 pb-3">
    <p role="alert">No se pudieron cargar los locales de la biblioteca.</p>
    <button type="button" className={accion} onClick={() => { setError(false); setIntento((i) => i + 1); }}>Volver a cargar locales</button>
  </div>;
  if (!locales) return <p role="status" className="pb-3 text-muted-foreground">Cargando locales…</p>;
  if (!locales.length) return <p className="pb-3 text-muted-foreground">No hay locales disponibles para la biblioteca.</p>;

  const local = localElegido ?? locales.find((opcion) => opcion.slug === localInicial)?.slug ?? (locales.length === 1 ? locales[0]?.slug : '');
  return <div className="space-y-3 pb-3">
    <label className="grid gap-1">
      Local
      <select className={`${control} w-full bg-background`} value={local} onChange={(e) => setLocalElegido(e.target.value)}>
        <option value="">Elige un local</option>
        {locales.map(({ slug, nombre }) => <option key={slug} value={slug}>{nombre}</option>)}
      </select>
    </label>
    {local ? <Catalogo key={local} local={local} /> : <p className="text-muted-foreground">Elige un local para ver sus elementos aprobados.</p>}
  </div>;
}

function Catalogo({ local }: { local: string }) {
  const [catalogo, setCatalogo] = useState<CatalogoDeElementos>();
  const [seleccion, setSeleccion] = useState<ElementoDeBiblioteca[]>([]);
  const [verificados, setVerificados] = useState<ElementoDeBiblioteca[]>([]);
  const [consulta, setConsulta] = useState(0);
  const [errorLectura, setErrorLectura] = useState(false);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [desactualizado, setDesactualizado] = useState(false);
  const resolucion = useRef<AbortController>(null);

  useEffect(() => {
    const peticion = new AbortController();
    void bibliotecaDeElementos.leer(local, peticion.signal).then(
      (datos) => { if (!peticion.signal.aborted) setCatalogo(datos); },
      () => { if (!peticion.signal.aborted) setErrorLectura(true); },
    );
    return () => peticion.abort();
  }, [local, consulta]);

  useEffect(() => () => resolucion.current?.abort(), []);

  function actualizar() {
    setCatalogo(undefined);
    setErrorLectura(false);
    setDesactualizado(false);
    setSeleccion([]);
    setVerificados([]);
    setAviso('');
    setConsulta((valor) => valor + 1);
  }

  async function comprobar() {
    if (!seleccion.length || resolucion.current || desactualizado) return;
    const peticion = new AbortController();
    resolucion.current = peticion;
    setOcupado(true);
    setAviso('');
    setVerificados([]);
    try {
      const datos = await bibliotecaDeElementos.resolver(local, seleccion.map(({ id, sha256 }) => ({ id, sha256 })), peticion.signal);
      if (!peticion.signal.aborted) setVerificados(datos);
    } catch (error) {
      if (peticion.signal.aborted) return;
      const obsoleto = error instanceof ErrorDeBiblioteca && (error.status === 404 || error.status === 409);
      setDesactualizado(obsoleto);
      setAviso(obsoleto
        ? 'Algún elemento cambió o dejó de estar disponible. Actualiza la biblioteca y vuelve a elegir.'
        : 'No se pudo comprobar la selección. Vuelve a intentarlo.');
    } finally {
      if (!peticion.signal.aborted) {
        resolucion.current = null;
        setOcupado(false);
      }
    }
  }

  const estado = ocupado ? 'Comprobando selección…'
    : verificados.length ? `Selección vigente: ${verificados.map(({ nombre }) => nombre).join(', ')}.`
    : !catalogo && !errorLectura ? 'Cargando biblioteca…' : '';

  return <div className="space-y-3">
    <p role="status" className={estado ? 'text-muted-foreground' : 'sr-only'}>{estado}</p>
    {errorLectura && <p role="alert">No se pudo cargar la biblioteca.</p>}
    {catalogo && (catalogo.elementos.length ? <fieldset className="min-w-0 space-y-2">
      <legend className="font-semibold">Elementos aprobados</legend>
      <p className="text-muted-foreground">Elige hasta {catalogo.maximoReferencias} para comprobar que se pueden reutilizar.</p>
      {catalogo.elementos.map((elemento) => {
        const elegido = seleccion.some(({ id }) => id === elemento.id);
        const bloqueado = ocupado || desactualizado || elemento.vigencia !== 'VIGENTE'
          || (!elegido && seleccion.length >= catalogo.maximoReferencias);
        return <label key={elemento.id} className="flex min-h-11 items-start gap-3 rounded-xl border border-border px-3 py-2">
          <input type="checkbox" className="mt-1 accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            checked={elegido} aria-disabled={bloqueado} onChange={(e) => {
              if (bloqueado || resolucion.current) return;
              setSeleccion(e.target.checked ? [...seleccion, elemento] : seleccion.filter(({ id }) => id !== elemento.id));
              setVerificados([]);
              setAviso('');
            }} />
          <span className="min-w-0 wrap-anywhere">
            <span className="block font-semibold">{elemento.nombre}</span>
            <span className="text-muted-foreground">{funciones[elemento.funcion]} · {elemento.vigencia === 'VIGENTE' ? 'Vigente' : 'Retirado'}</span>
          </span>
        </label>;
      })}
      <button type="button" className={accion} aria-disabled={!seleccion.length || ocupado || desactualizado} onClick={() => void comprobar()}>
        Comprobar selección
      </button>
    </fieldset> : <p>No hay elementos aprobados para este local.</p>)}
    {aviso && <p role="alert" className="text-destructive">{aviso}</p>}
    {(errorLectura || desactualizado || consulta > 0) && <button type="button" className={accion}
      aria-disabled={(!catalogo && !errorLectura) || ocupado} onClick={() => {
        if ((catalogo || errorLectura) && !resolucion.current) actualizar();
      }}>Actualizar biblioteca</button>}
  </div>;
}
