/**
 * Los nodos del lienzo del reel. Cada paso se ve ocurrir con su propio efecto (y su versión quieta con «reducir
 * movimiento», que resuelven las reglas `.lr-*` de index.css):
 * - Referencia: el vídeo en bucle, una línea de escaneo mientras se analiza y las marcas de los tramos al terminar.
 * - Análisis: los tramos × bandas se despliegan como miniaturas.
 * - Concepto: tarjetas en abanico; al elegir, las demás se apagan; nota adhesiva con el inventario y el gasto estimado.
 * - Fotogramas: revelado de cuarto oscuro (de negativo desenfocado a nítido) por plano, con destello de disparo.
 * - Control y tanda: el clip de control en bucle, la cola Magi y el contador de gasto que sube.
 * - Montaje: los segmentos se ensamblan en una línea de tiempo y las capas se apilan.
 * - Crítica: el máster con las incidencias como chinchetas y las notas de los dos críticos.
 * - Máster y entrega: el máster en un marco de móvil; el sello «Entregado» y el enlace al paquete.
 */
import { memo, useEffect, useRef, useState } from 'react';
import { Download, Film, Package } from 'lucide-react';
import {
  ANCLA_Y, ETIQUETA_DE_ESTADO, esMaximoPrevisto, etiquetaDeControl, conceptosDe, contenidoDe, formatoUsd, gastoEstimadoDe, notaDelEstimado, textoDelPaquete, informesDe, inventariosDe, revisionCreativaDe, revisionDelMaster,
  tramosDelAnalisis, type EstadoDeNodo, type InformeDeCritica, type InventarioDePlato, type NodoId, type Posicion, type VistaDeReelWeb,
} from '@/lib/lienzoReel';
import { reducido } from '@/components/ui/cursor-agente';
import { cn } from '@/lib/utils';
import { ControlesDeParada } from './decisiones';
import { ResumenDeSimilitud } from './revisionCreativa';
import { EtiquetaSimulado, useModoSimulado } from './modo';
import { BloqueoDelControl, ResultadoDelControl } from './controlDeEntrega';
import { ConformidadDelEncargo } from './conformidad';
import { NOMBRE_DE_MODELO } from '@/lib/encargoReel';
import { RotulosSinAnclar } from './rotulosSinAnclar';
import { ReservaDeGasto } from './reservaDeGasto';

interface PropsDeNodo { v: VistaDeReelWeb; estado: EstadoDeNodo }

// ------------------------------------------------------------------ Piezas comunes

/** Un vídeo en bucle, mudo, que solo se reproduce mientras se ve (fuera de la pantalla se pausa). Con «reducir
 * movimiento» no arranca solo: se queda en el primer cuadro con controles. */
function Bucle({ src, className, alDurar }: { src: string; className?: string; alDurar?: (s: number) => void }) {
  const quieto = reducido();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = video.current;
    if (!el || quieto || typeof IntersectionObserver === 'undefined') return;
    const observador = new IntersectionObserver(([e]) => {
      if (e?.isIntersecting) void el.play().catch(() => {});
      else el.pause();
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, [quieto, src]);
  return (
    <video ref={video} src={src} muted loop playsInline controls={quieto} preload="metadata" className={className}
      onLoadedMetadata={(e) => alDurar?.(e.currentTarget.duration)} />
  );
}

/** Una cifra que sube hasta su valor (al instante con «reducir movimiento»). */
function useCifra(valor: number): number {
  const [mostrada, setMostrada] = useState(valor);
  const desde = useRef(valor);
  useEffect(() => {
    if (reducido()) return setMostrada(valor);
    const inicio = performance.now();
    const origen = desde.current;
    let marco = 0;
    const paso = (t: number) => {
      const f = Math.min(1, (t - inicio) / 1200);
      const v = origen + (valor - origen) * (1 - (1 - f) ** 3);
      setMostrada(v);
      desde.current = v;
      if (f < 1) marco = requestAnimationFrame(paso);
    };
    marco = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(marco);
  }, [valor]);
  return mostrada;
}

function Vacio({ children, activo }: { children: React.ReactNode; activo?: boolean }) {
  return (
    <div className={cn('flex min-h-24 items-center justify-center rounded-xl border border-dashed border-tinta/25 px-4 py-6 text-center text-xs text-mesa-tenue', activo && 'fotografiando')}>
      {children}
    </div>
  );
}

// ------------------------------------------------------------------ Referencia y análisis

function Referencia({ v, estado }: PropsDeNodo) {
  const [duracion, setDuracion] = useState<number>();
  const tramos = tramosDelAnalisis(v);
  const total = duracion ?? Math.max(1, ...tramos.map((t) => t.desde * 1.25));
  return (
    <>
      <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-tinta">
        {v.medios.referencia ? <Bucle src={v.medios.referencia} alDurar={setDuracion} className="h-full w-full object-cover" /> : <Vacio>Sin vídeo de referencia</Vacio>}
        {estado === 'en_curso' && <div aria-hidden="true" className="lr-escaneo" />}
      </div>
      {tramos.length > 0 && (
        <div className="relative mt-2 h-7" aria-label="Tramos de la referencia">
          <div className="absolute inset-x-0 top-1 h-1 rounded-full bg-tinta/15" />
          {tramos.map((t, i) => (
            <span key={t.tramoId} className="lr-marca absolute top-0 flex flex-col items-start" style={{ left: `${(t.desde / total) * 100}%`, '--d': `${i * 160}ms` } as React.CSSProperties}>
              <span className="h-3 w-0.5 rounded bg-cobalto" />
              <span className="mt-0.5 whitespace-nowrap text-[10px] font-semibold text-tinta/80">{t.tramoId}</span>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

function Analisis({ v, estado }: PropsDeNodo) {
  const tramos = tramosDelAnalisis(v);
  const dudas = v.planificacion?.dudas?.length;
  let n = 0;
  return (
    <div className="grid gap-2">
      {dudas !== undefined && (
        <p className="rounded-lg bg-tinta/5 px-2.5 py-1.5 text-xs font-semibold">
          {dudas === 0 ? 'Sin dudas detectadas' : dudas === 1 ? '1 duda por revisar' : `${dudas} dudas por revisar`}
        </p>
      )}
      {tramos.length === 0 ? (
        <Vacio activo={estado === 'en_curso'}>{estado === 'en_curso' ? 'Midiendo tramos y bandas…' : 'Tramos × bandas'}</Vacio>
      ) : tramos.map((t) => (
        <div key={t.tramoId} className="grid grid-cols-[4.5rem_1fr] items-center gap-2">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wide text-tinta/70">{t.tramoId}</span>
          <div className="grid grid-cols-3 gap-1.5">
            {t.cuadros.map((c) => (
              <img key={c.url} src={c.url} alt={`${t.tramoId}, ${c.t.toFixed(1)} s`} loading="lazy" className="lr-despliegue aspect-[9/16] w-full rounded-md object-cover shadow-sm"
                style={{ '--d': `${n++ * 90}ms` } as React.CSSProperties} />
            ))}
          </div>
        </div>
      ))}
      <ReservaDeGasto v={v} />
    </div>
  );
}

// ------------------------------------------------------------------ Concepto (parada 1)

function NotaDeInventario({ inventarios, gasto }: { inventarios?: InventarioDePlato[]; gasto?: VistaDeReelWeb['gasto']['estimado'] }) {
  const simulado = useModoSimulado();
  if (!inventarios?.length && !gasto) return null;
  return (
    <aside className="lr-nota mt-3 p-3 text-tinta" style={{ '--giro': '1.6deg' } as React.CSSProperties}>
      {inventarios?.length ? (
        <>
          <p className="font-display text-base">Inventario</p>
          <ul className="mt-1 grid gap-0.5 text-[11px] leading-snug">
            {inventarios.map((p) => (
              <li key={p.platoId}><b>{p.nombre}</b>: {p.elementos.map((e) => `${e.recuento && e.recuento > 1 ? `${e.recuento} × ` : ''}${e.nombre}${e.estado ? ` (${e.estado})` : ''}`).join(', ')}</li>
            ))}
          </ul>
        </>
      ) : null}
      {gasto && (
        <p className="mt-1.5 text-[11px]">
          {esMaximoPrevisto(gasto) ? 'Hasta' : 'Gasto estimado'} <b>{formatoUsd(gasto.totalUsd)}</b><EtiquetaSimulado activa={simulado} className="text-tinta" />
          {gasto.geminiUsd !== undefined && <span className="text-tinta/70"> · Nano {formatoUsd(gasto.geminiUsd)} · Magi {formatoUsd(gasto.higgsfieldUsd ?? 0)}</span>}
        </p>
      )}
      {Array.isArray(gasto?.planos) && gasto.planos.length > 0 && (
        <div className="mt-1 text-[11px]">
          <p className="font-semibold">Por planos{gasto.modelo ? ` · ${NOMBRE_DE_MODELO[gasto.modelo] ?? gasto.modelo}` : ''}</p>
          <ul className="grid gap-0.5">
            {gasto.planos.map((p) => <li key={p.planoId} className="tabular-nums">Plano {p.planoId} · {p.segundos} s · {formatoUsd(p.usd)}</li>)}
          </ul>
        </div>
      )}
      {notaDelEstimado(gasto) && (
        <p className="text-[10px] text-tinta/70">{notaDelEstimado(gasto)}</p>
      )}
    </aside>
  );
}

function Concepto({ v, estado }: PropsDeNodo) {
  const c = contenidoDe(v, 'concepto');
  const conceptos = conceptosDe(v);
  const leeReferencia = Boolean(v.lecturaReferencia);
  const elegido = !leeReferencia || v.paradas.concepto.estado === 'aprobada' ? v.paradas.concepto.aprobacion?.conceptoId : undefined;
  const [seleccion, setSeleccion] = useState<string>();
  const marcado = elegido ?? seleccion;
  const eligiendo = !leeReferencia && estado === 'esperando' && c?.fase === 'conceptos';
  const giros = [-9, 0, 9];
  return (
    <>
      {conceptos.length ? (
        <div className="relative h-[230px]" role={eligiendo ? 'radiogroup' : undefined} aria-label="Conceptos">
          {conceptos.slice(0, 3).map((k, i) => {
            const apagada = Boolean(elegido) && k.id !== elegido;
            const activa = k.id === marcado;
            return (
              <button key={k.id} type="button" role={eligiendo ? 'radio' : undefined} aria-checked={eligiendo ? activa : undefined} disabled={!eligiendo}
                onClick={() => setSeleccion(k.id)} onPointerDown={(e) => eligiendo && e.stopPropagation()}
                className={cn('lr-carta absolute top-2 flex h-[200px] w-[46%] flex-col rounded-xl bg-[#fbf9f3] p-3 text-left text-tinta shadow-[0_14px_30px_-16px_rgb(0_0_0/0.7)] ring-1 ring-tinta/10',
                  apagada && 'lr-apagada', activa && 'lr-elegida', eligiendo && 'cursor-pointer')}
                style={{ left: `${i * 27}%`, zIndex: activa ? 5 : i === 1 ? 2 : 1, '--giro': `${giros[i]}deg`, '--d': `${i * 120}ms` } as React.CSSProperties}>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-cobalto">{k.mecanismo}</span>
                <span className="font-display mt-1 text-xl leading-none">{k.titular}</span>
                <span className="mt-2 line-clamp-4 text-[11px] leading-snug text-tinta/75">{k.gancho}</span>
                {k.id === elegido && <span className="mt-auto self-start rounded-full bg-mostaza px-2 py-0.5 text-[10px] font-bold">Elegido</span>}
              </button>
            );
          })}
        </div>
      ) : elegido ? (
        <div className="lr-carta lr-elegida mx-auto flex w-[60%] flex-col rounded-xl bg-[#fbf9f3] p-3 text-tinta ring-1 ring-tinta/10" style={{ '--giro': '0deg' } as React.CSSProperties}>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-cobalto">Concepto elegido</span>
          <span className="font-display mt-1 text-xl leading-none">{elegido}</span>
        </div>
      ) : (
        <Vacio activo={estado === 'en_curso'}>{c?.fase === 'lectura' ? 'Abre «Revisar lectura» para elegir qué conservar.'
          : c?.fase === 'inventario' ? 'Confirma el inventario para continuar.'
          : estado === 'en_curso' ? 'Proponiendo tres conceptos…' : 'Tres conceptos en abanico'}</Vacio>
      )}
      <NotaDeInventario inventarios={inventariosDe(v)} gasto={gastoEstimadoDe(v)} />
      <ConformidadDelEncargo v={v} />
      {(!leeReferencia || c?.fase === 'inventario') && <ControlesDeParada
        v={v} parada="concepto" {...(marcado ? { conceptoId: marcado } : {})} aprobar="Aprobar concepto" />}
    </>
  );
}

// ------------------------------------------------------------------ Fotogramas (parada 2) y control (parada 3)

function Fotogramas({ v, estado }: PropsDeNodo) {
  const c = contenidoDe(v, 'fotogramas') as { solicitud?: { objetivo?: string }; fotogramas?: { planoId: string; revision: string; motivos: string[] }[] } | undefined;
  const frames = v.medios.fotogramas;
  const negativos = v.medios.platos.filter((p) => p.foto);
  return (
    <>
      {frames.length ? (
        <div className="grid grid-cols-3 gap-2">
          {frames.map((f, i) => {
            const rev = c?.fotogramas?.find((x) => x.planoId === f.planoId);
            return (
              <figure key={f.url} className="grid gap-1">
                <div className="relative overflow-hidden rounded-md bg-tinta">
                  <img src={f.url} alt={`Fotograma de ${f.planoId}`} className="lr-revelado aspect-[4/5] w-full object-cover" style={{ '--d': `${i * 260}ms` } as React.CSSProperties} />
                  <span aria-hidden="true" className="lr-flash" style={{ '--d': `${i * 260}ms` } as React.CSSProperties} />
                </div>
                <figcaption className="truncate text-[10px] text-tinta/70">{f.planoId}{rev ? ` · ${rev.revision}` : ''}</figcaption>
              </figure>
            );
          })}
        </div>
      ) : estado === 'en_curso' && negativos.length ? (
        <div className="grid grid-cols-3 gap-2">
          {negativos.map((p) => <img key={p.platoId} src={p.foto} alt="" className="lr-negativo aspect-[4/5] w-full rounded-md object-cover" />)}
        </div>
      ) : (
        <Vacio activo={estado === 'en_curso'}>Un fotograma por plano</Vacio>
      )}
      {c?.solicitud?.objetivo && <p className="mt-2 text-xs leading-snug text-tinta/80">{c.solicitud.objetivo}</p>}
      <ControlesDeParada v={v} parada="fotogramas" aprobar="Aprobar y lanzar el control" />
    </>
  );
}

function Control({ v, estado }: PropsDeNodo) {
  const c = contenidoDe(v, 'control_tanda') as { estimadoTandaUsd?: number; tanda?: string[] } | undefined;
  const control = v.medios.videos.find((x) => x.clase === 'control');
  const tanda = v.medios.videos.filter((x) => x.clase === 'tanda');
  const total = 1 + Math.max(v.medios.platos.length, tanda.length);
  const hechos = (control ? 1 : 0) + tanda.length;
  const etiqueta = etiquetaDeControl(control, gastoEstimadoDe(v)?.modelo, NOMBRE_DE_MODELO);
  const magi = useCifra(v.gasto.higgsfield.totalUsd);
  const simulado = useModoSimulado();
  return (
    <>
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-tinta">
        {control ? <Bucle src={(tanda[0] ?? control).url} className="h-full w-full object-cover" /> : <Vacio activo={estado === 'en_curso'}>{etiqueta.largo}</Vacio>}
        {control && <span className="absolute left-2 top-2 rounded-full bg-tinta/80 px-2 py-0.5 text-[10px] font-semibold text-papel">{tanda.length ? `Tanda · ${NOMBRE_DE_MODELO[tanda[0]!.modelo ?? 'magi-2'] ?? tanda[0]!.modelo}` : etiqueta.corto}</span>}
      </div>
      <div className="mt-2.5" aria-label={`Cola Magi: ${hechos} de ${total}`}>
        <div className="flex gap-1">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={cn('h-2 flex-1 rounded-full', i < hechos ? 'bg-cobalto' : i === hechos && estado === 'en_curso' ? 'lr-cola' : 'bg-tinta/15')} />
          ))}
        </div>
        <p className="mt-1.5 flex items-baseline justify-between text-[11px] text-tinta/75">
          <span>Cola Magi · {hechos}/{total}</span>
          <span className="font-display text-lg text-tinta tabular-nums">{formatoUsd(magi)}<EtiquetaSimulado activa={simulado} className="text-tinta" /></span>
        </p>
      </div>
      {c?.estimadoTandaUsd !== undefined && <p className="mt-1 text-xs text-tinta/80">Aprobar lanza la tanda ({c.tanda?.length ?? 0} {c.tanda?.length === 1 ? 'plano' : 'planos'}) por <b>{formatoUsd(c.estimadoTandaUsd)}</b><EtiquetaSimulado activa={simulado} className="text-tinta" />.</p>}
      <ControlesDeParada v={v} parada="control_tanda" aprobar="Aprobar y lanzar la tanda" />
    </>
  );
}

// ------------------------------------------------------------------ Montaje y crítica

function Montaje({ v, estado }: PropsDeNodo) {
  const tanda = v.medios.videos.filter((x) => x.clase === 'tanda');
  const segmentos = tanda.length ? tanda.map((t) => t.planoId) : estado === 'pendiente' ? [] : v.medios.fotogramas.map((f) => f.planoId);
  const miniatura = (planoId: string) => v.medios.fotogramas.find((f) => f.planoId === planoId)?.url;
  const capas = v.medios.capas.length ? v.medios.capas.map((c) => ({ id: c.ref, texto: c.texto, url: c.url })) : v.mezcla.rotulos.map((r) => ({ id: r.rotuloId, texto: r.texto, url: undefined }));
  if (!segmentos.length) return <Vacio activo={estado === 'en_curso'}>Segmentos y capas del máster</Vacio>;
  return (
    <div className="grid gap-3">
      <div className="relative h-24">
        {capas.map((c, i) => (
          <div key={c.id} className="lr-capa absolute flex h-14 w-[70%] items-center gap-2 overflow-hidden rounded-lg border border-tinta/15 bg-[#fbf9f3] px-2 shadow-md"
            style={{ left: `${8 + i * 6}%`, top: i * 9, zIndex: 10 - i, '--d': `${400 + i * 180}ms` } as React.CSSProperties}>
            {c.url ? <img src={c.url} alt="" className="h-10 w-10 rounded bg-[repeating-conic-gradient(#ddd_0_25%,#fff_0_50%)] bg-[length:8px_8px] object-contain" /> : <span className="size-10 rounded bg-tinta/10" />}
            <span className="truncate text-xs font-semibold">{c.texto}</span>
          </div>
        ))}
      </div>
      <div className="relative">
        <div className="flex gap-1 rounded-lg bg-tinta p-1.5" aria-label="Línea de tiempo">
          {segmentos.map((s, i) => (
            <div key={`${s}-${i}`} className="lr-segmento relative h-12 flex-1 overflow-hidden rounded bg-cobalto/60"
              style={{ '--d': `${i * 140}ms`, '--dx': `${(i % 2 ? 1 : -1) * (20 + i * 8)}px`, '--dy': `${(i % 3) * 14 - 18}px`, '--r': `${(i % 2 ? 1 : -1) * 6}deg` } as React.CSSProperties}>
              {miniatura(s) && <img src={miniatura(s)} alt="" className="h-full w-full object-cover opacity-85" />}
              <span className="absolute bottom-0.5 left-1 text-[9px] font-semibold text-white drop-shadow">{s}</span>
            </div>
          ))}
        </div>
        {estado === 'en_curso' && <span aria-hidden="true" className="lr-cabezal" />}
      </div>
      {v.medios.master && <p className="text-[11px] text-tinta/75"><Film className="mr-1 inline size-3" />Máster v{v.medios.master.version}{v.medios.master.obsoleto ? ' (obsoleto)' : ''}</p>}
    </div>
  );
}

const VEREDICTO: Record<InformeDeCritica['verdict'], string> = { passes: 'pasa', needs_correction: 'corregir', blocked: 'bloquea' };
const SEVERIDAD: Record<string, string> = { minor: '#f5c518', major: '#ff5a36', critical: '#d61f1f' };

function informesEnLista(v: VistaDeReelWeb): InformeDeCritica[] {
  const i = informesDe(v);
  return [i.fidelidad, i.editorial].filter((x): x is InformeDeCritica => Boolean(x));
}

function Critica({ v, estado }: PropsDeNodo) {
  const [duracion, setDuracion] = useState<number>();
  const informes = informesEnLista(v);
  const incidencias = informes.flatMap((i) => i.issues);
  const master = v.medios.master;
  if (!master) return <Vacio activo={estado === 'en_curso'}>Dos críticos leen el máster</Vacio>;
  return (
    <>
      <div className="relative aspect-[9/16] overflow-hidden rounded-xl bg-tinta" data-medio-critica>
        <Bucle src={master.preview ?? master.url} alDurar={setDuracion} className="h-full w-full object-cover" />
        {estado === 'en_curso' && <div aria-hidden="true" className="lr-escaneo" />}
        {incidencias.map((x, i) => (
          <span key={x.issueId} title={x.description} className="lr-chincheta absolute"
            style={{ left: `${8 + (((x.timecodeIn ?? 0) / (duracion ?? 12)) * 84)}%`, top: `${18 + (i % 4) * 18}%`, '--c': SEVERIDAD[x.severity] ?? '#ff5a36', '--d': `${i * 120}ms` } as React.CSSProperties} />
        ))}
      </div>
      <ul className="mt-2 grid gap-1 text-[11px]">
        {informes.map((i) => (
          <li key={i.reviewerRole} className="flex items-baseline justify-between gap-2">
            <span className="font-semibold">{i.reviewerRole === 'visual_fidelity' ? 'Fidelidad' : 'Editorial'}</span>
            <span className="tabular-nums">{i.score}/10 · {VEREDICTO[i.verdict]}</span>
          </li>
        ))}
        {informes.length > 0 && !incidencias.length && <li className="text-tinta/70">Sin incidencias.</li>}
        {incidencias.slice(0, 4).map((x) => <li key={x.issueId} className="truncate text-tinta/80"><span style={{ color: SEVERIDAD[x.severity] }}>●</span> {x.description}</li>)}
      </ul>
    </>
  );
}

// ------------------------------------------------------------------ Máster (parada 4) y entrega

function Master({ v, estado }: PropsDeNodo) {
  const c = revisionDelMaster(v);
  const revision = revisionCreativaDe(v);
  const master = v.medios.master;
  const informes = informesEnLista(v);
  return (
    <>
      {revision && <ResumenDeSimilitud similitud={revision.similitud} />}
      <div id="master-foco" tabIndex={-1} aria-label="Máster del reel" className="lr-movil mx-auto w-[190px] outline-none">
        {master ? <Bucle src={master.url} className="aspect-[9/16] w-full rounded-[1.35rem] bg-tinta object-cover" /> : <div className={cn('aspect-[9/16] w-full rounded-[1.35rem] bg-tinta/90', estado === 'en_curso' && 'fotografiando')} />}
      </div>
      {master?.obsoleto && <p className="mt-2 text-center text-[11px] font-semibold text-[#b8321c]">Máster v{master.version} obsoleto: se monta otro.</p>}
      {c && (
        <div className="mt-3 grid gap-1 text-[11px] leading-snug">
          {informes.map((i) => <p key={i.reviewerRole}><b>{i.reviewerRole === 'visual_fidelity' ? 'Fidelidad' : 'Editorial'}</b> {i.score}/10 · {VEREDICTO[i.verdict]}</p>)}
          {c.validador && <p><b>Validador</b> {c.validador.valido ? 'sin fallos' : `${c.validador.fallos.length} fallos`}</p>}
          <p><b>Desviaciones aceptadas</b> {c.desviacionesAceptadas?.length ? c.desviacionesAceptadas.map((d) => (typeof d === 'string' ? d : JSON.stringify(d))).join('; ') : 'ninguna'}</p>
          {c.motivo && <p className="text-tinta/75">{c.motivo}</p>}
        </div>
      )}
      <ResultadoDelControl v={v} />
      <BloqueoDelControl v={v} />
      <RotulosSinAnclar v={v} />
      {!revision && <ControlesDeParada v={v} parada="master" aprobar="Aprobar el máster" />}
    </>
  );
}

function Entrega({ v }: PropsDeNodo) {
  const entrega = v.medios.entrega;
  const entregado = v.paso === 'entregado';
  const masterFinal = entrega?.archivos.find((a) => a.tipo === 'master');
  return (
    <>
      <div className="relative overflow-hidden rounded-xl bg-tinta">
        {v.medios.portada ? <img src={v.medios.portada} alt="Portada del reel" className="aspect-[9/16] w-full object-cover" /> : <div className="aspect-[9/16] w-full" />}
        {entregado && <span className="lr-sello absolute left-1/2 top-1/2">Entregado</span>}
      </div>
      {entrega ? (
        <div className="mt-2.5 grid gap-1.5 text-xs">
          <a href={entrega.manifiesto} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-cobalto hover:underline" onPointerDown={(e) => e.stopPropagation()}>
            <Package className="size-3.5" /> {textoDelPaquete(entrega)}
          </a>
          {masterFinal && (
            <a href={masterFinal.url} download className="inline-flex items-center gap-1.5 text-tinta/80 hover:underline" onPointerDown={(e) => e.stopPropagation()}>
              <Download className="size-3.5" /> master.mp4
            </a>
          )}
        </div>
      ) : (
        <p className="mt-2 text-xs text-tinta/70">El paquete se prepara al aprobar el máster.</p>
      )}
    </>
  );
}

const CONTENIDO: Record<NodoId, (p: PropsDeNodo) => React.ReactNode> = {
  referencia: Referencia, analisis: Analisis, concepto: Concepto, fotogramas: Fotogramas, control: Control,
  montaje: Montaje, critica: Critica, master: Master, entrega: Entrega,
};

// ------------------------------------------------------------------ El nodo

/** Memorizado: mover o acercar el lienzo no vuelve a pintar los nodos; solo una vista nueva o un cambio de estado. */
export const NodoDelLienzo = memo(function NodoDelLienzo({ id, titulo, numeroDeParada, posicion, estado, v, indice }: {
  id: NodoId; titulo: string; numeroDeParada?: number; posicion: Posicion; estado: EstadoDeNodo; v: VistaDeReelWeb; indice: number;
}) {
  const Contenido = CONTENIDO[id];
  return (
    <article data-nodo={id} data-estado={estado} aria-label={`${titulo}: ${ETIQUETA_DE_ESTADO[estado]}`} className="lr-nodo absolute"
      style={{ left: posicion.x, top: posicion.y, width: posicion.ancho }}>
      <header className="flex h-8 items-center gap-2 px-1 text-papel">
        <span className="font-display text-sm text-papel/45 tabular-nums">{String(indice + 1).padStart(2, '0')}</span>
        <h2 className="text-sm font-semibold tracking-tight">{titulo}</h2>
        {numeroDeParada && <span className="rounded-full border border-papel/25 px-1.5 text-[10px] text-papel/70">Parada {numeroDeParada}</span>}
        <span className="lr-estado ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold">{ETIQUETA_DE_ESTADO[estado]}</span>
      </header>
      <div className="lr-tarjeta hoja relative mt-1 rounded-[1.4rem] p-3" data-medio>
        <Contenido v={v} estado={estado} />
      </div>
      <span aria-hidden="true" className="lr-asa -left-[17px]" style={{ top: ANCLA_Y - 7 }} />
      <span aria-hidden="true" className="lr-asa -right-[17px]" style={{ top: ANCLA_Y - 7 }} />
    </article>
  );
});
