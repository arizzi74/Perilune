// Exercise all six repair routes from the airlock on every hull. Run against
// the local dev server. SHOTS=1 also captures one WebGPU suit view per hull.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {pilot} from './browser.mjs'

const shots=process.env.SHOTS==='1'
process.env.SILENT='1'
if(shots)process.env.OPTICS='ultra'
const folder='checks/eva-service'
await mkdir(folder,{recursive:true})
const {p,browser,base,errors}=await pilot({width:960,height:540,local:true,quality:shots?'high':'low'})
try{
 p.setDefaultTimeout(240000)
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?start=earth&vehicle=pl01&renderer='+(shots?'webgpu':'webgl'),{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100})
 const ships=await p.evaluate(async()=>{
  const [{vehicleIds},{configure,systemsList},{panelVisible}]=await Promise.all([
   import('/space/src/sim/vehicles.ts'),import('/space/src/expedition/survival.ts'),import('/space/scripts/service-sightline.mjs')])
  const ev=controls.eva,f=flight,dt=1/30
  // Only draw selected frames. The controls, suit, ship, pressure cycle and
  // repair timers advance at the same rate as a regular flight.
  const advance=(seconds,when=()=>true)=>{
   const draw=view.draw
   try{
    view.draw=()=>{}
    for(let i=0;i<seconds/dt&&when();i++)ev.frame(dt)
   }finally{view.draw=draw}
  }
  window.serviceAll=async(ship,shots)=>{
   const id=ship==='eagle-ascent'?'eagle':ship
   const rows=[]
   let image
   for(const [i,system] of systemsList.entries()){
    const check=(ok,step)=>{if(!ok)throw Error(ship+' '+system+' '+step+' ('+ev.mode+' '+ev.msg+')')}
    f.reset('earth',id)
    check(f.s.vehicle===id,'incorrect spacecraft')
    if(ship==='eagle-ascent')f.s.descent={world:'moon'}
    const h=configure(f.s,true)
    h.health[i]=.38
    const kits=h.parts
    ev.open(true)
    ev.command('use');advance(4);ev.command('use');advance(.4)
    check(ev.mode==='space','failed to exit')
    ev.command('route/'+system);ev.command('use')
    advance(30,()=>ev.guided)
    advance(.65)
    const panel=ev.gear.station(system)
    const delta=ev.suit.p.clone().sub(panel.point)
    const range=delta.length(),alignment=delta.normalize().dot(panel.normal)
    check(!ev.guided&&range>.85&&range<2&&alignment>.9,'bad approach '+range+' m, alignment '+alignment)
    check(ev.look.direction.dot(delta)<-.97,'panel out of view')
    check(panelVisible(ev,panel,f),'safety line blocks the service controls')
    if(shots&&i===(ship==='eagle-ascent'?3:1)){
     const draw=()=>view.draw(f,0,ev)
     await view.optics.warm(draw,210000)
     check(view.optics.native&&!view.optics.holdingFrame,'missing WebGPU frame')
     draw()
     image=view.optics.output.toDataURL()
    }
    ev.command('use');advance(4)
    check(h.health[i]===1&&h.parts===kits-1,'repair incomplete')
    ev.command('return');advance(16,()=>ev.suit.reel)
    check(ev.suit.distance<3.75,'unable to reel back to the hatch')
    ev.close()
    rows.push({system,range,alignment})
   }
   return {rows,image}
  }
  return [...vehicleIds,'eagle-ascent']
 })
 const report={}
 for(const ship of ships){
  const {rows,image}=await p.evaluate(([ship,shots])=>serviceAll(ship,shots),[ship,shots])
  assert.equal(rows.length,6)
  report[ship]=rows
  if(shots)await writeFile(folder+'/'+ship+'.png',Buffer.from(image.split(',')[1],'base64'))
  console.log(ship,rows.length,'service approaches, repairs and returns')
 }
 assert.deepEqual(errors,[])
 await writeFile(folder+'/routes.json',JSON.stringify(report,null,1))
 console.log(Object.values(report).flat().length,'service routes passed')
}finally{await browser.close()}
