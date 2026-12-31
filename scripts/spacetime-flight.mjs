// Fixed timestep regression for the actual virtual ship, all shaders,
// pilot takeovers, two-way portal crossings and ordinary orbital jumps.
// Requires a Vite server on loopback. No camera, microphone or API use.
import {pilot} from './browser.mjs'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const gl=process.env.WEBGL==='1',backend=gl?'webgl':'webgpu'
const dir=process.env.QA_DIR||'checks/journey-test-'+backend,ship=process.env.SHIP||'lyra'
const width=Number(process.env.W||480),height=Number(process.env.H||288)
process.env.SILENT='1';process.env.OPTICS=gl?'cinema':'ultra'
await mkdir(dir,{recursive:true})
const {p,browser,base,errors}=await pilot({width:980,height:600,local:true,quality:'low'})
try{
 p.setDefaultTimeout(180000)
 p.on('console',e=>{if(/WebGL scene:|GPUValidationError|validation error|incompatible bind/i.test(e.text()))console.log(e.text().slice(-460))})
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?renderer='+(gl?'cinema':'webgpu')+'&quality=low&vehicle='+ship,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 const entries=await p.evaluate(async({width,height,gl})=>{
  const {chapters}=await import('/space/src/expedition/spacetime/catalog.ts')
  const s=controls.spacetime,f=flight,v=view,o=v.optics
  v.size(width,height,1)
  const state=()=>JSON.stringify([f.s.p,f.s.u,f.s.q,f.s.burn,f.s.prop,f.s.primary,f.time,f.paused,f.target,f.startCount,f.s])
  f.paused=true
  const old=state()
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const draw=async(fn,name)=>{
   if(!gl){
    const from=o.frames
    for(let i=0;i<80;i++){
     await o.warm(fn,180000)
     if(o.frames>from&&!o.holdingFrame)break
     await new Promise(resolve=>setTimeout(resolve,35))
    }
    check(o.native&&o.frames>from&&!o.holdingFrame,'Missing native frame '+name+' '+o.reason)
    check(!name||o.extra.draw.surfaces.includes(name),'Missing '+name+' on '+o.extra.draw.surfaces.join(' '))
   }
   fn()
   const canvas=gl?v.canvas:o.output
   check(canvas.width===width&&canvas.height===height,'Frame size changed')
   return canvas.toDataURL('image/png').split(',')[1]
  }
  s.open('bridge')
  // Exclude the foreground model. Otherwise the automatic change of
  // camera alone could satisfy a parallax assertion.
  s.withShip=false
  const stage=(id)=>draw(()=>s.stage.render(s,.016),'spacetime-'+id)
  window.checkPoint=async(id,pilot)=>{
   const c=chapters.find(q=>q.id===id)
   s.select(c,c.hero)
   if(!pilot&&s.pilot)s.mode(false,false)
   if(pilot){
    s.mode(true,false)
    const h=s.pilot
    h.keys.add('KeyL');h.keys.add('KeyI')
    for(let i=0;i<54;i++)s.u=h.drive(1/60,s.u)
    h.cut()
    check(h.x>.25&&h.y>.25&&s.u===c.hero,'Missing lateral position')
   }
   return stage(id)
  }
  window.ctrlTest=async()=>{
   s.withShip=true
   s.select(chapters[0],.988)
   s.mode(true,false)
   s.zoom=1.62
   const frame=()=>s.frame(1/15)
   s.started=true
   s.pilot.keys.add('Space')
   for(let j=0;j<16&&s.entry.id==='bridge';j++)frame()
   check(s.entry.id===chapters[1].id&&s.pilot&&s.zoom===1.62,'Forward portal failed '+s.entry.id)
   const after=s.u
   s.pilot.cut()
   s.pilot.throttle=-1
   s.started=true
   for(let j=0;j<16&&s.entry.id!=='bridge';j++)frame()
   check(s.entry.id==='bridge'&&s.pilot,'Reverse portal failed '+s.entry.id)
   s.close()
   check(state()===old,'Parked flight changed '+old+' to '+state())
   check(v.fleet.group.parent===v.scene,'Fleet not returned to live scene')
   check(!document.querySelector('#spacetime[open]'),'Controls not released')
   // Opening while a simulation runs must not leave the clock paused.
   f.paused=false
   const before=state()
   s.open('hypercube',new URLSearchParams('pilot=1&at=.408&pose=.31,.14,0,.6,0,.8,-.4'))
   check(s.pilot&&s.pilot.x===.31&&s.pilot.w===-.4&&s.pilot.q.y===.6&&s.pilot.speed===0,'Pilot share link')
   s.close()
   check(!f.paused&&state()===before,'Unpaused flight changed')
   return {after,state:JSON.parse(old).slice(4,10)}
  }
  window.extraView=async(id,value)=>{
   const c=chapters.find(q=>q.id===id)
   s.select(c,c.hero)
   s.mode(true,false)
   const input=document.querySelector('.stx-axis input')
   check(input.getBoundingClientRect().width>40,'Missing extra axis')
   input.value=String(value)
   input.dispatchEvent(new Event('input',{bubbles:true}))
   const h=s.pilot
   check(h.w===value/100&&h.x===0&&h.y===0&&s.u===c.hero&&h.speed===0,'Axis moved ship')
   return stage(id)
  }
  window.jumpCheck=async(id)=>{
   f.paused=false;f.reset('earth',f.s.vehicle);v.rig.change('chase')
   v.passage.set(chapters.find(d=>d.id===id))
   f.navigate('warp','moon')
   check(f.jump,'No Moon jump')
   const j=f.jump
   const advanceTo=x=>{
    for(let i=0;i<250&&j.fraction<x-.00001;i++)f.advance(Math.min(.05,(x-j.fraction)*j.duration))
    check(Math.abs(j.fraction-x)<.0001,'Jump stopped at '+j.fraction)
   }
   const snaps=[]
   for(const time of [.42,.59]){
    advanceTo(time)
    check(j.crossed===(time>.554),'Bad junction flag')
    const pic=await draw(()=>v.draw(f,.016),'spacetime-'+id)
    snaps.push(pic)
   }
   for(let i=0;i<90&&f.jump;i++)f.advance(.05)
   check(!f.jump&&f.s.primary==='moon','Moon arrival failed')
   return snaps
  }
  return chapters
 },{width,height,gl})
 const capture=async (name,encoded)=>{
  const raw=Buffer.from(encoded,'base64')
  const img=sharp(raw).resize(144,80).greyscale()
  const pixels=await img.raw().toBuffer()
  const black=pixels.filter(v=>v<2).length
  assert.ok(pixels.some(v=>v>42)&&black<pixels.length*.85,name+' blank')
  await writeFile(dir+'/'+name+'.png',raw)
  return pixels
 }
 for(const {id} of entries){
  if(process.env.QUICK&&id!=='bridge'||process.env.AXIS_ONLY)continue
  const a=await capture(id,await p.evaluate(id=>window.checkPoint(id,false),id))
  const b=await capture(id+'-steer',await p.evaluate(id=>window.checkPoint(id,true),id))
  const delta=a.reduce((n,x,i)=>n+(Math.abs(x-b[i])>4),0)
  assert.ok(delta>120,id+' insufficient parallax '+delta)
  console.log(backend,id,'lateral shift',delta)
 }
 for(const id of ['hypercube','branes','compact']){
  let last
  for(const value of [-85,0,85]){
   const pixels=await capture(id+'-axis-'+value,await p.evaluate(([id,value])=>window.extraView(id,value),[id,value]))
   if(last){
    const change=last.reduce((n,x,i)=>n+(Math.abs(x-pixels[i])>4),0)
    assert.ok(change>150,id+' insufficient fourth-axis shift '+change)
    console.log(backend,id,'axis',value,change)
   }
   last=pixels
  }
 }
 console.log('Controls',await p.evaluate(()=>window.ctrlTest()))
 for(const id of (process.env.JUMPS||'bridge,hypercube').split(',').filter(Boolean)){
  const [a,b]=await p.evaluate(id=>window.jumpCheck(id),id)
  await capture(id+'-departure',a)
  await capture(id+'-arrival',b)
  console.log(backend,id,'Moon jump OK')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
