import inventario from '../../../recursos/reel/biblioteca-mesa/recetas.json' with { type: 'json' };
import { z } from 'zod';
import { Id, Texto } from './contratos/comun.js';
import { transicionesDeMesa } from './transicionesDeMesa.js';
import { ParametrosGlifo, PoseCarta, UmbralesMate } from './movimientoDeMesa.js';

const intervalos = z.tuple([z.int().nonnegative(), z.int().positive()]).refine(([a,b]) => a < b);
export const FichaDeMesa = z.strictObject({
  id: Id, version: Id, estado: z.enum(['transicion_de_montaje','primitiva_ts','receta_editorial']),
  funcion: Texto, escenas: z.array(Texto).min(1), fotogramas: z.array(intervalos).min(1),
  codigoOriginal: z.array(Texto).min(1), implementacion: Texto.optional(),
  controles: z.array(Texto).min(1), activos: Texto, revision: Texto, limite: Texto, alternativa: Texto, evidencia: Texto, previewEjecutable: Texto.optional(),
});
export function validarFichasDeMesa(datos: unknown) {
  const todas = z.array(FichaDeMesa).parse(datos);
  const registradas = new Set<string>();
  const ejecutables = new Set(transicionesDeMesa.map(e => e.effectId + '@' + e.version));
  for (const ficha of todas) {
    const clave = ficha.id + '@' + ficha.version;
    if (registradas.has(clave)) throw new Error('Ficha de biblioteca duplicada: ' + clave);
    registradas.add(clave);
    if ((ficha.estado === 'transicion_de_montaje') !== ejecutables.has(clave))
      throw new Error('Estado incompatible con el catálogo de montaje: ' + clave);
  }
  for (const id of ejecutables) if (!registradas.has(id)) throw new Error('Transición sin ficha: ' + id);
  return todas;
}
const fichas = validarFichasDeMesa(inventario);
const esquemas = {
  'mesa/glifo-con-resorte': ParametrosGlifo,
  'mesa/carta-en-perspectiva': PoseCarta,
  'mesa/mate-de-liquido': UmbralesMate,
};
export const FichaPublicaDeMesa = FichaDeMesa.extend({
  esquemaParametros: z.record(z.string(), z.json()).optional(),
});
export function fichasDeMesa(id?: string, version?: string) {
  return fichas.filter(f => (!id || id === f.id) && (!version || version === f.version)).map(f => {
    const esquema = Object.hasOwn(esquemas, f.id) ? esquemas[f.id as keyof typeof esquemas] : undefined;
    return esquema ? { ...f, esquemaParametros: z.toJSONSchema(esquema, {io:'input'}) } : f;
  });
}
