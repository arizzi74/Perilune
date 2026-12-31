// Final cut with in-game time stamps. Run with node --import tsx.
// --fixtures makes a low-cost local player test using chapter stills.
// --publish copies verified moving footage and frame-accurate cues only.
import {chapters,total,endCard,fps} from '../src/tour/lesson.ts'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,copyFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'

const root='checks/burn/movie/',surface='checks/surface/probe/movie/',orbit='checks/environment/burn/movie/'
const fixtures=process.argv.includes('--fixtures'),publish=process.argv.includes('--publish')
assert.ok(!publish||!fixtures)
const output=fixtures?root+'fixtures/':root+'edit/'
mkdirSync(output+'lesson-posters',{recursive:true})
const inspect=path=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_chapters','-of','json',path]))
const ff=(...args)=>execFileSync('ffmpeg',['-v','error','-nostdin','-stats','-stats_period','20','-y','-threads','2',...args],{stdio:'inherit'})
const start=chapters.map(c=>c.at.toFixed(5)).join(',')
const clock=frame=>new Date(Math.round(frame*1000/fps)).toISOString().slice(11,23)
const cues=[
 [0,'Coming home · 420 km above Earth\n[Music rises over the curve of Earth.]'],
 [84,'Press 9 or open Map, then Burn.\nChoose Entry.'],
 [168,'Slow by 135 m/s. The red dot marks\nwhere the orbit meets the atmosphere.'],
 [252,'Check Guide entry after cutoff for\nheat shield and parachute deployment.'],
 [336,'Select Review risk, then Confirm burn.\n[The flight computer chimes.]'],
 [420,'The retrograde burn starts one minute in.\n[The engine rumbles.]'],
 [508,'The shield deploys as the ship coasts.'],
 [552,'30 minutes into the flight\n[Air rushes past the hull.]'],
 [650,'Peak heat flux near 57 km altitude\n455 kilowatts per square meter'],
 [732,'Three main parachutes open 3 km up.\n[The lines jerk taut.]'],
 [852,'Pacific splashdown after 42 min 19 s\n[Water splashes against the hull.]'],
 [924,'Try it from Map, Burn, Entry.\n[Music fades.]']
]
writeFileSync(output+'lesson.en.vtt','WEBVTT\n\n'+cues.map(([frame,text],i)=>clock(frame)+' --> '+clock((cues[i+1]?.[0]??total)-1)+'\n'+text+'\n\n').join(''))
const takes=[
 ['checks/core/clips/sunrise.mp4',84,60],
 [root+'panel.mp4',336,0],
 [orbit+'ignition.mp4',132,0],
 [surface+'entry.mp4',48,0],
 [surface+'streak.mp4',72,0],
 [surface+'peak.mp4',60,0],
 [surface+'open.mp4',48,0],
 [surface+'float.mp4',72,0],
 [surface+'splash.mp4',72,0]
]
assert.equal(takes.reduce((v,t)=>v+t[1],0),endCard)
const rows=[],w=256,h=144
const samples=[
 'checks/core/clips/sunrise-frames/0102.png',root+'panel/0058.png',root+'panel/0200.png',
 orbit+'frames/0044.png',surface+'samples/entry-0024.png',surface+'samples/peak-0030.png',
 surface+'samples/float-0036.png',surface+'samples/splash-0071.png'
]
for(const c of chapters){
 const [take,at]=[[0,102],[1,58],[1,200],[2,44],[3,24],[5,30],[7,36],[8,71]][c.i]
 const frame=fixtures?samples[c.i]:execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-ss',String(at/fps),'-i',takes[take][0],'-frames:v','1','-c:v','png','-threads','1','-f','image2pipe','-'],{maxBuffer:6e6})
 const out=output+'lesson-posters/'+(c.i+1)+'.webp'
 await sharp(frame).resize(c.i===0||c.i===1||c.i===2?1280:880).webp({quality:90}).toFile(out)
 rows.push({input:await sharp(frame).resize(w,h).png().toBuffer(),top:c.i*h,left:0})
}
await sharp({create:{width:w,height:h*chapters.length,channels:3,background:'#040911'}}).composite(rows).webp({quality:90}).toFile(output+'lesson.webp')
const info=output+'cues.txt'
const metadata=chapters.map(c=>'[CHAPTER]\nTIMEBASE=1/24\nSTART='+c.frame+'\nEND='+(c.i===chapters.length-1?total:c.next)+'\ntitle='+c.title+'\n').join('')
writeFileSync(info,';FFMETADATA1\ntitle=Coming home · Perilune Flight School\ncomment=PL-01 Pacific recovery. Captured in Perilune, with explanatory labels and time compression.\n'+metadata)
const inputs=[],filters=[],parts=[]
const shot=(i,length,offset=0,extra='')=>{
 const name='take'+i
 filters.push('['+i+':v]trim=start_frame='+offset+':end_frame='+(length+offset)+',setpts=PTS-STARTPTS,'+extra+'setsar=1,format=yuv420p['+name+']')
 parts.push('['+name+']')
}
if(fixtures){
 for(const c of chapters){
  const n=c.i===chapters.length-1?total-c.frame:c.length
  inputs.push('-loop','1','-framerate','24','-i',output+'lesson-posters/'+(c.i+1)+'.webp')
  shot(c.i,n,0,'scale=640:360,')
 }
 filters.push(parts.join('')+'concat=n='+parts.length+':v=1:a=0[video]')
}else{
 for(const [i,[file,n,offset]] of takes.entries()){
  const [v]=inspect(file).streams
  assert.deepEqual([v.width,v.height,v.r_frame_rate],[1280,720,'24/1'],file)
  assert.equal(+v.nb_frames,n+offset,file)
  inputs.push('-threads','1','-i',file)
  shot(i,n,offset,i===0?'fade=t=in:n=8,':'')
 }
 inputs.push('-loop','1','-framerate','24','-i',root+'end-label.png')
 shot(takes.length,total-endCard,0,'scale=out_color_matrix=bt709,fade=in:n=5,fade=out:s=29:n=7,')
 filters.push(parts.join('')+'concat=n='+parts.length+':v=1:a=0[base]')
 const labels=[['intro',5,84],['engine',425,507],['coast',508,552],['air',554,621],['heat',650,732],['chute',735,836],['water',869,924]]
 let pipe='base'
 for(const [i,[label,begin,end]] of labels.entries()){
  const n=end-begin,fade=n>64?10:6
  inputs.push('-loop','1','-framerate','24','-i',root+label+'-label.png')
  filters.push('['+(parts.length+i)+':v]trim=end_frame='+n+',format=rgba,fade=t=in:alpha=1:s=0:n='+fade+',fade=t=out:alpha=1:s='+(n-fade)+':n='+fade+',setpts=PTS-STARTPTS+'+begin+'/24/TB[label'+i+']')
  const next=i===labels.length-1?'video':'overlay'+i
  filters.push('['+pipe+'][label'+i+']overlay=eof_action=pass:repeatlast=0:format=yuv420['+next+']')
  pipe=next
 }
}
const tracks=inputs.filter(a=>a==='-i').length,film=output+'lesson.mp4'
if(fixtures)inputs.push('-t','40','-i','public/score/aerobrake.mp3')
else inputs.push('-i',root+'master.wav')
ff(...inputs,'-f','ffmetadata','-i',info,'-filter_complex_threads','2','-filter_complex',filters.join(';'),'-map','[video]','-map',tracks+':a',
 '-map_metadata',String(tracks+1),'-map_chapters',String(tracks+1),'-c:v','libx264','-preset',fixtures?'veryfast':'medium','-crf',fixtures?'23':'16','-profile:v','high','-level:v','4.0','-maxrate','7M','-bufsize','14M','-threads','2','-pix_fmt','yuv420p',
 '-r','24','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k','-ar','48000',
 '-force_key_frames',start,'-movflags','+faststart',film)
const small=output+'lesson-480.mp4'
ff('-i',film,'-map','0:v:0','-map','0:a:0','-map_metadata','0','-map_chapters','0',
 '-vf',fixtures?'scale=480:270,setsar=1':'scale=854:480:flags=lanczos,setsar=1','-c:v','libx264','-preset',fixtures?'veryfast':'medium','-threads','2',
 '-profile:v','high','-level:v','3.1','-pix_fmt','yuv420p','-crf','19','-maxrate','1600k','-bufsize','3200k',
 '-force_key_frames',start,'-g','48','-c:a','copy','-movflags','+faststart',small)
for(const file of [film,small]){
 const {streams,chapters:sequence}=inspect(file)
 const v=streams[0],audio=streams.find(s=>s.codec_type==='audio')
 const [width,height]=file===film?(fixtures?[640,360]:[1280,720]):(fixtures?[480,270]:[854,480])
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
 mkdirSync('public/lesson-posters',{recursive:true})
 for(const name of ['lesson.mp4','lesson-480.mp4','lesson.en.vtt','lesson.webp',...chapters.map(c=>'lesson-posters/'+(c.i+1)+'.webp')])copyFileSync(output+name,'public/'+name)
}
