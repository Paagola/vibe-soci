import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarReferencia, validarEventos, validarAudioPerceptivo } from './contratos.js';
import { eventos } from './eventos-visuales.js';

test('impide catalogar otra resolución o cadencia como si fuera esta referencia',()=>{
  assert.throws(()=>validarReferencia({width:1080,height:1920,avg_frame_rate:'30/1',nb_frames:'185'}));
  assert.throws(()=>validarReferencia({width:720,height:1280,avg_frame_rate:'25/1',nb_frames:'185'}));
  assert.doesNotThrow(()=>validarReferencia({width:720,height:1280,avg_frame_rate:'30/1',nb_frames:'185'}));
});
test('rechaza eventos fuera de 185 frames, IDs duplicados y categorías que puedan escapar de la carpeta',()=>{
  for(const cambio of [{desdeFrame:185,hastaFrame:186},{desdeFrame:-1},{hastaFrame:0},{categoria:'../fuera'},{id:'../../fuera'},{accion:''}]){
    assert.throws(()=>validarEventos([{...eventos[0],...cambio}]));
  }
  assert.throws(()=>validarEventos([eventos[0],eventos[0]]));
  assert.equal(validarEventos(eventos).length,31);
});
test('una respuesta de audio sin tiempos o descripción no se puede interpolar como ficha válida',()=>{
  assert.throws(()=>validarAudioPerceptivo({resumen:'x',transcripcion:null,eventos:[{categoria:'x'}],mezclaYLimitaciones:'x'}));
  assert.throws(()=>validarAudioPerceptivo({resumen:'x',transcripcion:null,eventos:[{desdeSegundos:3,hastaSegundos:2}],mezclaYLimitaciones:'x'}));
});
