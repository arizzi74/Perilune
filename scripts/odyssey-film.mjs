// Run against Vite on port 5178. The sampler uses the real high-quality
// flight renderer in Chrome with a stepped flight clock. --stills captures
// the game cards. --take renders 96 s at 24 fps. --resume skips verified
// images, and --encode packages an existing sequence without starting Vite.
import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir,readFile,rename,writeFile} from 'node:fs/promises'
import sharp from 'sharp'

const option=k=>process.argv.includes('--'+k),stills=option('stills')
const sample=!stills&&!option('take')&&!option('resume')&&!option('encode')
const fps=24,total=96*fps,width=Number(process.env.WIDTH||(sample?768:1920)),height=width*9/16
assert.ok(Number.isInteger(height)&&width>=512&&width<=3840)
const dir='checks/odyssey/'+(stills?'stills':sample?'scout':'film')+'-'+width
const start=Date.now(),log=(...s)=>console.log(Math.round((Date.now()-start)/1000)+'s',...s)
const samples=[0,2.95,3.8,4,6,8.4,8.5,10,12,13.96,14,15,17,19,21,24,26,28,30,33,36,39,42,45,48,50,53,55.8,57.8,59,59.7,61.3,64,66.4,70,74,78,82,85,89,93,95.95]
const gallery=[
 ['lunar',0],['pulse',10.7],['first-contact',14],['replication',16.15],['orbit',29.75],['swarm',32.25],
 ['bridge',33.5],['eclipse',44.3],['totality',54.7],['fire',58.3],['ignition',59.72],['nova',61.3],
 ['shock',66.4],['new-sun',78.5],['ice',84],['dawn',94]
]
const clean=n=>String(n).padStart(4,'0'),shots=stills?gallery:
 sample?(process.env.TIMES?process.env.TIMES.split(',').map(Number):samples).map(t=>[clean(Math.round(t*fps)),Math.round(t*fps)/fps]):
 Array.from({length:total},(_,i)=>[clean(i),i/fps])
await mkdir(dir,{recursive:true})

function verify(meta,id,t){
 assert.ok(meta.native&&meta.clean&&meta.id===id&&meta.width===width&&meta.height===height,'Invalid native image '+id)
 assert.equal(meta.vehicle,'pl01')
 assert.equal(meta.primary,t<14?'moon':t<82?'jupiter':'europa')
 assert.ok(Math.abs(meta.t-t)<1e-6&&Math.abs(meta.age-meta.clock)<1e-5,'Flight clock drift at '+id)
}
async function capture(){
 process.env.OPTICS='ultra';process.env.SILENT='1'
 const {p,errors,browser,base}=await pilot({width,height,quality:'high',local:true})
 try{
  p.setDefaultTimeout(360000)
  await p.emulateMedia({reducedMotion:'no-preference'})
  await p.routeWebSocket(/^ws:\/\/127\.0\.0\.1:5178/,()=>{})
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  })
  const firstScene=+(process.env.FROM||0)
  const journey=firstScene<14?'odyssey':firstScene<82?'swarm':'europa-dawn'
  await p.goto(base+'?journey='+journey+'&renderer=webgpu&quality=high',{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'))
  log('Ready',width,height)
  await p.evaluate(async({stills,fps,width,height})=>{
   const [{stageMoon,stageSwarm},{stageEuropa},{transmit}]=await Promise.all([
    import('/space/src/odyssey/stage.ts'),import('/space/src/odyssey/europa.ts'),import('/space/src/odyssey/contact.ts')
   ])
   const cameras=stills?null:await import('/space/scripts/odyssey-cameras.mjs')
   const f=flight,rig=view.rig,o=view.optics,dt=1/fps
   const check=(ok,message)=>{if(!ok)throw Error(message)}
   view.size(width,height,1)
   if(!hud.clean)hud.toggle()
   check(hud.clean&&view.quality==='high','Incorrect capture quality')
   await view.ground.preload()
   let part='',epoch=0
   function move(to){
    while(to+epoch-f.time>1e-7){
     const left=to+epoch-f.time,before=f.time
     f.advance(Math.min(dt,left))
     check(f.time>before&&!f.paused&&!f.s.destroyed,'Interrupted flight')
    }
   }
   // A software adapter may need longer than the interactive startup
   // deadline. Finish the first compilation before requesting a readback.
   if(!o.native)await o.warm(()=>view.draw(f,0),360000)
   window.shootDawn=async ([id,t])=>{
    const before=performance.now()
    const primary=t<14?'moon':t<82?'jupiter':'europa'
    const age=t<14?t:t<56?(t-14)*4/3:t<82?t:t-82
    const reset=part!==primary||age<f.time-epoch-1e-6
    if(reset){
     const set=primary==='moon'?stageMoon:primary==='jupiter'?stageSwarm:stageEuropa
     check(set(f),'Unavailable chapter')
     part=primary;epoch=f.time
     f.paused=false
     rig.update(f,0)
     rig.change('chase')
     view.maps.focus(primary,'high')
    }
    if(primary==='moon'&&t>=3&&f.odyssey.chapter==='landing'){move(3);check(transmit(f),'Missing pulse')}
    move(age)
    const mode=stills?(id==='bridge'?'cockpit':'chase'):cameras.mode(t)
    if(rig.mode!==mode)rig.change(mode)
    view.cameraEffect=stills?undefined:cam=>cameras.compose(cam,f,view,t)
    const draw=step=>{
     const prior=o.frames
     view.draw(f,step)
     return o.native&&!o.waitingForFrame&&o.frames>prior
    }
    let complete=draw(dt)
    for(let i=0;i<32&&!complete;i++){
     await o.warm(()=>view.draw(f,0),240000)
     complete=draw(0)
     if(!complete)await new Promise(resolve=>setTimeout(resolve,80))
    }
    if(reset){
     // Allow new mosaics to decode before the first frame of a scene.
     await new Promise(resolve=>setTimeout(resolve,700))
     await o.warm(()=>view.draw(f,0),240000)
     complete=draw(0)
    }
    check(complete&&o.output.width===width&&o.output.height===height,'Incomplete WebGPU frame '+o.status)
    check(hud.clean&&o.output===o.extra.output,'Unexpected display layer')
    const image=o.output.toDataURL('image/png').split(',')[1]
    return {image,native:o.native,id,t,width,height,clean:hud.clean,age,clock:f.time-epoch,
     vehicle:f.s.vehicle,primary:f.s.primary,elapsed:performance.now()-before,fov:rig.camera.fov}
   }
  },{stills,fps,width,height})
  let count=0,first
  for(const [id,t] of shots){
   if(t<+(process.env.FROM||0)||t>=+(process.env.UNTIL||96))continue
   const file=dir+'/'+id+'.png',metaFile=file+'.json'
   if(option('resume')){
    try{
     verify(JSON.parse(await readFile(metaFile,'utf8')),id,t)
     const info=await sharp(file).metadata()
     if(info.width===width&&info.height===height)continue
    }catch{}
   }
   const {image,...meta}=await p.evaluate(args=>window.shootDawn(args),[id,t])
   verify(meta,id,t)
   const bytes=Buffer.from(image,'base64')
   assert.ok(bytes.length>10000)
   await writeFile(file+'.part',bytes)
   await rename(file+'.part',file)
   await writeFile(metaFile,JSON.stringify(meta))
   first??=Date.now()
   count++
   if(sample||stills||count<=5||!(count%12)||t>95.95){
    log(id,meta.t.toFixed(3)+'s',meta.primary,Math.round(meta.elapsed)+'ms',
     ((Date.now()-first)/1000/Math.max(1,count-1)).toFixed(2)+'s/frame',Math.round(bytes.length/1024)+'KiB')
   }
  }
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(!option('encode'))await capture()
else await (await import('./odyssey-edit.mjs')).finish()
