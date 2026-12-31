// Run with node --import tsx after the frame, overlay and audio passes.
// A QA copy stays under checks until --publish is explicitly supplied.
import {chapters,total,endCard,fps} from '../src/tour/liftoff.ts'
import {takes} from './liftoff-timeline.mjs'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,readFileSync,copyFileSync,existsSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

const root='checks/liftoff/',output=root+'edit/',publish=process.argv.includes('--publish')
mkdirSync(output+'liftoff-posters',{recursive:true})
const name=i=>String(i).padStart(4,'0'),cap=i=>root+'frames/'+name(i)
const inspect=path=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_chapters','-of','json',path]))
const ff=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-stats','-stats_period','20','-y','-threads','2',...args],{stdio:'inherit'})
const start=chapters.map(c=>c.at.toFixed(5)).join(',')
const clock=frame=>new Date(Math.round(frame*1000/fps)).toISOString().slice(11,23)
assert.deepEqual(chapters.map(c=>[c.frame,c.clip]),takes.slice(0,-1).map(t=>[t.start,t.id]))
const cues=[
 [0,'Liftoff · Starbase, Texas\n[Music rises over the pad.]'],
 [96,'Super Heavy ignites.\n[The rumble builds.]'],
 [161,'The vehicle lifts off.\nSteam rolls across the launch site.'],
 [222,'Starship clears the tower.'],
 [288,'The stack passes Mach 1.\n[Air buffets the hull.]'],
 [344,'The load from the air rises\nas the vehicle speeds up.'],
 [396,'Starship lights its engines\nwhile the booster is still firing.'],
 [488,'[A sharp thud at separation.]\nThe stages part.'],
 [543,'Starship climbs away\nfrom the booster camera.'],
 [612,'The ship turns toward the horizon\nto build orbital speed.'],
 [720,'A final burn raises the low point\nof the orbit above the atmosphere.'],
 [819,'Starship reaches orbit.\n[Music fades.]']
]
writeFileSync(output+'liftoff.en.vtt','WEBVTT\n\n'+cues.map(([frame,text],i)=>clock(frame)+' --> '+clock((cues[i+1]?.[0]??total)-1)+'\n'+text+'\n\n').join(''))
const rows=[],w=256,h=144
let previous=-Infinity
for(let i=0;i<total;i++){
 assert.ok(existsSync(root+'labels/'+name(i)+'.png'),'No overlay '+i)
 if(i>=endCard)continue
 const data=JSON.parse(readFileSync(cap(i)+'.json'))
 assert.ok(existsSync(cap(i)+'.png'),'Missing frame '+i)
 assert.ok(data.frame===i&&data.t>=previous&&data.stage!=='failed'&&data.id===takes.findLast(q=>q.start<=i).id,'Unexpected frame '+i)
 previous=data.t
 if(i===endCard-1)assert.equal(data.stage,'orbit')
}
for(const c of chapters){
 const still=cap(c.frame)+'.png'
 await sharp(still).webp({quality:91}).toFile(output+'liftoff-posters/'+(c.i+1)+'.webp')
 const input=await sharp(cap(c.frame+Math.round(.52*c.length))+'.png').resize(w,h).png().toBuffer()
 rows.push({input,top:c.i*h,left:0})
}
await sharp({create:{width:w,height:h*chapters.length,channels:3,background:'#040911'}}).composite(rows).webp({quality:90}).toFile(output+'liftoff.webp')
const info=output+'chapters.txt'
const metadata=chapters.map(c=>'[CHAPTER]\nTIMEBASE=1/24\nSTART='+c.frame+'\nEND='+(c.i===chapters.length-1?total:c.next)+'\ntitle='+c.title).join('\n')
writeFileSync(info,';FFMETADATA1\ntitle=Liftoff\nartist=Perilune\ncomment=Starship from Texas to Earth orbit. Simulation capture with time compression.\n'+metadata+'\n')
const film=output+'liftoff.mp4',small=output+'liftoff-480.mp4'
const filter='[0:v]tpad=stop_mode=clone:stop='+(total-endCard)+',format=rgb24[bg];[bg][1:v]overlay=shortest=1:format=rgb,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p[v]'
ff('-framerate','24','-i',root+'frames/%04d.png','-threads','2','-framerate','24','-i',root+'labels/%04d.png',
 '-i',root+'mix.wav','-f','ffmetadata','-i',info,'-filter_complex_threads','2','-filter_complex',filter,
 '-map','[v]','-map','2:a','-map_metadata','3','-map_chapters','3','-c:v','libx264','-preset','medium','-crf','16','-profile:v','high','-level:v','4.0','-maxrate','6900k','-bufsize','13800k',
 '-threads','3','-r','24','-g','48','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k','-ar','48000',
 '-force_key_frames',start,'-movflags','+faststart',film)
ff('-i',film,'-map','0:v:0','-map','0:a:0','-map_metadata','0','-map_chapters','0',
 '-vf','scale=854:480:flags=lanczos,setsar=1','-c:v','libx264','-preset','medium','-threads','3',
 '-profile:v','high','-level:v','3.1','-pix_fmt','yuv420p','-crf','19','-maxrate','1800k','-bufsize','3600k',
 '-force_key_frames',start,'-g','48','-c:a','copy','-movflags','+faststart',small)
for(const file of [film,small]){
 const {streams,chapters:sequence}=inspect(file)
 const v=streams[0],audio=streams.find(s=>s.codec_type==='audio')
 const [width,height]=file===film?[1280,720]:[854,480]
 assert.deepEqual([v.width,v.height,+v.nb_frames,v.r_frame_rate,+v.duration],[width,height,total,'24/1',total/fps])
 assert.equal(audio.channels,2)
 assert.ok(Math.abs(+audio.duration-total/fps)<.025)
 assert.equal(sequence.length,chapters.length)
 for(const [i,c] of sequence.entries()){
  assert.equal(c.tags.title,chapters[i].title)
  assert.ok(Math.abs(+c.start_time-chapters[i].at)<.002)
 }
 console.log('Verified',file,v.width,v.height,v.nb_frames,'frames',sequence.length,'chapters')
}
if(publish){
 mkdirSync('public/liftoff-posters',{recursive:true})
 for(const name of ['liftoff.mp4','liftoff-480.mp4','liftoff.en.vtt','liftoff.webp',...chapters.map(c=>'liftoff-posters/'+(c.i+1)+'.webp')])copyFileSync(output+name,'public/'+name)
}
