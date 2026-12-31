// Inspect all decoded frames, track timing, scene boundaries, thumbnails,
// captions and sound. No file other than the rendered film supplies the frames.
import {execFileSync} from 'node:child_process'
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {basename,dirname} from 'node:path'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'
const src=process.argv[2]||'public/expedition.mp4'
const film=basename(src).match(/^(lesson|liftoff|webgpu|beyond|spacetime)(?:-480)?\.mp4$/)?.[1]??'expedition'
const expedition=film==='expedition',liftoff=film==='liftoff',beyond=film==='beyond',spacetime=film==='spacetime'
const timeline=expedition?'program':film==='webgpu'?'passage':film
const {chapters,fps,total,endCard}=await import('../src/tour/'+timeline+'.ts')
const spacetimeShots=spacetime?(await import('./spacetime-edits.mjs')).shots:undefined
if(spacetimeShots){
 assert.deepEqual([fps,total,endCard,spacetimeShots.length],[24,480,480,7])
 assert.deepEqual(chapters.map(c=>[c.clip,c.frame,c.next]),
  spacetimeShots.map(shot=>[shot.id,shot.begin*fps,shot.end*fps]),'Spacetime tour edits')
}
const small=src.endsWith('-480.mp4')
const dir=dirname(src),out='checks/reel/qa'+(expedition?'':'-'+film)+(small?'-480':'')
const W=224,H=126,pixels=W*H
sharp.concurrency(1)
mkdirSync(out,{recursive:true})
const probe=(file)=>JSON.parse(execFileSync('ffprobe',['-v','error','-show_format','-show_chapters','-show_streams','-of','json',file]))
const {streams,format,chapters:book}=probe(src)
const [video,audio]=['video','audio'].map(type=>streams.find(s=>s.codec_type===type))
const [width,height]=small?[854,480]:spacetime?[1600,900]:[1280,720]
assert.deepEqual([video.width,video.height,video.r_frame_rate,video.pix_fmt,video.codec_name,video.color_space],
 [width,height,'24/1','yuv420p','h264','bt709'])
if(spacetime)assert.deepEqual([video.avg_frame_rate,video.color_primaries,video.color_transfer],['24/1','bt709','bt709'])
assert.deepEqual([audio.sample_rate,audio.channels,audio.codec_name],['48000',2,'aac'])
assert.equal(+format.duration,total/fps)
assert.equal(book.length,chapters.length)
const files=readFileSync(src)
if(small)assert.ok(files.length<20e6)
const {packets}=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v',
 '-show_entries','packet=pts_time,flags','-of','json',src],{encoding:'utf8'}))
const keyframes=new Set(packets.filter(p=>p.flags.includes('K')).map(p=>Math.round(+p.pts_time*fps)))
assert.ok(files.indexOf('moov')>0&&files.indexOf('moov')<files.indexOf('mdat'))
const cueStarts={
 lesson:[0,84,168,252,336,420,508,552,650,732,852,924,total],
 liftoff:[0,96,161,222,288,344,396,488,543,612,720,819,total]
}[film]
const captions=readFileSync(dir+'/'+film+'.en.vtt','utf8').trim().split(/\n\n/)
assert.equal(captions.shift(),'WEBVTT')
if(!beyond)assert.equal(captions.length,spacetime?chapters.length:cueStarts?cueStarts.length-1:chapters.length+1)
const sheet=await sharp(dir+'/'+(expedition?'scenes':film)+'.webp').metadata()
assert.deepEqual([sheet.width,sheet.height],expedition?[192,120*chapters.length]:[256,144*chapters.length])
if(liftoff||spacetime)assert.equal(sheet.format,'webp')
const posterDir=dir+'/'+(expedition?'posters':film+'-posters')
if(spacetime)assert.deepEqual(readdirSync(posterDir).filter(name=>name.endsWith('.webp')).sort(),
 chapters.map(c=>c.i+1+'.webp'))
const raw=execFileSync('ffmpeg',['-v','error','-xerror','-threads','2','-i',src,'-map','0:v:0','-an','-filter_threads','1','-vf','scale=224:126:flags=area','-threads','1','-pix_fmt','rgb24','-f','rawvideo','-'],{maxBuffer:total*pixels*3+5000})
assert.equal(raw.length,total*pixels*3)
const luma=Buffer.alloc(total*pixels)
for(let i=0;i<luma.length;i++)luma[i]=Math.round(.2126*raw[i*3]+.7152*raw[i*3+1]+.0722*raw[i*3+2])
const edits=[],results=[]
const round=n=>+n.toFixed(3)
const key=frame=>new Date(Math.round(frame*1000/fps)).toISOString().slice(11,23)
if(film==='webgpu'){
 const edges=[0,4,7.5,11.5,14.6,18].map(seconds=>key(seconds*fps))
 captions.forEach((text,i)=>{
  assert.ok(text.startsWith(edges[i]+' --> '+edges[i+1]),text)
  assert.ok(text.split('\n').slice(1).join(' ').length>8)
 })
}
if(spacetimeShots){
 captions.forEach((text,i)=>{
  const [timing,...copy]=text.split('\n')
  const {begin,end}=spacetimeShots[i]
  assert.deepEqual(timing.match(/^(\S+) --> (\S+)(?:\s.*)?$/)?.slice(1),[key(begin*fps),key(end*fps)],'Spacetime cue '+(i+1))
  assert.ok(copy.join(' ').trim().length>8,'Empty Spacetime cue '+(i+1))
 })
}
if(beyond){
 const seconds=time=>time.split(':').reduce((n,value)=>n*60+Number(value),0)
 const timings=captions.map(cue=>{
  const [start,end]=cue.match(/^([\d:.]+) --> ([\d:.]+)/)?.slice(1)??[]
  assert.ok(start&&end&&cue.split('\n').slice(1).join(' ').trim(),cue)
  return [seconds(start),seconds(end)]
 })
 for(const c of chapters)assert.ok(timings.some(([start,end])=>start<c.next/fps&&end>c.at),'Missing captions for '+c.title)
}
if(cueStarts){
 for(const [i,t] of captions.entries()){
  assert.ok(t.startsWith(key(cueStarts[i])+' --> '+key(cueStarts[i+1]-1)),t)
  assert.ok(t.split('\n').slice(1).join(' ').length>8)
 }
}
// Regions use the 1280 × 720 coordinates in liftoff-graphics.mjs.
const region=(left,top,right,bottom)=>{
 const offsets=[]
 for(let row=Math.ceil(top*H/720);row<Math.floor(bottom*H/720);row++){
  for(let col=Math.ceil(left*W/1280);col<Math.floor(right*W/1280);col++)offsets.push(row*W+col)
 }
 return offsets
}
for(const c of chapters){
 const i=c.i
 assert.ok(keyframes.has(c.frame),'Missing chapter keyframe '+c.title)
 assert.equal(book[i].tags.title,c.title)
 assert.ok(Math.abs(+book[i].start_time-c.at)<.001)
 if(spacetimeShots){
  assert.deepEqual([+book[i].start_time,+book[i].end_time],[spacetimeShots[i].begin,spacetimeShots[i].end],
   'Unexpected Spacetime chapter boundaries '+c.title)
 }else if(liftoff||film==='webgpu'||beyond){
  const next=i===chapters.length-1?total:c.next
  assert.ok(Math.abs(+book[i].end_time-next/fps)<.001,'Unexpected chapter end '+c.title)
 }
 if(expedition){
  assert.ok(captions[i].startsWith(key(c.frame)+' --> '+key(c.next-1)))
  assert.ok(captions[i].includes(c.title))
 }
 const still=await sharp(posterDir+'/'+(beyond?c.clip:i+1)+'.webp').metadata()
 if(spacetime)assert.deepEqual([still.width,still.height,still.format],[1600,900,'webp'],'Spacetime poster '+(i+1))
 else assert.ok(still.width>=880&&Math.abs(still.width/still.height-16/9)<.02)
 if(liftoff)assert.equal(still.format,'webp')
 const levels=[],diffs=[],changes=[]
 const samples=[.1,.35,.64,.86]
 for(let frame=c.frame;frame<c.next;frame++){
  let sum=0,diff=0,lightPixels=0,darkest=255,brightest=0
  for(let k=frame*pixels;k<(frame+1)*pixels;k++){
   const value=luma[k]
   sum+=value
   if(frame>c.frame)diff+=Math.abs(value-luma[k-pixels])
   if(spacetime){
    if(value>=14)lightPixels++
    darkest=Math.min(darkest,value)
    brightest=Math.max(brightest,value)
   }
  }
  const curr=sum/pixels
  // Real star fields can be dark over nearly the entire screen. Require
  // spatial detail and a visible highlight instead of a bright frame.
  if(spacetime&&frame>=6&&frame<total-13){
   assert.ok(lightPixels>=pixels*.001&&brightest-darkest>=14&&curr<240,
    c.title+' blank or washed-out frame '+frame)
  }
  if(frame>c.frame){
   diffs.push(diff/pixels)
   changes.push(Math.abs(curr-levels.at(-1)))
  }
  levels.push(curr)
 }
 for(const [j,fraction] of samples.entries()){
  const b=(c.frame+Math.floor(c.length*fraction))*pixels*3
  const top=(Math.floor(i/2)*H)+Math.floor(i/2)*4
  const left=(i%2)*(4*W+12)+j*W
  const image=raw.subarray(b,b+pixels*3)
  edits.push({input:image,raw:{width:W,height:H,channels:3},left,top})
 }
 const peak=Math.max(...changes)
 const record={scene:i+1,title:c.title,mean:round(levels.reduce((a,b)=>a+b)/levels.length),peakFrame:changes.indexOf(peak)+1,peak:round(peak),
  min:round(Math.min(...levels)),max:round(Math.max(...levels)),maxChange:round(Math.max(...diffs)),stills:diffs.filter(d=>d===0).length}
 results.push(record)
 if(liftoff){
  // Half a second gives the slow pad zoom time to register after scaling.
  // Stay clear of the fading pad title, the timer and the lower thirds.
  const offsets=region(i===0?690:550,202,1240,381)
  const gap=fps/2
  let minMotion=Infinity,at=c.frame+gap
  for(let frame=at;frame<c.next;frame++){
   const base=frame*pixels,previous=(frame-gap)*pixels
   let difference=0
   for(const offset of offsets)difference+=Math.abs(luma[base+offset]-luma[previous+offset])
   const motion=difference/offsets.length
   if(motion<minMotion){
    minMotion=motion
    at=frame
   }
  }
  record.minMotion=round(minMotion)
  assert.ok(minMotion>.25,c.title+' freeze around frame '+at+' (motion '+record.minMotion+')')
 }else if(film==='lesson'&&(i===1||i===2)){
  // The held UI states have a moving progress line and four distinct
  // clicks. Require motion in the zooms without imposing motion on text.
  assert.ok(diffs.filter(d=>d>.5).length>34,c.title+' is missing camera motion')
 }else if(beyond)assert.ok(diffs.some(d=>d>0),c.title+' is missing motion')
 else assert.ok(record.stills<=1,c.title+' freeze '+record.stills)
 if(spacetime){
  const first=Math.max(c.frame+1,6),last=Math.min(c.next-1,total-13)
  for(let frame=first;frame<last;frame++){
   const before=frame-c.frame-1
   const discontinuity=Math.min(diffs[before],diffs[before+1])
   if(discontinuity<6)continue
   let across=0
   for(let p=0;p<pixels;p++)across+=Math.abs(luma[(frame-1)*pixels+p]-luma[(frame+1)*pixels+p])
   // A bad frame jumps away from both neighbors while the surrounding
   // pictures still agree. Exclude real cuts and the two film fades.
   assert.ok(across/pixels>=discontinuity*.4,c.title+' isolated broken frame '+frame)
  }
  if(i===0)assert.ok(levels[0]<2&&levels[6]>levels[0]+4,'Missing Spacetime opening fade')
  if(i===chapters.length-1)assert.ok(levels.at(-1)<levels.at(-14)*.45,'Missing Spacetime closing fade')
 }
 assert.ok(record.mean>1&&record.mean<245,c.title+' frame range')
 console.log(c.title,'mean',record.mean,'maximum brightness change',record.peak,'at',record.peakFrame,'exact repeats',record.stills)
}
const midCard=Math.min(total-1,Math.floor((total+endCard)*.5)),rgb=raw.subarray(midCard*pixels*3,(midCard+1)*pixels*3)
if(!spacetime)assert.ok((await sharp(rgb,{raw:{width:W,height:H,channels:3}}).stats()).channels[2].stdev>4)
if(liftoff){
 const opening=region(52,410,402,510)
 const titlePixels=frame=>opening.filter(offset=>luma[frame*pixels+offset]>210).length
 const ignition=chapters[1].frame
 assert.ok(titlePixels(Math.floor(ignition/2))>titlePixels(ignition-1)+40,'Opening title is missing or did not fade on the pad')

 // Compare the timer glyphs with nearby rows to handle both sky and space.
 const timer=region(55,50,235,84)
 const timerPixels=frame=>timer.filter(offset=>{
  const k=frame*pixels+offset
  return luma[k]-Math.min(luma[k-2*W],luma[k+2*W])>35
 }).length
 assert.ok(timerPixels(ignition-1)<15&&timerPixels(ignition)>20,'Flight timer did not appear at ignition')
 for(const c of chapters.slice(1)){
  assert.ok(timerPixels(c.frame+Math.floor(c.length/2))>20,'Missing flight timer in '+c.title)
 }
 assert.ok(timerPixels(endCard-1)<15,'Flight timer did not fade before the closing card')

 // The last orbit frame is held while the closing card darkens the globe.
 const earth=region(0,590,1280,720)
 const earthLuma=frame=>earth.reduce((sum,offset)=>sum+luma[frame*pixels+offset],0)/earth.length
 assert.ok(earthLuma(endCard-1)>earthLuma(endCard)+10&&earthLuma(endCard)>earthLuma(midCard)+10,'Closing card did not darken the orbit shot at '+key(endCard))
 const closing=region(503,323,778,414)
 assert.ok(closing.filter(offset=>luma[midCard*pixels+offset]>120).length>20,'Missing closing card text')
}
await sharp({create:{width:8*W+12,height:(H+4)*Math.ceil(chapters.length/2),channels:3,background:'#040911'}}).composite(edits).png().toFile(out+'/filmstrip.png')
const pcm=execFileSync('ffmpeg',['-v','error','-xerror','-threads','1','-i',src,'-map','0:a:0','-vn','-ar','48000','-ac','2','-f','f32le','-'],{maxBuffer:36e6})
const samples=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4)
assert.ok(Math.abs(samples.length/96000-total/fps)<.025)
let energy=0,stereo=0,peak=0
for(let i=0;i<samples.length;i+=2){
 const l=samples[i],r=samples[i+1]
 energy+=l*l+r*r;stereo+=(l-r)**2;peak=Math.max(peak,Math.abs(l),Math.abs(r))
}
assert.ok(energy/samples.length>.0001&&stereo/energy>.0005&&peak<1.005)
if(spacetimeShots){
 for(const {id,begin,end} of spacetimeShots){
  const first=begin*96000,last=end*96000
  let shotEnergy=0
  for(let i=first;i<last;i++)shotEnergy+=samples[i]**2
  assert.ok(shotEnergy/(last-first)>.0001,'Missing Spacetime audio in '+id)
 }
}
const summary={seconds:+format.duration,samples:samples.length,peak:round(peak),rms:round(Math.sqrt(energy/samples.length)),separation:round(stereo/energy),bytes:files.length}
writeFileSync(out+'/statistics.json',JSON.stringify({results,summary},null,2))
console.log('PASS',total,'decoded frames and stereo mix',summary)
