/**
 * Reglas que toda skill interna (`recursos/reel/skills/<rol>/<id>/SKILL.md`) debe cumplir:
 * sin MCP, sin generadores ajenos a Nano Banana Pro / Magi 2 y sin líneas de shell que un modelo
 * pueda copiar. Ver diseno/reel/construccion/skills/GUIA-REESCRITURA.md.
 */
export const BYTES_MAXIMOS_SKILL = 5_000;

const PROHIBIDOS: ReadonlyArray<{ motivo: string; patron: RegExp }> = [
  { motivo: 'MCP', patron: /\bMCP\b/i },
  { motivo: 'motor ajeno: Kling', patron: /\bkling/i },
  { motivo: 'motor ajeno: Seedance', patron: /\bseedance/i },
  { motivo: 'motor ajeno: ComfyUI', patron: /\bcomfy/i },
  { motivo: 'motor ajeno: Veo', patron: /\b(google[ -]?veo|veo[ -]?\d)/i },
  { motivo: 'motor ajeno: Sora', patron: /\bsora\b/i },
  { motivo: 'motor ajeno: Runway', patron: /\brunway\b/i },
  { motivo: 'motor ajeno: Wan', patron: /\bwan[ _-]?\d/i },
  { motivo: 'motor ajeno: Hailuo', patron: /\bhailuo/i },
  { motivo: 'motor ajeno: Pika', patron: /\bpika\b/i },
  { motivo: 'motor ajeno: Luma', patron: /\bluma\b/i },
  { motivo: 'motor ajeno: Flux', patron: /\bflux\b/i },
  { motivo: 'motor ajeno: Midjourney', patron: /\bmidjourney/i },
  { motivo: 'motor ajeno: DALL·E', patron: /\bdall[·.\- ]?e\b/i },
  { motivo: 'motor ajeno: Stable Diffusion', patron: /\bstable[ -]?diffusion/i },
  { motivo: 'motor ajeno: gpt-image', patron: /\bgpt[ _-]?image/i },
  { motivo: 'motor ajeno: Soul', patron: /\bsoul\b/i },
  { motivo: 'motor ajeno: nano_banana_2', patron: /nano[ _-]?banana[ _-]?2\b/i },
  { motivo: 'bloque de shell', patron: /```\s*(bash|sh|zsh|shell|console|terminal)\b/i },
  { motivo: 'línea de comando', patron: /^\s*\$\s+\S/m },
  { motivo: 'línea de comando', patron: /\b(ffmpeg|ffprobe)\s+-\w/i },
  { motivo: 'línea de comando', patron: /(^|[\s`])(npx|npm|pip3?|python3?|curl|wget|sudo|yt-dlp)\s+[-\w./]/im },
  { motivo: 'línea de comando', patron: /\|\s*(ba|z)?sh\b/ },
];

export interface Incidencia { motivo: string; fragmento: string }

export function incidenciasDeSkill(texto: string): Incidencia[] {
  return PROHIBIDOS.flatMap(({ motivo, patron }) => {
    const hallado = texto.match(patron);
    return hallado ? [{ motivo, fragmento: hallado[0].trim().slice(0, 60) }] : [];
  });
}

/** Lee el bloque `---` inicial: solo pares `clave: valor` de una línea. */
export function cabeceraDeSkill(texto: string): Record<string, string> | undefined {
  const bloque = /^---\n([\s\S]*?)\n---\n/.exec(texto);
  if (!bloque) return undefined;
  return Object.fromEntries(bloque[1]!.split('\n').flatMap(linea => {
    const par = /^([a-zA-Z]+):\s*(.*)$/.exec(linea);
    return par ? [[par[1]!, par[2]!.trim()]] : [];
  }));
}

/** Ids de herramienta citados entre comillas invertidas con forma `familia.accion`. */
export function herramientasCitadas(texto: string): string[] {
  return [...new Set([...texto.matchAll(/`([a-z][A-Za-z]*\.[a-z][A-Za-z]*)`/g)].map(m => m[1]!))];
}
