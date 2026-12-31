// Fixed-clock cinematic capture. Start a fresh Vite server on port 5182,
// then run node scripts/imperium-film.mjs --preview to inspect the cuts.
// --resume reuses verified frames. --encode packages an existing capture.
// --posters captures just the chapter photographs and film cover first.
// --sound refreshes the cabin effects and captions of encoded editions.
// Run without flags for the entire film and both H.264 editions.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chmod,mkdir,readFile,rename,stat,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const fps=24,total=32*fps
const preview=process.argv.includes('--preview')
const photosOnly=process.argv.includes('--posters')
const resume=process.argv.includes('--resume')
const encodeOnly=process.argv.includes('--encode')
const soundOnly=process.argv.includes('--sound')
const option=(flag,fallback)=>Number(process.argv.find(arg=>arg.startsWith('--'+flag+'='))?.split('=')[1]??fallback)
const start=option('start',0),end=option('end',total)
const width=preview?768:1280,height=width*9/16
const local='http://127.0.0.1:5182/space/'
const folder='checks/dune/vistas/'+(preview?'compositions':'film')
const name=i=>folder+'/'+String(i).padStart(4,'0')
const shots=[
 [0,'Through the Heighliner','liner','lighter',7.72,10.6],
 [5,'Arrakis','arrakis','ornithopter',22.65,6.25],
 [10,'Caladan','caladan','lighter',22.4,6],
 [15,'Giedi Prime','giedi','lighter',26,5.8],
 [19,'Salusa Secundus','salusa','lighter',24.9,4.65],
 [23,'Ix','ix','ixian',24,6.1],
 [28,'Arrakis at sunset','arrakis','ornithopter',37.4,6.7,'sunset']
]
const chapters=shots.map(([at,title,site,vehicle,enter,span,light='day'],i)=>({
 at,title,site,vehicle,enter,span,light,begin:at*fps,end:shots[i+1]?.[0]*fps||total
}))
const cover=180
const photos=new Set([cover,...chapters.map(c=>c.begin)])
const samples=new Set(chapters.flatMap(c=>[c.begin,(c.begin+c.end)>>1,c.end-1]))
const began=Date.now()
process.env.SILENT='1'
process.env.OPTICS='ultra'
await mkdir(folder,{recursive:true})

async function valid(i){
 try{
  const sidecar=JSON.parse(await readFile(name(i)+'.json','utf8'))
  const meta=await sharp(name(i)+'.png').metadata()
  return meta.width===width&&meta.height===height&&meta.format==='png'&&sidecar.native===true&&sidecar.index===i
 }catch{return false}
}

async function capture(){
 const {p,browser,errors}=await pilot({width,height,local:true,quality:'high'})
 try{
  p.setDefaultTimeout(360000)
  p.on('console',m=>{if(/validation|webgpu fallback|webgl scene:/i.test(m.text()))console.log(m.text().slice(-230))})
  // Do not reload midway through a long offline take when Vite detects
  // unrelated edits elsewhere. Each run uses one browser and one GPU.
  await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5182/,()=>{})
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=callback=>callback.name==='animate'?0:raf(callback)
  })
  await p.goto(local+'?renderer=webgpu&quality=high&vehicle=lighter&from=caladan&heighliner=arrakis',{waitUntil:'domcontentloaded'})
  console.log('Loading game at '+width+'×'+height)
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
  await p.evaluate(async({fps,width,height,chapters})=>{
   const {stagePort}=await import('/space/src/imperium/approach.ts')
   const {v,Q,RAD}=await import('/space/src/sim/math.ts')
   const rig=view.rig,o=view.optics,f=flight
   view.size(width,height,1)
   hud.toggle()
   const X=v(1),Y=v(0,1),Z=v(0,0,1)
   const paint=(dt)=>{
    const prior=o.frames
    view.draw(f,dt)
    return o.frames>prior&&o.native&&!o.waitingForFrame
   }
   const advance=dt=>{
    for(;dt>1e-8;dt-=.25)f.advance(Math.min(.25,dt))
   }
   let active,last
   function stage(c){
    active=c
    rig.change('chase')
    view.cameraEffect=undefined
    if(c.site==='liner'){
     if(f.s.vehicle!==c.vehicle||f.liners.pilot?.from!=='caladan'||f.liners.pilot?.to!=='arrakis')
      throw Error('Heighliner approach failed')
     if(!f.guideLiner())throw Error('Missing transit guidance')
     rig.setLinerAngle(f,'forward')
    }else{
     if(!stagePort(f,c.site,c.vehicle,c.light))throw Error('Failed to stage '+c.site)
     f.port.guide()
    }
    advance(c.enter)
    last=c.begin
   }
   // Cinematography in metres relative to the vehicle. In local space
   // +Y is the zenith, -Z points down the approach. A camera dolly changes
   // the ship's place in the frame without changing the pilot's position.
   function pose(c,u){
    const mix=(a,b)=>a+(b-a)*u
    const lens=(yaw,down,roll,distance,fov,sx,sy)=>{
     view.cameraEffect=cam=>{
      const turn=new Q().setFromAxisAngle(Y,yaw*RAD)
       .multiply(new Q().setFromAxisAngle(X,-down*RAD))
       .multiply(new Q().setFromAxisAngle(Z,roll*RAD))
      const half=distance*Math.tan(fov*RAD*.5)
      cam.quaternion.copy(f.port.frame).multiply(turn)
      cam.position.set(-sx*half*cam.aspect,-sy*half,distance).applyQuaternion(cam.quaternion)
      cam.fov=fov
      cam.near=Math.max(.24,distance*.025)
      cam.updateProjectionMatrix();cam.updateMatrixWorld()
     }
    }
    switch(c.at){
     case 0:
      rig.zoom=mix(.77,.68)
      rig.yaw=mix(-.056,.036)
      rig.pitch=mix(.028,-.025)
      break
     case 5:lens(mix(11.6,-4),mix(12,8),mix(1.7,-.8),mix(56,44),mix(41,46),mix(-.30,-.21),mix(-.32,-.36));break
     case 10:lens(mix(-24.5,-7),mix(11.6,3.4),mix(-1.5,0),mix(315,236),43,mix(.41,.36),mix(-.12,-.35));break
     case 15:lens(mix(-26.6,-39.7),mix(7.7,3.8),0,mix(266,356),mix(45,51.4),mix(-.47,-.48),mix(-.24,-.26));break
     case 19:lens(mix(13,5),mix(9,1.4),mix(-1.2,0),mix(270,239),mix(47,50),mix(-.39,-.27),-.28);break
     case 23:lens(mix(10,1.6),mix(9,2.6),mix(1.7,-.3),mix(115,90),mix(46,45),mix(-.41,-.32),mix(-.11,-.37));break
     case 28:{
      const sun=f.e.sunDir(c.site).applyQuaternion(f.port.frame.clone().invert())
      const azimuth=Math.atan2(-sun.x,-sun.z)/RAD
      lens(azimuth+mix(9,18),-3.6,0,mix(44,37),42,mix(-.25,-.092),-.22)
      break
     }
    }
   }
   window.shoot=async index=>{
    const c=chapters.find(c=>c.begin<=index&&c.end>index)
    if(c!==active)stage(c)
    const length=c.end-c.begin
    if(index<last)throw Error('Out of order capture')
    for(;last<index;last++)advance(c.span/length)
    pose(c,(index-c.begin)/length)
    let rendered=paint(1/fps)
    for(let i=0;!rendered&&i<20;i++){
     await o.warm(()=>view.draw(f,0),240000)
     rendered=paint(0)
     if(!rendered)await new Promise(resolve=>setTimeout(resolve,65))
    }
    if(!rendered)throw Error('WebGPU frame incomplete at '+index+' '+o.status)
    if(!o.native||o.output.width!==width||o.output.height!==height||f.s.destroyed)
     throw Error('Invalid capture at '+index+' '+o.status)
    if(c.site!=='liner'&&(!f.port||f.s.primary!==c.site))throw Error('Unexpected region '+f.s.primary)
    return {image:o.output.toDataURL('image/png').split(',')[1],index,native:o.native,primary:f.s.primary,ship:f.s.vehicle,
     simTime:f.time,position:(f.port??f.liners.pilot)?.p.toArray(),landed:f.port?.landed}
   }
  },{fps,width,height,chapters})
  for(let i=start;i<end;i++){
   if(preview&&!samples.has(i)||photosOnly&&!photos.has(i)||resume&&await valid(i))continue
   const {image,...record}=await p.evaluate(i=>window.shoot(i),i)
   assert.equal(record.native,true)
   const pixels=Buffer.from(image,'base64')
   assert.ok(pixels.length>22000,'Empty output at '+i)
   await writeFile(name(i)+'.png.new',pixels)
   await rename(name(i)+'.png.new',name(i)+'.png')
   await writeFile(name(i)+'.json',JSON.stringify(record))
   if(i%12===0||samples.has(i))console.log(i,record.primary,record.ship,record.position?.map(Math.round),Math.round((Date.now()-began)/1000)+'s')
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(!encodeOnly&&!soundOnly)await capture()

const captions=`WEBVTT

00:00:00.000 --> 00:00:04.875
[A low hum swells into a thud]
A lighter crosses the Heighliner to Arrakis.

00:00:05.000 --> 00:00:09.875
Arrakis   [Wingbeats and tapping sand]
A Kite skims the dunes at Arrakeen.

00:00:10.000 --> 00:00:14.875
Caladan   [Heavy engines over surf]
The lighter crosses the bay to the castle.

00:00:15.000 --> 00:00:18.875
Giedi Prime   [Muffled booms]
Black fireworks bloom over Harko’s arena.

00:00:19.000 --> 00:00:22.875
Salusa Secundus   [Rain and thunder]
Lightning reveals Zimia’s parade ground.

00:00:23.000 --> 00:00:27.875
Ix   [Engine whine and hissing steam]
The courier approaches Vernii.

00:00:28.000 --> 00:00:32.000
Arrakis at sunset   [Landing locks click]
The Kite folds its wings and touches down.
`
const base='public/imperium'
const publish=async(tmp,file)=>{
 await chmod(tmp,0o644)
 await rename(tmp,file)
}

async function posters(){
 await mkdir(base+'-posters',{recursive:true})
 await chmod(base+'-posters',0o755)
 await writeFile(folder+'/captions.vtt',captions)
 await publish(folder+'/captions.vtt',base+'.en.vtt')
 const tiles=[]
 for(const [i,c] of chapters.entries()){
  assert.ok(await valid(c.begin))
  const source=name(c.begin)+'.png'
  const tmp=folder+'/photo.webp'
  await sharp(source).webp({quality:95,effort:5}).toFile(tmp)
  await publish(tmp,base+'-posters/'+(i+1)+'.webp')
  tiles.push({input:await sharp(source).resize(256,160).png().toBuffer(),top:i*160,left:0})
 }
 await sharp({create:{width:256,height:160*tiles.length,channels:3,background:'#000'}})
  .composite(tiles).webp({quality:93,effort:5}).toFile(folder+'/strip.webp')
 await publish(folder+'/strip.webp',base+'.webp')
 assert.ok(await valid(cover))
 await sharp(name(cover)+'.png').webp({quality:95,effort:6}).toFile(folder+'/hero.webp')
 await publish(folder+'/hero.webp',base+'-poster.webp')
}

async function encode(){
 for(let i=0;i<total;i++)assert.ok(await valid(i),'Missing native frame '+i)
 const meta=folder+'/chapters.txt'
 await writeFile(meta,';FFMETADATA1\ntitle=Perilune • Imperium\n'+chapters.map(c=>
  '[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+c.begin+'\nEND='+c.end+'\ntitle='+c.title+'\n'
 ).join(''))
 for(const lite of [false,true]){
  const w=lite?854:width,h=lite?480:height
  const output=base+(lite?'-480':'')+'.mp4',tmp=folder+'/encode-'+h+'.mp4'
  const scale=w+':'+h+':flags=lanczos:in_range=full:out_range=tv:out_color_matrix=bt709'
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-framerate',String(fps),
   '-i',folder+'/%04d.png','-i',meta,'-map','0:v:0','-an','-map_metadata','1','-map_chapters','1',
   '-filter_threads','2','-vf','scale='+scale+',setsar=1,format=yuv420p',
   '-force_key_frames',chapters.map(c=>c.at).join(','),'-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709',
   '-c:v','libx264','-preset','slow','-threads','3','-crf',lite?'18':'15','-movflags','+faststart',tmp])
  const data=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams','-show_chapters',tmp]))
  const v=data.streams.find(s=>s.codec_type==='video')
  assert.equal(data.streams.some(s=>s.codec_type==='audio'),false)
  assert.deepEqual([v.codec_name,v.width,v.height,+v.nb_frames,+v.duration,v.r_frame_rate],['h264',w,h,total,total/fps,fps+'/1'])
  assert.deepEqual(data.chapters.map(c=>[c.tags.title,+c.start_time,+c.end_time]),chapters.map(c=>[c.title,c.at,c.end/fps]))
  await publish(tmp,output)
  console.log('Verified',output,(await stat(output)).size,'bytes')
 }
}
// Preserve the native frames, keyframes and interactive chapter boundaries.
// The effects track can be regenerated independently of the flight capture.
async function sound(){
 await mkdir(folder,{recursive:true})
 execFileSync(process.execPath,['scripts/imperium-audio.mjs'],{stdio:'inherit'})
 const wav=folder+'/imperium-fx.wav'
 const digest=file=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',file,'-map','0:v:0','-c:v','copy','-f','hash','-hash','sha256','-'],{encoding:'utf8'}).trim()
 const outputs=[]
 for(const lite of [false,true]){
  const original=base+(lite?'-480':'')+'.mp4'
  const tmp=folder+'/sound-'+(lite?480:height)+'.mp4'
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',original,'-i',wav,
   '-map','0:v:0','-map','1:a:0','-map_metadata','0','-map_chapters','0',
   '-c:v','copy','-c:a','aac','-b:a',lite?'128k':'192k','-ac','2','-ar','48000',
   '-metadata:s:a:0','handler_name=Flight deck and environmental effects',
   '-t',String(total/fps),'-movflags','+faststart',tmp])
  const file=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams','-show_chapters',tmp]))
  const v=file.streams.find(s=>s.codec_type==='video')
  const a=file.streams.find(s=>s.codec_type==='audio')
  assert.deepEqual([a.codec_name,+a.sample_rate,a.channels],['aac',48000,2])
  assert.ok(Math.abs(+a.duration-total/fps)<.014)
  assert.deepEqual([v.width,v.height,+v.nb_frames,+v.duration,v.r_frame_rate],[lite?854:width,lite?480:height,total,total/fps,fps+'/1'])
  assert.deepEqual(file.chapters.map(c=>[c.tags.title,+c.start_time,+c.end_time]),chapters.map(c=>[c.title,c.at,c.end/fps]))
  assert.equal(digest(tmp),digest(original),'Video changed during mux')
  outputs.push([tmp,original])
 }
 await writeFile(folder+'/captions.vtt',captions)
 for(const [tmp,output] of outputs)await publish(tmp,output)
 await publish(folder+'/captions.vtt',base+'.en.vtt')
 console.log('Verified both video streams, stereo effects, durations and chapter markers')
}
if(soundOnly)await sound()
else if(!preview&&(photosOnly||encodeOnly||end===total)){
 await posters()
 if(!photosOnly){await encode();await sound()}
}
