/**
 * Fase 9 · interfaz · tarea 3 · Del formulario «Nuevo reel» a la `ComandaDeEntrada` (`src/dominio/reel/comanda.ts`).
 * Puro y sin importaciones: lo prueban `test/web-formulario-reel.test.ts` y el `tsc` raíz.
 *
 * Los inventarios salen PROPUESTOS y sin `huella`: la calcula el servidor (`completarHuellasDeInventario`) con el
 * `huellaDelInventario` del dominio; el cliente no lo duplica. Todo lo demás es la comanda tal cual.
 */
import { encargoDelFormulario, type EncargoDeComanda, type EncargoDelFormulario, type PistaDeComanda } from './encargoReel.js';

export type Privacidad = 'sintetico' | 'anonimizado' | 'real_cliente';
export type UsoComercial = 'si' | 'no' | 'pendiente';

export interface ElementoDelFormulario { nombre: string; estado: string; recuento: string }
export interface PlatoDelFormulario { nombre: string; foto?: string; elementos: ElementoDelFormulario[] }
export interface FormularioDeReel {
  local: string;
  marca?: string;
  privacidad: Privacidad;
  nota: string;
  referencia: { ruta: string; duracionS: string };
  platos: PlatoDelFormulario[];
  rotulos: string[];
  audio?: { ruta: string; licencia: string; usoComercial: UsoComercial | '' };
  /** SOCI-58 · encargo por planos (opcional): sin él, la comanda es la de siempre. */
  encargo?: EncargoDelFormulario;
}

export interface ComandaDelFormulario {
  reelId: string;
  privacidad: Privacidad;
  local: string;
  marca?: string;
  nota: string;
  referencia: { ruta: string; duracionS: number };
  platos: {
    platoId: string; nombre: string; foto?: string; referencias: string[];
    inventario: { estado: 'PROPUESTO'; elementos: { nombre: string; estado: string; recuento: number | null; origen: 'NOTA' }[] };
  }[];
  mezcla: {
    rotulos: { rotuloId: string; texto: string }[];
    audio: { pistaId: string; ruta: string; licencia: string; usoComercial: UsoComercial } | null;
    efectos: [];
    pistas?: PistaDeComanda[];
  };
  encargo?: EncargoDeComanda;
}

export type ResultadoDelFormulario = { ok: true; comanda: ComandaDelFormulario } | { ok: false; errores: string[] };

/** Id del dominio: `^[a-zA-Z0-9][a-zA-Z0-9_.-]*$`. */
export function aId(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
}

const dosCifras = (n: number) => String(n).padStart(2, '0');

/** `reel-<local>-<aaaammdd-hhmmss>`: único por segundo y legible en el historial. */
export function idDeReel(local: string, ahora: Date): string {
  const f = `${ahora.getFullYear()}${dosCifras(ahora.getMonth() + 1)}${dosCifras(ahora.getDate())}-${dosCifras(ahora.getHours())}${dosCifras(ahora.getMinutes())}${dosCifras(ahora.getSeconds())}`;
  return `reel-${aId(local) || 'local'}-${f}`;
}

/** Aviso para el formulario: sin licencia y uso comercial «si», el Productor no monta la pista. */
export function avisoDeAudio(audio: FormularioDeReel['audio']): string | undefined {
  if (!audio?.ruta) return undefined;
  if (!audio.licencia.trim() || !audio.usoComercial) return 'Indica la licencia y el uso comercial de la pista: sin ellos el Productor bloquea el audio.';
  if (audio.usoComercial !== 'si') return 'Con uso comercial «no» o «pendiente» el Productor no monta esta pista en el máster.';
  return undefined;
}

export function comandaDelFormulario(f: FormularioDeReel, ahora = new Date()): ResultadoDelFormulario {
  const errores: string[] = [];
  const local = f.local.trim();
  if (!local) errores.push('Elige el local.');
  if (!f.nota.trim()) errores.push('Escribe una nota para el Productor (qué se cuenta y para qué).');
  const ruta = f.referencia.ruta.trim();
  if (!ruta) errores.push('Sube el vídeo de referencia o indica su ruta.');
  const duracionS = Number(f.referencia.duracionS.trim().replace(',', '.'));
  if (!Number.isFinite(duracionS) || duracionS <= 0) errores.push('La duración declarada de la referencia debe ser un número de segundos mayor que 0.');
  if (!f.platos.length) errores.push('Añade al menos un plato.');

  const usados = new Set<string>();
  const platos = f.platos.map((p, i) => {
    const nombre = p.nombre.trim();
    if (!nombre) errores.push(`Plato ${i + 1}: falta el nombre.`);
    let platoId = aId(nombre) || `plato-${i + 1}`;
    for (let n = 2; usados.has(platoId); n++) platoId = `${aId(nombre) || 'plato'}-${n}`;
    usados.add(platoId);
    const elementos = p.elementos
      .filter((e) => e.nombre.trim() || e.estado.trim() || e.recuento.trim())
      .map((e, j) => {
        if (!e.nombre.trim() || !e.estado.trim()) errores.push(`Plato ${i + 1}, elemento ${j + 1}: indica qué es y cómo está (p. ej. «hielo» · «en bloque»).`);
        const r = e.recuento.trim();
        const recuento = r ? Number(r) : null;
        if (recuento !== null && (!Number.isInteger(recuento) || recuento <= 0)) errores.push(`Plato ${i + 1}, elemento ${j + 1}: el recuento es un entero mayor que 0 (o vacío).`);
        return { nombre: e.nombre.trim(), estado: e.estado.trim(), recuento, origen: 'NOTA' as const };
      });
    if (!elementos.length) errores.push(`Plato ${i + 1}: añade al menos un elemento a su inventario.`);
    const foto = p.foto?.trim();
    return { platoId, nombre, ...(foto ? { foto } : {}), referencias: [], inventario: { estado: 'PROPUESTO' as const, elementos } };
  });

  const rotulos = f.rotulos.map((t) => t.trim()).filter(Boolean).map((texto, i) => ({ rotuloId: `r${i + 1}`, texto }));

  let audio: ComandaDelFormulario['mezcla']['audio'] = null;
  if (f.audio?.ruta.trim()) {
    const { licencia, usoComercial } = f.audio;
    if (!licencia.trim() || !usoComercial) errores.push('Audio: indica la licencia y el uso comercial (sin ellos el Productor bloquea la pista).');
    else {
      const archivo = f.audio.ruta.trim().split(/[\\/]/).pop() ?? 'pista';
      audio = { pistaId: aId(archivo.replace(/\.[^.]+$/, '')) || 'pista', ruta: f.audio.ruta.trim(), licencia: licencia.trim(), usoComercial };
    }
  }

  let encargo: EncargoDeComanda | undefined;
  let pistas: PistaDeComanda[] | undefined;
  if (f.encargo) {
    const r = encargoDelFormulario(f.encargo, platos.map((p) => p.platoId));
    if (r.ok) { encargo = r.encargo; pistas = r.pistas; } else errores.push(...r.errores);
  }

  if (errores.length) return { ok: false, errores };
  const marca = f.marca?.trim();
  return {
    ok: true,
    comanda: {
      reelId: idDeReel(local, ahora), privacidad: f.privacidad, local, ...(marca ? { marca } : {}), nota: f.nota.trim(),
      referencia: { ruta, duracionS }, platos,
      mezcla: { rotulos, audio, efectos: [], ...(pistas?.length ? { pistas } : {}) },
      ...(encargo ? { encargo } : {}),
    },
  };
}
