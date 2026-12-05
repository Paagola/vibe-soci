import { z } from 'zod';
import { normalizarTexto } from '../../inventario.js';
import { Id, Texto } from './comun.js';

const MecanismoDeReel = z.enum(['demostracion', 'contraste', 'revelacion']).describe([
  'demostracion: muestra una acción y su resultado observable.',
  'contraste: yuxtapone dos elementos o estados para hacer visible su diferencia.',
  'revelacion: reserva un detalle para que se descubra mediante un cambio de encuadre o montaje.',
].join(' '));

export const ConceptoDeReel = z.strictObject({
  id: Id,
  titular: Texto,
  gancho: Texto,
  mecanismo: MecanismoDeReel,
  prueba: Texto,
  fuenteInventario: z.array(Texto).min(1),
  escaletaResumida: z.array(Texto).min(1),
  /** R1. Los lotes anteriores a la lectura no llevan esta declaración. */
  conserva: z.array(Id).optional(),
  cambia: z.array(Texto).min(1).optional(),
  porQueCambia: Texto.optional(),
});
export type ConceptoDeReel = z.infer<typeof ConceptoDeReel>;

export const ConceptosDeReel = z.strictObject({
  conceptos: z.tuple([ConceptoDeReel, ConceptoDeReel, ConceptoDeReel]),
}).superRefine(({ conceptos }, contexto) => {
  const ids = new Set<string>();
  const mecanismos = new Set<ConceptoDeReel['mecanismo']>();
  const pruebasConEscaleta = new Set<string>();

  conceptos.forEach((concepto, indice) => {
    const ruta = ['conceptos', indice];
    const pruebaConEscaleta = JSON.stringify([
      normalizarTexto(concepto.prueba),
      concepto.escaletaResumida.map(normalizarTexto),
    ]);

    if (ids.has(concepto.id)) {
      contexto.addIssue({ code: 'custom', path: [...ruta, 'id'], message: 'El identificador ya se usó.' });
    }
    if (mecanismos.has(concepto.mecanismo)) {
      contexto.addIssue({ code: 'custom', path: [...ruta, 'mecanismo'], message: 'El mecanismo ya se usó.' });
    }
    if (pruebasConEscaleta.has(pruebaConEscaleta)) {
      contexto.addIssue({ code: 'custom', path: ruta, message: 'Otro concepto ya usa la misma prueba y escaleta.' });
    }

    ids.add(concepto.id);
    mecanismos.add(concepto.mecanismo);
    pruebasConEscaleta.add(pruebaConEscaleta);
  });
});
export type ConceptosDeReel = z.infer<typeof ConceptosDeReel>;
