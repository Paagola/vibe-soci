import { join } from 'node:path';
import type { PilotoHappyWanDeReelChat } from '../../aplicacion/productor/presupuestoReelChat.js';
import { RAIZ } from '../../config.js';
import type { MaterialDeGuia3D } from '../../dominio/reel/reelDeChat.js';
import { huella } from '../../dominio/reel/huella.js';

const restricciones: MaterialDeGuia3D['restricciones'] = {
  camara: 'Casa Classic. Formato 9:16. Acercar la cámara de la boquilla a la copa desde el mismo lado de la barra; sostener el eje en el corte al servido.',
  posicion: 'Mantener la copa y el plato sobre la barra. El chorro cae dentro de la copa; la lima empieza en el plato a su derecha.',
  continuidad: 'Usar las imágenes en orden: antes, durante y después del vertido. El líquido sube de 0 a 75 mm y conserva ese nivel al pasar al servido.',
  objetos: 'Una sola coctelera, primero en la mano y después en la barra. Una sola lima en el plato hasta que la mano la recoge y la coloca en la copa. Conservar el hielo y el vaso.',
};

const archivos = [
  { nombre: 't03-verter_01-antes.png', etiqueta: 'Casa Classic · antes del vertido', sha256: '721e3c7a2e4febc8fba3ecc3ec755f570298473eabd131a82f234d4e289424f3' },
  { nombre: 't03-verter_02-durante.png', etiqueta: 'Casa Classic · durante el vertido', sha256: '306de62cc4b8852ffddaebc155605652cefc8253858ae1262d4bd8b75916823a' },
  { nombre: 't03-verter_03-despues.png', etiqueta: 'Casa Classic · después del vertido', sha256: '6369738f0b62df33ccabd925606d8995fdf8e3aaa4292936af1a65ab16a9a3d7' },
];

export function guiaDeVertidoCasaClassic(
  carpeta = join(RAIZ, 'recursos', 'guia3d', 'casa-classic', 'fotogramas'),
): Pick<PilotoHappyWanDeReelChat, 'revisionEscena' | 'prepararGuia'> {
  const escena = huella(['casa-classic', 'vertido', restricciones, archivos]);
  return {
    revisionEscena: () => escena,
    prepararGuia: () => ({
      escena, restricciones,
      fotogramas: archivos.map(({ nombre, ...ficha }) => ({ ...ficha, ruta: join(carpeta, nombre) })),
    }),
  };
}
