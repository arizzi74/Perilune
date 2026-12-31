// Start Vite on port 5178, then run node scripts/monolith-eva.mjs.
// SHOTS=1 captures the real helmet view. RENDERER=webgpu requires WebGPU.
// Set MOBILE=1 for touch alone or MOBILE=0 for desktop alone.
// Add --hike to land 424 m away and get the reply after walking back.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pilot} from './browser.mjs'

const gpu=process.env.RENDERER==='webgpu',shots=process.env.SHOTS==='1'
const renderer=gpu?'webgpu':'webgl'
if(gpu)process.env.OPTICS='ultra'
process.env.SILENT='1'
const hike=process.argv.includes('--hike')
const root='checks/odyssey/'+(hike?'eva-hike':'eva')
const limit=hike?330:90
if(shots)await mkdir(root,{recursive:true})

async function walk(mobile){
 const tag=mobile?'phone':'desktop'
 const {p,base,browser,errors}=await pilot({width:mobile?390:1170,height:mobile?844:730,touch:mobile,
  quality:process.env.QUALITY||'low',local:!process.env.TEST_BASE})
 try{
  await p.addInitScript(()=>{
   const raf=requestAnimationFrame
   window.requestAnimationFrame=cb=>cb.name==='animate'?0:raf(cb)
  })
  const url=hike?'?site=moon,-78.121,45.57':'?journey=odyssey'
  await p.goto(base+url+'&renderer='+renderer,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
  await p.evaluate(async()=>{
   await document.fonts.ready
   const three=performance.getEntriesByType('resource').find(r=>r.name.includes('/deps/three.js?'))
   const {Raycaster}=await import(three?.name??'/space/node_modules/three/build/three.module.js')
   const {view:g,flight:f,controls:c,hud}=window,e=c.eva
   const dt=1/30
   window.advanceSuit=(seconds)=>{
    // Exercise the real guidance, collision, oxygen, airlock and UI loops.
    // Defer only GPU submission between checkpoints on software adapters.
    const draw=g.draw
    try{
     g.draw=()=>{}
     for(let i=0;i<Math.round(seconds/dt)&&e.active;i++){
      c.exp.tick(dt)
      e.frame(dt)
     }
    }finally{g.draw=draw}
    c.exp.tick(dt)
    if(!e.active){g.rig.update(f,dt);hud.update(true)}
    g.ground.update(f,g.maps.tileFiltering)
    const monolith=g.ground.sites.find(s=>s.id==='monolith')
    const center=g.ground.group.getObjectByName('Projected umbra')
    const signal=center?.parent?.visible
    let aim,blocked
    if(e.surface&&signal){
     const camera=g.rig.camera
     e.camera(camera)
     const focus=center.getWorldPosition(e.suit.p.clone())
     const path=focus.clone().sub(camera.position)
     const ray=new Raycaster(camera.position,path.clone().normalize(),.05,path.length()-1.94)
     const slab=g.ground.monolith.group
     blocked=ray.intersectObject(slab,true).some(hit=>hit.object.name==='Lunar monolith · vitrified basalt'||
      hit.object.name==='Monolith · recessed amber seam')
     aim=focus.project(camera).toArray()
    }
    return {
     mode:e.mode,goal:e.goal,world:f.s.primary,ship:f.s.vehicle,landed:f.s.onGround,
     guidance:e.guided,seen:e.seen.has('monolith'),chapter:f.odyssey?.chapter,aim,signal,blocked,rear:!!f.odyssey?.rear,
     event:f.events[0]?.text,oxygen:e.oxygen,clock:f.time,
     range:monolith&&Math.hypot(monolith.x-e.suit.p.x,monolith.z-e.suit.p.z),
     action:document.querySelector('#eva .eva-use b')?.textContent,
     note:document.querySelector('#eva .eva-message')?.textContent
    }
   }
  })
  const step=t=>p.evaluate(seconds=>window.advanceSuit(seconds),t)
  const click=async selector=>{
   const el=p.locator(selector).filter({visible:true}).first()
   if(mobile)await el.tap({timeout:20000})
   else await el.click({timeout:20000})
  }
  const use=async label=>{
   assert.equal(await p.locator('#eva .eva-use b').innerText(),label)
   await click('#eva [data-eva=use]')
  }
  const sample=async name=>{
   if(!shots)return
   await p.evaluate(async gpu=>{
    const e=controls.eva,g=view
    const draw=()=>g.draw(flight,0,e.active?e:undefined)
    if(gpu){
     const last=g.optics.frames
     await g.optics.warm(draw,240000)
     if(!g.optics.native||g.optics.frames<=last)throw Error(g.optics.status)
     await g.optics.extra.device.queue.onSubmittedWorkDone()
    }else draw()
   },gpu)
   await p.screenshot({path:root+'/'+renderer+'-'+tag+'-'+name+'.png'})
  }
  const first=await step(0)
  assert.equal(first.world,'moon')
  assert.equal(first.chapter,hike?undefined:'landing')
  await sample('landing')
  if(hike){
   await click('#location')
   await click('#panel [data-action=spacewalk]')
  }else await click('#odyssey [data-action=spacewalk]')
  await use('Cycle airlock')
  await step(4.5)
  await use('Step outside')
  const outside=await step(1)
  assert.equal(outside.mode,'surface')
  assert.equal(outside.goal,hike?'home':'monolith')
  assert.ok(outside.range>(hike?410:78)&&!outside.signal,'Unexpected landing '+JSON.stringify(outside))
  await click('#eva [data-eva=routes]')
  await click('#eva [data-eva="route/monolith"]')
  await use('Walk to site')
  let arrived=await step(1)
  assert.ok(arrived.guidance)
  for(let i=0;i<limit&&arrived.guidance;i++)arrived=await step(1)
  assert.ok(arrived.range>20&&arrived.range<23,JSON.stringify(arrived))
  assert.equal(arrived.chapter,first.chapter)
  await sample('survey')
  await use('Survey site')
  const signal=await step(6)
  assert.equal(signal.chapter,'moon')
  assert.ok(signal.seen&&signal.signal&&signal.goal==='home')
  assert.ok(await p.locator('#eva-target').isHidden(),'Navigation marker overlaps the orrery')
  assert.ok(Math.max(Math.abs(signal.aim[0]),Math.abs(signal.aim[1]))<.37&&Math.abs(signal.aim[2])<1,
   'Eclipse outside helmet field of view '+JSON.stringify(signal))
  assert.equal(signal.rear,hike,'The projection pointed away from the pilot')
  assert.equal(signal.blocked,false,'The lunar slab masks the signal')
  await sample('resonance')
  await use('Return to lift')
  let boarded=await step(1)
  assert.ok(await p.locator('#eva-target').isVisible(),'No return marker after leaving the site')
  for(let i=0;i<limit&&boarded.mode!=='flight';i++)boarded=await step(1)
  assert.equal(boarded.mode,'flight',JSON.stringify(boarded))
  assert.match(boarded.event,/Back aboard/)
  assert.equal(boarded.world,'moon')
  assert.ok(boarded.landed&&boarded.ship===first.ship&&boarded.oxygen<outside.oxygen)
  assert.ok(await p.locator('#odyssey [data-action="odyssey/follow"]').isVisible())
  await sample('aboard')
  if(hike){
   assert.equal(await p.locator('#odyssey').getAttribute('data-chapter'),'reply')
   assert.equal(await p.locator('#odyssey [data-action="odyssey/lens"]').count(),0)
   await click('#odyssey [data-action="odyssey/free"]')
   await click('#location')
   await click('#panel [data-action="odyssey/frame"]')
   await click('#odyssey [data-action="odyssey/follow"]')
   assert.equal(await p.evaluate(()=>flight.s.primary),'jupiter')
  }
  assert.deepEqual(errors,[])
  console.log(tag,renderer,'survey at',arrived.range.toFixed(2),'m, aboard after',boarded.clock.toFixed(1),'s')
 }finally{await browser.close()}
}

for(const mobile of process.env.MOBILE===undefined?[false,true]:[process.env.MOBILE==='1'])await walk(mobile)
