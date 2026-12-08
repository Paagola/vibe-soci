/**
 * SOCI-58 · Parte «Encargo por planos» del formulario «Nuevo reel»: duración final, N planos (plato, duración, cámara,
 * acción, transición de salida), sonido por tramos y tipografía del catálogo (`GET /api/reels/tipografias`).
 * Todo son controles nativos (teclado) y las filas se apilan a 390 px. Sin encargo, el formulario es el de siempre.
 */
import { useEffect, useId, useState, type ComponentType } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { FormularioDeReel, UsoComercial } from '@/lib/formularioReel';
import {
  AVISO_DE_FORMA, DURACION_MAX_S, etiquetaDeFamilia, DURACION_MIN_S, MAX_PLANOS, TRANSICIONES, nuevoEncargo, nuevoPlanoDelEncargo, repartirPorIgual, resumenDeSuma,
  type EncargoDelFormulario, type PistaDelFormulario, type PlanoDelFormulario, type TramoDelFormulario,
} from '@/lib/encargoReel';
import { nombreDeArchivo } from '@/lib/borradorDeReel';
import { reels, type FamiliaTipografica } from '@/lib/reels';

type SubidaProps = { acepta: string; texto: string; alSubir: (s: { ruta: string }, nombre: string) => void };
interface Props {
  f: FormularioDeReel;
  cambiar: (c: Partial<FormularioDeReel>) => void;
  nombres: Record<string, string>;
  recordar: (ruta: string, nombre: string) => void;
  Subida: ComponentType<SubidaProps>;
  campo: string;
  etiqueta: string;
}

const TAMANOS = ['plano general', 'plano medio', 'primer plano', 'plano detalle', 'macro'];
const ANGULOS = ['cenital', 'a la altura de los ojos', 'tres cuartos', 'picado suave', 'contrapicado'];
const MOVIMIENTOS = ['fijo', 'empuje lento', 'travelling lateral', 'órbita lenta', 'cámara en mano suave'];

const segundos = (n: number) => String(Number(n.toFixed(2))).replace('.', ',');

/** Estado de la lista de familias: carga, fallo con reintento o catálogo vacío se dicen, no se ocultan. */
function useTipografias(activo: boolean) {
  const [familias, setFamilias] = useState<FamiliaTipografica[]>();
  const [error, setError] = useState<string>();
  const [intento, setIntento] = useState(0);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    setError(undefined);
    reels.tipografias().then((x) => { if (vivo) setFamilias(x); }, (e: Error) => { if (vivo) setError(e.message); });
    return () => { vivo = false; };
  }, [activo, intento]);
  return { familias, error, reintentar: () => { setFamilias(undefined); setIntento((n) => n + 1); } };
}

export function EncargoPorPlanos({ f, cambiar, nombres, recordar, Subida, campo, etiqueta }: Props) {
  const e = f.encargo;
  const id = useId();
  const tip = useTipografias(Boolean(e));
  const cambiarEncargo = (c: Partial<EncargoDelFormulario>) => cambiar({ encargo: { ...(e ?? nuevoEncargo()), ...c } });
  const cambiarPlano = (i: number, c: Partial<PlanoDelFormulario>) => e && cambiarEncargo({ planos: e.planos.map((p, j) => (j === i ? { ...p, ...c } : p)) });
  const cambiarPista = (i: number, c: Partial<PistaDelFormulario>) => e && cambiarEncargo({ pistas: e.pistas.map((p, j) => (j === i ? { ...p, ...c } : p)) });
  const cambiarTramo = (i: number, c: Partial<TramoDelFormulario>) => e && cambiarEncargo({ sonido: e.sonido.map((p, j) => (j === i ? { ...p, ...c } : p)) });

  return (
    <fieldset className="grid gap-3 rounded-lg border border-border p-3">
      <legend className="px-1 text-sm font-semibold">Encargo por planos (opcional)</legend>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1 size-4" checked={Boolean(e)} onChange={(ev) => cambiar({ encargo: ev.target.checked ? nuevoEncargo() : undefined })} />
        <span>Pedir el reel plano a plano
          <span className="block text-xs text-muted-foreground">Fijas la duración final y los planos; la referencia sigue guiando el estilo y el ritmo. La nota libre se mantiene, pero no puede contradecir el encargo.</span>
        </span>
      </label>

      {e && (
        <>
          <label className={`${etiqueta} sm:max-w-xs`}>Duración final (s)
            <input className={campo} inputMode="decimal" value={e.duracionFinalS} aria-describedby={`${id}-dur`} onChange={(ev) => cambiarEncargo({ duracionFinalS: ev.target.value })} />
            <span id={`${id}-dur`} className="text-xs text-muted-foreground">Entre {DURACION_MIN_S} y {DURACION_MAX_S} s: el control de entrega no admite otra.</span>
          </label>

          <div className="grid gap-2">
            <p className="text-sm font-semibold">Planos</p>
            <ol className="grid gap-3">
              {e.planos.map((p, i) => {
                const ultimo = i === e.planos.length - 1;
                const trans = TRANSICIONES.find((t) => t.tipo === p.transicion);
                return (
                  <li key={i} className="min-w-0">
                    <fieldset className="grid gap-2 rounded-lg border border-border p-3">
                      <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
                        Plano {i + 1}
                        {e.planos.length > 1 && (
                          <button type="button" aria-label={`Quitar el plano ${i + 1}`} className="rounded-lg p-1 hover:bg-accent" onClick={() => cambiarEncargo({ planos: e.planos.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>
                        )}
                      </legend>
                      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]">
                        <label className={etiqueta}>Plato
                          <select className={campo} value={Math.min(p.plato, f.platos.length - 1)} onChange={(ev) => cambiarPlano(i, { plato: Number(ev.target.value) })}>
                            {f.platos.map((pl, k) => <option key={k} value={k}>{pl.nombre.trim() || `Plato ${k + 1}`}</option>)}
                          </select>
                        </label>
                        <label className={etiqueta}>Duración (s)
                          <input className={campo} inputMode="decimal" value={p.duracionS} onChange={(ev) => cambiarPlano(i, { duracionS: ev.target.value })} />
                        </label>
                        <label className={etiqueta}>Medio
                          <select className={campo} value={p.medio} onChange={(ev) => cambiarPlano(i, { medio: ev.target.value as 'video' | 'foto' })}>
                            <option value="video">Vídeo</option>
                            <option value="foto">Foto</option>
                          </select>
                        </label>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-3">
                        <label className={etiqueta}>Tamaño de plano
                          <input className={campo} list={`${id}-tamano`} value={p.tamano} placeholder="p. ej. primer plano" onChange={(ev) => cambiarPlano(i, { tamano: ev.target.value })} />
                        </label>
                        <label className={etiqueta}>Ángulo
                          <input className={campo} list={`${id}-angulo`} value={p.angulo} placeholder="p. ej. cenital" onChange={(ev) => cambiarPlano(i, { angulo: ev.target.value })} />
                        </label>
                        <label className={etiqueta}>Movimiento
                          <input className={campo} list={`${id}-movimiento`} value={p.movimiento} placeholder="p. ej. empuje lento" onChange={(ev) => cambiarPlano(i, { movimiento: ev.target.value })} />
                        </label>
                      </div>
                      <label className={etiqueta}>Qué pasa en el plano (opcional)
                        <textarea className={campo} rows={2} maxLength={500} value={p.accion} onChange={(ev) => cambiarPlano(i, { accion: ev.target.value })} />
                      </label>
                      {ultimo ? (
                        <p className="text-xs text-muted-foreground">El último plano no lleva transición de salida.</p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className={etiqueta}>Transición hacia el plano {i + 2}
                            <select className={campo} value={p.transicion} aria-describedby={`${id}-t${i}`} onChange={(ev) => cambiarPlano(i, { transicion: ev.target.value as PlanoDelFormulario['transicion'] })}>
                              {TRANSICIONES.map((t) => <option key={t.tipo} value={t.tipo} disabled={!t.disponible}>{t.etiqueta}{t.disponible ? '' : ' (aún no disponible)'}</option>)}
                            </select>
                          </label>
                          {p.transicion === 'coincidencia_de_forma' && (
                            <label className={etiqueta}>Forma que se conserva
                              <input className={campo} value={p.forma} placeholder="p. ej. el círculo del plato" onChange={(ev) => cambiarPlano(i, { forma: ev.target.value })} />
                            </label>
                          )}
                          <p id={`${id}-t${i}`} className="text-xs text-muted-foreground sm:col-span-2">
                            {trans?.nota ?? 'Corte seco entre los dos planos.'}
                            {' '}Fundido y barrido aún no se montan.
                          </p>
                        </div>
                      )}
                    </fieldset>
                  </li>
                );
              })}
            </ol>
            <datalist id={`${id}-tamano`}>{TAMANOS.map((x) => <option key={x} value={x} />)}</datalist>
            <datalist id={`${id}-angulo`}>{ANGULOS.map((x) => <option key={x} value={x} />)}</datalist>
            <datalist id={`${id}-movimiento`}>{MOVIMIENTOS.map((x) => <option key={x} value={x} />)}</datalist>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={e.planos.length >= MAX_PLANOS} className="inline-flex items-center gap-1 text-sm font-semibold text-acento disabled:opacity-50"
                onClick={() => cambiarEncargo({ planos: [...e.planos, nuevoPlanoDelEncargo(Math.min(e.planos[e.planos.length - 1]?.plato ?? 0, f.platos.length - 1))] })}>
                <Plus className="size-4" /> Plano
              </button>
              <button type="button" className="text-xs font-semibold underline" onClick={() => {
                const total = Number(e.duracionFinalS.replace(',', '.'));
                const partes = repartirPorIgual(total, e.planos.length);
                if (partes.length) cambiarEncargo({ planos: e.planos.map((p, i) => ({ ...p, duracionS: partes[i]! })) });
              }}>Repartir la duración por igual</button>
            </div>
            <SumaDeLosPlanos e={e} />
          </div>

          <div className="grid gap-2">
            <p className="text-sm font-semibold">Sonido por tramos</p>
            <p className="text-xs text-muted-foreground">Sube las pistas y asigna a cada tramo la suya. Cada pista necesita licencia y uso comercial «sí»; los tramos no se solapan.</p>
            {e.pistas.map((p, i) => (
              <div key={i} className="grid gap-2 rounded-lg border border-border p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <span className="min-w-0 truncate text-sm sm:col-span-3" title={p.ruta}>Pista {i + 1} · {nombreDeArchivo(p.ruta, nombres)}</span>
                <input aria-label={`Licencia de la pista ${i + 1}`} className={campo} value={p.licencia} placeholder="Licencia (p. ej. propia, CC-BY 4.0)" onChange={(ev) => cambiarPista(i, { licencia: ev.target.value })} />
                <select aria-label={`Uso comercial de la pista ${i + 1}`} className={campo} value={p.usoComercial} onChange={(ev) => cambiarPista(i, { usoComercial: ev.target.value as UsoComercial | '' })}>
                  <option value="">Uso comercial…</option>
                  <option value="si">Sí, permitido</option>
                  <option value="no">No</option>
                  <option value="pendiente">Pendiente de confirmar</option>
                </select>
                <button type="button" aria-label={`Quitar la pista ${i + 1}`} className="justify-self-start rounded-lg p-1.5 hover:bg-accent"
                  onClick={() => cambiarEncargo({ pistas: e.pistas.filter((_, j) => j !== i), sonido: e.sonido.filter((s) => s.pista !== i).map((s) => ({ ...s, pista: s.pista > i ? s.pista - 1 : s.pista })) })}><Trash2 className="size-4" /></button>
              </div>
            ))}
            <div><Subida acepta="audio/mpeg,audio/mp4,audio/aac,audio/wav,.m4a" texto="Subir una pista de sonido"
              alSubir={(s, nombre) => { recordar(s.ruta, nombre); cambiarEncargo({ pistas: [...e.pistas, { ruta: s.ruta, licencia: '', usoComercial: '' }] }); }} /></div>
            {e.sonido.map((s, i) => (
              <fieldset key={i} className="grid min-w-0 gap-2 rounded-lg border border-border p-2">
                <legend className="flex items-center gap-2 px-1 text-sm font-semibold">
                  Tramo de sonido {i + 1}
                  <button type="button" aria-label={`Quitar el tramo de sonido ${i + 1}`} className="rounded-lg p-1 hover:bg-accent" onClick={() => cambiarEncargo({ sonido: e.sonido.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></button>
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className={`${etiqueta} col-span-2 sm:col-span-1`}>Pista
                    <select className={campo} value={s.pista} onChange={(ev) => cambiarTramo(i, { pista: Number(ev.target.value) })}>
                      {!e.pistas.length && <option value={0}>(sube una pista)</option>}
                      {e.pistas.map((p, k) => <option key={k} value={k}>{nombreDeArchivo(p.ruta, nombres)}</option>)}
                    </select>
                  </label>
                  <label className={etiqueta}>Desde (s)<input className={campo} inputMode="decimal" value={s.desdeS} onChange={(ev) => cambiarTramo(i, { desdeS: ev.target.value })} /></label>
                  <label className={etiqueta}>Hasta (s)<input className={campo} inputMode="decimal" value={s.hastaS} onChange={(ev) => cambiarTramo(i, { hastaS: ev.target.value })} /></label>
                  <label className={etiqueta}>Ganancia (dB)<input className={campo} inputMode="decimal" value={s.gananciaDb} placeholder="0" onChange={(ev) => cambiarTramo(i, { gananciaDb: ev.target.value })} /></label>
                </div>
                <label className={etiqueta}>Intención sonora (opcional)
                  <input className={campo} value={s.descripcion} placeholder="p. ej. foley de cuchillo y brasa" onChange={(ev) => cambiarTramo(i, { descripcion: ev.target.value })} />
                </label>
              </fieldset>
            ))}
            <div><button type="button" className="inline-flex items-center gap-1 text-sm font-semibold text-acento" disabled={!e.pistas.length}
              onClick={() => cambiarEncargo({ sonido: [...e.sonido, { pista: 0, desdeS: '', hastaS: '', descripcion: '', gananciaDb: '' }] })}><Plus className="size-4" /> Tramo de sonido</button></div>
          </div>

          <div className="grid gap-2">
            <p className="text-sm font-semibold">Tipografía de los rótulos</p>
            {tip.error ? (
              <p role="alert" className="text-sm text-destructive">No se pudo cargar el catálogo de tipografías: {tip.error} <button type="button" className="underline" onClick={tip.reintentar}>Reintentar</button></p>
            ) : !tip.familias ? (
              <p role="status" className="text-xs text-muted-foreground">Cargando el catálogo de tipografías…</p>
            ) : !tip.familias.length ? (
              <p className="text-xs text-muted-foreground">El catálogo no tiene tipografías: se usará la de la marca.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-3">
                <label className={etiqueta}>Familia
                  <select className={campo} value={e.tipografia ? `${e.tipografia.familia}|${e.tipografia.archivo}` : ''} onChange={(ev) => {
                    if (!ev.target.value) return cambiarEncargo({ tipografia: undefined });
                    const [familia, archivo] = ev.target.value.split('|') as [string, string];
                    cambiarEncargo({ tipografia: { familia, archivo, peso: e.tipografia?.peso ?? '', color: e.tipografia?.color ?? '' } });
                  }}>
                    <option value="">La de la marca</option>
                    {tip.familias.map((x) => <option key={`${x.familia}|${x.archivo}`} value={`${x.familia}|${x.archivo}`}>{etiquetaDeFamilia(x, tip.familias!)}</option>)}
                  </select>
                </label>
                {e.tipografia && (
                  <>
                    <label className={etiqueta}>Peso
                      <select className={campo} value={e.tipografia.peso} onChange={(ev) => cambiarEncargo({ tipografia: { ...e.tipografia!, peso: ev.target.value } })}>
                        <option value="">Por defecto</option>
                        {(tip.familias.find((x) => x.familia === e.tipografia!.familia && x.archivo === e.tipografia!.archivo)?.pesos ?? []).map((w) => <option key={w} value={String(w)}>{w}</option>)}
                      </select>
                    </label>
                    <label className={etiqueta}>Color (#RRGGBB)
                      <input className={campo} value={e.tipografia.color} placeholder="#F5E8D2" onChange={(ev) => cambiarEncargo({ tipografia: { ...e.tipografia!, color: ev.target.value } })} />
                    </label>
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </fieldset>
  );
}

/** Aviso vivo (role=status) de la suma de planos frente a la duración final; avisa de la coincidencia de forma. */
function SumaDeLosPlanos({ e }: { e: EncargoDelFormulario }) {
  const { sumaS, totalS, cuadra, diferenciaS } = resumenDeSuma(e);
  const hayForma = e.planos.some((p, i) => i < e.planos.length - 1 && p.transicion === 'coincidencia_de_forma');
  return (
    <div className="grid gap-1 text-xs">
      <p role="status" className={cuadra ? 'text-muted-foreground' : 'font-semibold text-destructive'}>
        {totalS === undefined ? `Los planos suman ${segundos(sumaS)} s.`
          : cuadra ? `Los planos suman ${segundos(sumaS)} s: cuadra con la duración final.`
            : `Los planos suman ${segundos(sumaS)} s de ${segundos(totalS)} s: ${diferenciaS > 0 ? 'faltan' : 'sobran'} ${segundos(Math.abs(diferenciaS))} s.`}
      </p>
      {hayForma && <p className="text-muted-foreground">{AVISO_DE_FORMA}</p>}
    </div>
  );
}
