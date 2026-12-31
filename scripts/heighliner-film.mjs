// Fixed-clock capture of an actual guided transit, including the native
// reflections, both orbital skies and the procedural cabin sound effects.
// Start the local Vite server, then run with --resume to reuse completed PNGs.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,rename,writeFile,readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {pilot} from './browser.mjs'

const width=1280,height=720,fps=24,seconds=20,frames=fps*seconds
const folder='checks/hx/film'
const png=i=>folder+'/'+String(i).padStart(4,'0')+'.png'
const resume=process.argv.includes('--resume')
const preview=process.argv.includes('--preview')
const sample=new Set([0,44,71,72,151,202,213,218,272,333,402,408,479])
const rate=48000
const began=Date.now()
process.env.SILENT='1'
process.env.OPTICS='ultra'
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width,height,local:true,quality:'high'})
try{
 p.setDefaultTimeout(360000)
 p.on('console',m=>{if(/validation|webgpu fallback|webgl scene:/i.test(m.text()))console.log(m.text().slice(-230))})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=callback=>callback.name==='animate'?0:raf(callback)
 })
 await p.goto(base+'?renderer=webgpu&quality=high&vehicle=asterion&start=earth&heighliner=saturn&linerView=exterior',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 console.log(await p.evaluate(async({fps,rate,frames,width,height})=>{
  const rig=view.rig,o=view.optics,f=flight
  if(!f.liners.pilot||f.liners.pilot.auto||f.s.vehicle!=='asterion')throw Error('Approach launch failed')
  view.size(width,height,1)
  hud.toggle()
  // Render the live mix at the film clock, independent of GPU speed.
  const {Sound}=await import('/space/src/ui/sound.ts')
  const audio=new OfflineAudioContext(2,Math.round(rate*frames/fps),rate)
  let t=0,last=-1,phase=''
  const mixer=new Proxy(audio,{get(ctx,prop){
   if(prop==='currentTime')return t
   if(prop==='state')return 'running'
   const member=Reflect.get(ctx,prop,ctx)
   return typeof member==='function'?member.bind(ctx):member
  }})
  window.AudioContext=class{constructor(){return mixer}}
  const sound=new Sound()
  sound.enabled=true
  await sound.unlock()
  const paint=()=>{
   const before=o.frames
   view.draw(f,1/fps)
   return o.frames>before&&o.native&&!o.waitingForFrame
  }
  window.frameAt=async(index,skip)=>{
   if(index!==last+1)throw Error('Noncontiguous clock')
   last=index
   t=index/fps
   if(index===fps*3)f.guideLiner()
   const dt=index>=3*fps&&index<15*fps?2/fps:1/fps
   if(index)f.advance(dt)
   sound.update(f)
   const next=t<3?'exterior':t<17?'forward':'aft'
   const cut=next!==phase
   if(cut)rig.setLinerAngle(f,next)
   phase=next
   if(phase==='exterior'){
    const a=t/3
    rig.yaw=.03-.19*(1-a)
    rig.pitch=.065*(1-a)-.036*a
    rig.zoom=1.04-.14*a
   }else if(phase==='forward'){
    const a=Math.min(1,(t-3)/12)
    rig.yaw=.026*Math.sin(a*Math.PI*2)
    rig.pitch=.018*Math.sin(a*Math.PI)
    rig.zoom=1.03-.104*Math.sin(a*Math.PI)+.08*(t-15)*Number(t>15)
   }else{
    const a=(t-17)/3
    rig.yaw=.051*(a-.5)
    rig.pitch=-.026*a
    rig.zoom=1-.19*a
   }
   if(skip)return
   if(cut||!o.native||!paint()){
    const prior=o.frames
    for(let i=0;i<80;i++){
     await o.warm(()=>view.draw(f,0),180000)
     if(o.frames>prior&&o.native&&!o.waitingForFrame)break
     await new Promise(resolve=>setTimeout(resolve,30))
    }
    if(!paint())throw Error('Frame did not complete '+index+' '+o.status)
   }
   if(!o.native||o.output.width!==width||o.output.height!==height)throw Error('Expected native WebGPU')
   return {primary:f.s.primary,phase,range:f.liners.pilot?.p.z,image:o.output.toDataURL('image/png').split(',')[1]}
  }
  window.finishSound=async()=>{
   if(f.s.primary!=='saturn'||f.liners.pilot||f.s.destroyed)throw Error('Missing arrival')
   const rendered=await audio.startRendering()
   const left=rendered.getChannelData(0),right=rendered.getChannelData(1)
   const pcm=new Int16Array(2*left.length)
   const norm=32767*15.8
   for(let i=0;i<left.length;i++){
    pcm[2*i]=Math.max(-32767,Math.min(32767,Math.round(left[i]*norm)))
    pcm[2*i+1]=Math.max(-32767,Math.min(32767,Math.round(right[i]*norm)))
   }
   const bytes=new Uint8Array(pcm.buffer)
   let raw=''
   for(let i=0;i<bytes.length;i+=24576)raw+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
   return raw
  }
  return o.diagnostics
 },{fps,rate,frames,width,height}))
 for(let i=0;i<frames;i++){
  let skip=preview&&!sample.has(i)
  if(resume&&!skip){
   try{
    const meta=await sharp(await readFile(png(i))).metadata()
    skip=meta.width===width&&meta.height===height&&meta.format==='png'
   }catch{}
  }
  const still=await p.evaluate(([i,skip])=>window.frameAt(i,skip),[i,skip])
  if(!still)continue
  const pixels=Buffer.from(still.image,'base64')
  assert.ok(pixels.length>22000,'Empty output at '+i)
  await writeFile(png(i)+'.new',pixels)
  await rename(png(i)+'.new',png(i))
  if(i%12===0||sample.has(i))console.log(i,still.phase,still.primary,Math.round(still.range||0),Math.round((Date.now()-began)/1000)+'s')
 }
 const pcm=Buffer.from(await p.evaluate(()=>window.finishSound()),'base64')
 assert.equal(pcm.length,4*rate*seconds)
 await writeFile(folder+'/sound.s16',pcm)
 assert.deepEqual(errors,[])
}finally{await browser.close()}

if(!preview)execFileSync(process.execPath,['--import','tsx','scripts/heighliner-media.mjs'],{stdio:'inherit'})
