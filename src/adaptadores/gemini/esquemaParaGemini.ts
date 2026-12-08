/**
 * Esquema que se envía a Gemini como `responseJsonSchema` (salida estructurada).
 *
 * Gemini compila el esquema a un autómata y lo rechaza con HTTP 400 («the specified schema produces a constraint that has too many
 * states for serving») cuando lleva muchos valores acotados: patrones, límites numéricos, longitudes de texto o de lista (sobre todo
 * anidados). Por eso al proveedor solo viaja la ESTRUCTURA (tipos, propiedades obligatorias, enums y descripciones). Las cotas pasan a la
 * descripción como pista para el modelo y se comprueban íntegras con zod al volver: el contrato de dominio no se debilita; una respuesta
 * que no las cumpla se rechaza igual y entra en la reparación de siempre.
 */

/** Palabras clave de JSON Schema que Gemini convierte en estados del autómata y aquí no se envían. */
export const CLAVES_ACOTADORAS = [
  'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf',
  'minLength', 'maxLength', 'pattern', 'format',
  'minItems', 'maxItems', 'uniqueItems', 'minProperties', 'maxProperties',
  'default', '$schema',
] as const;

type Nodo = Record<string, unknown>;
const esNodo = (valor: unknown): valor is Nodo => typeof valor === 'object' && valor !== null && !Array.isArray(valor);
const MAX_SEGURO = Number.MAX_SAFE_INTEGER;
/** Un enum más largo pasa a ser texto libre con la lista en la descripción: los nombres largos de muchos valores también cuentan como estados. */
export const MAX_VALORES_DE_ENUM = 12;

/** Pista breve con las cotas que se quitan (las triviales, como ≥ 0 o 1 elemento mínimo, no se anotan). */
function pistaDeCotas(n: Nodo): string | undefined {
  const piezas: string[] = [];
  if (n.type === 'array') {
    if (typeof n.maxItems === 'number') piezas.push(`máx. ${n.maxItems} elementos`);
    if (typeof n.minItems === 'number' && n.minItems > 1) piezas.push(`mín. ${n.minItems} elementos`);
  }
  if (n.type === 'string' && typeof n.maxLength === 'number') piezas.push(`máx. ${n.maxLength} caracteres`);
  if ((n.type === 'number' || n.type === 'integer')
    && typeof n.maximum === 'number' && n.maximum < MAX_SEGURO) piezas.push(`máx. ${n.maximum}`);
  return piezas.length ? `(${piezas.join(', ')})` : undefined;
}

export function esquemaParaGemini<T>(esquema: T): T {
  const limpiar = (valor: unknown): unknown => {
    if (Array.isArray(valor)) return valor.map(limpiar);
    if (!esNodo(valor)) return valor;
    const largo = Array.isArray(valor.enum) && valor.enum.length > MAX_VALORES_DE_ENUM ? valor.enum.map(String) : undefined;
    const pista = [pistaDeCotas(valor), largo && `Valores permitidos, exactamente: ${largo.join(', ')}.`].filter(Boolean).join(' ') || undefined;
    const salida: Nodo = {};
    for (const [clave, interior] of Object.entries(valor)) {
      if ((CLAVES_ACOTADORAS as readonly string[]).includes(clave) || (clave === 'enum' && largo)) continue;
      // `properties` es un mapa de nombres a esquemas: sus claves no son palabras clave.
      salida[clave] = clave === 'properties' && esNodo(interior)
        ? Object.fromEntries(Object.entries(interior).map(([nombre, hijo]) => [nombre, limpiar(hijo)]))
        : limpiar(interior);
    }
    if (largo && salida.type === undefined) salida.type = 'string';
    if (pista) salida.description = typeof salida.description === 'string' ? `${salida.description} ${pista}` : pista;
    return salida;
  };
  return limpiar(esquema) as T;
}

/** Medidas del esquema que se envía: sirven al test que fija el límite para que nadie lo vuelva a complicar. */
export function medidasDelEsquema(esquema: unknown) {
  const m = { caracteres: JSON.stringify(esquema).length, profundidad: 0, enums: 0, valoresDeEnum: 0, mayorEnum: 0, acotadores: [] as string[], propiedades: 0, listas: 0 };
  const recorrer = (n: unknown, d: number, ruta: string): void => {
    if (Array.isArray(n)) return n.forEach(x => recorrer(x, d, ruta));
    if (!esNodo(n)) return;
    m.profundidad = Math.max(m.profundidad, d);
    if (Array.isArray(n.enum)) { m.enums++; m.valoresDeEnum += n.enum.length; m.mayorEnum = Math.max(m.mayorEnum, n.enum.length); }
    if (n.type === 'array') m.listas++;
    for (const clave of CLAVES_ACOTADORAS) if (clave in n) m.acotadores.push(`${ruta}.${clave}`);
    for (const [clave, interior] of Object.entries(n)) {
      if (clave === 'properties' && esNodo(interior)) {
        for (const [nombre, hijo] of Object.entries(interior)) { m.propiedades++; recorrer(hijo, d + 1, `${ruta}.${nombre}`); }
      } else recorrer(interior, d + 1, `${ruta}/${clave}`);
    }
  };
  recorrer(esquema, 0, '');
  return m;
}
