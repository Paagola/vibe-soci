import { z } from 'zod';

const Texto=z.string().trim().min(1);
const Evento=z.strictObject({
  id:z.string().regex(/^V\d{2}$/),categoria:z.enum(['transiciones','tipografia','tarjetas-ui','particulas-trazos']),
  panel:z.enum(['A','B','C','D']),desdeFrame:z.int().min(0).max(184),hastaFrame:z.int().min(1).max(185),
  nombre:Texto,accion:Texto,trayectoria:Texto,velocidad:Texto,acabado:Texto,tipografia:Texto,prioridadRecreacion:z.boolean().optional(),
}).refine(e=>e.hastaFrame>e.desdeFrame,'Intervalo vacío o invertido');
const Eventos=z.array(Evento).min(1).refine(es=>new Set(es.map(e=>e.id)).size===es.length,'IDs visuales duplicados');
export const AudioPerceptivo=z.object({
  resumen:Texto,transcripcion:z.string().nullable(),mezclaYLimitaciones:Texto,
  eventos:z.array(z.object({
    desdeSegundos:z.number().min(0).max(6.29),hastaSegundos:z.number().min(0).max(6.29),categoria:Texto,
    descripcion:Texto,timbre:Texto,envolvente:Texto,movimientoEstereo:Texto,confianza:z.number().min(0).max(1),esSfxAislado:z.boolean(),
  }).refine(e=>e.hastaSegundos>e.desdeSegundos,'Intervalo sonoro vacío o invertido')).min(1),
});
export function validarReferencia(datos:unknown):void {
  z.object({width:z.literal(720),height:z.literal(1280),avg_frame_rate:z.literal('30/1'),nb_frames:z.literal('185')}).parse(datos);
}
export function validarEventos(datos:unknown){return Eventos.parse(datos);}
export function validarAudioPerceptivo(datos:unknown){return AudioPerceptivo.parse(datos);}
