// Final edit. Use node --import tsx after the four camera scripts and
// expedition-mix.mjs. --titles renders reusable transparent titles only.
// --stills generates a development sprite from available camera samples.
// --rough assembles a timing proof, substituting sample frames for missing
// takes. Only a verified full-motion render can be copied to public/.
import {chromium} from 'playwright'
import {chapters,total,endCard,fps} from '../src/tour/program.ts'
import sharp from 'sharp'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,readdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
const args=new Set(process.argv.slice(2)),rough=args.has('--rough'),only=args.has('--titles')||args.has('--stills')
const folder='checks/reel',width=1280,height=720
mkdirSync(folder,{recursive:true})
const exe=[process.env.CHROMIUM,chromium.executablePath(),process.env.HOME+'/.cache/ms-playwright/chromium-1243/chrome-linux-arm64/chrome'].find(v=>v&&existsSync(v))
const title=folder+'/titles.html'
async function typography(){
 const design=`<!doctype html><meta charset="utf-8"><style>
 @font-face{font-family:Space;src:url(../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2);font-weight:300 700}
 @font-face{font-family:Inter;src:url(../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2);font-weight:100 900}
 *{box-sizing:border-box}
 body{margin:0;color:#f5fbff;font-family:Space}
 section{position:relative;width:1280px;height:720px;overflow:hidden}
 .brand{display:flex;align-items:center;font-size:23px;font-weight:650;letter-spacing:.3em;text-transform:uppercase;gap:16px}
 .brand img{width:44px}
 #open{padding:0 66px 56px;background:radial-gradient(ellipse at 2% 102%,#020712ec,transparent 58%);display:flex;align-items:flex-start;justify-content:end;flex-direction:column;text-shadow:0 1px 10px #000a}
 h1{font:500 87px/1.1 Space;margin:10px 0 0 -3px;letter-spacing:-.06em}
 #close{display:flex;flex-direction:column;justify-content:center;align-items:center;background:radial-gradient(ellipse at 50% 30%,#0d2032,transparent 75%),#02050a}
 #close img{width:92px;margin-bottom:32px}
 #close strong{font:590 64px Space;letter-spacing:.275em;text-indent:.275em;text-transform:uppercase}
 #close a{font:480 25px Inter;color:#96eaff;letter-spacing:.03em;margin-top:27px}
 #close p{font:500 16px Inter;letter-spacing:.18em;text-transform:uppercase;color:#b8c5d5;position:absolute;bottom:40px}
 </style>
 <section id="open"><div class="brand"><img src="../../public/mark.svg">Perilune</div><h1>Expedition</h1></section>
 <section id="close"><img src="../../public/mark.svg"><strong>Perilune</strong><a>arizzi74.github.io/perilune/play/</a><p>Captured in the simulator &nbsp; / &nbsp; Original score</p></section>`
 writeFileSync(title,design)
 const browser=await chromium.launch({executablePath:exe,args:['--disable-gpu','--no-sandbox']})
 try{
  const p=await browser.newPage({viewport:{width,height:2*height}})
  await p.goto(pathToFileURL(resolve(title)).href)
  assert.ok(await p.evaluate(async()=>{
   await document.fonts.ready;await Promise.all([...document.images].map(im=>im.decode()))
   return document.fonts.check('500 87px Space')&&document.fonts.check('480 25px Inter')
  }))
  for(const key of ['open','close'])await p.locator('#'+key).screenshot({omitBackground:true,path:folder+'/'+key+'.png'})
 }finally{await browser.close()}
 console.log('Title cards ready')
}
if(!only||args.has('--titles'))await typography()
if(args.has('--titles')&&!args.has('--stills'))process.exit(0)
const input=c=>{
 const [area,name]=c.clip.split('/')
 return 'checks/'+area+'/clips/'+name+'.mp4'
}
const locate=c=>{
 const [area,name]=c.clip.split('/'),root='checks/'+area+'/clips'
 switch(area){
 case 'eva':{
  for(const f of [root+'/frames/'+name+'/0060.jpg',root+'/preview/'+name+'/0060.jpg',root+'/frames/'+name+'/0005.jpg'])if(existsSync(f))return f
  break
 }
 case 'environment':return root+'/stills/'+name+'-0060.png'
 case 'surface':{
  const dir=root+'/'+name+'-samples'
  const files=readdirSync(dir).filter(v=>v.endsWith('.png')).sort()
  return dir+'/'+files[Math.floor(files.length/2)]
 }
 case 'core':return root+'/'+name+'-samples/'+(name==='jump'?'0048':'0056')+'.png'
 }
 throw Error('Missing still for '+c.clip)
}
const inspect=path=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',path],{encoding:'utf8'})).streams
const thumbs=[],w=192,h=120
const previewFolder=folder+'/posters'
mkdirSync(previewFolder,{recursive:true})
const captionFile=folder+'/expedition.en.vtt'
const soundCues=[
 'An ambient score begins.',
 'Footsteps on a metal deck.',
 'Short pulses from the maneuvering jets.',
 'Breathing in a spacesuit. Thrusters hiss.',
 'Sustained strings.',
 'A signal and the rumble of an engine.',
 'Waves rush against the hull.',
 'A low tone swells as the jump opens.',
 'A motor whirs on the ice.',
 'Rain and waves.',
 'The motor sounds muffled underwater.',
 'A rocket engine builds in the cabin.',
 'The engine fades. Music continues.',
 'The music rises.',
 'Slow, resonant notes.',
 'A musical accent at the merger.',
 'A soft pulsing score.',
 'The score trails away.'
]
function clock(frame){
 return new Date(Math.round(frame*1000/fps)).toISOString().slice(11,23)
}
assert.equal(soundCues.length,chapters.length)
let captions='WEBVTT\n\n'
for(const c of chapters){
 captions+=clock(c.frame)+' --> '+clock(c.next-1)+'\n'+c.where+' · '+c.title+'\n['+soundCues[c.i]+']\n\n'
}
captions+=clock(endCard)+' --> '+clock(total-1)+'\nPerilune · arizzi74.github.io/perilune/play/\n[Music fades to silence.]\n'
writeFileSync(captionFile,captions)
const images=folder+'/'+(only||rough?'stills':'scenes')+'.webp'
for(const c of chapters){
 let raw
 if(only||rough)raw=readFileSync(locate(c))
 else{
  const [v]=inspect(input(c))
  assert.equal(v.width,width,c.clip)
  assert.equal(v.height,height,c.clip)
  assert.equal(v.r_frame_rate,'24/1',c.clip)
  assert.ok(+v.nb_frames>=c.length+c.offset,c.clip+' is too short')
  const ratio=c.clip.endsWith('plunge')?.36:c.clip==='core/kerr'?.14:c.clip.endsWith('jump')?.71:.55
  raw=execFileSync('ffmpeg',['-v','error','-nostdin','-threads','1','-ss',String((c.offset+c.length*ratio)/fps),'-i',input(c),'-frames:v','1','-an','-f','image2pipe','-c:v','png','-threads','1','-'],{maxBuffer:6e6})
 }
 await sharp(raw).resize(c.i===0?1280:880).webp({quality:c.i===0?92:84}).toFile(previewFolder+'/'+(c.i+1)+'.webp')
 thumbs.push({top:c.i*h,left:0,input:await sharp(raw).resize(w,h).png().toBuffer()})
}
await sharp({create:{width:w,height:h*chapters.length,channels:3,background:'#040911'}}).composite(thumbs).webp({quality:90}).toFile(images)
console.log('Chapter strip',images)
if(only)process.exit(0)
const soundtrack=folder+'/master.wav',card=folder+'/close.png',opening=folder+'/open.png'
const clips=[],ops=[],edits=[]
let metadata=';FFMETADATA1\ntitle=Perilune · Expedition\ncomment=18 Perilune flights captured in WebGL. Selected passages use time compression. Includes a bright merger flash at 1m08.\n'
for(const c of chapters){
 const video=input(c),found=existsSync(video)
 assert.ok(rough||found,video)
 if(found)clips.push('-threads','1','-i',video)
 else clips.push('-framerate','24','-loop','1','-t','5.99','-i',locate(c))
 const extra=found?'':'scale=1280:720:out_color_matrix=bt709,'
 const seg='['+c.i+':v]trim=start_frame='+c.offset+':end_frame='+(c.offset+c.length)+',setpts=PTS-STARTPTS,'+extra+'setsar=1,format=yuv420p'
 const fade=c.i===0?',fade=t=in:s=0:n=16':c.i===chapters.length-1?',fade=t=out:s='+(c.length-12)+':n=11':''
 ops.push(seg+fade+'[take'+c.i+']')
 edits.push('[take'+c.i+']')
 metadata+='[CHAPTER]\nTIMEBASE=1/24\nSTART='+c.frame+'\nEND='+(c.i===chapters.length-1?total:c.next)+'\ntitle='+c.title+'\n'
}
const N=chapters.length
clips.push('-loop','1','-framerate','24','-t','5','-i',card,'-loop','1','-framerate','24','-t','5.5','-i',opening,'-i',soundtrack)
ops.push('['+N+':v]trim=end_frame='+(total-endCard)+',setpts=PTS-STARTPTS,setsar=1,scale=out_color_matrix=bt709,format=yuv420p,fade=in:n=12,fade=out:s='+(total-endCard-10)+':n=9[card]')
ops.push(edits.join('')+'[card]concat=n='+(N+1)+':v=1:a=0,setsar=1[cut]')
ops.push('['+(N+1)+':v]format=rgba,fade=t=in:alpha=1:s=11:n=16,fade=t=out:alpha=1:s=91:n=24[opening]')
ops.push('[cut][opening]overlay=eof_action=pass:format=yuv420'+(rough?',scale=640:360':'')+'[film]')
const info=folder+'/cues.txt'
writeFileSync(info,metadata)
const output=folder+'/'+(rough?'rough.mp4':'Perilune-expedition.mp4')
const starts=chapters.map(c=>c.at.toFixed(5)).join(',')
execFileSync('ffmpeg',['-nostdin','-v','error','-stats','-stats_period','15','-y',...clips,'-f','ffmetadata','-i',info,
 '-filter_complex_threads','2','-filter_complex',ops.join(';'),'-map','[film]','-map',(N+2)+':a',
 '-map_metadata',String(N+3),'-map_chapters',String(N+3),'-c:v','libx264','-preset',rough?'veryfast':'medium','-crf',rough?'21':'16','-profile:v','high','-level:v','4.0','-maxrate','7M','-bufsize','14M','-threads','2','-pix_fmt','yuv420p',
 '-r','24','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-c:a','aac','-b:a','192k','-ar','48000',
 '-force_key_frames',starts,'-movflags','+faststart',output],{stdio:'inherit'})
const streams=inspect(output),vid=streams[0],audio=streams.find(s=>s.codec_type==='audio')
assert.deepEqual([+vid.nb_frames,vid.r_frame_rate,+vid.duration],[total,'24/1',total/fps])
assert.equal(audio.channels,2)
assert.ok(Math.abs(+audio.duration-total/fps)<.025)
const ch=JSON.parse(execFileSync('ffprobe',['-v','error','-show_chapters','-of','json',output],{encoding:'utf8'})).chapters
assert.equal(ch.length,N)
for(const [i,c] of ch.entries()){assert.equal(c.tags.title,chapters[i].title);assert.ok(Math.abs(+c.start_time-chapters[i].at)<.002)}
console.log('Verified',output,total+' frames,',ch.length+' chapters, stereo AAC')
if(!rough&&args.has('--publish')){
 const mobile=folder+'/expedition-480.mp4'
 // Short GOPs, keyframes on every chapter and a capped bitrate allow direct
 // scene jumps on a limited mobile connection. Copy the mastered audio.
 execFileSync('ffmpeg',['-nostdin','-v','error','-stats','-stats_period','15','-y','-threads','2','-i',output,
  '-map','0:v:0','-map','0:a:0','-map_metadata','0','-map_chapters','0',
  '-vf','scale=854:480:flags=lanczos,setsar=1','-c:v','libx264','-preset','medium','-threads','2',
  '-profile:v','high','-level:v','3.1','-pix_fmt','yuv420p','-crf','19','-maxrate','1600k','-bufsize','3200k',
  '-force_key_frames',starts,'-g','48','-c:a','copy','-movflags','+faststart',mobile],{stdio:'inherit'})
 const [small]=inspect(mobile)
 assert.deepEqual([small.width,small.height,+small.nb_frames,+small.duration],[854,480,total,total/fps])
 copyFileSync(images,'public/scenes.webp')
 copyFileSync(captionFile,'public/expedition.en.vtt')
 mkdirSync('public/posters',{recursive:true})
 for(const c of chapters)copyFileSync(previewFolder+'/'+(c.i+1)+'.webp','public/posters/'+(c.i+1)+'.webp')
 copyFileSync(output,'public/expedition.mp4')
 copyFileSync(mobile,'public/expedition-480.mp4')
}
