import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { raiz } from './medios.js';
import { tramos, limites } from './tramos.js';
const observaciones = [
  [
    'El primer fotograma está negro; el borde del plato surge por la derecha en f2.',
    'El plato asoma dentro de la celda derecha y el resto de la pantalla permanece negro.',
    'La mano y el plato ya se distinguen sobre la madera de la celda lateral.',
  ],
  [
    'La mano empuja desde la derecha. Queda madera visible en el lado de llegada.',
    'La celda contigua enseña la continuación de la tabla y el plato cruza el límite.',
    'El plato queda centrado y el antebrazo aún atraviesa la celda derecha.',
  ],
  [
    'La banda superior se activa primero en el centro y deja ver una superficie gris.',
    'La bandeja central y el postre superior coinciden con la mano y el nuevo plato inferior.',
    'La tabla, los platos de la fila baja y los dos huecos de arriba ya dejan solo una esquina vacía.',
  ],
  [
    'El plato que entra por la esquina superior derecha completa las nueve celdas.',
    'Los platos ya ocupan tres filas y las manos completan los gestos en las ventanas.',
    'El mosaico de platos se conserva hasta que cambia la banda de arriba al cuadro siguiente.',
  ],
  [
    'La primera fila cambia a una superficie gris; las dos inferiores aún muestran el servicio.',
    'El verde lleno de recovecos baja con un borde claro y tapa parte de los últimos platos.',
    'La textura verde ocupa las nueve celdas, con las divisiones finas todavía visibles.',
  ],
  [
    'Un corte sustituye en los tres tercios la pasta verde por hileras de nidos oscuros.',
    'Se ven cintas enroscadas y orientaciones distintas en un mismo plano continuo.',
    'Los nidos oscuros llegan hasta los cuatro extremos justo antes del corte a amarillo.',
  ],
  [
    'El amarillo y las aristas de las conchas sustituyen a las cintas oscuras en todo el cuadro.',
    'La luz cálida dibuja las estrías de las piezas y la retícula sigue alineada.',
    'La superficie dorada ocupa todavía toda la banda central antes de la primera ventana.',
  ],
  [
    'La ventana de la derecha descubre una mano sobre masa y corta las conchas.',
    'La acción sigue avanzando en ese cuadrado con dos celdas doradas a su izquierda.',
    'La mano continúa visible en la derecha y el material amarillo aún ocupa toda la izquierda.',
  ],
  [
    'Una segunda ventana abre el centro y prolonga horizontalmente la tira de masa.',
    'La mano atraviesa la zona intermedia y se entiende el trabajo sobre la mesa oscura.',
    'Las dos celdas contiguas muestran el mismo antebrazo; queda una celda dorada a la izquierda.',
  ],
  [
    'La ventana izquierda completa la franja. El borde de la mesa continúa por las tres celdas.',
    'Se ven dos manos doblando o trabajando la masa sobre la tabla a la vez.',
    'El antebrazo llena la parte derecha de la franja. El fondo superior e inferior sigue amarillo.',
  ],
  [
    'La parte izquierda cambia a un vehículo que cruza por delante de la fachada.',
    'El movimiento del vehículo descubre más calle mientras las dos columnas derechas siguen con pasta.',
    'La primera columna ya enseña la fachada y la calzada; la franja de masa continúa a su derecha.',
  ],
  [
    'Entra la columna del medio y aparece otro trozo del frontal y del vehículo.',
    'El autobús continúa y empieza a dejar ver el letrero sobre la entrada.',
    'Dos columnas forman una imagen de calle y la de la derecha conserva el montaje de cocina.',
  ],
  [
    'El último tercio de fachada y calzada reemplaza la textura y el gesto restante.',
    'La calle se lee de lado a lado. El final del autobús cruza la tercera columna.',
    'Se distingue el comercio, su letrero y el todoterreno estacionado delante de la entrada.',
  ],
  [
    'El autobús termina de salir por la derecha. La cámara mantiene la posición sobre el local.',
    'Un coche blanco cruza delante del letrero y del todoterreno que sigue aparcado.',
    'El coche casi sale a la derecha y se mantiene el encuadre completo de la fachada.',
  ],
];
const diferenciaGlobal =
  'El original dispone de 302 imágenes a 25 fps; el máster dispone de 453 a 30 fps. Un fotograma original n se alinea con ceil(1,5 × n). El último de cada intervalo se compara con el último fotograma propio anterior al siguiente intervalo.';
const informe = {
  fuente: 'https://www.instagram.com/p/DYtiljVlOxT/',
  cuenta: '@osteriarenata',
  fechaConsulta: '2026-12-02',
  fechaPublicacionVerificada: null,
  origenPinterestVerificado: null,
  formula: diferenciaGlobal,
  bandas: ['superior', 'central', 'inferior'],
  cambiosInspeccionados: limites,
  tramos: tramos.map((t, i) => {
    const indices = [t.inicio, Math.floor((t.inicio + t.fin - 1) / 2), t.fin - 1];
    return {
      titulo: t.titulo,
      referencia: [t.inicio, t.fin],
      master: [Math.ceil(t.inicio * 1.5), Math.ceil(t.fin * 1.5)],
      muestras: indices.map((f, j) => ({
        referencia: f,
        master: j === 2 ? Math.ceil(t.fin * 1.5) - 1 : Math.ceil(f * 1.5),
        queSeVe: observaciones[i]![j],
      })),
      porBanda: [
        { banda: 'superior', contenido: t.arriba },
        { banda: 'central', contenido: t.centro },
        { banda: 'inferior', contenido: t.abajo },
      ],
      adaptacion: t.propio,
      evidencia: `comparativa-${Math.floor(i / 4) + 1}.jpg`,
    };
  }),
  tipografia: {
    referencia:
      'Letrero físico OSTERIA RENATA en el exterior, sin rótulos animados superpuestos identificados en la comida.',
    propia:
      'Marca nueva en Bodoni Moda y Jost. La escala y el estilo se eligieron para una marca ficticia y se comprueban en la captura final.',
    emparejamientoAutomatico:
      'UNVERIFIED; se diseñó una firma propia y no se ejecutó medirTexto ni emparejarFuente sobre la fachada.',
  },
  revision: {
    visual:
      'Contraste visual completado sobre los 14 trípticos y 19 entradas; el original y el máster usan materiales, formato y encuadres distintos.',
    manos:
      'UNVERIFIED para detección con MediaPipe. La herramienta solo figura como catalogada. Se inspeccionaron visualmente el emplatado, la mano en el corte y los gestos de servicio.',
    incidenciasResueltas: [
      {
        timecodeIn: 0,
        timecodeOut: 1.75,
        evidenceFrames: [0, 12, 24, 36, 48, 66],
        repairOwner: 'composición',
        suggestedRepair:
          'Ampliar el gesto de entrada y extraer el clip vertical sin deformarlo. Ajustar el anclaje durante el repliegue.',
        regeneratingRequired: false,
        resolucion: 'Se normalizó el original a 864 × 1536 y se volvió a renderizar el máster.',
      },
      {
        timecodeIn: 4.4,
        timecodeOut: 5.7,
        evidenceFrames: [150, 169],
        repairOwner: 'color',
        suggestedRepair:
          'Contener la saturación del verde para conservar la continuidad de luz con la cocina.',
        regeneratingRequired: false,
        resolucion: 'Saturación 0,84 y luminosidad 0,96 aplicadas al original antes de componer.',
      },
    ],
  },
};
await writeFile(join(raiz, 'revision/analisis.json'), JSON.stringify(informe, null, 2) + '\n');
