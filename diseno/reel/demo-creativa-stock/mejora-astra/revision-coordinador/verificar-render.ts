import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import sharp from 'sharp';

const run=promisify(execFile);
const file=resolve(process.argv[2]??'');
if(!process.argv[2])throw Error('Indicar MP4 que se revisa.');
const out=dirname(new URL(import.meta.url).pathname);
const probe=await run('ffprobe',['-v','error','-count_frames','-show_streams','-show_format','-of','json',file]);
const metadata=JSON.parse(probe.stdout);
const video=metadata.streams.find((s:any)=>s.codec_type==='video');
const audio=metadata.streams.find((s:any)=>s.codec_type==='audio');
const duration=Number(metadata.format.duration);
const checks={vertical1080:video?.width===1080&&video?.height===1920,
 fps30:video?.avg_frame_rate==='30/1',frames600:Number(video?.nb_read_frames)===600,
 duration20:Math.abs(duration-20)<.08,audioAAC:audio?.codec_name==='aac',
 stereo48k:audio?.channels===2&&Number(audio?.sample_rate)===48000};
const analysis=await run('ffmpeg',['-hide_banner','-i',file,'-vf','blackdetect=d=0.07:pix_th=0.07:pic_th=0.98',
 '-af','ebur128=peak=true','-f','null','-'],{maxBuffer:8e6});
await writeFile(join(out,'analisis-ffmpeg.log'),analysis.stderr);
const frames=[0,24,57,79,93,123,155,164,179,200,234,273,309,322,369,412,425,470,506,520,565,599];
const tiles=[];
for(const [i,f] of frames.entries()){
 const {stdout}=await run('ffmpeg',['-v','error','-ss',String(f/30),'-i',file,'-frames:v','1','-f','image2pipe','-c:v','png','pipe:1'],{encoding:'buffer',maxBuffer:12e6});
 tiles.push({input:await sharp(stdout).resize(180,320).png().toBuffer(),left:i%6*184,top:Math.floor(i/6)*324});
}
await sharp({create:{width:1100,height:1292,channels:3,background:'#252020'}}).composite(tiles).jpeg({quality:93}).toFile(join(out,'contacto-render-final.jpg'));
const result={file,checks,metadata,blackIntervals:analysis.stderr.split('\n').filter(l=>l.includes('black_start:')),
 loudnessSummary:analysis.stderr.slice(analysis.stderr.lastIndexOf('Summary:')),
 sampledFrames:frames,note:'Inspección de metadatos, negro y niveles; la calidad de composición se revisa visualmente por separado.'};
await writeFile(join(out,'verificacion-render.json'),JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({checks,blackIntervals:result.blackIntervals,loudnessSummary:result.loudnessSummary},null,2));
if(Object.values(checks).some(v=>!v)||result.blackIntervals.length)process.exitCode=1;
