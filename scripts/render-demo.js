import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url), ffmpeg=require('@ffmpeg-installer/ffmpeg').path;
const scenes=JSON.parse(await readFile('artifacts/demo/scenes.json','utf8'));
function run(args) {
  const r=spawnSync(ffmpeg,['-hide_banner','-loglevel','error','-y',...args],{encoding:'utf8',maxBuffer:4e6});
  if (r.status!==0) throw new Error(r.stderr||r.error?.message||'FFmpeg failed');
}
function wavDuration(bytes) {
  const rate=bytes.readUInt32LE(28);
  let pos=12;
  while (pos+8<=bytes.length) {
    const tag=bytes.toString('ascii',pos,pos+4), size=bytes.readUInt32LE(pos+4);
    if (tag==='data') return size/rate;
    pos+=8+size+(size%2);
  }
  throw new Error('Invalid WAV file');
}
let total=0;
for (let i=0;i<scenes.length;i++) {
  const n=String(i).padStart(2,'0'), duration=wavDuration(await readFile('artifacts/demo/'+n+'.wav'))+1.2;
  total+=duration;
  run(['-loop','1','-framerate','8','-i','artifacts/demo/'+n+'.png','-i','artifacts/demo/'+n+'.wav',
    '-vf','format=yuv420p','-c:v','libx264','-preset','ultrafast','-crf','25','-c:a','aac','-b:a','96k',
    '-af','apad','-t',String(duration),'-r','24','artifacts/demo/'+n+'.mp4']);
  console.log('Rendered scene '+(i+1));
}
await writeFile('artifacts/demo/concat.txt',scenes.map((_,i)=>"file '"+String(i).padStart(2,'0')+".mp4'").join('\n'));
await mkdir('demo',{recursive:true});
run(['-f','concat','-safe','0','-i','artifacts/demo/concat.txt','-c','copy','-movflags','+faststart','demo/rosterdesk-walkthrough.mp4']);
console.log('Walkthrough duration: '+Math.round(total)+' seconds');
