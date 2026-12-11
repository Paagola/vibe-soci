import sharp from 'sharp';
import { dirigirToma3D } from '../../aplicacion/productor/direccionDeCamara3D.js';

type Punto = [number, number, number];
const resta = (a: Punto, b: Punto): Punto => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const producto = (a: Punto, b: Punto) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cruz = (a: Punto, b: Punto): Punto => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unitario = (p: Punto): Punto => {
  const d = Math.hypot(...p);
  return [p[0] / d, p[1] / d, p[2] / d];
};

function poligono(puntos: Punto[], color: string, proyectar: (p: Punto) => string) {
  return `<polygon points="${puntos.map(proyectar).join(' ')}" fill="${color}" />`;
}

export async function renderizarGuiaDePlato(
  paso: ReturnType<typeof dirigirToma3D>['pasos'][number], ruta: string,
): Promise<void> {
  const avance = unitario(resta(paso.mira, paso.camara));
  const derecha = unitario(cruz(avance, [0, 0, 1]));
  const arriba = cruz(derecha, avance);
  const proyectar = (p: Punto) => {
    const relativo = resta(p, paso.camara);
    const escala = 1650 / Math.max(0.06, producto(relativo, avance));
    return `${(540 + escala * producto(relativo, derecha)).toFixed(2)},${(960 - escala * producto(relativo, arriba)).toFixed(2)}`;
  };
  const contorno = (radio: number, altura: number): Punto[] =>
    Array.from({ length: 48 }, (_, i) => {
      const t = i * 2 * Math.PI / 48;
      return [paso.desplazamiento[0] + radio * Math.cos(t), radio * Math.sin(t), altura];
    });
  const base = contorno(0.13, 0.045);
  const borde = contorno(0.145, 0.075);
  const lados = borde.map((p, i) => {
    const otro = (i + 1) % borde.length;
    return [p, borde[otro]!, base[otro]!, base[i]!];
  }).sort((a, b) => producto(resta(b[0]!, paso.camara), avance) - producto(resta(a[0]!, paso.camara), avance));
  const piezas = [
    poligono([[-0.65, -0.48, 0.04], [0.65, -0.48, 0.04], [0.65, 0.48, 0.04], [-0.65, 0.48, 0.04]], '#76533d', proyectar),
    ...lados.map(lado => poligono(lado, '#bdb6a9', proyectar)),
    poligono(borde, '#ece7d9', proyectar),
    poligono(contorno(0.108, 0.077), '#c3c4b8', proyectar),
  ];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><rect width="100%" height="100%" fill="#303941"/>${piezas.join('')}</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(ruta);
}
