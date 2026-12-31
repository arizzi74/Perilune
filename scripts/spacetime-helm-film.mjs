// Dev-only touchscreen capture. Start Vite on port 5178, then run with
// --preview for five stills, or --resume to record and encode the full take.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const flags=process.argv.slice(2)
assert.ok(flags.every(flag=>flag==='--preview'||flag==='--resume'),
 'Usage: node scripts/spacetime-helm-film.mjs [--preview] [--resume]')
assert.notEqual(process.env.TEST_ENGINE,'webkit','This capture uses Chromium touchscreen input')
const preview=flags.includes('--preview'),resume=flags.includes('--resume')
const width=390,height=844,fps=24,frames=6*fps
const folder='checks/paths/helm-film'
const source=folder+(preview?'/preview':'/frames')
const output='checks/Perilune-Spacetime-pilot'
const samples=new Set([0,31,79,112,135])
const thrustOn=12,thrustOff=72,cut=83,axisStart=89,axisEnd=109,center=126
const panel='#spacetime[open].stx-pilot'
const quality='low'
const path=index=>source+'/'+String(index).padStart(4,'0')+'.png'
const captions=`WEBVTT

00:00:00.000 --> 00:00:00.500
Lyra approaches a rotating hypercube.

00:00:00.500 --> 00:00:03.000
Hold Thrust and use the stick to steer
through the projection.

00:00:03.000 --> 00:00:03.708
Release Thrust and let the ship coast.

00:00:03.708 --> 00:00:05.250
Move the Fourth axis slider at rest
to see the projection change.

00:00:05.250 --> 00:00:06.000
Tap Center to restore the view.
`

process.env.SILENT='1'
process.env.OPTICS='ultra'
await mkdir(source,{recursive:true})
const {p,browser,context,base,errors}=await pilot({width,height,local:true,quality,touch:true})
const trace=[]
const start=performance.now()
let failure

async function cached(index) {
 if(!resume)return
 try{
  const png=await readFile(path(index))
  const image=await sharp(png).metadata()
  if(image.format==='png'&&image.width===width&&image.height===height)return png
 }catch(error){
  if(error.code!=='ENOENT')console.warn('Recording frame again:',path(index),error.message)
 }
}

function writePNG(file,png) {
 return writeFile(file+'.part',png).then(()=>rename(file+'.part',file))
}

function encode() {
 const temp=folder+'/pilot.mp4'
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-i',source+'/%04d.png',
  '-frames:v',String(frames),'-vf','scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p',
  '-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709','-an',
  '-c:v','libx264','-preset','medium','-threads','3','-crf','16','-movflags','+faststart',temp],{stdio:'inherit'})
 const {streams,format}=JSON.parse(execFileSync('ffprobe',['-v','error','-of','json','-show_streams','-show_format',temp]))
 assert.equal(streams.length,1)
 const video=streams[0]
 assert.deepEqual([video.codec_name,video.width,video.height,video.r_frame_rate,Number(video.nb_frames)],
  ['h264',width,height,fps+'/1',frames])
 assert.equal(Number(format.duration),frames/fps)
 return readFile(temp).then(async bytes=>{
  const header=bytes.indexOf('moov')
  assert.ok(header>0&&header<bytes.indexOf('mdat'),'Movie must have fast-start metadata')
  await rename(temp,output+'.mp4')
  await writeFile(output+'.en.vtt',captions)
 })
}

try {
 p.setDefaultTimeout(280000)
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=callback=>callback.name==='animate'?0:raf(callback)
 })
 const url=new URL(base)
 for(const [key,value] of Object.entries({renderer:'webgpu',quality,vehicle:'lyra',spacetime:'hypercube',pilot:'1',at:'.20'}))
  url.searchParams.set(key,value)
 const response=await p.goto(url.href,{waitUntil:'domcontentloaded'})
 assert.equal(response?.status(),200)
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 await p.evaluate(async({width,height})=>{
  const v=window.view,s=window.controls.spacetime,o=v.optics
  v.size(width,height,1)
  await document.fonts.ready
  const draw=()=>{s.dirty=true;s.frame(0)}
  for(let turn=0;turn<20;turn++){
   const before=o.frames
   await o.warm(draw,240000)
   if(!o.ultraReady)throw Error('Native WebGPU is unavailable')
   if(o.native&&!o.waitingForFrame&&o.frames>before&&o.extra.draw.surfaces.includes('spacetime-hypercube'))return
   await new Promise(resolve=>setTimeout(resolve,35))
  }
  throw Error('Native hypercube shader did not present')
 },{width,height})
 await p.locator(panel+'[data-journey="hypercube"][data-renderer="webgpu"][data-ready="true"]').waitFor()
 const touch=await context.newCDPSession(p)
 const box=async selector=>{
  const bounds=await p.locator(panel+' '+selector).boundingBox()
  assert.ok(bounds,'Missing touch control '+selector)
  return bounds
 }
 const thrust=await box('.stx-boost'),stick=await box('.stx-stick'),slider=await box('.stx-axis input')
 const cutBox=await box('.stx-deck [data-st="cut"]'),centerBox=await box('.stx-deck [data-st="center"]')
 const point=(rect,id,x=.5,y=.5)=>({id,x:rect.x+x*rect.width,y:rect.y+y*rect.height})
 const gesture=(type,touchPoints=[])=>touch.send('Input.dispatchTouchEvent',{type,touchPoints})
 const tap=(rect,x=.5)=>p.touchscreen.tap(rect.x+rect.width*x,rect.y+rect.height/2)
 const ease=n=>n*n*(3-2*n)

 let previousShot
 try{
  for(let index=0;index<frames;index++){
   if(index===thrustOn)await gesture('touchStart',[point(thrust,1),point(stick,2)])
   if(index>=18&&index<=65){
    const t=(index-18)/47
    await gesture('touchMove',[point(thrust,1),
     point(stick,2,.5+.125*Math.sin(2*Math.PI*t),.5-.065*Math.sin(Math.PI*t))])
   }
   if(index===thrustOff)await gesture('touchEnd')
   if(index===cut)await tap(cutBox)
   if(index===axisStart)await gesture('touchStart',[point(slider,3)])
   if(index>axisStart&&index<axisEnd)await gesture('touchMove',[
    point(slider,3,.5+.32*ease((index-axisStart)/(axisEnd-axisStart-1)))])
   if(index===axisEnd){
    await gesture('touchEnd')
    await tap(slider,.82)
   }
   if(index===center)await tap(centerBox)

   const selected=!preview||samples.has(index)
   const saved=selected?await cached(index):undefined
   const capture=selected&&!saved
   const state=await p.evaluate(async({fps,capture})=>{
    const v=window.view,s=window.controls.spacetime,o=v.optics
    const stage=s.stage
    const render=stage.render
    const before=o.frames
    if(!capture)stage.render=()=>true
    try{
     if(capture)s.dirty=true
     s.frame(1/fps)
    }finally{
     if(!capture)stage.render=render
    }
    const root=document.querySelector('#spacetime')
    const native=()=>o.native&&root.dataset.renderer==='webgpu'&&!o.waitingForFrame
    if(capture){
     // Thrust can introduce a hull or exhaust pipeline that the stationary
     // opening never used. Wait at this same pose without taking another step.
     for(let turn=0;turn<20&&(!native()||o.frames<=before);turn++){
      if(!o.ultraReady)break
      await o.warm(()=>{s.dirty=true;s.frame(0)},240000)
      if(native()&&o.frames>before)break
      await new Promise(resolve=>setTimeout(resolve,35))
     }
     if(!native()||o.frames<=before)throw Error('Pilot frame did not present in WebGPU: '+o.status)
     await o.extra.device.queue.onSubmittedWorkDone()
     await new Promise(resolve=>requestAnimationFrame(resolve))
    }
    if(!native())throw Error('Pilot recording lost native WebGPU: '+o.status)
    const h=s.pilot
    return {u:s.u,yaw:h.yaw,pitch:h.pitch,x:h.x,y:h.y,w:h.w,speed:h.speed,
     throttle:root.querySelector('.stx-pilot-data strong').textContent,
     pressed:root.querySelector('.stx-boost').classList.contains('stx-pressed'),
     progress:root.querySelector('.stx-percent').textContent,
     axis:root.querySelector('.stx-axis output').textContent,
     stick:root.querySelector('.stx-stick i').style.transform,
     renderer:root.dataset.renderer}
   },{fps,capture})
   assert.equal(state.pressed,index>=thrustOn&&index<thrustOff,'Held touch state at frame '+index)
   if(index===0)assert.ok(Math.abs(state.u-.2)<1e-7)
   if(index===31){
    assert.equal(state.throttle,'+100%')
    assert.ok(Math.abs(state.yaw)>.055&&Math.abs(state.x)>.004,'Touch steering must change attitude and course')
   }
   if(index===79){
    assert.equal(state.throttle,'0%')
    assert.ok(state.u>.56&&state.u<.64,'Unexpected phase on release: '+state.u)
    assert.ok(Math.abs(state.x)>.08,'Flight never moved laterally under thrust')
   }
   if(index===112){
    assert.ok(state.w>.4&&state.speed<1e-7,'Fourth axis must move at rest')
    assert.equal(state.u,trace[cut].u)
   }
   if(index===135){
    assert.ok(Math.abs(state.w)<1e-7&&Math.abs(state.yaw)<1e-7&&Math.abs(state.pitch)<1e-7)
    assert.equal(state.axis,'0')
    assert.equal(state.u,trace[cut].u)
   }

   if(selected){
    const png=saved??await p.screenshot({type:'png',scale:'css'})
    const image=await sharp(png).metadata()
    assert.deepEqual([image.width,image.height],[width,height])
    const sky=await sharp(png).extract({left:50,top:170,width:290,height:370}).removeAlpha().raw().toBuffer()
    const hash=createHash('sha256').update(sky).digest('hex')
    const moving=previousShot&&(Math.abs(previousShot.u-state.u)>.0004||
     Math.abs(previousShot.yaw-state.yaw)>.002||Math.abs(previousShot.pitch-state.pitch)>.002||
     Math.abs(previousShot.w-state.w)>.005)
    if(moving)assert.notEqual(hash,previousShot.skyHash,'Duplicate native sky during motion at frame '+index)
    if(!saved)await writePNG(path(index),png)
    state.skyHash=hash
    state.file=path(index)
    previousShot=state
    if(preview||!(index%12))console.log(index,state.progress,state.throttle,'axis',state.axis,
     state.renderer,saved?'reused':'captured',((performance.now()-start)/1000).toFixed(1)+'s')
   }
   trace.push({index,time:index/fps,...state})
  }
 }finally{
  await gesture('touchCancel').catch(()=>{})
  await touch.detach()
 }
 assert.deepEqual(errors,[])
 if(!preview)await encode()
 console.log(preview?'Preview stills '+source:'Encoded '+output+'.mp4 and English captions')
}catch(error){
 failure=error.message
 throw error
}finally{
 await writeFile(folder+(preview?'/preview.json':'/capture.json'),JSON.stringify({width,height,fps,quality,trace,errors,failure},null,2)+'\n')
 await browser.close()
}
