import {pilot} from './browser.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

// The dev server exposes the real scene and simulation. No frame loop runs
// during these checks. Use SHOTS=1, MOBILE=1 and REVIEW=1 for visual QA.
const mobile=process.env.MOBILE==='1',shots=process.env.SHOTS==='1',review=process.env.REVIEW==='1'
const spec=process.argv.slice(2)
const {browser,p,base,errors}=await pilot({width:mobile?390:review?1440:1100,height:mobile?844:review?900:680,
 local:true,touch:mobile,quality:review?'high':'low'})
try{
 if(shots)await mkdir('checks/eva',{recursive:true})
 await p.addInitScript(()=>{
  const raf=requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
 })
 await p.goto(base+'?start=earth',{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:240000})
 const vehicles=await p.evaluate(async base=>{
  await document.fonts.ready
  window.craft=(await import(base+'src/sim/vehicles.ts')).vehicleIds
  window.orbit=await import(base+'src/expedition/fleet/orbit.ts')
  window.services=await import(base+'src/expedition/survival.ts')
  return craft
 },base)
 for(const name of spec.length?spec:vehicles){
  const [id,...args]=name.split('-')
  assert.ok(vehicles.includes(id))
  const result=await p.evaluate(({id,args})=>{
   const f=flight,c=controls,v=view,r=v.rig,clean=!args.includes('hud')
   f.reset(id==='eagle'?'moon':'earth',id)
   if(args.includes('dock'))orbit.startStation(f,'iss',id)
   services.configure(f.s,args.includes('crew'))
   r.update(f,.017);r.change('cockpit')
   if(c.hud.clean!==clean)c.hud.toggle()
   if(args.includes('side'))r.yaw=.88
   if(args.includes('up'))r.pitch=.72
   if(args.includes('down'))r.pitch=-.37
   if(args.includes('roll'))f.s.q.multiply(f.s.q.clone().setFromAxisAngle(f.s.p.clone().set(0,0,1),.43))
   if(args.includes('burn'))f.s.burn=.88
   c.exp.stations.next=0;c.exp.stations.tick()
   c.hud.update(true);v.draw(f,.017);c.hud.update(true)
   const {group,instruments}=v.cabin,map=instruments.screen.map
   let triangles=0,count=0,enabled=false
   group.traverse(o=>{
    if(!o.isMesh)return
    count++
    triangles+=(o.geometry.index||o.geometry.attributes.position).count/3
    if(o.material===instruments.screen)enabled=true
   })
   const n=map.version
   v.cabin.update(f,r.camera.position,r.camera.aspect)
   const stable=map.version===n
   f.clock+=.21
   v.cabin.update(f,r.camera.position,r.camera.aspect)
   return {id:f.s.vehicle,triangles:Math.round(triangles),count,stable,enabled,refresh:map.version>n,
    srgb:map.colorSpace==='srgb',visible:group.visible,modal:instruments.state}
  },{id,args})
  assert.equal(result.id,id)
  assert.ok(result.stable&&result.refresh&&result.srgb&&result.enabled&&result.visible)
  assert.ok(result.count<75&&result.triangles<120000)
  if(shots)await p.screenshot({path:'checks/eva/'+(mobile?'phone-':'desktop-')+'cabin-'+name+'.png'})
  console.log(name,result.count+' batches',result.triangles+' triangles')
 }
 const hidden=await p.evaluate(()=>{
  const map=view.cabin.instruments.screen.map,n=map.version
  view.rig.change('chase')
  flight.clock+=.4
  view.draw(flight,.017)
  return !view.cabin.group.visible&&map.version===n
 })
 assert.ok(hidden)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
