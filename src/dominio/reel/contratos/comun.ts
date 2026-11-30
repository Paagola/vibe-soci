import { z } from 'zod';
import { FichaReferencia } from '../../referencia.js';

export const Texto = z.string().trim().min(1);
export const Id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.:/-]*$/);
export const Sha256 = z.string().regex(/^[a-f0-9]{64}$/);
export const ReelId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/);
export const PrivacidadDeReel = z.enum(['sintetico', 'anonimizado', 'real_cliente']);
export const EnteroNoNegativo = z.int().nonnegative();
export const EnteroPositivo = z.int().positive();
export const Proporcion = z.number().min(0).max(1);
export const PuntuacionSobreDiez = z.number().min(0).max(10);
export const Hex = FichaReferencia.shape.paleta.element.shape.hex;

export const CajaPx = z.strictObject({
  x: EnteroNoNegativo,
  y: EnteroNoNegativo,
  ancho: EnteroPositivo,
  alto: EnteroPositivo,
});

export const Direccion = z.enum([
  'izquierda', 'derecha', 'arriba', 'abajo', 'hacia_camara', 'se_aleja', 'sin_desplazamiento', 'otra',
]);
