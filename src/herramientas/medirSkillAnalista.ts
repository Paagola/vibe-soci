/**
 * Fase 3b, paso 4: mide una skill interna del analista de referencias con y sin ella,
 * con el mismo modelo, la misma referencia ya preparada y las mismas instrucciones base.
 *
 *   GEMINI_TOPE_USD_REEL=2 npx tsx --env-file-if-exists=.env src/herramientas/medirSkillAnalista.ts analisis-por-tramo [repeticiones=2]
 *
 * Gasta tokens de Gemini (Hydrogen) contra el tope GEMINI_TOPE_USD_REEL. Usa el pin público
 * de cócteles (sin datos de cliente). Escribe diseno/reel/construccion/skills/mediciones/<id>.json.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BibliotecaDeReferenciasFicheros } from '../adaptadores/ficheros/BibliotecaDeReferenciasFicheros.js';
import { crearAnalistaDeReferenciasReel } from '../adaptadores/gemini/crearAnalistaDeReferenciasReel.js';
import { crearModelRouterGemini } from '../adaptadores/gemini/crearModelRouterGemini.js';
import { AnalizadorTemporalFFmpeg } from '../adaptadores/video/AnalizadorTemporalFFmpeg.js';
import { leerConfig } from '../config.js';
import { puntuarAnalisisCocteles } from '../dominio/reel/metricaAnalisisReferencia.js';

const pin = {
  url: 'https://es.pinterest.com/pin/511017888998079557/',
  rutaVideo: 'diseno/reel/piloto-cocteles/referencia/pin-511017888998079557.mp4',
};
const rotulos = [
  { texto: 'Hará // joyful', t: 5, region: { x: 88, y: 262, ancho: 193, alto: 38 }, regionVersal: { x: 92, y: 265, ancho: 21, alto: 26 } },
  { texto: 'Old Fashioned', t: 5, region: { x: 309, y: 706, ancho: 226, alto: 34 }, regionVersal: { x: 313, y: 709, ancho: 25, alto: 26 } },
  { texto: 'Espresso Martini', t: 5, region: { x: 101, y: 1102, ancho: 255, alto: 37 }, regionVersal: { x: 104, y: 1105, ancho: 18, alto: 28 } },
];

const [id, repeticionesTexto] = process.argv.slice(2);
if (!id) throw new Error('Uso: medirSkillAnalista.ts <id-skill> [repeticiones]');
const repeticiones = Number(repeticionesTexto ?? 2);
const rutaSkill = join('recursos/reel/skills/reference_analyst', id, 'SKILL.md');
const contenido = await readFile(rutaSkill, 'utf8');
const sha256 = createHash('sha256').update(contenido).digest('hex');

const config = leerConfig();
const router = crearModelRouterGemini(config);
const biblioteca = new BibliotecaDeReferenciasFicheros('conocimiento/referencias', 'biblioteca/referencias');
const directorioSalida = await mkdtemp(join(tmpdir(), 'medir-analista-'));

try {
  const preparado = await new AnalizadorTemporalFFmpeg().analizar({ ...pin, directorioSalida });
  const temporal = { analizar: async () => preparado };
  const ejecuciones: Array<{ condicion: 'sin' | 'con'; repeticion: number; puntuacion: number; desglose: Record<string, number>; contradicciones: number; usd: number; modelos: string[]; tramos: unknown }> = [];

  for (let repeticion = 1; repeticion <= repeticiones; repeticion++) {
    for (const condicion of ['sin', 'con'] as const) {
      let usd = 0;
      const modelos = new Set<string>();
      const presupuesto = router.crearPresupuesto(0, registro => {
        const r = registro as { cargoUsd?: number; usd?: number; modelo?: string };
        usd += r.cargoUsd ?? r.usd ?? 0;
        if (r.modelo) modelos.add(r.modelo);
      });
      const analista = await crearAnalistaDeReferenciasReel({
        router, biblioteca, temporal, ...(condicion === 'con' ? { skills: [{ id, contenido }] } : {}),
      });
      const { analisis, cotejo } = await analista.analizar({ ...pin, rotulos, directorioSalida }, {
        reelId: `medicion-${id}`, revisionHash: sha256, privacidad: 'anonimizado', presupuesto, maxTokensPorEncargo: 40_000,
      });
      const { total, desglose } = puntuarAnalisisCocteles(analisis);
      ejecuciones.push({
        condicion, repeticion, puntuacion: total, desglose, contradicciones: cotejo.contradicciones.length,
        usd: Number(usd.toFixed(4)), modelos: [...modelos],
        tramos: analisis.tramos.map(t => t.porBanda.map(c => c.queSeVe)),
      });
      console.log(`${condicion} #${repeticion}: ${total}/10 · contradicciones ${cotejo.contradicciones.length} · ${usd.toFixed(4)} USD`);
    }
  }

  const media = (c: 'sin' | 'con', campo: 'puntuacion' | 'contradicciones' | 'usd') => {
    const xs = ejecuciones.filter(e => e.condicion === c).map(e => e[campo]);
    return Number((xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3));
  };
  const resumen = {
    skill: `reference_analyst/${id}`, sha256, fecha: new Date().toISOString().slice(0, 10),
    fixture: 'piloto-cocteles/pin-511017888998079557', metrica: 'puntuarAnalisisCocteles (0–10)',
    sin: { puntuacion: media('sin', 'puntuacion'), contradicciones: media('sin', 'contradicciones'), usd: media('sin', 'usd') },
    con: { puntuacion: media('con', 'puntuacion'), contradicciones: media('con', 'contradicciones'), usd: media('con', 'usd') },
    ejecuciones,
  };
  await mkdir('diseno/reel/construccion/skills/mediciones', { recursive: true });
  await writeFile(`diseno/reel/construccion/skills/mediciones/${id}.json`, `${JSON.stringify(resumen, null, 2)}\n`);
  console.log(JSON.stringify({ sin: resumen.sin, con: resumen.con }));
} finally {
  await rm(directorioSalida, { recursive: true, force: true });
}
