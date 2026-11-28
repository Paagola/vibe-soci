import { z } from 'zod';

export const RolDeHerramienta = z.enum([
  'director', 'documentalist', 'reference_analyst', 'strategist', 'photo_art_director', 'image_operator',
  'motion_director', 'editor', 'motion_designer', 'sound', 'talking_head_editor', 'visual_fidelity',
  'editorial_social', 'arbiter', 'productor',
]);
export type RolDeHerramienta = z.infer<typeof RolDeHerramienta>;

/** El Productor es código y no recibe encargos de modelo. */
export const RolDeAgente = RolDeHerramienta.exclude(['productor']);
