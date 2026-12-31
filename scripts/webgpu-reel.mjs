// Publish assets for the Passage player. --sample uses the four small, real
// WebGPU captures; production mode requires the complete frame render and the
// HD encode produced by scripts/webgpu-preview.mjs.
import assert from 'node:assert/strict'
import {copyFileSync,existsSync,mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import sharp from 'sharp'

const sample=process.argv.includes('--sample')
const root='checks/webgpu/reel',publicRoot='public'
const fps=24,total=432,duration=total/fps
const scenes=[
 {id:'entry',count:96,posterFrame:36,sample:'sample-36.jpg',poster:'Earth entry'},
 {id:'belts',count:84,posterFrame:31,sample:'sample-31.jpg',poster:'Jupiter weather'},
 {id:'rings',count:96,posterFrame:36,sample:'sample-36.jpg',poster:'Saturn A ring'},
 {id:'jump',count:156,posterFrame:59,sample:'sample-59.jpg',poster:'Earth aperture'}
]
const cues=[
 {start:0,end:4,text:'Earth entry shock.\n♪ Instrumental Passage begins. ♪'},
 {start:4,end:7.5,text:'Jupiter’s Great Red Spot turns at 43,200×.'},
 {start:7.5,end:11.5,text:'Orbit through Saturn’s A ring.'},
 {start:11.5,end:14.6,text:'The warp aperture opens at Earth.'},
 {start:14.6,end:18,text:'Arrival at Cygnus X-1.'}
]
const framePath=(id,n)=>root+'/'+id+'/'+String(n).padStart(4,'0')+'.jpg'
const cueTime=seconds=>{
 const millis=Math.round(seconds*1000),hours=Math.floor(millis/3600000),minutes=Math.floor(millis/60000)%60,secs=Math.floor(millis/1000)%60,ms=millis%1000
 return [hours,minutes,secs].map(n=>String(n).padStart(2,'0')).join(':')+'.'+String(ms).padStart(3,'0')
}
const vtt='WEBVTT\n\n'+cues.map(c=>cueTime(c.start)+' --> '+cueTime(c.end)+'\n'+c.text+'\n\n').join('')
assert.equal(cues[0].start,0)
for(let i=0;i<cues.length;i++){
 assert.ok(cues[i].start<cues[i].end)
 if(i)assert.equal(cues[i].start,cues[i-1].end,'captions are adjacent without overlap or gaps')
}
assert.equal(cues.at(-1).end,duration)

function productionFrames(){
 let count=0
 for(const scene of scenes){
  const manifest=root+'/'+scene.id+'/frames.json'
  assert.ok(existsSync(manifest),'Complete render is missing '+manifest)
  const rows=JSON.parse(readFileSync(manifest,'utf8'))
  assert.equal(rows.length,scene.count,scene.id+' frame manifest is incomplete')
  for(let n=0;n<scene.count;n++){
   assert.equal(rows[n][0],n,scene.id+' has an out-of-order frame '+n)
   assert.ok(existsSync(framePath(scene.id,n)),'Missing rendered frame '+framePath(scene.id,n))
  }
  count+=rows.length
 }
 assert.equal(count,total,'reel must contain exactly 18 seconds at 24 fps')
}

async function sourceFor(scene){
 const file=sample?root+'/'+scene.id+'/'+scene.sample:framePath(scene.id,scene.posterFrame)
 assert.ok(existsSync(file),'Missing '+(sample?'sample':'production')+' poster source '+file)
 const {width,height}=await sharp(file).metadata()
 const expected=sample?[640,360]:[1280,720]
 assert.deepEqual([width,height],expected,file+' has unexpected dimensions')
 return file
}

async function createArtwork(){
 const files=[]
 const sources=await Promise.all(scenes.map(sourceFor))
 mkdirSync(publicRoot+'/webgpu-posters',{recursive:true})
 for(let i=0;i<scenes.length;i++){
  const poster=publicRoot+'/webgpu-posters/'+(i+1)+'.webp'
  await sharp(sources[i]).webp({quality:92,effort:5}).toFile(poster)
  files.push(poster)
 }
 const width=256,height=144,rows=[]
 for(let i=0;i<sources.length;i++){
  const input=await sharp(sources[i]).resize(width,height,{fit:'cover',position:'centre'}).png().toBuffer()
  rows.push({input,left:0,top:i*height})
 }
 const sprite=publicRoot+'/webgpu.webp'
 await sharp({create:{width,height:height*scenes.length,channels:3,background:'#040911'}})
  .composite(rows).webp({quality:91,effort:5}).toFile(sprite)
 files.push(sprite)
 const captions=publicRoot+'/webgpu.en.vtt'
 writeFileSync(captions,vtt)
 files.push(captions)
 for(let i=0;i<scenes.length;i++){
  const {width:w,height:h}=await sharp(files[i]).metadata()
  assert.deepEqual([w,h],sample?[640,360]:[1280,720],'poster '+(i+1)+' dimensions')
 }
 const {width:w,height:h}=await sharp(sprite).metadata()
 assert.deepEqual([w,h],[width,height*scenes.length],'scene sprite dimensions')
 console.log((sample?'Wrote sample assets':'Wrote production artwork'),files.join(', '))
}

function inspectVideo(path){
 return JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_chapters','-show_format','-of','json',path],{encoding:'utf8'}))
}
function verifyVideo(path,width){
 const {streams,chapters}=inspectVideo(path)
 const video=streams.find(stream=>stream.codec_type==='video')
 const audio=streams.find(stream=>stream.codec_type==='audio')
 assert.ok(video,'Missing video stream in '+path)
 assert.ok(audio,'Missing Passage audio stream in '+path)
 assert.equal(video.codec_name,'h264')
 assert.deepEqual([video.width,video.height],[width,width===1280?720:480])
 assert.equal(video.r_frame_rate,'24/1')
 assert.equal(video.avg_frame_rate,'24/1')
 assert.equal(Number(video.nb_read_frames||video.nb_frames),total)
 assert.equal(audio.codec_name,'aac')
 assert.ok(Math.abs(Number(video.duration||streams[0].duration)-duration)<.05)
 assert.equal(chapters.length,4,'metadata chapter track is preserved')
 const expected=['Atmospheric entry','The Great Red Spot','Through the A ring','Dimensional jump']
 const starts=[0,4,7.5,11.5]
 chapters.forEach((chapter,i)=>{
  assert.equal(chapter.tags?.title,expected[i])
  assert.ok(Math.abs(Number(chapter.start_time)-starts[i])<1/fps)
 })
 return {video,audio,chapters}
}

async function production(){
 productionFrames()
 const encoded='checks/Perilune-WebGPU.mp4'
 assert.ok(existsSync(encoded),'Run scripts/webgpu-preview.mjs encode after all 432 frames have rendered')
 verifyVideo(encoded,1280)
 await createArtwork()
 const hd=publicRoot+'/webgpu.mp4'
 copyFileSync(encoded,hd)
 verifyVideo(hd,1280)
 const temp=publicRoot+'/.webgpu-480.tmp.mp4',lite=publicRoot+'/webgpu-480.mp4'
 rmSync(temp,{force:true})
 try{
  execFileSync('ffmpeg',[
   '-hide_banner','-loglevel','error','-nostdin','-y','-threads','2','-i',hd,
   '-map','0:v:0','-map','0:a:0','-map_metadata','0','-map_chapters','0',
   '-vf','scale=854:480:flags=lanczos,setsar=1','-r',String(fps),
   '-c:v','libx264','-preset','medium','-threads','3','-profile:v','high','-level:v','3.1',
   '-pix_fmt','yuv420p','-crf','19','-maxrate','1800k','-bufsize','3600k',
   '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-color_range','tv',
   '-force_key_frames','0,4,7.5,11.5','-g','48','-c:a','copy','-movflags','+faststart',temp
  ],{stdio:'inherit'})
  verifyVideo(temp,854)
  renameSync(temp,lite)
 }catch(error){rmSync(temp,{force:true});throw error}
 console.log('Verified',hd,lite,'at 24 fps with 4 chapters, BT.709 video and AAC audio')
}

if(sample)await createArtwork()
else await production()
