// Verify the two-region LRU for procedural Milky Way sky meshes and planets.
// Rendering is pinned to explicit Flight.reset() calls; the simulation clock
// is never advanced and animation RAFs are held by the init script.
import {pilot} from './browser.mjs'
import {strict as assert} from 'node:assert'

process.env.OPTICS='ultra'
process.env.SILENT='1'
delete process.env.TEST_ENGINE
const A='mw24w3',B='mw47w3',C='mw226w2'
const {p,browser,base,errors}=await pilot({width:480,height:270,quality:'low',local:!process.env.TEST_BASE})
try{
 p.setDefaultTimeout(360000)
 p.on('console',message=>{if(message.type()==='warning')console.log(message.text().slice(-800))})
 await p.addInitScript(()=>{
  const raf=window.requestAnimationFrame
  window.requestAnimationFrame=fn=>fn.name==='animate'?0:raf(fn)
  const proto=HTMLCanvasElement.prototype,original=proto.getContext
  window.webgpuRegionContexts=[]
  proto.getContext=function(name,...args){
   const context=original.call(this,name,...args)
   if(['webgpu','webgl2','webgl'].includes(name))window.webgpuRegionContexts.push({name,id:this.id,ok:!!context})
   return context
  }
 })
 const url=new URL(base)
 url.searchParams.set('renderer','webgpu')
 url.searchParams.set('start',A)
 await p.goto(url.href,{waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>window.view?.ready&&!document.querySelector('#boot'),null,{polling:100,timeout:360000})

 const result=await p.evaluate(async({a,b,c})=>{
  const {ensureGalaxyBody}=await import('/space/src/expedition/galaxy/install.ts')
  const {regionOf,systems}=await import('/space/src/sim/world.ts')
  const {knownPlanet}=await import('/space/src/expedition/galaxy/registry.ts')
  const g=window.view,f=window.flight,h=window.hud
  if(!g||!f||!h)throw Error('This regression needs dev flight diagnostics on TEST_BASE')
  if(!g.optics.ultraReady)throw Error('Native WebGPU device did not initialize')
  if(!h.clean)h.toggle()
  const checks=[a,b,c].map(id=>({id,valid:ensureGalaxyBody(id),region:regionOf(id)}))
  if(checks.some(check=>!check.valid))throw Error('Invalid generated system '+JSON.stringify(checks))
  if(new Set(checks.map(check=>check.region)).size!==3)throw Error('Test destinations must be different generated regions')
  const chartMap=g.sky.stellar.meshes
  const planetMap=g.sky.planets
  const capture=(id)=>{
   const region=regionOf(id),mesh=chartMap.get(region)
   const points=mesh?.children.find(child=>child.isPoints)
   const planet=planetMap.get(id)
   if(!mesh||!points||!planet||!planet.material.isShaderMaterial)throw Error('Generated cache entry missing for '+id)
   return {id,region,mesh,chartMaterial:mesh.material,points,pointsGeometry:points.geometry,pointsMaterial:points.material,planet,planetMaterial:planet.material}
  }
  const state=(id)=>{
   f.reset(id);f.paused=false;g.rig.change('chase')
   const physics=()=>JSON.stringify({start:f.startCount,clock:f.clock,time:f.time,p:f.s.p.toArray(),u:f.s.u.toArray(),q:f.s.q.toArray(),throttle:f.s.throttle})
   const before=physics(),draw=()=>g.draw(f,0)
   return (async()=>{
    await g.optics.warm(draw)
    draw();draw()
    await g.optics.extra.device.queue.onSubmittedWorkDone()
    const unchanged=before===physics()
    const native=g.optics.native
    const cache=capture(id)
    return {...cache,unchanged,native,contextCalls:window.webgpuRegionContexts.map(call=>({...call}))}
   })()
  }
  const first=await state(a)
  const disposed={chartMaterial:0,pointsGeometry:0,pointsMaterial:0,planetMaterial:0}
  first.mesh.material.addEventListener('dispose',()=>disposed.chartMaterial++)
  first.pointsGeometry.addEventListener('dispose',()=>disposed.pointsGeometry++)
  first.pointsMaterial.addEventListener('dispose',()=>disposed.pointsMaterial++)
  first.planetMaterial.addEventListener('dispose',()=>disposed.planetMaterial++)

  const second=await state(b)
  const firstHidden=!first.mesh.visible&&!first.planet.visible&&(!first.points.visible||!first.points.parent?.visible)
  const firstRetained=chartMap.get(first.region)===first.mesh&&planetMap.get(a)===first.planet
  const firstAgain=await state(a)
  const secondHidden=!second.mesh.visible&&!second.planet.visible&&(!second.points.visible||!second.points.parent?.visible)
  const secondRetained=chartMap.get(second.region)===second.mesh&&planetMap.get(b)===second.planet
  const firstStable=firstAgain.mesh===first.mesh&&firstAgain.points===first.points&&firstAgain.chartMaterial===first.chartMaterial&&
   firstAgain.planet===first.planet&&firstAgain.planetMaterial===first.planetMaterial
  const secondAgain=await state(b)
  const firstHiddenAgain=!first.mesh.visible&&!first.planet.visible&&(!first.points.visible||!first.points.parent?.visible)
  const secondStable=secondAgain.mesh===second.mesh&&secondAgain.points===second.points&&secondAgain.chartMaterial===second.chartMaterial&&
   secondAgain.planet===second.planet&&secondAgain.planetMaterial===second.planetMaterial

  const third=await state(c)
  const thirdActive=third.mesh.visible&&third.planet.visible
  const firstEvicted=!chartMap.has(first.region)&&!planetMap.has(a)
  const secondRetainedAfterEviction=chartMap.get(second.region)===second.mesh&&planetMap.get(b)===second.planet&&
   second.mesh.visible===false&&second.planet.visible===false
  const thirdPresent=chartMap.get(third.region)===third.mesh&&third.points.parent===third.mesh&&planetMap.get(c)===third.planet
  const apiOnlyWebGPU=window.webgpuRegionContexts.length===1&&window.webgpuRegionContexts[0].name==='webgpu'&&window.webgpuRegionContexts[0].ok
  return {
   checks:checks.map(({id,region})=>({id,region})),
   firstHidden,firstRetained,firstStable,secondHidden,secondRetained,secondStable,firstHiddenAgain,
   thirdActive,firstEvicted,secondRetainedAfterEviction,thirdPresent,disposed,
   physicsUnchanged:[first,second,firstAgain,secondAgain,third].every(entry=>entry.unchanged),
   allNative:[first,second,firstAgain,secondAgain,third].every(entry=>entry.native),apiOnlyWebGPU,
   contextCalls:window.webgpuRegionContexts.map(call=>({name:call.name,id:call.id,ok:call.ok})),
   mapSizes:{charts:chartMap.size,planets:planetMap.size},
   regions:{first:first.region,second:second.region,third:third.region}
  }
 },{a:A,b:B,c:C})

 console.log(JSON.stringify(result))
 assert.ok(result.checks.every(check=>check.region.startsWith('mw')),'all destinations are procedural Milky Way regions')
 assert.ok(result.firstHidden&&result.firstRetained&&result.firstStable,'A stays cached and hidden while B is active, then returns with identical chart Points and planet material')
 assert.ok(result.secondHidden&&result.secondRetained&&result.secondStable&&result.firstHiddenAgain,'switching A/B repeatedly retains both cache identities and hides the inactive region')
 assert.ok(result.firstEvicted&&result.secondRetainedAfterEviction&&result.thirdPresent&&result.thirdActive,'C evicts least-recently-used A while retaining B')
 assert.deepEqual(result.disposed,{chartMaterial:1,pointsGeometry:1,pointsMaterial:1,planetMaterial:1})
 assert.ok(result.physicsUnchanged,'sky/cache updates do not advance or mutate flight physics')
 assert.ok(result.allNative&&result.apiOnlyWebGPU,'all transitions render through WebGPU without creating WebGL')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
