import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
import {z} from 'zod';
const run=promisify(execFile),out=dirname(fileURLToPath(import.meta.url));
const master=join(out,'../nueve-cubiertos.mp4');
const [probe,analysis]=await Promise.all([
 run('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',master]),
 run('ffmpeg',['-hide_banner','-nostats','-i',master,'-vf','blackdetect=d=0.04:pix_th=0.04:pic_th=0.98',
  '-af','ebur128=peak=true','-f','null','-'],{maxBuffer:8e6}),
]);
const metadata=z.object({streams:z.array(z.object({codec_type:z.string()}).passthrough()),format:z.object({duration:z.string(),tags:z.record(z.string(),z.string()).optional()}).passthrough()}).parse(JSON.parse(probe.stdout));
const video=metadata.streams.find(s=>s.codec_type==='video')!,audio=metadata.streams.find(s=>s.codec_type==='audio')!;
const summary=analysis.stderr.slice(analysis.stderr.lastIndexOf('Summary:'));
const lufs=Number(summary.match(/Integrated loudness:\s+I:\s+(-?[\d.]+)/)?.[1]);
const peak=Number(summary.match(/True peak:\s+Peak:\s+(-?[\d.]+)/)?.[1]);
const blacks=analysis.stderr.split('\n').filter(l=>l.includes('black_start:'));
const checks={h264:video.codec_name==='h264',vertical1080:video.width===1080&&video.height===1920,
 fps30:video.avg_frame_rate==='30/1',frames453:Number(video.nb_read_frames)===453,
 durationVideo:Math.abs(Number(video.duration)-15.1)<.001,
 durationAudio:Math.abs(Number(audio.duration)-15.1)<.035,
 aacStereo48k:audio.codec_name==='aac'&&audio.channels===2&&Number(audio.sample_rate)===48000,
 sinIntervalosNegros:blacks.length===0,audioEnRango:lufs>=-16&&lufs<=-14&&peak<=-1,
 creditoEmbebido:/AS Photography/.test(metadata.format.tags?.comment??'')};
const frames=[0,26,66,103,149,179,202,248,327,353,388,452];
await run('ffmpeg',['-y','-loglevel','error','-i',master,'-an','-vf',
 'select='+frames.map(f=>'eq(n\\,'+f+')').join('+')+',scale=180:320,tile=6x2:padding=4:margin=4',
 '-frames:v','1','-q:v','2',join(out,'contacto-codificado.jpg')]);
const result={master,sha256:createHash('sha256').update(await readFile(master)).digest('hex'),checks,
 mediciones:{LUFS:lufs,dBTP:peak,intervalosNegros:blacks},metadata,
 metodo:'Decodificación completa, FFprobe, EBU R128 del AAC y blackdetect. La inspección visual se registra aparte.'};
await writeFile(join(out,'verificacion-master.json'),JSON.stringify(result,null,2)+'\n');
await writeFile(join(out,'analisis-master.log'),analysis.stderr);
console.log(JSON.stringify({checks,sha256:result.sha256,mediciones:result.mediciones},null,2));
if(Object.values(checks).some(v=>!v))process.exitCode=1;
