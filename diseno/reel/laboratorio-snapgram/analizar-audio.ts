/** Apoyo perceptivo remoto; los tiempos y etiquetas requieren cotejo local. */
import { readFile, writeFile } from 'node:fs/promises';
import { ClienteGemini } from '../../../src/adaptadores/gemini/ClienteGemini.js';
import { AudioPerceptivo } from './contratos.js';

const raiz='diseno/reel/laboratorio-snapgram';
const prompt = `Analiza el audio adjunto y usa el vídeo solo para contexto. Ambos son archivos de referencia de 6 segundos de un reel con cuatro paneles. Devuelve JSON en español con resumen, transcripcion (solo si hay voz inteligible), eventos (array con desdeSegundos, hastaSegundos, categoria, descripcion, timbre, envolvente, movimientoEstereo, confianza, esSfxAislado), mezclaYLimitaciones. Los eventos deben referirse al reloj del MP4. El MP3 adjunto empieza aproximadamente 114,75 ms más tarde en el contenido que el MP4: mp3(t-0.11475) ≈ mp4(t). NO inventes sonidos asociados a imágenes: si hay únicamente música/voz, dilo. Distingue percusión musical, posibles whooshes, impactos, glitches, risers, voz y ruido; declara incertidumbre si están mezclados. No puedes afirmar que separaste pistas. Describe ataque, caída, altura aproximada, distorsión/rugosidad y densidad solo cuando sean audibles. Da tiempos aproximados y no finjas precisión al frame. No uses fuentes externas para inferir lo que suena.`;
await writeFile(`${raiz}/analisis/prompt-audio.txt`,prompt);
const clave=process.env.GEMINI_API_KEY;
if(!clave) throw new Error('GEMINI_API_KEY ausente');
const uso: unknown[]=[];
const cliente=new ClienteGemini(clave,[process.env.GEMINI_MODELO || 'gemini-4-hydrogen'],{
  tiempoMaximoMs:180000,maxOutputTokens:6000,reintentos:false,alUsar:u=>uso.push(u),
});
try {
  const resultado=await cliente.generarJson(prompt,[
    {inlineData:{mimeType:'audio/mpeg',data:(await readFile('snapgram.io_1eieagioyd0k.mp3')).toString('base64')}},
    {inlineData:{mimeType:'video/mp4',data:(await readFile('snapgram.io_1eieagioyd0k.mp4')).toString('base64')}},
  ],AudioPerceptivo);
  await writeFile(`${raiz}/analisis/audio-perceptivo-gemini.json`,JSON.stringify({tipo:'apoyo perceptivo de modelo, no medición ni separación',resultado,uso},null,2));
  console.log('Análisis guardado; eventos:',resultado.eventos.length);
} catch(e) {
  const mensaje=e instanceof Error?e.message:'Fallo de análisis';
  await writeFile(`${raiz}/analisis/audio-perceptivo-error.json`,JSON.stringify({mensaje,uso},null,2));
  console.error(mensaje);process.exitCode=1;
}
