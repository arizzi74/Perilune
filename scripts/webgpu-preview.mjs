// Sample real native flight frames on the simulation clock, independently of
// the capture machine's speed. No WebGL fallback or interpolated video frames.
import {pilot} from './browser.mjs'
import {mkdirSync,writeFileSync,readFileSync,existsSync,linkSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'
import {chapters,fps,total} from '../src/tour/passage.ts'

const clips=[
 {id:'entry',start:'earth',count:96},
 {id:'belts',start:'jupiter',count:84},
 {id:'rings',start:'saturn',count:96},
 {id:'jump',start:'earth',count:156}
]
const probe=process.argv.includes('--preview')
const target='checks/webgpu/reel'
assert.deepEqual(clips.map(c=>c.count),chapters.map(c=>c.length))
const width=probe?640:1280,height=width*9/16
mkdirSync(target,{recursive:true})
const frame=(name,i)=>target+'/'+name+'/'+String(i).padStart(4,'0')+'.jpg'
const values=process.argv.slice(2).filter(n=>!n.startsWith('-'))
process.env.OPTICS='ultra'
process.env.SILENT='1'
for(const item of clips){
 if(values.length&&!values.includes(item.id))continue
 if(!probe&&existsSync(frame(item.id,item.count-1))&&!process.argv.includes('--force'))continue
 const {browser,p,base,errors}=await pilot({width,height,local:!process.env.TEST_BASE,quality:'high'})
 try{
  p.setDefaultTimeout(280000)
  p.on('console',m=>{if(m.type()==='warning')console.log(m.text().slice(-445))})
  await p.addInitScript(()=>{
   const raf=window.requestAnimationFrame,canvas=HTMLCanvasElement.prototype,ctx=canvas.getContext
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
   window.api=[]
   canvas.getContext=function(name,...args){
    if(['webgpu','webgl2','webgl'].includes(name))window.api.push(name)
    return ctx.call(this,name,...args)
   }
  })
  const before=Date.now()
  console.log('Loading',item.id)
  await p.goto(base+'?renderer=webgpu&start='+item.start,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
  await p.evaluate(async({item,fps})=>{
   const {slot}=await import('/space/src/sim/warp.ts')
   const {instruments}=await import('/space/src/sim/telemetry.ts')
   const {ringPole,radialFrame}=await import('/space/src/expedition/environment/ice.ts')
   const {view:g,flight:f,hud:h}=window,rig=g.rig,dt=1/fps,name=item.id
   if(!h.clean)h.toggle()
   f.course=undefined
   g.cameraEffect=undefined
   f.reset(name==='entry'?'earth-entry':item.start)
   f.paused=false
   if(name==='entry'){
    for(let i=0;i<18000&&f.ap&&f.d.alt>63800;i++)f.advance(dt)
    if(f.d.alt>64000||f.d.alt<57000)throw Error('Entry corridor missed '+f.d.alt)
    f.setRate(1)
   }
   if(name==='rings'){
    const p=slot('saturn',65000e3,f.e,f.time,0)
    f.s.place('saturn',p.p,p.u,p.q)
    f.d=instruments(f.s,f.e)
   }
   g.maps.focus(f.d.id,g.quality)
   rig.change('chase')
   rig.update(f,1)
   if(name==='belts'){
    if(!rig.observe(f,'jupiter'))throw Error('Jupiter weather camera unavailable')
    rig.weatherSpeed=43200
   }
   let k=0
   if(name==='rings')g.cameraEffect=cam=>{
    const {radial,east}=radialFrame(f.s.p)
    cam.position.copy(radial).multiplyScalar(39-6*k).addScaledVector(east,-25+16*k).addScaledVector(ringPole,15-7*k)
    cam.up.copy(ringPole)
    cam.lookAt(ringPole.clone().multiplyScalar(6-2*k).addScaledVector(east,-8+3*k))
    cam.updateMatrixWorld()
   }
   let index=-1
   const move=()=>{
    ++index
    const t=index/(item.count-1)
    k=.5-.5*Math.cos(t*Math.PI)
    if(index===20&&name==='jump')f.navigate('warp','cygnus')
    if(index)f.advance(dt)
    if(name==='entry'){
     rig.yaw=.26-.48*k;rig.pitch=.063-.087*k;rig.zoom=1.03-.115*k
    }else if(name==='belts'){
     rig.zoom=.78-.43*k;rig.pitch=.067+.04*k;rig.yaw=-.14+.23*k
    }else if(name==='jump'){
     // On arrival the camera tracks the much narrower apparent angle
     // of the compact object's disk. A fixed yaw would pan right past it.
     const arrived=f.d.id==='cygnus'
     rig.yaw=arrived?0:.025-.05*k;rig.pitch=arrived?0:.013-.028*k;rig.zoom=1.025-.06*k
    }
   }
   window.shoot=async n=>{
    while(index<n)move()
    const old=g.optics.extra?.frames??0
    await g.optics.warm(()=>g.draw(f,n?dt:1))
    const gpu=g.optics.extra
    if(!g.optics.native||gpu.frames<=old||api.length!==1||api[0]!=='webgpu')throw Error('Native frame missing '+JSON.stringify([n,api,g.optics.status,gpu?.status]))
    const image=g.optics.output.toDataURL('image/jpeg',.976)
    const details=[n,f.d.id,Math.round(f.d.alt),Math.round(f.s.heat),gpu.draw.surfaces.join(' ')]
    return {image,details}
   }
   await window.shoot(0)
   await g.optics.extra.device.queue.onSubmittedWorkDone()
  },{item,fps})
  const path=target+'/'+item.id
  mkdirSync(path,{recursive:true})
  const indices=probe?[0,Math.floor(item.count*.38),item.count-1]:Array.from({length:item.count},(_,i)=>i)
  const log=[]
  for(const n of indices){
   const {image,details}=await p.evaluate(n=>window.shoot(n),n)
   const jpeg=Buffer.from(image.split(',')[1],'base64')
   const file=probe?path+'/sample-'+n+'.jpg':frame(item.id,n)
   writeFileSync(file,jpeg)
   assert.ok(jpeg.length>4000,'Incomplete image at '+n)
   log.push(details)
   if(probe||!(n%12)||n===item.count-1){
    const {channels}=await sharp(jpeg).stats()
    assert.ok(channels.slice(0,3).some(c=>c.stdev>3&&c.mean<245),'Empty plate '+file)
    console.log(item.id,Math.round((Date.now()-before)/1000)+'s',JSON.stringify(details))
   }
  }
  writeFileSync(path+(probe?'/samples.json':'/frames.json'),JSON.stringify(log))
  if(item.id==='jump')assert.equal(log.at(-1)[1],'cygnus')
  if(item.id==='rings')assert.ok(log.some(d=>d[4].includes('ice')))
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(!probe&&(!values.length||values.includes('encode'))){
 const sequence=target+'/sequence'
 mkdirSync(sequence,{recursive:true})
 let index=0
 for(const {id,count} of clips){
  assert.equal(JSON.parse(readFileSync(target+'/'+id+'/frames.json','utf8')).length,count)
  for(let n=0;n<count;n++){
   assert.ok(existsSync(frame(id,n)))
   const name=frame('sequence',index++)
   rmSync(name,{force:true})
   linkSync(frame(id,n),name)
  }
 }
 assert.equal(index,total)
 const output='checks/Perilune-WebGPU.mp4'
 const info=target+'/passage.ffmeta'
 const marks=chapters.map(c=>'[CHAPTER]\nTIMEBASE=1/'+fps+'\nSTART='+c.frame+'\nEND='+c.next+'\ntitle='+c.title).join('\n')
 writeFileSync(info,';FFMETADATA1\ntitle=Passage\nartist=Perilune\ncomment=Native WebGPU flight capture with a 43,200× Jupiter weather time-lapse. Original score cue Passage.\n'+marks+'\n')
 // Passage is the simulator's existing original score cue. Retain the
 // whole cue and pad the remaining fraction of a second with silence.
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-threads','2','-framerate',String(fps),'-i',sequence+'/%04d.jpg',
  '-i','public/score/passage.mp3','-f','ffmetadata','-i',info,
  '-map','0:v:0','-map','1:a:0','-map_metadata','2','-map_chapters','2',
  '-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
  '-af','volume=10dB,apad','-t',String(total/fps),'-c:a','aac','-b:a','192k',
  '-c:v','libx264','-threads','3','-preset','slow','-crf','16','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
  '-force_key_frames',chapters.map(c=>c.at).join(','),'-g','48',
  '-movflags','+faststart',output],{stdio:'inherit'})
 console.log('Saved',output)
}
