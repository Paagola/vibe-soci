/**
 * Fase 8 · tarea 5: mide la evidencia comparada referencia ↔ máster del piloto de cócteles (v2 y v3) y la guarda en
 * test/fixtures/reel/cocteles-evidencia.json. Solo lee los MP4 del repositorio; no gasta.
 *
 *   npm run reel:evidencia-cocteles
 *
 * El v2 no tiene paquete de montaje: sus tramos son los del README (cortes 5,04 / 6,56 s) y sus rótulos se buscan en las
 * posiciones medidas que el v2 sí acertó (x 142 / 481 / 142, base a 431 px de cada banda de 640, Lato Regular 40 px).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { medirBanda, medirEvidenciaComparada, reducirVideo, type RotuloDelMaster, type TramoAMedir } from '../adaptadores/video/metricasComparadas.js';
import { rotulosDesdePaquete } from '../adaptadores/video/medicionesMaster.js';
import { AnalisisDeReferencia } from '../dominio/reel/contratos/referencia.js';
import { PaqueteDeMontaje } from '../dominio/reel/contratos/paqueteMontaje.js';
import { compararLuz } from '../dominio/reel/evidenciaComparada.js';

const RAIZ = resolve(new URL('../..', import.meta.url).pathname);
const PILOTO = join(RAIZ, 'diseno/reel/piloto-cocteles');
const SALIDA = join(RAIZ, 'test/fixtures/reel/cocteles-evidencia.json');
const rel = (ruta: string) => relative(RAIZ, ruta);

const analisis = AnalisisDeReferencia.parse(JSON.parse(await readFile(join(PILOTO, 'referencia/analisis.json'), 'utf8')));
const rutaReferencia = join(RAIZ, analisis.fuente.rutaLocal);
const BANDAS = ['clover-club', 'old-fashioned', 'espresso-martini'].map((id, i) => ({ id, y: 640 * i, alto: 640 }));

// --- v2 (sin paquete) ---
const tramosV2: TramoAMedir[] = [{ id: 'apertura', tIn: 0, tOut: 5.04 }, { id: 'detalle', tIn: 5.04, tOut: 6.56 }, { id: 'cierre', tIn: 6.56, tOut: 12 }];
const CUERPO_BUSQUEDA = 45;
export const rotulosV2: RotuloDelMaster[] = [
  { texto: 'Clover Club', x: 142 }, { texto: 'Old Fashioned', x: 481 }, { texto: 'Espresso Martini', x: 142 },
].map(({ texto, x }, i) => {
  const base = BANDAS[i]!.y + 431;
  const y = Math.round(base - CUERPO_BUSQUEDA * 1.2);
  return {
    id: BANDAS[i]!.id, texto, banda: BANDAS[i]!.id, color: '#FFFFFF',
    region: { x: x - 20, y, ancho: 1080 - (x - 20), alto: CUERPO_BUSQUEDA * 2 }, frameIn: 0, frameOut: 300,
  };
});

// --- v3 (paquete de montaje) ---
const rutaPaquete = join(PILOTO, 'montaje-v3/paquete-montaje.json');
const paquete = PaqueteDeMontaje.parse(JSON.parse(await readFile(rutaPaquete, 'utf8')));
const fps = paquete.manifest.format.fps;
const segmentos = paquete.manifest.segments;
const nombresTramo = [...new Set(segmentos.map(s => s.segmentId.split('.').at(-1)!))];
const tramosV3: TramoAMedir[] = nombresTramo.map(id => {
  const delTramo = segmentos.filter(s => s.segmentId.endsWith(`.${id}`));
  return { id, tIn: Math.min(...delTramo.map(s => s.timelineInFrame)) / fps, tOut: Math.max(...delTramo.map(s => s.timelineOutFrame)) / fps };
});
const bandasV3 = paquete.bandas.map(b => ({ id: b.bandaId, y: b.y, alto: b.alto }));
const rotulosV3: RotuloDelMaster[] = rotulosDesdePaquete(paquete).flatMap(r => {
  const segmento = segmentos.find(s => s.segmentId === r.id);
  if (!segmento?.bandaId || !bandasV3.some(b => b.id === segmento.bandaId)) return [];
  return [{
    id: r.id, texto: r.texto, banda: segmento.bandaId, segmentId: segmento.segmentId, color: r.color, region: r.region,
    frameIn: r.frameIn, frameOut: r.frameOut, fundidoSalidaFrames: r.fundidoSalidaFrames,
  }];
});
const segmentoV3 = (tramo: string, banda: string) => segmentos.find(s => s.segmentId === `${banda}.${tramo}`)?.segmentId;

const inicio = Date.now();
const v2 = await medirEvidenciaComparada({
  referencia: { ruta: rutaReferencia, analisis },
  // Sin paquete, los segmentos del v2 se nombran como los del v3 (<banda>.<tramo>) para que cada incidencia tenga destino.
  master: { ruta: join(PILOTO, 'cocteles-v2.mp4'), tramos: tramosV2, bandas: BANDAS, segmento: (tramo, banda) => `${banda}.${tramo}` },
  rotulos: rotulosV2,
});
const v3 = await medirEvidenciaComparada({
  referencia: { ruta: rutaReferencia, analisis },
  master: { ruta: join(PILOTO, 'cocteles-v3.mp4'), tramos: tramosV3, bandas: bandasV3, segmento: segmentoV3 },
  rotulos: rotulosV3,
});

// Calibración del umbral de luz con la referencia sola: mismo plano (primera frente a segunda mitad del arrastre) frente a
// planos distintos (arrastre ↔ elaboración ↔ servicio), por banda.
const ref = await reducirVideo(rutaReferencia);
const [arrastre, elaboracion, servicio] = analisis.tramos;
const calibracionLuz = analisis.bandas.map(b => {
  const banda = { id: b.id, y: b.y, alto: b.alto };
  const luz = (tIn: number, tOut: number) => medirBanda(ref, { id: 't', tIn, tOut }, banda).luz;
  const mitad = (arrastre!.tIn + arrastre!.tOut) / 2;
  const [a, e, s] = [luz(arrastre!.tIn, arrastre!.tOut), luz(elaboracion!.tIn, elaboracion!.tOut), luz(servicio!.tIn, servicio!.tOut)];
  return {
    banda: b.id,
    mismoPlano: compararLuz(luz(arrastre!.tIn, mitad), luz(mitad, arrastre!.tOut)),
    arrastreElaboracion: compararLuz(a, e),
    elaboracionServicio: compararLuz(e, s),
    arrastreServicio: compararLuz(a, s),
  };
});

const conRutasRelativas = <T extends { referencia: { ruta: string }; master: { ruta: string } }>(ev: T): T =>
  ({ ...ev, master: { ...ev.master, ruta: rel(resolve(ev.master.ruta)) } });
await mkdir(dirname(SALIDA), { recursive: true });
await writeFile(SALIDA, `${JSON.stringify({ v2: conRutasRelativas(v2), v3: conRutasRelativas(v3), calibracionLuz }, null, 2)}\n`);
console.log(`Evidencia escrita en ${rel(SALIDA)} en ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);
